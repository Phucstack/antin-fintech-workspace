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

/**
 * Tracks whether Postgres was attempted and failed, so we can fall back
 * to local-atomic-json for the rest of the process lifetime.
 */
let pgFailed = false;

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

function shouldUsePostgres(): boolean {
  return isPostgresConfigured() && !pgFailed;
}

export function getDbProvider(): "postgres" | "local-atomic-json" {
  return shouldUsePostgres() ? "postgres" : "local-atomic-json";
}

async function withPgFallback<T>(
  pgFn: () => Promise<T>,
  localFn: () => Promise<T>,
): Promise<T> {
  if (!shouldUsePostgres()) {
    return localFn();
  }
  try {
    return await pgFn();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.warn(
      `[db] PostgreSQL failed, falling back to local-atomic-json: ${msg}`,
    );
    pgFailed = true;
    return localFn();
  }
}

export async function readDbState(): Promise<DatabaseState> {
  return withPgFallback(pgReadState, localReadState);
}

export async function mutateDbState<T>(
  mutator: (state: DatabaseState) => Promise<T> | T,
): Promise<T> {
  return withPgFallback(
    () => pgMutateState(mutator),
    () => localMutateState(mutator),
  );
}

export async function seedInitialData(): Promise<DatabaseState> {
  return withPgFallback(pgSeedInitialData, localSeedInitialData);
}

export async function resetDemoData(): Promise<DatabaseState> {
  return withPgFallback(pgResetDemoData, localResetDemoData);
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
