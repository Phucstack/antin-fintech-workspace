export type UserRole = "consumer" | "secops_analyst";

export interface AuthUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  title: string;
  avatarInitials: string;
}

export type BudgetCategory =
  | "an_uong"
  | "mua_sam"
  | "hoa_don"
  | "di_chuyen"
  | "khac";

export type RiskSeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export type ScamVerdict = "SAFE" | "CAUTION" | "DANGEROUS" | "BLOCKED";

export type ThreatRuleType = "account" | "domain" | "keyword" | "velocity" | "ip";

export type ThreatRuleStatus = "PROPOSED" | "ACTIVE" | "DISABLED";

export interface ThreatRule {
  id: string;
  ruleType: ThreatRuleType;
  pattern: string;
  severity: RiskSeverity;
  reason: string;
  status: ThreatRuleStatus;
  sourceCaseId: string | null;
  approvedBy: string | null;
  hitCount: number;
  createdAt: string;
}

export interface ScamRedFlag {
  signal: string;
  severity: RiskSeverity;
  evidence: string;
  explanation: string;
}

export interface MatchedRuleHit {
  ruleId: string;
  ruleType: ThreatRuleType;
  pattern: string;
  reason: string;
}

export interface ExtractedEntities {
  urls: string[];
  accounts: string[];
  phones: string[];
  amounts: string[];
}

export interface ScamAnalysisResult {
  id: string;
  inputType: "text" | "url" | "account" | "image" | "composite";
  inputSummary: string;
  riskScore: number;
  verdict: ScamVerdict;
  scamCategory: string;
  headline: string;
  summaryVi: string;
  redFlags: ScamRedFlag[];
  matchedRules: MatchedRuleHit[];
  safeActions: string[];
  aiEngine: "gemini-2.5-flash" | "deterministic-fallback";
  modelLatencyMs: number;
  extractedEntities: ExtractedEntities;
  escalatedCaseId: string | null;
  createdAt: string;
}

export interface LedgerTransaction {
  id: string;
  journalEntryId: string;
  idempotencyKey: string;
  direction: "DEBIT" | "CREDIT";
  amountVnd: number;
  recipientName: string;
  recipientAccount: string;
  recipientBank: string;
  category: BudgetCategory;
  note: string;
  riskScore: number;
  verdict: ScamVerdict;
  status: "COMPLETED" | "BLOCKED" | "REVERSED";
  createdAt: string;
}

export interface CategorySpend {
  category: BudgetCategory;
  label: string;
  spentVnd: number;
  limitVnd: number;
  percentUsed: number;
}

export interface ConsumerOverviewResponse {
  user: AuthUser;
  wallet: {
    accountCode: string;
    balanceVnd: number;
    monthlyBudgetVnd: number;
    monthlySpentVnd: number;
    ledgerBalanced: boolean;
    totalDebitsVnd: number;
    totalCreditsVnd: number;
  };
  categories: CategorySpend[];
  recentTransactions: LedgerTransaction[];
  recentScans: ScamAnalysisResult[];
  activeRulesCount: number;
  blockedThreatsCount: number;
}

export interface TransferRequest {
  recipientName: string;
  recipientAccount: string;
  recipientBank: string;
  amountVnd: number;
  category: BudgetCategory;
  note: string;
  confirmCaution?: boolean;
}

export interface TransferResponse {
  ok: boolean;
  transaction?: LedgerTransaction;
  blocked?: boolean;
  requiresCautionConfirm?: boolean;
  idempotentReplay?: boolean;
  riskAssessment: ScamAnalysisResult;
  newBalanceVnd?: number;
  error?: string;
}

export interface AssistantToolTrace {
  toolName: string;
  args: Record<string, unknown>;
  resultSummary: string;
  status: "ok" | "warning" | "blocked";
}

export interface PreparedTransferDraft {
  recipientName: string;
  recipientAccount: string;
  recipientBank: string;
  amountVnd: number;
  category: BudgetCategory;
  note: string;
  riskScore: number;
  verdict: ScamVerdict;
  riskHeadline: string;
  safeToProceed: boolean;
}

