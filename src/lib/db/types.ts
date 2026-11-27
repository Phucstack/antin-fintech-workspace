import type {
  AuditLogEntry,
  AuthUser,
  BudgetCategory,
  LedgerTransaction,
  ScamAnalysisResult,
  SecOpsCase,
  SecurityEvent,
  ThreatRule,
  TransferResponse,
} from "@/lib/types";

export interface DbUser extends AuthUser {
  passwordHash: string;
  walletAccountCode: string;
  budgetLimits: Record<BudgetCategory, number>;
  createdAt: string;
}

export interface FinancialAccount {
  id: string;
  code: string;
  ownerUserId: string | null;
  accountType: "ASSET" | "LIABILITY" | "EQUITY" | "REVENUE" | "EXPENSE";
  currency: "VND";
  balanceVnd: number;
  createdAt: string;
}

export interface JournalEntry {
  id: string;
  idempotencyKey: string;
  description: string;
  userId: string | null;
  createdAt: string;
}

export interface JournalLine {
  id: string;
  journalEntryId: string;
  accountCode: string;
  entryType: "DEBIT" | "CREDIT";
  amountVnd: number;
  createdAt: string;
}

export interface DbTransaction extends LedgerTransaction {
  userId: string;
}

export interface IdempotencyRecord {
  key: string;
  userId: string;
  requestHash: string;
  status: "PENDING" | "COMPLETED";
  statusCode: number;
  responseBody: TransferResponse | null;
  createdAt: string;
  updatedAt: string;
}

export interface DbScamScan extends ScamAnalysisResult {
  userId: string | null;
}

export interface DatabaseState {
  version: number;
  seededAt: string;
  users: DbUser[];
  financialAccounts: FinancialAccount[];
  journalEntries: JournalEntry[];
  journalLines: JournalLine[];
  transactions: DbTransaction[];
  idempotencyRecords: IdempotencyRecord[];
  threatRules: ThreatRule[];
  scamScans: DbScamScan[];
  secopsCases: SecOpsCase[];
  securityEvents: SecurityEvent[];
  auditLogs: AuditLogEntry[];
}

export function toAuthUser(user: DbUser): AuthUser {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    title: user.title,
    avatarInitials: user.avatarInitials,
  };
}
