import fs from "fs/promises";
import os from "os";
import path from "path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { GET as healthGET } from "@/app/api/health/route";
import { GET as authMeGET } from "@/app/api/auth/me/route";
import { POST as loginPOST } from "@/app/api/auth/login/route";
import { POST as registerPOST } from "@/app/api/auth/register/route";
import { POST as logoutPOST } from "@/app/api/auth/logout/route";
import { GET as consumerOverviewGET } from "@/app/api/consumer/overview/route";
import { POST as transferPOST } from "@/app/api/consumer/transfer/route";
import { POST as scamAnalyzePOST } from "@/app/api/scam/analyze/route";
import { POST as scamReportPOST } from "@/app/api/scam/report/route";
import { POST as assistantChatPOST } from "@/app/api/assistant/chat/route";
import { GET as secopsDashboardGET } from "@/app/api/secops/dashboard/route";
import { POST as investigateCasePOST } from "@/app/api/secops/cases/[id]/investigate/route";
import { POST as createRulePOST } from "@/app/api/secops/rules/route";
import { PATCH as patchRulePATCH } from "@/app/api/secops/rules/[id]/route";
import { POST as simulateAttackPOST } from "@/app/api/secops/simulate-attack/route";
import { POST as webhookPOST } from "@/app/api/secops/webhook/route";
import { POST as demoResetPOST } from "@/app/api/demo/reset/route";

import { isGeminiConfigured, resolveGeminiHttpOptions } from "@/lib/ai";
import {
  buildClearSessionCookieHeader,
  buildSessionCookieHeader,
  hashPassword,
  resetRateLimiter,
  verifyPassword,
} from "@/lib/auth";
import { readDbState, resetDemoData } from "@/lib/db";
import { signWebhookPayload, verifyLedgerInvariant } from "@/lib/fintech";
import type {
  AssistantChatResponse,
  ConsumerOverviewResponse,
  HealthResponse,
  ScamAnalysisResult,
  SecOpsDashboardResponse,
  TransferResponse,
} from "@/lib/types";

const TEST_DB_FILE = path.join(
  os.tmpdir(),
  `antin-vitest-db-${process.pid}-${Date.now()}.json`
);

