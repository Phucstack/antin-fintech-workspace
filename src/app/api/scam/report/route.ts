import { NextResponse } from "next/server";
import { z } from "zod";
import { sanitizeVietnameseCopy } from "@/lib/ai";
import { extractClientIp, requireAuth } from "@/lib/auth";
import { generateId, mutateDbState } from "@/lib/db";
import { extractEntitiesFromInput, extractHostname } from "@/lib/security";
import type {
  RiskSeverity,
  SecOpsCase,
  SecOpsCaseCategory,
  ThreatRuleType,
} from "@/lib/types";

const ReportScamSchema = z.object({
  scanId: z.string().max(100).optional(),
  title: z.string().trim().max(200).optional(),
  indicatorType: z
    .enum(["account", "domain", "keyword", "velocity", "ip"])
    .optional(),
  indicatorValue: z.string().trim().max(200).optional(),
  summaryVi: z.string().trim().max(1500).optional(),
  text: z.string().max(4000).optional(),
  url: z.string().max(1000).optional(),
  accountNumber: z.string().max(64).optional(),
  riskScore: z.number().min(0).max(100).optional(),
  category: z
    .enum([
      "SCAM_REPORT",
      "REPLAY_ATTACK",
      "BRUTE_FORCE",
      "VELOCITY_ANOMALY",
      "PHISHING_WAVE",
    ])
    .optional(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireAuth(req);
  if (!auth.ok) {
    return auth.response;
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Dữ liệu báo cáo JSON không hợp lệ." },
      { status: 400 }
    );
  }

  const parsed = ReportScamSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error:
          parsed.error.issues[0]?.message ?? "Thông tin báo cáo chưa hợp lệ.",
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const clientIp = extractClientIp(req);

  const outcome = await mutateDbState((state) => {
    const linkedScan = input.scanId
      ? state.scamScans.find((s) => s.id === input.scanId)
      : undefined;

    const extracted = extractEntitiesFromInput({
      text: input.text ?? input.summaryVi ?? linkedScan?.inputSummary,
      url: input.url,
      accountNumber: input.accountNumber,
    });

    const accounts = Array.from(
      new Set([
        ...(linkedScan?.extractedEntities.accounts ?? []),
        ...extracted.accounts,
      ])
    );
    const urls = Array.from(
      new Set([
        ...(linkedScan?.extractedEntities.urls ?? []),
        ...extracted.urls,
      ])
    );

    let indicatorType: ThreatRuleType = input.indicatorType ?? "keyword";
    let indicatorValue = input.indicatorValue?.trim() ?? "";

    if (!indicatorValue) {
      if (accounts[0]) {
        indicatorType = "account";
        indicatorValue = accounts[0];
      } else if (urls[0]) {
        indicatorType = "domain";
        indicatorValue = extractHostname(urls[0]) ?? urls[0];
      } else if (input.text?.trim()) {
        indicatorType = "keyword";
        indicatorValue = input.text.trim().slice(0, 64);
      } else if (linkedScan?.inputSummary) {
        indicatorType = "keyword";
        indicatorValue = linkedScan.inputSummary.slice(0, 64);
      }
    } else if (indicatorType === "domain") {
      indicatorValue = extractHostname(indicatorValue) ?? indicatorValue.toLowerCase();
    } else if (indicatorType === "account") {
      const digits = indicatorValue.replace(/\D/g, "");
      if (digits.length >= 6) {
        indicatorValue = digits;
      }
    }

    if (!indicatorValue) {
      return {
        ok: false as const,
        error:
          "Không tìm thấy chỉ dấu lừa đảo (STK, đường link hoặc nội dung) để tạo hồ sơ báo cáo.",
      };
    }

    const effectiveRisk = input.riskScore ?? linkedScan?.riskScore ?? 88;
    const severity: RiskSeverity =
      effectiveRisk >= 85 ? "CRITICAL" : effectiveRisk >= 60 ? "HIGH" : "MEDIUM";
    const category: SecOpsCaseCategory =
      input.category ??
      (indicatorType === "domain" ? "PHISHING_WAVE" : "SCAM_REPORT");

    const now = new Date().toISOString();

    const existing = state.secopsCases.find(
      (c) =>
        (c.status === "OPEN" || c.status === "INVESTIGATING") &&
        c.indicatorValue.toLowerCase() === indicatorValue.toLowerCase()
    );

    let targetCase: SecOpsCase;

    if (existing) {
      existing.reportCount += 1;
      if (!existing.linkedAccounts.includes(auth.user.email)) {
        existing.linkedAccounts.push(auth.user.email);
      }
      if (effectiveRisk >= 85) {
        existing.severity = "CRITICAL";
      }
      targetCase = existing;
    } else {
      const title = sanitizeVietnameseCopy(
        input.title?.trim() ||
          (indicatorType === "account"
            ? `Khách hàng báo cáo STK nghi lừa đảo ${indicatorValue}`
            : indicatorType === "domain"
              ? `Khách hàng báo cáo tên miền giả mạo ${indicatorValue}`
              : `Khách hàng báo cáo dấu hiệu lừa đảo mới (${linkedScan?.scamCategory ?? "Cảnh báo cộng đồng"})`)
      );

      const summaryVi = sanitizeVietnameseCopy(
        input.summaryVi?.trim() ||
          linkedScan?.summaryVi ||
          input.text?.trim() ||
          `Khách hàng ${auth.user.fullName} đã gửi báo cáo khẩn cấp về chỉ dấu ${indicatorType} "${indicatorValue}" cho đội Fintech SecOps điều tra.`
      );

      const linkedAccounts = Array.from(
        new Set([...accounts, auth.user.email])
      );

      targetCase = {
        id: generateId("case"),
        title,
        category,
        severity,
        status: "OPEN",
        summaryVi,
        indicatorType,
        indicatorValue,
        sourceIp: clientIp,
        deviceFingerprint: "fp_consumer_report_v1",
        linkedAccounts,
        reportCount: 1,
        aiTriage: null,
        publishedRuleId: null,
        createdAt: now,
        resolvedAt: null,
      };
      state.secopsCases.unshift(targetCase);
    }

    if (linkedScan) {
      linkedScan.escalatedCaseId = targetCase.id;
    }

    state.securityEvents.unshift({
      id: generateId("evt"),
      eventType: "CONSUMER_SCAM_REPORTED",
      severity: severity === "CRITICAL" ? "CRITICAL" : "HIGH",
      actorEmail: auth.user.email,
      sourceIp: clientIp,
      endpoint: "/api/scam/report",
      detailVi: `Khách hàng ${auth.user.email} báo cáo chỉ dấu ${targetCase.indicatorType} "${targetCase.indicatorValue}" tạo/cập nhật vụ việc ${targetCase.id}.`,
      blocked: false,
      createdAt: now,
    });

    state.auditLogs.unshift({
      id: generateId("aud"),
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "SCAM_REPORT_CREATED",
      targetId: targetCase.id,
      detailVi: `Gửi báo cáo lừa đảo về ${targetCase.indicatorType} "${targetCase.indicatorValue}" sang hàng đợi Fintech SecOps.`,
      createdAt: now,
    });

    return { ok: true as const, secopsCase: targetCase };
  });

  if (!outcome.ok) {
    return NextResponse.json(
      { ok: false, error: outcome.error },
      { status: 400 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      caseId: outcome.secopsCase.id,
      case: outcome.secopsCase,
    },
    { status: 201 }
  );
}
