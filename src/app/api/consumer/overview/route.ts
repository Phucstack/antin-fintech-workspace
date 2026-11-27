import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { readDbState } from "@/lib/db";
import {
  buildCategoryBudgetBreakdown,
  computeWalletBalanceFromJournal,
  verifyLedgerInvariant,
} from "@/lib/fintech";
import type { ConsumerOverviewResponse, LedgerTransaction, ScamAnalysisResult } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(req: Request): Promise<NextResponse> {
  const auth = await requireAuth(req);
  if (!auth.ok) {
    return auth.response;
  }

  const state = await readDbState();
  const dbUser =
    state.users.find((u) => u.id === auth.user.id) ?? auth.dbUser;

  const balanceVnd = computeWalletBalanceFromJournal(
    state,
    dbUser.walletAccountCode
  );
  const invariant = verifyLedgerInvariant(state);
  const { categories, monthlyBudgetVnd, monthlySpentVnd } =
    buildCategoryBudgetBreakdown(dbUser, state.transactions);

  const recentTransactions: LedgerTransaction[] = state.transactions
    .filter((t) => t.userId === dbUser.id)
    .slice(0, 15)
    .map((tx) => ({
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
    }));

  const recentScans: ScamAnalysisResult[] = state.scamScans
    .filter((s) => s.userId === dbUser.id || s.userId === null)
    .slice(0, 10)
    .map((scan) => ({
      id: scan.id,
      inputType: scan.inputType,
      inputSummary: scan.inputSummary,
      riskScore: scan.riskScore,
      verdict: scan.verdict,
      scamCategory: scan.scamCategory,
      headline: scan.headline,
      summaryVi: scan.summaryVi,
      redFlags: scan.redFlags,
      matchedRules: scan.matchedRules,
      safeActions: scan.safeActions,
      aiEngine: scan.aiEngine,
      modelLatencyMs: scan.modelLatencyMs,
      extractedEntities: scan.extractedEntities,
      escalatedCaseId: scan.escalatedCaseId,
      createdAt: scan.createdAt,
    }));

  const activeRulesCount = state.threatRules.filter(
    (r) => r.status === "ACTIVE"
  ).length;
  const blockedThreatsCount =
    state.threatRules.reduce((sum, r) => sum + r.hitCount, 0) +
    state.securityEvents.filter((e) => e.blocked).length;

  const response: ConsumerOverviewResponse = {
    user: auth.user,
    wallet: {
      accountCode: dbUser.walletAccountCode,
      balanceVnd,
      monthlyBudgetVnd,
      monthlySpentVnd,
      ledgerBalanced: invariant.balanced,
      totalDebitsVnd: invariant.totalDebitsVnd,
      totalCreditsVnd: invariant.totalCreditsVnd,
    },
    categories,
    recentTransactions,
    recentScans,
    activeRulesCount,
    blockedThreatsCount,
  };

  return NextResponse.json(response, { status: 200 });
}
