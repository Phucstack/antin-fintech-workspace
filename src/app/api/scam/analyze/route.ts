import { NextResponse } from "next/server";
import { z } from "zod";
import { analyzeScamWithAI } from "@/lib/ai";
import {
  checkSlidingWindowRateLimit,
  extractClientIp,
  requireAuth,
} from "@/lib/auth";
import {
  generateId,
  mutateDbState,
  readDbState,
  recordSecurityEvent,
} from "@/lib/db";
import type { SecOpsCase, ThreatRuleType } from "@/lib/types";

const AnalyzeRequestSchema = z.object({
  text: z.string().max(4000).optional(),
  url: z.string().max(1000).optional(),
  accountNumber: z.string().max(64).optional(),
  account: z.string().max(64).optional(),
  bankName: z.string().max(80).optional(),
  imageBase64: z.string().optional(),
  image: z.string().optional(),
  imageMimeType: z.string().max(64).optional(),
  sampleImagePath: z.string().max(200).optional(),
  autoEscalate: z.boolean().optional(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const clientIp = extractClientIp(req);
  const rl = checkSlidingWindowRateLimit({
    bucketKey: `scam_analyze:${clientIp}`,
    limit: 30,
    windowMs: 60_000,
  });

  if (!rl.allowed) {
    await recordSecurityEvent({
      eventType: "RATE_LIMIT_EXCEEDED",
      severity: "HIGH",
      actorEmail: null,
      sourceIp: clientIp,
      endpoint: "/api/scam/analyze",
      detailVi: `IP ${clientIp} gửi quá nhiều yêu cầu phân tích chống lừa đảo liên tiếp. Tạm giới hạn trong ${rl.retryAfterSeconds} giây.`,
      blocked: true,
    });
    return NextResponse.json(
      {
        ok: false,
        error: `Bạn gửi yêu cầu kiểm tra quá nhanh. Vui lòng chờ ${rl.retryAfterSeconds} giây.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  const auth = await requireAuth(req);
  if (!auth.ok) {
    return auth.response;
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Dữ liệu JSON không hợp lệ." },
      { status: 400 }
    );
  }

  const parsed = AnalyzeRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Dữ liệu đầu vào không hợp lệ.",
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const accountNumber = data.accountNumber ?? data.account;
  const imageBase64 = data.imageBase64 ?? data.image;

  const snapshot = await readDbState();
  const outcome = await analyzeScamWithAI({
    text: data.text,
    url: data.url,
    accountNumber,
    bankName: data.bankName,
    imageBase64,
    imageMimeType: data.imageMimeType,
    sampleImagePath: data.sampleImagePath,
    rules: snapshot.threatRules,
    sourceIp: clientIp,
  });

  if (!outcome.ok) {
    if (outcome.pathTraversalAttempt) {
      await recordSecurityEvent({
        eventType: "PATH_TRAVERSAL_ATTEMPT",
        severity: "HIGH",
        actorEmail: auth.user.email,
        sourceIp: clientIp,
        endpoint: "/api/scam/analyze",
        detailVi: `Từ chối sampleImagePath ngoài danh sách cho phép: ${String(data.sampleImagePath ?? "").slice(0, 80)}.`,
        blocked: true,
      });
    }
    return NextResponse.json(
      { ok: false, error: outcome.error },
      { status: outcome.statusCode }
    );
  }

  const analysis = outcome.analysis;
  const matchedSet = new Set(outcome.matchedRuleIds);

  const savedAnalysis = await mutateDbState((state) => {
    for (const rule of state.threatRules) {
      if (matchedSet.has(rule.id)) {
        rule.hitCount += 1;
      }
    }

    // Optional auto-escalation for novel high-risk scams (riskScore >= 85, no active rule yet)
    if (
      data.autoEscalate &&
      analysis.riskScore >= 85 &&
      analysis.matchedRules.length === 0
    ) {
      let indicatorType: ThreatRuleType = "keyword";
      let indicatorValue = analysis.inputSummary.slice(0, 60);

      if (analysis.extractedEntities.accounts[0]) {
        indicatorType = "account";
        indicatorValue = analysis.extractedEntities.accounts[0];
      } else if (analysis.extractedEntities.urls[0]) {
        indicatorType = "domain";
        indicatorValue = analysis.extractedEntities.urls[0]
          .replace(/^https?:\/\//i, "")
          .split("/")[0]
          .toLowerCase();
      }

      const existingCase = state.secopsCases.find(
        (c) =>
          (c.status === "OPEN" || c.status === "INVESTIGATING") &&
          c.indicatorValue.toLowerCase() === indicatorValue.toLowerCase()
      );

      if (existingCase) {
        existingCase.reportCount += 1;
        analysis.escalatedCaseId = existingCase.id;
      } else {
        const newCase: SecOpsCase = {
          id: generateId("case"),
          title: `Cảnh báo AI rủi ro cao: ${analysis.scamCategory}`,
          category: "SCAM_REPORT",
          severity: analysis.riskScore >= 90 ? "CRITICAL" : "HIGH",
          status: "OPEN",
          summaryVi: analysis.summaryVi,
          indicatorType,
          indicatorValue,
          sourceIp: clientIp,
          deviceFingerprint: "fp_web_consumer_shield",
          linkedAccounts: [
            ...(analysis.extractedEntities.accounts ?? []),
            auth.user.email,
          ],
          reportCount: 1,
          aiTriage: null,
          publishedRuleId: null,
          createdAt: new Date().toISOString(),
          resolvedAt: null,
        };
        state.secopsCases.unshift(newCase);
        analysis.escalatedCaseId = newCase.id;
      }
    }

    state.scamScans.unshift({
      ...analysis,
      userId: auth.user.id,
    });
    if (state.scamScans.length > 60) {
      state.scamScans.length = 60;
    }

    if (analysis.verdict === "BLOCKED" || analysis.verdict === "DANGEROUS") {
      state.securityEvents.unshift({
        id: generateId("evt"),
        eventType:
          analysis.verdict === "BLOCKED"
            ? "SCAM_SHIELD_BLOCKED"
            : "SCAM_THREAT_DETECTED",
        severity: analysis.verdict === "BLOCKED" ? "CRITICAL" : "HIGH",
        actorEmail: auth.user.email,
        sourceIp: clientIp,
        endpoint: "/api/scam/analyze",
        detailVi: `Lá chắn chống lừa đảo ghi nhận kết quả ${analysis.verdict} (${analysis.riskScore}/100): ${analysis.inputSummary.slice(0, 120)}.`,
        blocked: analysis.verdict === "BLOCKED",
        createdAt: new Date().toISOString(),
      });
    }

    return analysis;
  });

  return NextResponse.json(savedAnalysis, { status: 200 });
}
