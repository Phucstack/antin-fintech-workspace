import { NextResponse } from "next/server";
import { z } from "zod";
import { extractClientIp, requireAuth } from "@/lib/auth";
import { generateId, mutateDbState, type DbTransaction } from "@/lib/db";
import {
  computeTransferPayloadHash,
  computeWalletBalanceFromJournal,
  lookupIdempotencyInState,
  postDoubleEntryTransferInState,
  saveIdempotencyCompletedInState,
} from "@/lib/fintech";
import {
  evaluateDeterministicRisk,
  extractEntitiesFromInput,
} from "@/lib/security";
import type {
  LedgerTransaction,
  ScamAnalysisResult,
  TransferRequest,
  TransferResponse,
} from "@/lib/types";

function toPublicTransaction(tx: DbTransaction): LedgerTransaction {
  return {
    id: tx.id,
    journalEntryId: tx.journalEntryId,
    idempotencyKey: tx.idempotencyKey,
    direction: tx.direction,
    amountVnd: tx.amountVnd,
    recipientName: tx.recipientName,
    recipientAccount: tx.recipientAccount,
    recipientBank: tx.recipientBank,
    category: tx.category,
    note: tx.note,
    riskScore: tx.riskScore,
    verdict: tx.verdict,
    status: tx.status,
    createdAt: tx.createdAt,
  };
}

