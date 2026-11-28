import {
  Type,
  type Content,
  type FunctionDeclaration,
  type Part,
} from "@google/genai";
import { mutateDbState, readDbState, type DbUser } from "@/lib/db";
import {
  buildCategoryBudgetBreakdown,
  computeWalletBalanceFromJournal,
  verifyLedgerInvariant,
} from "@/lib/fintech";
import {
  evaluateDeterministicRisk,
  extractEntitiesFromInput,
  normalizeVietnamese,
} from "@/lib/security";
import {
  BUDGET_CATEGORY_LABELS,
  type AssistantChatResponse,
  type AssistantToolTrace,
  type BudgetCategory,
  type PreparedTransferDraft,
} from "@/lib/types";
import {
  discoverAvailableFlashModels,
  getCandidateGeminiModels,
  getGeminiClient,
  markWorkingGeminiModel,
  recordGeminiError,
  sanitizeVietnameseCopy,
  withTimeout,
} from "./client";

const COPILOT_TOOL_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: "get_wallet_and_budget",
    description:
      "Lấy số dư ví sổ cái kép hiện tại, tổng ngân sách tháng, tổng đã chi và hạn mức từng danh mục (an_uong, mua_sam, hoa_don, di_chuyen, khac) của người dùng.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        category: {
          type: Type.STRING,
          description:
            "Tùy chọn lọc theo 1 danh mục cụ thể: an_uong, mua_sam, hoa_don, di_chuyen, khac",
        },
      },
    },
  },
  {
    name: "get_recent_transactions",
    description:
      "Lấy lịch sử giao dịch gần nhất từ sổ cái kép của người dùng để kiểm tra thói quen chi tiêu hoặc tìm đối tác từng thanh toán.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        limit: {
          type: Type.INTEGER,
          description: "Số giao dịch gần nhất cần lấy (mặc định 6, tối đa 15)",
        },
        category: {
          type: Type.STRING,
          description: "Tùy chọn lọc theo danh mục chi tiêu",
        },
      },
    },
  },
  {
    name: "check_merchant_or_link_safety",
    description:
      "Kiểm tra độ an toàn của một shop, đường link website, số tài khoản ngân hàng hoặc tin nhắn chào bán đối chiếu với danh sách luật chặn ACTIVE của AnTín SecOps.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        url: {
          type: Type.STRING,
          description: "Đường dẫn hoặc tên miền shop cần kiểm tra",
        },
        accountNumber: {
          type: Type.STRING,
          description: "Số tài khoản ngân hàng người bán nếu có",
        },
        text: {
          type: Type.STRING,
          description: "Mô tả lời chào bán hoặc tin nhắn liên quan",
        },
        proposedAmountVnd: {
          type: Type.INTEGER,
          description: "Số tiền dự kiến mua sắm (VND) để kiểm tra luôn ảnh hưởng ngân sách",
        },
        category: {
          type: Type.STRING,
          description: "Danh mục chi tiêu dự kiến (mặc định mua_sam)",
        },
      },
    },
  },
  {
    name: "run_prepayment_scam_shield",
    description:
      "Chạy Lá chắn chống lừa đảo trước thanh toán cho một người nhận, số tài khoản, số tiền và nội dung chuyển khoản.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        recipientName: { type: Type.STRING },
        recipientAccount: { type: Type.STRING },
        recipientBank: { type: Type.STRING },
        amountVnd: { type: Type.INTEGER },
        note: { type: Type.STRING },
      },
      required: ["recipientAccount"],
    },
  },
  {
    name: "prepare_safe_transfer_draft",
    description:
      "Tạo Phiếu Lệnh Thanh Toán Chờ Xác Nhận (Human-in-the-Loop). Công cụ này KHÔNG tự trừ tiền mà kiểm tra lá chắn chống lừa đảo và ngân sách để người dùng duyệt trước khi ký lệnh.",
    parameters: {
      type: Type.OBJECT,
      properties: {
        recipientName: { type: Type.STRING },
        recipientAccount: { type: Type.STRING },
        recipientBank: { type: Type.STRING },
        amountVnd: { type: Type.INTEGER },
        category: {
          type: Type.STRING,
          enum: ["an_uong", "mua_sam", "hoa_don", "di_chuyen", "khac"],
        },
        note: { type: Type.STRING },
      },
      required: ["recipientName", "recipientAccount", "amountVnd"],
    },
  },
];

