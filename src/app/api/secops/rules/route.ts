import { NextResponse } from "next/server";
import { z } from "zod";
import { sanitizeVietnameseCopy } from "@/lib/ai";
import { extractClientIp, requireSecOps } from "@/lib/auth";
import { generateId, mutateDbState } from "@/lib/db";
import { extractHostname } from "@/lib/security";
import type { ThreatRule } from "@/lib/types";

const CreateRuleSchema = z.object({
  ruleType: z.enum(["account", "domain", "keyword", "velocity", "ip"]),
  pattern: z.string().trim().min(2, "Mẫu chỉ dấu luật chặn không hợp lệ.").max(160),
  severity: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]).default("CRITICAL"),
  reason: z
    .string()
    .trim()
    .min(5, "Vui lòng nhập lý do ban hành luật chặn.")
    .max(300),
  sourceCaseId: z.string().trim().max(100).nullable().optional(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireSecOps(req);
  if (!auth.ok) {
    return auth.response;
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Dữ liệu luật chặn JSON không hợp lệ." },
      { status: 400 }
    );
  }

  const parsed = CreateRuleSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Dữ liệu luật chặn chưa hợp lệ.",
      },
      { status: 400 }
    );
  }

  const input = parsed.data;
  const clientIp = extractClientIp(req);

  let normalizedPattern = input.pattern.trim();
  if (input.ruleType === "domain") {
    normalizedPattern =
      extractHostname(normalizedPattern) ?? normalizedPattern.toLowerCase();
  } else if (input.ruleType === "account") {
    const digits = normalizedPattern.replace(/\D/g, "");
    if (digits.length >= 6) {
      normalizedPattern = digits;
    }
  } else if (input.ruleType === "keyword") {
    normalizedPattern = normalizedPattern.toLowerCase();
  }

  const cleanReason = sanitizeVietnameseCopy(input.reason);
  const now = new Date().toISOString();

  const rule = await mutateDbState((state) => {
    const existing = state.threatRules.find(
      (r) =>
        r.ruleType === input.ruleType &&
        r.pattern.toLowerCase() === normalizedPattern.toLowerCase()
    );

    let savedRule: ThreatRule;
    if (existing) {
      existing.status = "ACTIVE";
      existing.severity = input.severity;
      existing.reason = cleanReason;
      existing.approvedBy = auth.user.email;
      if (input.sourceCaseId) {
        existing.sourceCaseId = input.sourceCaseId;
      }
      savedRule = existing;
    } else {
      savedRule = {
        id: generateId("rule"),
        ruleType: input.ruleType,
        pattern: normalizedPattern,
        severity: input.severity,
        reason: cleanReason,
        status: "ACTIVE",
        sourceCaseId: input.sourceCaseId ?? null,
        approvedBy: auth.user.email,
        hitCount: 0,
        createdAt: now,
      };
      state.threatRules.unshift(savedRule);
    }

    if (input.sourceCaseId) {
      const linkedCase = state.secopsCases.find(
        (c) => c.id === input.sourceCaseId
      );
      if (linkedCase) {
        linkedCase.status = "MITIGATED";
        linkedCase.publishedRuleId = savedRule.id;
        linkedCase.resolvedAt = now;
      }
    }

    state.securityEvents.unshift({
      id: generateId("evt"),
      eventType: "THREAT_RULE_ACTIVATED",
      severity: "INFO",
      actorEmail: auth.user.email,
      sourceIp: clientIp,
      endpoint: "/api/secops/rules",
      detailVi: `Phát hành luật chặn ACTIVE (${savedRule.ruleType}: ${savedRule.pattern}, mức ${savedRule.severity}) bảo vệ toàn bộ người dùng AnTín.`,
      blocked: false,
      createdAt: now,
    });

    state.auditLogs.unshift({
      id: generateId("aud"),
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "THREAT_RULE_PUBLISHED",
      targetId: savedRule.id,
      detailVi: `Phê duyệt và phát hành luật chặn ${savedRule.severity} cho ${savedRule.ruleType} "${savedRule.pattern}"${input.sourceCaseId ? ` từ vụ việc ${input.sourceCaseId}` : ""}.`,
      createdAt: now,
    });

    return savedRule;
  });

  return NextResponse.json({ ok: true, rule }, { status: 201 });
}