function makeJsonReq(
  urlPath: string,
  method: string,
  body?: unknown,
  headers?: Record<string, string>
): Request {
  const hdrs = new Headers(headers);
  if (body !== undefined && !hdrs.has("Content-Type")) {
    hdrs.set("Content-Type", "application/json");
  }
  return new Request(`http://localhost:3000${urlPath}`, {
    method,
    headers: hdrs,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
}

function extractCookiePair(res: Response): string {
  const setCookie = res.headers.get("set-cookie");
  expect(setCookie).toBeTruthy();
  expect(setCookie).toContain("HttpOnly");
  expect(setCookie).toContain("SameSite=Lax");
  return setCookie!.split(";")[0];
}

async function loginAs(
  email: string,
  password: string,
  ip = "10.10.1.10"
): Promise<string> {
  const res = await loginPOST(
    makeJsonReq(
      "/api/auth/login",
      "POST",
      { email, password },
      { "x-forwarded-for": ip }
    )
  );
  expect(res.status).toBe(200);
  return extractCookiePair(res);
}

describe("AnTin Core Backend, Fintech Invariants, RBAC, Closed-Loop & AI", () => {
  const originalDbUrl = process.env.DATABASE_URL;
  const originalLocalPath = process.env.ANTIN_LOCAL_DB_PATH;

  beforeAll(async () => {
    delete process.env.DATABASE_URL;
    process.env.ANTIN_LOCAL_DB_PATH = TEST_DB_FILE;
    await resetDemoData();
    resetRateLimiter();
  });

  beforeEach(async () => {
    await resetDemoData();
    resetRateLimiter();
  });

  afterAll(async () => {
    await fs.unlink(TEST_DB_FILE).catch(() => undefined);
    if (originalDbUrl !== undefined) {
      process.env.DATABASE_URL = originalDbUrl;
    }
    if (originalLocalPath !== undefined) {
      process.env.ANTIN_LOCAL_DB_PATH = originalLocalPath;
    } else {
      delete process.env.ANTIN_LOCAL_DB_PATH;
    }
  });

  it("seeds balanced double-entry ledger, salted scrypt hashes, and zero em/en-dashes", async () => {
    const healthRes = await healthGET();
    expect(healthRes.status).toBe(200);
    const health = (await healthRes.json()) as HealthResponse;
    expect(health.status).toBe("ok");
    expect(health.dbProvider).toBe("local-atomic-json");

    const state = await readDbState();
    const invariant = verifyLedgerInvariant(state);
    expect(invariant.balanced).toBe(true);
    expect(invariant.totalDebitsVnd).toBe(invariant.totalCreditsVnd);
    expect(invariant.unbalancedEntryIds).toEqual([]);

    const minhAnhWallet = state.financialAccounts.find(
      (a) => a.code === "USER_WALLET_MINHANH"
    );
    expect(minhAnhWallet?.balanceVnd).toBe(24_500_000);
    expect(state.transactions).toHaveLength(6);
    expect(state.threatRules.filter((r) => r.status === "ACTIVE")).toHaveLength(4);
    expect(state.secopsCases).toHaveLength(3);
    expect(state.securityEvents.length).toBeGreaterThanOrEqual(5);
    expect(state.auditLogs.length).toBeGreaterThanOrEqual(3);

    // Ensure no plaintext demo passwords exist in DB file
    const rawJson = await fs.readFile(TEST_DB_FILE, "utf8");
    expect(rawJson).not.toContain("AnTinDemo#2026");
    expect(rawJson).not.toContain("SecOpsDemo#2026");
    expect(rawJson).not.toContain("\u2014");
    expect(rawJson).not.toContain("\u2013");

    // Verify scrypt hashing & timing-safe comparison directly
    const hash = hashPassword("StrongPass#2026");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(verifyPassword("StrongPass#2026", hash)).toBe(true);
    expect(verifyPassword("WrongPass#2026", hash)).toBe(false);
  });

  it("enforces Idempotency-Key replay protection, payload-hash mismatch 400, and double-entry balance", async () => {
    const cookie = await loginAs("minhanh@antin.vn", "AnTinDemo#2026");

    // 1. Missing Idempotency-Key -> 400
    const missingKeyRes = await transferPOST(
      makeJsonReq(
        "/api/consumer/transfer",
        "POST",
        {
          recipientName: "EVN Hà Nội",
          recipientAccount: "0011004099881",
          recipientBank: "Vietcombank",
          amountVnd: 500_000,
          category: "hoa_don",
          note: "Thanh toán tiền điện bổ sung",
        },
        { Cookie: cookie }
      )
    );
    expect(missingKeyRes.status).toBe(400);

    // 2. First valid transfer -> 200 COMPLETED, balance drops 24,500,000 -> 24,000,000
    const idemKey = "idem-evn-unique-2026-0001";
    const payload = {
      recipientName: "EVN Hà Nội",
      recipientAccount: "0011004099881",
      recipientBank: "Vietcombank",
      amountVnd: 500_000,
      category: "hoa_don",
      note: "Thanh toán tiền điện tháng 04",
    };

    const firstRes = await transferPOST(
      makeJsonReq("/api/consumer/transfer", "POST", payload, {
        Cookie: cookie,
        "Idempotency-Key": idemKey,
      })
    );
    expect(firstRes.status).toBe(200);
    const firstBody = (await firstRes.json()) as TransferResponse;
    expect(firstBody.ok).toBe(true);
    expect(firstBody.idempotentReplay).toBe(false);
    expect(firstBody.newBalanceVnd).toBe(24_000_000);
    expect(firstBody.transaction?.status).toBe("COMPLETED");

    // 3. Exact Replay with SAME key & SAME payload -> idempotentReplay: true, NO second debit!
    const replayRes = await transferPOST(
      makeJsonReq("/api/consumer/transfer", "POST", payload, {
        Cookie: cookie,
        "Idempotency-Key": idemKey,
      })
    );
    expect(replayRes.status).toBe(200);
    expect(replayRes.headers.get("X-Idempotent-Replay")).toBe("true");
    const replayBody = (await replayRes.json()) as TransferResponse;
    expect(replayBody.ok).toBe(true);
    expect(replayBody.idempotentReplay).toBe(true);
    expect(replayBody.transaction?.id).toBe(firstBody.transaction?.id);
    expect(replayBody.newBalanceVnd).toBe(24_000_000);

    // Verify wallet balance did NOT drop twice & ledger invariant holds
    const overviewRes = await consumerOverviewGET(
      makeJsonReq("/api/consumer/overview", "GET", undefined, { Cookie: cookie })
    );
    const overview = (await overviewRes.json()) as ConsumerOverviewResponse;
    expect(overview.wallet.balanceVnd).toBe(24_000_000);
    expect(overview.wallet.ledgerBalanced).toBe(true);
    expect(overview.wallet.totalDebitsVnd).toBe(overview.wallet.totalCreditsVnd);

    // 4. Same Idempotency-Key with DIFFERENT payload -> 400 Bad Request
    const mismatchRes = await transferPOST(
      makeJsonReq(
        "/api/consumer/transfer",
        "POST",
        { ...payload, amountVnd: 950_000 },
        {
          Cookie: cookie,
          "Idempotency-Key": idemKey,
        }
      )
    );
    expect(mismatchRes.status).toBe(400);
    const mismatchBody = (await mismatchRes.json()) as {
      ok: boolean;
      error: string;
    };
    expect(mismatchBody.ok).toBe(false);
    expect(mismatchBody.error).toContain("Idempotency-Key đã được dùng cho payload khác");
  });

  it("enforces fail-closed auth (401), RBAC (403 + SecurityEvent), safe registration, and rate limiting (429)", async () => {
    // Unauthenticated access -> 401
    const unauthOverview = await consumerOverviewGET(
      makeJsonReq("/api/consumer/overview", "GET")
    );
    expect(unauthOverview.status).toBe(401);

    const unauthSecops = await secopsDashboardGET(
      makeJsonReq("/api/secops/dashboard", "GET")
    );
    expect(unauthSecops.status).toBe(401);

    const meAnonRes = await authMeGET(makeJsonReq("/api/auth/me", "GET"));
    expect((await meAnonRes.json()).authenticated).toBe(false);

    // Consumer attempting SecOps endpoint -> 403 + logs RBAC_FORBIDDEN_ACCESS event
    const consumerCookie = await loginAs("minhanh@antin.vn", "AnTinDemo#2026");
    const forbiddenRes = await secopsDashboardGET(
      makeJsonReq("/api/secops/dashboard", "GET", undefined, {
        Cookie: consumerCookie,
      })
    );
    expect(forbiddenRes.status).toBe(403);

    const stateAfter403 = await readDbState();
    const rbacEvent = stateAfter403.securityEvents.find(
      (e) => e.eventType === "RBAC_FORBIDDEN_ACCESS"
    );
    expect(rbacEvent).toBeTruthy();
    expect(rbacEvent?.actorEmail).toBe("minhanh@antin.vn");
    expect(rbacEvent?.blocked).toBe(true);

    // Public signup always assigns least-privilege consumer role with balanced opening wallet
    const regRes = await registerPOST(
      makeJsonReq("/api/auth/register", "POST", {
        email: "khachhang.moi@antin.vn",
        password: "NewUserPass#2026",
        fullName: "Lê Hoàng Nam",
        role: "secops_analyst", // Attempted privilege escalation must be ignored
      })
    );
    expect(regRes.status).toBe(201);
    const regData = await regRes.json();
    expect(regData.user.role).toBe("consumer");
    expect(verifyLedgerInvariant(await readDbState()).balanced).toBe(true);

    // Logout clears cookie & verifies Secure flag logic for local HTTP vs HTTPS
    const logoutRes = await logoutPOST(makeJsonReq("/api/auth/logout", "POST"));
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers.get("set-cookie")).toContain("Max-Age=0");
    expect(logoutRes.headers.get("set-cookie")).not.toContain("; Secure");

    const httpsReq = new Request("https://antin.vercel.app/api/auth/login", {
      method: "POST",
      headers: { "x-forwarded-proto": "https" },
    });
    expect(buildSessionCookieHeader("tok", httpsReq)).toContain("; Secure");
    expect(buildClearSessionCookieHeader(httpsReq)).toContain("; Secure");

    const localHttpReq = new Request("http://localhost:3100/api/auth/login", {
      method: "POST",
    });
    expect(buildSessionCookieHeader("tok", localHttpReq)).not.toContain(
      "; Secure"
    );

    // Rate limiting on /api/auth/login from dedicated attacker IP
    const attackerIp = "203.0.113.77";
    let hit429 = false;
    for (let i = 0; i < 25; i++) {
      const res = await loginPOST(
        makeJsonReq(
          "/api/auth/login",
          "POST",
          { email: "minhanh@antin.vn", password: "wrong-password" },
          { "x-forwarded-for": attackerIp }
        )
      );
      if (res.status === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
    const stateAfterRl = await readDbState();
    expect(
      stateAfterRl.securityEvents.some(
        (e) => e.eventType === "RATE_LIMIT_EXCEEDED" && e.sourceIp === attackerIp
      )
    ).toBe(true);
  });

  it("verifies HMAC-SHA256 webhook signature and blocks expired or tampered requests with 401 + CRITICAL event", async () => {
    const rawPayload = JSON.stringify({
      event: "settlement.confirmed",
      orderId: "ORD_2026_091",
      amountVnd: 1_250_000,
    });
    const nowTs = Math.floor(Date.now() / 1000);
    const validSig = signWebhookPayload(rawPayload, nowTs);

    // 1. Valid fresh webhook -> 200
    const okRes = await webhookPOST(
      new Request("http://localhost:3000/api/secops/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Signature": validSig,
          "X-Timestamp": String(nowTs),
        },
        body: rawPayload,
      })
    );
    expect(okRes.status).toBe(200);
    expect((await okRes.json()).verified).toBe(true);

    // 2. Expired timestamp (>300s old) -> 401 + CRITICAL SecurityEvent
    const expiredTs = nowTs - 600;
    const expiredSig = signWebhookPayload(rawPayload, expiredTs);
    const replayRes = await webhookPOST(
      new Request("http://localhost:3000/api/secops/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Signature": expiredSig,
          "X-Timestamp": String(expiredTs),
          "x-forwarded-for": "198.51.100.22",
        },
        body: rawPayload,
      })
    );
    expect(replayRes.status).toBe(401);
    expect((await replayRes.json()).reason).toBe("TIMESTAMP_EXPIRED");

    // 3. Tampered payload -> 401 + CRITICAL SecurityEvent
    const tamperedPayload = JSON.stringify({
      event: "settlement.confirmed",
      orderId: "ORD_2026_091",
      amountVnd: 99_999_000,
    });
    const tamperedRes = await webhookPOST(
      new Request("http://localhost:3000/api/secops/webhook", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Signature": validSig,
          "X-Timestamp": String(nowTs),
          "x-forwarded-for": "198.51.100.23",
        },
        body: tamperedPayload,
      })
    );
    expect(tamperedRes.status).toBe(401);
    expect((await tamperedRes.json()).reason).toBe("SIGNATURE_MISMATCH");

    const state = await readDbState();
    expect(
      state.securityEvents.some(
        (e) =>
          e.eventType === "WEBHOOK_REPLAY_BLOCKED" && e.severity === "CRITICAL"
      )
    ).toBe(true);
    expect(
      state.securityEvents.some(
        (e) =>
          e.eventType === "WEBHOOK_SIGNATURE_REJECTED" &&
          e.severity === "CRITICAL"
      )
    ).toBe(true);
  });

  it("blocks path traversal on sampleImagePath while safely analyzing allowlisted sample images", async () => {
    const consumerCookie = await loginAs("minhanh@antin.vn", "AnTinDemo#2026");

    const traversalRes = await scamAnalyzePOST(
      makeJsonReq(
        "/api/scam/analyze",
        "POST",
        { sampleImagePath: "../../.env.local" },
        { Cookie: consumerCookie }
      )
    );
    expect(traversalRes.status).toBe(400);

    const state = await readDbState();
    expect(
      state.securityEvents.some((e) => e.eventType === "PATH_TRAVERSAL_ATTEMPT")
    ).toBe(true);

    const validSampleRes = await scamAnalyzePOST(
      makeJsonReq(
        "/api/scam/analyze",
        "POST",
        { sampleImagePath: "/samples/sample-fake-bill.jpg" },
        { Cookie: consumerCookie }
      )
    );
    expect(validSampleRes.status).toBe(200);
    const sampleAnalysis = (await validSampleRes.json()) as ScamAnalysisResult;
    expect(sampleAnalysis.riskScore).toBeGreaterThanOrEqual(85);
    expect(sampleAnalysis.summaryVi).not.toContain("\u2014");
    expect(sampleAnalysis.summaryVi).not.toContain("\u2013");
  });

  it("proves full Closed-Loop Rule Propagation: consumer report -> SecOps AI triage -> approve rule -> instant BLOCKED in consumer shield & transfer", async () => {
    const consumerCookie = await loginAs("minhanh@antin.vn", "AnTinDemo#2026");
    const secopsCookie = await loginAs("quocbao@antin.vn", "SecOpsDemo#2026");
    const novelAccount = "6677889900";

    // Step 1: Consumer analyzes novel Closed-Loop judge preset (not yet in active rules)
    const preScanRes = await scamAnalyzePOST(
      makeJsonReq(
        "/api/scam/analyze",
        "POST",
        {
          accountNumber: novelAccount,
          bankName: "VPBank",
          url: "http://hoantien-vandon-nhanh.xyz",
          text: "Bộ phận hoàn tiền khẩn cấp thông báo đơn hàng của quý khách gặp lỗi xác thực. Vui lòng chuyển tạm ứng 1.850.000đ vào STK 6677889900 tại VPBank và truy cập http://hoantien-vandon-nhanh.xyz trong 5 phút để mở khóa tài khoản và nhận lại tiền.",
        },
        { Cookie: consumerCookie }
      )
    );
    expect(preScanRes.status).toBe(200);
    const preScan = (await preScanRes.json()) as ScamAnalysisResult;
    expect(preScan.matchedRules).toHaveLength(0);
    expect(preScan.riskScore).toBeGreaterThanOrEqual(85);
    expect(preScan.verdict).toBe("DANGEROUS");
    expect(preScan.extractedEntities.accounts).toContain(novelAccount);

    // Step 2: Consumer reports novel scam to SecOps
    const reportRes = await scamReportPOST(
      makeJsonReq(
        "/api/scam/report",
        "POST",
        {
          scanId: preScan.id,
          indicatorType: "account",
          indicatorValue: novelAccount,
          summaryVi: preScan.summaryVi,
          riskScore: Math.max(88, preScan.riskScore),
        },
        { Cookie: consumerCookie }
      )
    );
    expect(reportRes.status).toBe(201);
    const reportData = await reportRes.json();
    const createdCaseId: string = reportData.caseId;
    expect(createdCaseId).toBeTruthy();

    // Step 3: SecOps opens dashboard and sees the new OPEN case & connected threat graph
    const dashRes = await secopsDashboardGET(
      makeJsonReq("/api/secops/dashboard", "GET", undefined, {
        Cookie: secopsCookie,
      })
    );
    expect(dashRes.status).toBe(200);
    const dash = (await dashRes.json()) as SecOpsDashboardResponse;
    expect(dash.metrics.ledgerInvariantOk).toBe(true);
    expect(dash.cases.some((c) => c.id === createdCaseId && c.status === "OPEN")).toBe(
      true
    );
    expect(dash.threatGraph.nodes.length).toBeGreaterThan(0);
    expect(dash.threatGraph.edges.length).toBeGreaterThan(0);

    // Step 4: SecOps runs AI Investigation on the case
    const invRes = await investigateCasePOST(
      makeJsonReq(
        `/api/secops/cases/${createdCaseId}/investigate`,
        "POST",
        {},
        { Cookie: secopsCookie }
      ),
      { params: Promise.resolve({ id: createdCaseId }) }
    );
    expect(invRes.status).toBe(200);
    const invData = await invRes.json();
    expect(invData.aiTriage.proposedRule.pattern).toBe(novelAccount);
    expect(invData.aiTriage.proposedRule.ruleType).toBe("account");
    expect(invData.case.status).toBe("INVESTIGATING");

    // Step 5: SecOps approves & publishes the rule globally
    const publishRes = await createRulePOST(
      makeJsonReq(
        "/api/secops/rules",
        "POST",
        {
          ...invData.aiTriage.proposedRule,
          sourceCaseId: createdCaseId,
        },
        { Cookie: secopsCookie }
      )
    );
    expect(publishRes.status).toBe(201);
    const publishData = await publishRes.json();
    expect(publishData.rule.status).toBe("ACTIVE");
    expect(publishData.rule.pattern).toBe(novelAccount);

    // Verify source case became MITIGATED
    const postDashRes = await secopsDashboardGET(
      makeJsonReq("/api/secops/dashboard", "GET", undefined, {
        Cookie: secopsCookie,
      })
    );
    const postDash = (await postDashRes.json()) as SecOpsDashboardResponse;
    const mitigatedCase = postDash.cases.find((c) => c.id === createdCaseId);
    expect(mitigatedCase?.status).toBe("MITIGATED");
    expect(mitigatedCase?.publishedRuleId).toBe(publishData.rule.id);

    // Step 6: Consumer immediately re-scans 6677889900 -> INSTANT BLOCKED (>= 95)
    const postScanRes = await scamAnalyzePOST(
      makeJsonReq(
        "/api/scam/analyze",
        "POST",
        {
          accountNumber: novelAccount,
          bankName: "MB Bank",
          text: "Kiểm tra lại tài khoản 6677889900",
        },
        { Cookie: consumerCookie }
      )
    );
    expect(postScanRes.status).toBe(200);
    const postScan = (await postScanRes.json()) as ScamAnalysisResult;
    expect(postScan.verdict).toBe("BLOCKED");
    expect(postScan.riskScore).toBeGreaterThanOrEqual(95);
    expect(
      postScan.matchedRules.some((r) => r.pattern === novelAccount)
    ).toBe(true);

    // Step 7: Consumer attempts transfer to 6677889900 -> INSTANT BLOCKED, wallet untouched!
    const blockedTxRes = await transferPOST(
      makeJsonReq(
        "/api/consumer/transfer",
        "POST",
        {
          recipientName: "Người nhận lạ",
          recipientAccount: novelAccount,
          recipientBank: "MB Bank",
          amountVnd: 1_500_000,
          category: "mua_sam",
          note: "Chuyển khoản nhận hàng",
        },
        {
          Cookie: consumerCookie,
          "Idempotency-Key": "idem-blocked-loop-001",
        }
      )
    );
    expect(blockedTxRes.status).toBe(200);
    const blockedTx = (await blockedTxRes.json()) as TransferResponse;
    expect(blockedTx.ok).toBe(false);
    expect(blockedTx.blocked).toBe(true);
    expect(blockedTx.riskAssessment.verdict).toBe("BLOCKED");

    const overviewAfterBlock = (await (
      await consumerOverviewGET(
        makeJsonReq("/api/consumer/overview", "GET", undefined, {
          Cookie: consumerCookie,
        })
      )
    ).json()) as ConsumerOverviewResponse;
    expect(overviewAfterBlock.wallet.balanceVnd).toBe(24_500_000);
    expect(overviewAfterBlock.wallet.ledgerBalanced).toBe(true);

    // Step 8: SecOps rule toggle + attack simulation + demo reset
    const toggleRes = await patchRulePATCH(
      makeJsonReq(
        `/api/secops/rules/${publishData.rule.id}`,
        "PATCH",
        { status: "DISABLED" },
        { Cookie: secopsCookie }
      ),
      { params: Promise.resolve({ id: publishData.rule.id }) }
    );
    expect(toggleRes.status).toBe(200);
    expect((await toggleRes.json()).rule.status).toBe("DISABLED");

    const simRes = await simulateAttackPOST(
      makeJsonReq(
        "/api/secops/simulate-attack",
        "POST",
        { scenario: "replay_attack" },
        { Cookie: secopsCookie }
      )
    );
    expect(simRes.status).toBe(201);
    const simData = await simRes.json();
    expect(simData.case.category).toBe("REPLAY_ATTACK");
    expect(simData.event.blocked).toBe(true);

    const resetRes = await demoResetPOST(
      makeJsonReq("/api/demo/reset", "POST", {}, { Cookie: secopsCookie })
    );
    expect(resetRes.status).toBe(200);
    const resetState = await readDbState();
    expect(resetState.secopsCases).toHaveLength(3);
    expect(verifyLedgerInvariant(resetState).balanced).toBe(true);
  });

  it("runs Consumer AI Copilot with real DB tools & Human-in-the-Loop transfer draft (plus graceful Gemini/fallback contract)", async () => {
    const consumerCookie = await loginAs("minhanh@antin.vn", "AnTinDemo#2026");

    // 1. Safe transfer draft via copilot (EVN Ha Noi)
    const chatRes = await assistantChatPOST(
      makeJsonReq(
        "/api/assistant/chat",
        "POST",
        {
          message: "Lập lệnh chuyển 500.000đ thanh toán tiền điện cho EVN Hà Nội",
        },
        { Cookie: consumerCookie }
      )
    );
    expect(chatRes.status).toBe(200);
    const chat = (await chatRes.json()) as AssistantChatResponse;
    expect(chat.reply.length).toBeGreaterThan(10);
    expect(chat.reply).not.toContain("\u2014");
    expect(chat.reply).not.toContain("\u2013");
    expect(chat.toolTraces.length).toBeGreaterThan(0);
    expect(
      chat.aiEngine === "deterministic-fallback" ||
        chat.aiEngine.startsWith("gemini-")
    ).toBe(true);
    expect(chat.preparedTransfer).toBeTruthy();
    expect(chat.preparedTransfer?.amountVnd).toBe(500_000);
    expect(chat.preparedTransfer?.safeToProceed).toBe(true);

    // 2. Blocked transfer draft via copilot against active mule account 9988776655
    const scamChatRes = await assistantChatPOST(
      makeJsonReq(
        "/api/assistant/chat",
        "POST",
        {
          message: "Chuyển 2.000.000đ cho STK 9988776655 phí mở đơn",
        },
        { Cookie: consumerCookie }
      )
    );
    expect(scamChatRes.status).toBe(200);
    const scamChat = (await scamChatRes.json()) as AssistantChatResponse;
    expect(scamChat.toolTraces.some((t) => t.status === "blocked")).toBe(true);
    if (scamChat.preparedTransfer) {
      expect(scamChat.preparedTransfer.safeToProceed).toBe(false);
      expect(scamChat.preparedTransfer.verdict).toBe("BLOCKED");
    }

    // 3. Human-in-the-Loop invariant: wallet MUST NOT be debited by chat alone!
    const overview = (await (
      await consumerOverviewGET(
        makeJsonReq("/api/consumer/overview", "GET", undefined, {
          Cookie: consumerCookie,
        })
      )
    ).json()) as ConsumerOverviewResponse;
    expect(overview.wallet.balanceVnd).toBe(24_500_000);

    // 4. Verify live Gemini provider reporting matches environment configuration
    const health = (await (await healthGET()).json()) as HealthResponse;
    expect(health.geminiConfigured).toBe(isGeminiConfigured());

    // 5. Verify Vercel production ignores localhost GOOGLE_GEMINI_BASE_URL override
    const prevVercel = process.env.VERCEL;
    const prevBaseUrl = process.env.GOOGLE_GEMINI_BASE_URL;
    try {
      process.env.VERCEL = "1";
      process.env.GOOGLE_GEMINI_BASE_URL = "http://127.0.0.1:8045/";
      expect(resolveGeminiHttpOptions()).toEqual({
        baseUrl: "https://generativelanguage.googleapis.com",
      });

      delete process.env.VERCEL;
      expect(resolveGeminiHttpOptions()).toBeUndefined();
    } finally {
      if (prevVercel !== undefined) process.env.VERCEL = prevVercel;
      else delete process.env.VERCEL;
      if (prevBaseUrl !== undefined)
        process.env.GOOGLE_GEMINI_BASE_URL = prevBaseUrl;
      else delete process.env.GOOGLE_GEMINI_BASE_URL;
    }
  });
});