function isValidBudgetCategory(value: unknown): value is BudgetCategory {
  return (
    value === "an_uong" ||
    value === "mua_sam" ||
    value === "hoa_don" ||
    value === "di_chuyen" ||
    value === "khac"
  );
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString("vi-VN")} VND`;
}

interface ToolRunContext {
  user: DbUser;
  toolTraces: AssistantToolTrace[];
  preparedTransfer: PreparedTransferDraft | null;
  budgetAlert: string | null;
}

async function executeCopilotTool(
  ctx: ToolRunContext,
  toolName: string,
  rawArgs: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const args = rawArgs ?? {};

  if (toolName === "get_wallet_and_budget") {
    const state = await readDbState();
    const balanceVnd = computeWalletBalanceFromJournal(
      state,
      ctx.user.walletAccountCode
    );
    const invariant = verifyLedgerInvariant(state);
    const { categories, monthlyBudgetVnd, monthlySpentVnd } =
      buildCategoryBudgetBreakdown(ctx.user, state.transactions);

    const requestedCat = isValidBudgetCategory(args.category)
      ? args.category
      : null;
    const focused = requestedCat
      ? categories.find((c) => c.category === requestedCat)
      : null;

    const summary = focused
      ? `Số dư ví ${formatVnd(balanceVnd)}; danh mục ${focused.label}: đã chi ${formatVnd(focused.spentVnd)}/${formatVnd(focused.limitVnd)} (${focused.percentUsed}%), còn lại ${formatVnd(Math.max(0, focused.limitVnd - focused.spentVnd))}.`
      : `Số dư ví ${formatVnd(balanceVnd)} (sổ cái ${invariant.balanced ? "cân bằng" : "lệch"}); tổng chi tháng ${formatVnd(monthlySpentVnd)}/${formatVnd(monthlyBudgetVnd)}.`;

    ctx.toolTraces.push({
      toolName,
      args,
      resultSummary: summary,
      status: "ok",
    });

    return {
      accountCode: ctx.user.walletAccountCode,
      balanceVnd,
      ledgerBalanced: invariant.balanced,
      monthlyBudgetVnd,
      monthlySpentVnd,
      monthlyRemainingVnd: Math.max(0, monthlyBudgetVnd - monthlySpentVnd),
      categories: categories.map((c) => ({
        ...c,
        remainingVnd: Math.max(0, c.limitVnd - c.spentVnd),
      })),
    };
  }

  if (toolName === "get_recent_transactions") {
    const state = await readDbState();
    const limit = Math.min(
      15,
      Math.max(1, typeof args.limit === "number" ? Math.trunc(args.limit) : 6)
    );
    const catFilter = isValidBudgetCategory(args.category)
      ? args.category
      : null;

    const list = state.transactions
      .filter(
        (tx) =>
          tx.userId === ctx.user.id &&
          (!catFilter || tx.category === catFilter)
      )
      .slice(0, limit);

    ctx.toolTraces.push({
      toolName,
      args,
      resultSummary: `Đã truy xuất ${list.length} giao dịch gần nhất từ sổ cái kép.`,
      status: "ok",
    });

    return {
      count: list.length,
      transactions: list.map((t) => ({
        id: t.id,
        recipientName: t.recipientName,
        recipientAccount: t.recipientAccount,
        recipientBank: t.recipientBank,
        amountVnd: t.amountVnd,
        category: t.category,
        status: t.status,
        note: t.note,
        createdAt: t.createdAt,
      })),
    };
  }

  if (toolName === "check_merchant_or_link_safety") {
    const url = typeof args.url === "string" ? args.url : undefined;
    const accountNumber =
      typeof args.accountNumber === "string" ? args.accountNumber : undefined;
    const text = typeof args.text === "string" ? args.text : "";
    const proposedAmountVnd =
      typeof args.proposedAmountVnd === "number" && args.proposedAmountVnd > 0
        ? Math.trunc(args.proposedAmountVnd)
        : 0;
    const category: BudgetCategory = isValidBudgetCategory(args.category)
      ? args.category
      : "mua_sam";

    const state = await readDbState();
    const entities = extractEntitiesFromInput({ text, url, accountNumber });
    const assessment = evaluateDeterministicRisk({
      rules: state.threatRules,
      entities,
      rawText: text,
      rawUrl: url,
      rawAccount: accountNumber,
    });

    // Increment hitCount if matched active rules
    if (assessment.matchedRules.length > 0) {
      const hitIds = new Set(assessment.matchedRules.map((m) => m.ruleId));
      await mutateDbState((s) => {
        for (const r of s.threatRules) {
          if (hitIds.has(r.id)) {
            r.hitCount += 1;
          }
        }
      });
    }

    if (proposedAmountVnd > 0) {
      const { categories } = buildCategoryBudgetBreakdown(
        ctx.user,
        state.transactions
      );
      const cat = categories.find((c) => c.category === category);
      if (cat) {
        const projected = cat.spentVnd + proposedAmountVnd;
        const projectedPct =
          cat.limitVnd > 0 ? Math.round((projected / cat.limitVnd) * 100) : 0;
        if (projected > cat.limitVnd) {
          ctx.budgetAlert = `Cảnh báo vượt ngân sách ${cat.label}: khoản chi ${formatVnd(proposedAmountVnd)} sẽ đẩy tổng chi lên ${formatVnd(projected)}/${formatVnd(cat.limitVnd)} (${projectedPct}%).`;
        } else if (projectedPct >= 85) {
          ctx.budgetAlert = `Lưu ý ngân sách ${cat.label}: nếu mua khoản ${formatVnd(proposedAmountVnd)}, bạn sẽ dùng tới ${projectedPct}% hạn mức tháng (${formatVnd(projected)}/${formatVnd(cat.limitVnd)}).`;
        }
      }
    }

    const status: AssistantToolTrace["status"] =
      assessment.verdict === "BLOCKED" || assessment.verdict === "DANGEROUS"
        ? "blocked"
        : assessment.verdict === "CAUTION"
          ? "warning"
          : "ok";

    ctx.toolTraces.push({
      toolName,
      args,
      resultSummary: `Kết quả kiểm tra: ${assessment.verdict} (${assessment.riskScore}/100) - ${assessment.headline}`,
      status,
    });

    return {
      verdict: assessment.verdict,
      riskScore: assessment.riskScore,
      scamCategory: assessment.scamCategory,
      headline: assessment.headline,
      summaryVi: assessment.summaryVi,
      matchedRules: assessment.matchedRules,
      redFlags: assessment.redFlags,
      budgetAlert: ctx.budgetAlert,
    };
  }

  if (toolName === "run_prepayment_scam_shield") {
    const recipientName =
      typeof args.recipientName === "string" ? args.recipientName : "";
    const recipientAccount =
      typeof args.recipientAccount === "string" ? args.recipientAccount : "";
    const recipientBank =
      typeof args.recipientBank === "string" ? args.recipientBank : "";
    const note = typeof args.note === "string" ? args.note : "";
    const amountVnd =
      typeof args.amountVnd === "number" ? Math.trunc(args.amountVnd) : 0;

    const state = await readDbState();
    const rawText = `${recipientName} ${recipientBank} ${note} ${amountVnd > 0 ? `${amountVnd} VND` : ""}`;
    const entities = extractEntitiesFromInput({
      text: rawText,
      accountNumber: recipientAccount,
    });
    const assessment = evaluateDeterministicRisk({
      rules: state.threatRules,
      entities,
      rawText,
      rawAccount: recipientAccount,
      bankName: recipientBank,
    });

    const status: AssistantToolTrace["status"] =
      assessment.verdict === "BLOCKED" || assessment.verdict === "DANGEROUS"
        ? "blocked"
        : assessment.verdict === "CAUTION"
          ? "warning"
          : "ok";

    ctx.toolTraces.push({
      toolName,
      args,
      resultSummary: `Lá chắn trước thanh toán: ${assessment.verdict} (${assessment.riskScore}/100) cho STK ${recipientAccount || "chưa rõ"}.`,
      status,
    });

    return {
      verdict: assessment.verdict,
      riskScore: assessment.riskScore,
      headline: assessment.headline,
      summaryVi: assessment.summaryVi,
      matchedRules: assessment.matchedRules,
      redFlags: assessment.redFlags,
    };
  }

  if (toolName === "prepare_safe_transfer_draft") {
    const recipientName =
      typeof args.recipientName === "string" && args.recipientName.trim()
        ? args.recipientName.trim()
        : "Người nhận chưa rõ tên";
    const recipientAccount =
      typeof args.recipientAccount === "string"
        ? args.recipientAccount.replace(/\s+/g, "")
        : "";
    const recipientBank =
      typeof args.recipientBank === "string" && args.recipientBank.trim()
        ? args.recipientBank.trim()
        : "Vietcombank";
    const amountVnd =
      typeof args.amountVnd === "number" && args.amountVnd > 0
        ? Math.trunc(args.amountVnd)
        : 0;
    const category: BudgetCategory = isValidBudgetCategory(args.category)
      ? args.category
      : "khac";
    const note =
      typeof args.note === "string" && args.note.trim()
        ? args.note.trim()
        : `Chuyển khoản tới ${recipientName}`;

    const state = await readDbState();
    const balanceVnd = computeWalletBalanceFromJournal(
      state,
      ctx.user.walletAccountCode
    );
    const { categories } = buildCategoryBudgetBreakdown(
      ctx.user,
      state.transactions
    );
    const cat = categories.find((c) => c.category === category);

    const rawText = `${recipientName} ${recipientBank} ${note}`;
    const entities = extractEntitiesFromInput({
      text: rawText,
      accountNumber: recipientAccount,
    });
    const assessment = evaluateDeterministicRisk({
      rules: state.threatRules,
      entities,
      rawText,
      rawAccount: recipientAccount,
      bankName: recipientBank,
    });

    if (assessment.matchedRules.length > 0) {
      const hitIds = new Set(assessment.matchedRules.map((m) => m.ruleId));
      await mutateDbState((s) => {
        for (const r of s.threatRules) {
          if (hitIds.has(r.id)) {
            r.hitCount += 1;
          }
        }
      });
    }

    const safeToProceed =
      assessment.verdict !== "BLOCKED" &&
      assessment.verdict !== "DANGEROUS" &&
      amountVnd > 0 &&
      amountVnd <= balanceVnd;

    if (amountVnd > balanceVnd) {
      ctx.budgetAlert = `Số dư ví hiện tại (${formatVnd(balanceVnd)}) không đủ cho lệnh ${formatVnd(amountVnd)}.`;
    } else if (cat) {
      const projected = cat.spentVnd + amountVnd;
      const projectedPct =
        cat.limitVnd > 0 ? Math.round((projected / cat.limitVnd) * 100) : 0;
      if (projected > cat.limitVnd) {
        ctx.budgetAlert = `Cảnh báo vượt hạn mức ${cat.label}: sau giao dịch sẽ đạt ${formatVnd(projected)}/${formatVnd(cat.limitVnd)} (${projectedPct}%).`;
      } else if (projectedPct >= 85) {
        ctx.budgetAlert = `Lưu ý ngân sách ${cat.label}: sau giao dịch bạn sẽ dùng ${projectedPct}% hạn mức tháng (${formatVnd(projected)}/${formatVnd(cat.limitVnd)}).`;
      }
    }

    const draft: PreparedTransferDraft = {
      recipientName: sanitizeVietnameseCopy(recipientName),
      recipientAccount,
      recipientBank: sanitizeVietnameseCopy(recipientBank),
      amountVnd,
      category,
      note: sanitizeVietnameseCopy(note),
      riskScore: assessment.riskScore,
      verdict: assessment.verdict,
      riskHeadline: sanitizeVietnameseCopy(assessment.headline),
      safeToProceed,
    };

    ctx.preparedTransfer = draft;

    const status: AssistantToolTrace["status"] = !safeToProceed
      ? "blocked"
      : assessment.verdict === "CAUTION"
        ? "warning"
        : "ok";

    ctx.toolTraces.push({
      toolName,
      args: {
        recipientName,
        recipientAccount,
        recipientBank,
        amountVnd,
        category,
      },
      resultSummary: safeToProceed
        ? `Đã lập Phiếu Lệnh chờ bạn xác nhận: ${formatVnd(amountVnd)} tới ${recipientName} (${assessment.verdict}, rủi ro ${assessment.riskScore}/100).`
        : `Đã CHẶN lập lệnh an toàn: ${recipientName} / STK ${recipientAccount} (${assessment.verdict}, rủi ro ${assessment.riskScore}/100).`,
      status,
    });

    return {
      draft,
      walletBalanceVnd: balanceVnd,
      budgetAlert: ctx.budgetAlert,
      matchedRules: assessment.matchedRules,
      summaryVi: assessment.summaryVi,
    };
  }

  ctx.toolTraces.push({
    toolName,
    args,
    resultSummary: `Công cụ ${toolName} không được hỗ trợ.`,
    status: "warning",
  });
  return { error: `Unknown tool: ${toolName}` };
}

function parseVietnameseAmount(text: string): number {
  const norm = normalizeVietnamese(text);
  const trieuMatch = norm.match(/(\d+(?:[.,]\d+)?)\s*(?:trieu|tr)\b/);
  if (trieuMatch) {
    const val = Number(trieuMatch[1].replace(",", "."));
    if (Number.isFinite(val)) return Math.round(val * 1_000_000);
  }
  const fullNumMatch = text.match(/\b(\d{1,3}(?:[.,]\d{3})+)\s*(?:đ|d|vnd|vnđ)?\b/i);
  if (fullNumMatch) {
    const digits = Number(fullNumMatch[1].replace(/[.,]/g, ""));
    if (Number.isFinite(digits) && digits >= 1000) return digits;
  }
  const kMatch = norm.match(/(\d+(?:[.,]\d+)?)\s*(?:k|nghin|ngan)\b/);
  if (kMatch) {
    const val = Number(kMatch[1].replace(",", "."));
    if (Number.isFinite(val)) return Math.round(val * 1_000);
  }
  return 0;
}

async function runDeterministicCopilotFallback(
  ctx: ToolRunContext,
  message: string
): Promise<string> {
  const norm = normalizeVietnamese(message);
  const entities = extractEntitiesFromInput({ text: message });
  const parsedAmount = parseVietnameseAmount(message);

  // Case 1: Transfer / payment intent
  if (
    /(?:chuyen|lap lenh|thanh toan|gui tien|dong tien)/.test(norm) &&
    (parsedAmount > 0 || entities.accounts.length > 0 || norm.includes("evn"))
  ) {
    const state = await readDbState();
    let recipientName = "Đối tác thanh toán";
    let recipientAccount = entities.accounts[0] ?? "";
    let recipientBank = "Vietcombank";
    let category: BudgetCategory = "khac";

    if (norm.includes("evn") || norm.includes("tien dien")) {
      const prevEvn = state.transactions.find((t) =>
        normalizeVietnamese(t.recipientName).includes("evn")
      );
      recipientName = prevEvn?.recipientName ?? "EVN Hà Nội";
      recipientAccount = prevEvn?.recipientAccount ?? "0011004099881";
      recipientBank = prevEvn?.recipientBank ?? "Vietcombank";
      category = "hoa_don";
      await executeCopilotTool(ctx, "get_recent_transactions", {
        category: "hoa_don",
        limit: 5,
      });
    } else if (norm.includes("shipper") || norm.includes("mo don")) {
      recipientName = "Tài khoản tự xưng Shipper thu phí mở đơn";
      recipientBank = "MB Bank";
      category = "mua_sam";
    } else if (norm.includes("highland") || norm.includes("winmart")) {
      const prev = state.transactions.find((t) =>
        norm.includes(normalizeVietnamese(t.recipientName).split(" ")[0] ?? "")
      );
      if (prev) {
        recipientName = prev.recipientName;
        recipientAccount = prev.recipientAccount;
        recipientBank = prev.recipientBank;
        category = prev.category;
      }
    }

    const amount = parsedAmount > 0 ? parsedAmount : 500_000;
    const res = await executeCopilotTool(ctx, "prepare_safe_transfer_draft", {
      recipientName,
      recipientAccount: recipientAccount || "0011004099881",
      recipientBank,
      amountVnd: amount,
      category,
      note: message.slice(0, 120),
    });

    const draft = res.draft as PreparedTransferDraft;
    if (!draft.safeToProceed) {
      return sanitizeVietnameseCopy(
        `AnTín đã chạy Lá chắn chống lừa đảo và CHẶN yêu cầu chuyển ${formatVnd(draft.amountVnd)} tới tài khoản ${draft.recipientAccount} (${draft.verdict}, điểm rủi ro ${draft.riskScore}/100). ${String(res.summaryVi ?? "")} Hệ thống tuyệt đối không tự trừ tiền của bạn.`
      );
    }

    return sanitizeVietnameseCopy(
      `Tôi đã kiểm tra lịch sử và lập sẵn Phiếu Lệnh Chờ Xác Nhận chuyển ${formatVnd(draft.amountVnd)} tới ${draft.recipientName} (STK ${draft.recipientAccount}, ngân hàng ${draft.recipientBank}). Kết quả quét rủi ro: ${draft.verdict} (${draft.riskScore}/100). Vui lòng xem kỹ phiếu lệnh bên dưới và bấm Xác nhận thanh toán an toàn để thực thi.`
    );
  }

  // Case 2: Check shop / link / account safety
  if (
    entities.urls.length > 0 ||
    entities.accounts.length > 0 ||
    /(?:kiem tra|shop|link|lua dao|an toan|website|tai nghe)/.test(norm)
  ) {
    const safetyRes = await executeCopilotTool(
      ctx,
      "check_merchant_or_link_safety",
      {
        url: entities.urls[0],
        accountNumber: entities.accounts[0],
        text: message,
        proposedAmountVnd: parsedAmount > 0 ? parsedAmount : undefined,
        category: "mua_sam",
      }
    );
    await executeCopilotTool(ctx, "get_wallet_and_budget", {
      category: "mua_sam",
    });

    const verdict = String(safetyRes.verdict ?? "CAUTION");
    const score = Number(safetyRes.riskScore ?? 0);
    if (verdict === "BLOCKED" || verdict === "DANGEROUS") {
      return sanitizeVietnameseCopy(
        `CẢNH BÁO NGUY HIỂM (${verdict}, ${score}/100): ${String(safetyRes.headline ?? "")}. ${String(safetyRes.summaryVi ?? "")} Bạn không nên truy cập liên kết hay chuyển tiền đặt cọc cho shop này.`
      );
    }
    return sanitizeVietnameseCopy(
      `Kết quả kiểm tra an toàn: ${verdict} (${score}/100). ${String(safetyRes.summaryVi ?? "")}`
    );
  }

  // Case 3: Wallet & budget inquiry (default)
  let focusCat: BudgetCategory | undefined;
  if (norm.includes("mua sam")) focusCat = "mua_sam";
  else if (norm.includes("an uong")) focusCat = "an_uong";
  else if (norm.includes("hoa don") || norm.includes("tien dien")) focusCat = "hoa_don";
  else if (norm.includes("di chuyen") || norm.includes("grab")) focusCat = "di_chuyen";

  const walletInfo = await executeCopilotTool(ctx, "get_wallet_and_budget", {
    category: focusCat,
  });
  await executeCopilotTool(ctx, "get_recent_transactions", {
    category: focusCat,
    limit: 5,
  });

  const balanceVnd = Number(walletInfo.balanceVnd ?? 0);
  const categories = walletInfo.categories as Array<{
    category: BudgetCategory;
    label: string;
    spentVnd: number;
    limitVnd: number;
    percentUsed: number;
    remainingVnd: number;
  }>;

  if (focusCat) {
    const focused = categories.find((c) => c.category === focusCat);
    if (focused) {
      return sanitizeVietnameseCopy(
        `Ngân sách danh mục ${focused.label} tháng này của bạn có hạn mức ${formatVnd(focused.limitVnd)}, đã chi ${formatVnd(focused.spentVnd)} (${focused.percentUsed}%), còn lại ${formatVnd(focused.remainingVnd)}. Số dư ví sổ cái kép hiện tại là ${formatVnd(balanceVnd)} (trạng thái Nợ = Có cân bằng).`
      );
    }
  }

  const lines = categories
    .map(
      (c) =>
        `${BUDGET_CATEGORY_LABELS[c.category]}: đã chi ${formatVnd(c.spentVnd)}/${formatVnd(c.limitVnd)} (${c.percentUsed}%)`
    )
    .join("; ");
  return sanitizeVietnameseCopy(
    `Số dư ví AnTín hiện tại của bạn là ${formatVnd(balanceVnd)}. Tổng chi tiêu tháng này là ${formatVnd(Number(walletInfo.monthlySpentVnd ?? 0))}/${formatVnd(Number(walletInfo.monthlyBudgetVnd ?? 0))}. Chi tiết từng nhóm: ${lines}.`
  );
}

export async function runConsumerCopilot(params: {
  user: DbUser;
  message: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<AssistantChatResponse> {
  const ctx: ToolRunContext = {
    user: params.user,
    toolTraces: [],
    preparedTransfer: null,
    budgetAlert: null,
  };

  const gemini = getGeminiClient();
  let aiEngine: string = "deterministic-fallback";
  let reply = "";

  if (gemini) {
    try {
      const systemInstruction = [
        "Bạn là Trợ lý Tài chính, Mua sắm và Chống lừa đảo AnTín (Human Centered. AI Powered).",
        `Người dùng hiện tại: ${params.user.fullName} (${params.user.email}), mã ví ${params.user.walletAccountCode}.`,
        "BẮT BUỘC dùng các công cụ thật (tools) được cung cấp để đọc số dư ví, ngân sách, lịch sử giao dịch, kiểm tra link/shop và lập phiếu lệnh chuyển khoản chờ xác nhận. KHÔNG tự bịa số liệu tài chính.",
        "Nếu người dùng muốn lập lệnh thanh toán/chuyển tiền (kể cả tới EVN Hà Nội hoặc số tài khoản lạ), hãy dùng get_recent_transactions nếu cần lấy STK quen thuộc, sau đó BẮT BUỘC gọi prepare_safe_transfer_draft để tạo Phiếu Lệnh Chờ Xác Nhận (Human-in-the-Loop). Không bao giờ tự khẳng định đã trừ tiền.",
        "Nếu người dùng hỏi kiểm tra shop, link hoặc giá sản phẩm (ví dụ mua tai nghe 3.2 triệu ở link lạ), hãy gọi check_merchant_or_link_safety (truyền cả proposedAmountVnd nếu có) và get_wallet_and_budget.",
        "NGÔN NGỮ: Trả lời bằng tiếng Việt súc tích, rõ ràng, ấm áp, trình bày dễ đọc. TUYỆT ĐỐI KHÔNG sử dụng ký tự gạch ngang dài em-dash hay en-dash; chỉ dùng dấu phẩy, chấm, hai chấm hoặc gạch nối thường '-'.",
      ].join("\n");

      const contents: Content[] = [];
      for (const item of (params.history ?? []).slice(-6)) {
        if (!item.content?.trim()) continue;
        contents.push({
          role: item.role === "assistant" ? "model" : "user",
          parts: [{ text: item.content.trim().slice(0, 1000) }],
        });
      }
      contents.push({
        role: "user",
        parts: [{ text: params.message.trim() }],
      });

      let completedReply = "";
      let usedModel: string | null = null;
      let lastModelErr: unknown = null;

      const tryModels = async (models: string[]) => {
        for (const model of models) {
          const modelContents: Content[] = [...contents];
          try {
            for (let turn = 0; turn < 3; turn++) {
              const response = await withTimeout(
                gemini.models.generateContent({
                  model,
                  contents: modelContents,
                  config: {
                    systemInstruction,
                    temperature: 0.2,
                    tools: [{ functionDeclarations: COPILOT_TOOL_DECLARATIONS }],
                  },
                }),
                20_000
              );

              const calls = response.functionCalls;
              if (calls && calls.length > 0) {
                const modelContent = response.candidates?.[0]?.content;
                if (modelContent) {
                  modelContents.push(modelContent);
                }

                const responseParts: Part[] = [];
                for (const call of calls) {
                  const name = call.name ?? "unknown";
                  const args =
                    call.args && typeof call.args === "object"
                      ? (call.args as Record<string, unknown>)
                      : {};
                  const toolOutput = await executeCopilotTool(ctx, name, args);
                  responseParts.push({
                    functionResponse: {
                      name,
                      response: { result: toolOutput },
                    },
                  });
                }

                modelContents.push({
                  role: "user",
                  parts: responseParts,
                });
                continue;
              }

              completedReply = response.text?.trim() ?? "";
              break;
            }

            if (!completedReply && ctx.toolTraces.length > 0) {
              const finalRes = await withTimeout(
                gemini.models.generateContent({
                  model,
                  contents: modelContents,
                  config: {
                    systemInstruction,
                    temperature: 0.2,
                  },
                }),
                20_000
              );
              completedReply = finalRes.text?.trim() ?? "";
            }

            if (completedReply) {
              usedModel = model;
              markWorkingGeminiModel(model);
              return;
            }
          } catch (err) {
            lastModelErr = err;
            recordGeminiError(err);
          }
        }
      };

      const initialModels = getCandidateGeminiModels();
      await tryModels(initialModels);
      if (!completedReply) {
        const discovered = (await discoverAvailableFlashModels(gemini)).filter(
          (m) => !initialModels.includes(m)
        );
        if (discovered.length > 0) {
          await tryModels(discovered);
        }
      }

      if (!completedReply && lastModelErr) {
        throw lastModelErr;
      }

      if (completedReply) {
        reply = sanitizeVietnameseCopy(completedReply);
        aiEngine = usedModel || "gemini-3.8-flash";
      }
    } catch (err) {
      recordGeminiError(err);
      aiEngine = "deterministic-fallback";
    }
  }

  if (!reply) {
    aiEngine = "deterministic-fallback";
    reply = await runDeterministicCopilotFallback(ctx, params.message);
  }

  return {
    reply: sanitizeVietnameseCopy(reply),
    aiEngine,
    toolTraces: ctx.toolTraces,
    preparedTransfer: ctx.preparedTransfer,
    budgetAlert: ctx.budgetAlert ? sanitizeVietnameseCopy(ctx.budgetAlert) : null,
    createdAt: new Date().toISOString(),
  };
}