const TransferSchema = z.object({
  recipientName: z.string().trim().min(2, "Vui lòng nhập tên người nhận.").max(120),
  recipientAccount: z
    .string()
    .trim()
    .min(6, "Số tài khoản người nhận không hợp lệ.")
    .max(32),
  recipientBank: z.string().trim().min(2, "Vui lòng chọn ngân hàng nhận.").max(80),
  amountVnd: z
    .number()
    .int("Số tiền VND phải là số nguyên.")
    .min(1_000, "Số tiền tối thiểu là 1.000 VND.")
    .max(500_000_000, "Số tiền vượt hạn mức mỗi giao dịch."),
  category: z.enum(["an_uong", "mua_sam", "hoa_don", "di_chuyen", "khac"]),
  note: z.string().trim().max(300).default(""),
  confirmCaution: z.boolean().optional(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireAuth(req);
  if (!auth.ok) {
    return auth.response;
  }

  const idempotencyKey = req.headers.get("Idempotency-Key")?.trim() ?? "";
  if (idempotencyKey.length < 8 || idempotencyKey.length > 128) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Thiếu hoặc sai định dạng header Idempotency-Key (tối thiểu 8 ký tự) để chống trừ tiền hai lần.",
      },
      { status: 400 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Nội dung JSON giao dịch không hợp lệ." },
      { status: 400 }
    );
  }

  const parsed = TransferSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error:
          parsed.error.issues[0]?.message ?? "Thông tin chuyển khoản chưa hợp lệ.",
      },
      { status: 400 }
    );
  }

  const payload: TransferRequest = parsed.data;
  const requestHash = computeTransferPayloadHash(payload);
  const clientIp = extractClientIp(req);

  const result = await mutateDbState((state) => {
    // 1. Check Idempotency-Key FIRST
    const idem = lookupIdempotencyInState({
      state,
      key: idempotencyKey,
      userId: auth.user.id,
      requestHash,
    });

    if (idem.kind === "replay") {
      return {
        statusCode: idem.statusCode,
        body: idem.body,
        replayHeader: true,
      };
    }

    if (idem.kind === "mismatch") {
      return {
        statusCode: 400,
        body: { ok: false, error: idem.error },
        replayHeader: false,
      };
    }

    if (idem.kind === "in_flight") {
      return {
        statusCode: 409,
        body: { ok: false, error: idem.error },
        replayHeader: false,
      };
    }

    const dbUser = state.users.find((u) => u.id === auth.user.id);
    if (!dbUser) {
      return {
        statusCode: 401,
        body: { ok: false, error: "Không tìm thấy tài khoản người dùng." },
        replayHeader: false,
      };
    }

    // 2. Run Pre-Payment Scam Shield against LIVE active threat_rules
    const rawText = `${payload.recipientName} ${payload.recipientBank} ${payload.note}`;
    const entities = extractEntitiesFromInput({
      text: rawText,
      accountNumber: payload.recipientAccount,
    });
    const started = Date.now();
    const evalRes = evaluateDeterministicRisk({
      rules: state.threatRules,
      entities,
      rawText,
      rawAccount: payload.recipientAccount,
      bankName: payload.recipientBank,
      sourceIp: clientIp,
    });

    const riskAssessment: ScamAnalysisResult = {
      id: generateId("shield"),
      inputType: "account",
      inputSummary: `Chuyển ${payload.amountVnd.toLocaleString("vi-VN")} VND tới ${payload.recipientName} (${payload.recipientAccount} - ${payload.recipientBank})`,
      riskScore: evalRes.riskScore,
      verdict: evalRes.verdict,
      scamCategory: evalRes.scamCategory,
      headline: evalRes.headline,
      summaryVi: evalRes.summaryVi,
      redFlags: evalRes.redFlags,
      matchedRules: evalRes.matchedRules,
      safeActions: evalRes.safeActions,
      aiEngine: "deterministic-fallback",
      modelLatencyMs: Math.max(4, Date.now() - started),
      extractedEntities: entities,
      escalatedCaseId: null,
      createdAt: new Date().toISOString(),
    };

    // Increment hitCount on matched rules
    if (evalRes.matchedRules.length > 0) {
      const hitSet = new Set(evalRes.matchedRules.map((m) => m.ruleId));
      for (const rule of state.threatRules) {
        if (hitSet.has(rule.id)) {
          rule.hitCount += 1;
        }
      }
    }

    // 3. Hard Block on BLOCKED / DANGEROUS verdicts (NO wallet debit!)
    if (
      riskAssessment.verdict === "BLOCKED" ||
      riskAssessment.verdict === "DANGEROUS"
    ) {
      const now = new Date().toISOString();
      const blockedTx: DbTransaction = {
        id: generateId("tx_blk"),
        userId: dbUser.id,
        journalEntryId: "BLOCKED_NO_LEDGER_ENTRY",
        idempotencyKey,
        direction: "DEBIT",
        amountVnd: payload.amountVnd,
        recipientName: payload.recipientName,
        recipientAccount: payload.recipientAccount,
        recipientBank: payload.recipientBank,
        category: payload.category,
        note: payload.note,
        riskScore: riskAssessment.riskScore,
        verdict: "BLOCKED",
        status: "BLOCKED",
        createdAt: now,
      };
      state.transactions.unshift(blockedTx);

      state.securityEvents.unshift({
        id: generateId("evt"),
        eventType: "TRANSFER_BLOCKED_BY_SHIELD",
        severity: "CRITICAL",
        actorEmail: dbUser.email,
        sourceIp: clientIp,
        endpoint: "/api/consumer/transfer",
        detailVi: `Lá chắn trước thanh toán đã CHẶN giao dịch ${payload.amountVnd.toLocaleString("vi-VN")} VND tới STK ${payload.recipientAccount} (${payload.recipientName}). Điểm rủi ro: ${riskAssessment.riskScore}/100.`,
        blocked: true,
        createdAt: now,
      });

      const publicTx = toPublicTransaction(blockedTx);
      const body: TransferResponse = {
        ok: false,
        blocked: true,
        idempotentReplay: false,
        transaction: publicTx,
        riskAssessment: { ...riskAssessment, verdict: "BLOCKED" },
        error: riskAssessment.headline,
      };

      saveIdempotencyCompletedInState({
        state,
        key: idempotencyKey,
        userId: dbUser.id,
        requestHash,
        statusCode: 200,
        responseBody: body,
      });

      return { statusCode: 200, body, replayHeader: false };
    }

    // 4. Interactive Caution Gate (no debit, not sealed in idempotency yet)
    if (riskAssessment.verdict === "CAUTION" && !payload.confirmCaution) {
      const body: TransferResponse = {
        ok: false,
        requiresCautionConfirm: true,
        idempotentReplay: false,
        riskAssessment,
      };
      return { statusCode: 200, body, replayHeader: false };
    }

    // 5. Check balance before ledger write
    const currentBalance = computeWalletBalanceFromJournal(
      state,
      dbUser.walletAccountCode
    );
    if (currentBalance < payload.amountVnd) {
      return {
        statusCode: 400,
        body: {
          ok: false,
          error: `Số dư ví hiện tại (${currentBalance.toLocaleString("vi-VN")} VND) không đủ cho giao dịch ${payload.amountVnd.toLocaleString("vi-VN")} VND.`,
          riskAssessment,
        },
        replayHeader: false,
      };
    }

    // 6. Execute Balanced Double-Entry Transfer
    const { transaction, newBalanceVnd } = postDoubleEntryTransferInState({
      state,
      user: dbUser,
      idempotencyKey,
      recipientName: payload.recipientName,
      recipientAccount: payload.recipientAccount,
      recipientBank: payload.recipientBank,
      amountVnd: payload.amountVnd,
      category: payload.category,
      note: payload.note || `Chuyển khoản tới ${payload.recipientName}`,
      riskScore: riskAssessment.riskScore,
      verdict: riskAssessment.verdict,
    });

    state.auditLogs.unshift({
      id: generateId("aud"),
      actorEmail: dbUser.email,
      actorRole: dbUser.role,
      action: "TRANSFER_COMPLETED",
      targetId: transaction.id,
      detailVi: `Hoàn tất thanh toán sổ cái kép ${payload.amountVnd.toLocaleString("vi-VN")} VND tới ${payload.recipientName} (STK ${payload.recipientAccount}). Số dư mới: ${newBalanceVnd.toLocaleString("vi-VN")} VND.`,
      createdAt: transaction.createdAt,
    });

    const publicTx = toPublicTransaction(transaction);
    const body: TransferResponse = {
      ok: true,
      transaction: publicTx,
      blocked: false,
      idempotentReplay: false,
      riskAssessment,
      newBalanceVnd,
    };

    saveIdempotencyCompletedInState({
      state,
      key: idempotencyKey,
      userId: dbUser.id,
      requestHash,
      statusCode: 200,
      responseBody: body,
    });

    return { statusCode: 200, body, replayHeader: false };
  });

  const response = NextResponse.json(result.body, {
    status: result.statusCode,
  });
  if (result.replayHeader) {
    response.headers.set("X-Idempotent-Replay", "true");
  }
  return response;
}
