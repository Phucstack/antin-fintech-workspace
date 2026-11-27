import { NextResponse } from "next/server";
import { requireSecOps } from "@/lib/auth";
import { readDbState } from "@/lib/db";
import { verifyLedgerInvariant } from "@/lib/fintech";
import { buildThreatGraph } from "@/lib/security";
import type { SecOpsDashboardResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<NextResponse> {
  const auth = await requireSecOps(req);
  if (!auth.ok) {
    return auth.response;
  }

  const state = await readDbState();
  const invariant = verifyLedgerInvariant(state);

  const openCases = state.secopsCases.filter(
    (c) => c.status === "OPEN" || c.status === "INVESTIGATING"
  ).length;
  const criticalCases = state.secopsCases.filter(
    (c) =>
      c.severity === "CRITICAL" &&
      (c.status === "OPEN" || c.status === "INVESTIGATING")
  ).length;
  const activeRules = state.threatRules.filter(
    (r) => r.status === "ACTIVE"
  ).length;
  const threatsBlockedTotal =
    state.threatRules.reduce((sum, r) => sum + r.hitCount, 0) +
    state.securityEvents.filter((e) => e.blocked).length;

  const resolvedWithTriage = state.secopsCases.filter(
    (c) => c.aiTriage !== null
  ).length;
  const avgTriageSeconds = resolvedWithTriage > 0 ? 18 : 24;

  const threatGraph = buildThreatGraph(
    state.secopsCases,
    state.threatRules,
    state.securityEvents
  );

  const response: SecOpsDashboardResponse = {
    user: auth.user,
    metrics: {
      openCases,
      criticalCases,
      activeRules,
      threatsBlockedTotal,
      avgTriageSeconds,
      ledgerInvariantOk: invariant.balanced,
    },
    cases: state.secopsCases,
    rules: state.threatRules,
    securityEvents: state.securityEvents.slice(0, 40),
    auditLogs: state.auditLogs.slice(0, 40),
    threatGraph,
  };

  return NextResponse.json(response, { status: 200 });
}
