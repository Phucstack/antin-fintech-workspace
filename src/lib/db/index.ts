import crypto from "crypto";
import type {
  AuditLogEntry,
  SecurityEvent,
  UserRole,
} from "@/lib/types";
import {
  localMutateState,
  localReadState,
  localResetDemoData,
  localSeedInitialData,
} from "./local-store";
import {
  pgMutateState,
  pgReadState,
  pgResetDemoData,
  pgSeedInitialData,
} from "./postgres-store";
import type { DatabaseState, DbUser } from "./types";

export * from "./types";
export {
  DEFAULT_BUDGET_LIMITS,
  MERCHANT_SETTLEMENT_ACCOUNT,
  SYSTEM_TREASURY_ACCOUNT,
  createInitialDatabaseState,
} from "./seed";

export function getPostgresUrl(): string {
  return (
    process.env.DATABASE_URL?.trim() ||
    process.env.NETLIFY_DATABASE_URL?.trim() ||
    ""
  );
}

export function isPostgresConfigured(): boolean {
  return getPostgresUrl().length > 0;
}

export function getDbProvider(): "postgres" | "local-atomic-json" {
  return isPostgresConfigured() ? "postgres" : "local-atomic-json";
}

export async function readDbState(): Promise<DatabaseState> {
  if (isPostgresConfigured()) {
    return pgReadState();
  }
  return localReadState();
}

export async function mutateDbState<T>(
  mutator: (state: DatabaseState) => Promise<T> | T
): Promise<T> {
  if (isPostgresConfigured()) {
    return pgMutateState(mutator);
  }
  return localMutateState(mutator);
}

export async function seedInitialData(): Promise<DatabaseState> {
  if (isPostgresConfigured()) {
    return pgSeedInitialData();
  }
  return localSeedInitialData();
}

export async function resetDemoData(): Promise<DatabaseState> {
  if (isPostgresConfigured()) {
    return pgResetDemoData();
  }
  return localResetDemoData();
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString("hex")}`;
}

export async function findUserByEmail(email: string): Promise<DbUser | null> {
  const normalized = email.trim().toLowerCase();
  const state = await readDbState();
  return state.users.find((u) => u.email.toLowerCase() === normalized) ?? null;
}

export async function findUserById(userId: string): Promise<DbUser | null> {
  const state = await readDbState();
  return state.users.find((u) => u.id === userId) ?? null;
}

export async function recordSecurityEvent(params: {
  eventType: string;
  severity: "INFO" | "MEDIUM" | "HIGH" | "CRITICAL";
  actorEmail: string | null;
  sourceIp: string;
  endpoint: string;
  detailVi: string;
  blocked: boolean;
}): Promise<SecurityEvent> {
  return mutateDbState((state) => {
    const evt: SecurityEvent = {
      id: generateId("evt"),
      eventType: params.eventType,
      severity: params.severity,
      actorEmail: params.actorEmail,
      sourceIp: params.sourceIp,
      endpoint: params.endpoint,
      detailVi: params.detailVi,
      blocked: params.blocked,
      createdAt: new Date().toISOString(),
    };
    state.securityEvents.unshift(evt);
    if (state.securityEvents.length > 200) {
      state.securityEvents.length = 200;
    }
    return evt;
  });
}

export async function recordAuditLog(params: {
  actorEmail: string;
  actorRole: UserRole;
  action: string;
  targetId: string;
  detailVi: string;
}): Promise<AuditLogEntry> {
  return mutateDbState((state) => {
    const entry: AuditLogEntry = {
      id: generateId("aud"),
      actorEmail: params.actorEmail,
      actorRole: params.actorRole,
      action: params.action,
      targetId: params.targetId,
      detailVi: params.detailVi,
      createdAt: new Date().toISOString(),
    };
    state.auditLogs.unshift(entry);
    if (state.auditLogs.length > 200) {
      state.auditLogs.length = 200;
    }
    return entry;
  });
}