export interface AssistantChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  toolTraces?: AssistantToolTrace[];
  preparedTransfer?: PreparedTransferDraft | null;
  budgetAlert?: string | null;
  aiEngine?: "gemini-2.5-flash" | "deterministic-fallback";
  createdAt: string;
}

export interface AssistantChatResponse {
  reply: string;
  aiEngine: "gemini-2.5-flash" | "deterministic-fallback";
  toolTraces: AssistantToolTrace[];
  preparedTransfer: PreparedTransferDraft | null;
  budgetAlert: string | null;
  createdAt: string;
}

export type SecOpsCaseCategory =
  | "SCAM_REPORT"
  | "REPLAY_ATTACK"
  | "BRUTE_FORCE"
  | "VELOCITY_ANOMALY"
  | "PHISHING_WAVE";

export type SecOpsCaseStatus =
  | "OPEN"
  | "INVESTIGATING"
  | "MITIGATED"
  | "FALSE_POSITIVE";

export interface ProposedRuleDraft {
  ruleType: ThreatRuleType;
  pattern: string;
  severity: RiskSeverity;
  reason: string;
}

export interface AiTriageReport {
  rootCauseVi: string;
  attackChainSteps: string[];
  impactedScopeVi: string;
  confidenceScore: number;
  recommendedActions: string[];
  proposedRule: ProposedRuleDraft;
  aiEngine: "gemini-2.5-flash" | "deterministic-fallback";
  analyzedAt: string;
}

export interface SecOpsCase {
  id: string;
  title: string;
  category: SecOpsCaseCategory;
  severity: RiskSeverity;
  status: SecOpsCaseStatus;
  summaryVi: string;
  indicatorType: ThreatRuleType;
  indicatorValue: string;
  sourceIp: string;
  deviceFingerprint: string;
  linkedAccounts: string[];
  reportCount: number;
  aiTriage: AiTriageReport | null;
  publishedRuleId: string | null;
  createdAt: string;
  resolvedAt: string | null;
}

export interface SecurityEvent {
  id: string;
  eventType: string;
  severity: "INFO" | "MEDIUM" | "HIGH" | "CRITICAL";
  actorEmail: string | null;
  sourceIp: string;
  endpoint: string;
  detailVi: string;
  blocked: boolean;
  createdAt: string;
}

export interface ThreatGraphNode {
  id: string;
  label: string;
  nodeType: "account" | "domain" | "ip" | "device" | "case" | "rule";
  risk: "low" | "medium" | "high" | "critical";
}

export interface ThreatGraphEdge {
  from: string;
  to: string;
  relation: string;
}

export interface AuditLogEntry {
  id: string;
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetId: string;
  detailVi: string;
  createdAt: string;
}

export interface SecOpsDashboardResponse {
  user: AuthUser;
  metrics: {
    openCases: number;
    criticalCases: number;
    activeRules: number;
    threatsBlockedTotal: number;
    avgTriageSeconds: number;
    ledgerInvariantOk: boolean;
  };
  cases: SecOpsCase[];
  rules: ThreatRule[];
  securityEvents: SecurityEvent[];
  auditLogs: AuditLogEntry[];
  threatGraph: {
    nodes: ThreatGraphNode[];
    edges: ThreatGraphEdge[];
  };
}

export interface HealthResponse {
  status: "ok" | "degraded";
  app: string;
  dbProvider: "postgres" | "local-atomic-json";
  aiProvider: "gemini-2.5-flash" | "deterministic-fallback";
  geminiConfigured: boolean;
  timestamp: string;
  dbError?: string;
  aiLastError?: string;
}

export const BUDGET_CATEGORY_LABELS: Record<BudgetCategory, string> = {
  an_uong: "Ăn uống",
  mua_sam: "Mua sắm trực tuyến",
  hoa_don: "Hóa đơn & Tiện ích",
  di_chuyen: "Di chuyển",
  khac: "Chi tiêu khác",
};
