import { Pool, type PoolClient } from "pg";
import { createInitialDatabaseState } from "./seed";
import type {
  DatabaseState,
  DbScamScan,
  DbTransaction,
  DbUser,
  FinancialAccount,
  IdempotencyRecord,
  JournalEntry,
  JournalLine,
} from "./types";
import type {
  AuditLogEntry,
  BudgetCategory,
  SecOpsCase,
  SecurityEvent,
  ThreatRule,
} from "@/lib/types";

const PG_ADVISORY_LOCK_KEY = 73202601;

let poolInstance: Pool | null = null;
let schemaBootstrapPromise: Promise<void> | null = null;

function shouldDisableSsl(urlStr: string): boolean {
  try {
    const parsed = new URL(urlStr);
    const host = parsed.hostname.toLowerCase();
    // Local development hosts
    if (host === "localhost" || host === "127.0.0.1" || host === "::1") {
      return true;
    }
    // Render internal networking hostnames have no dots (e.g. "dpg-xxx-a")
    if (!host.includes(".")) {
      return true;
    }
    // Explicit sslmode=disable in connection string
    if (parsed.searchParams.get("sslmode") === "disable") {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

function getPool(): Pool {
  const connectionString =
    process.env.DATABASE_URL?.trim() ||
    process.env.NETLIFY_DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error("DATABASE_URL is not configured for PostgreSQL persistence.");
  }
  if (!poolInstance) {
    const noSsl = shouldDisableSsl(connectionString);
    poolInstance = new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: noSsl ? false : { rejectUnauthorized: false },
    });
  }
  return poolInstance;
}

const SCHEMA_DDL = `
CREATE TABLE IF NOT EXISTS antin_users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('consumer', 'secops_analyst')),
  title TEXT NOT NULL,
  avatar_initials TEXT NOT NULL,
  wallet_account_code TEXT UNIQUE NOT NULL,
  budget_limits JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS antin_financial_accounts (
  id TEXT PRIMARY KEY,
  code TEXT UNIQUE NOT NULL,
  owner_user_id TEXT NULL,
  account_type TEXT NOT NULL CHECK (account_type IN ('ASSET', 'LIABILITY', 'EQUITY', 'REVENUE', 'EXPENSE')),
  currency TEXT NOT NULL DEFAULT 'VND',
  balance_vnd BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS antin_journal_entries (
  id TEXT PRIMARY KEY,
  idempotency_key TEXT UNIQUE NOT NULL,
  description TEXT NOT NULL,
  user_id TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS antin_journal_lines (
  id TEXT PRIMARY KEY,
  journal_entry_id TEXT NOT NULL REFERENCES antin_journal_entries(id) ON DELETE CASCADE,
  account_code TEXT NOT NULL REFERENCES antin_financial_accounts(code),
  entry_type TEXT NOT NULL CHECK (entry_type IN ('DEBIT', 'CREDIT')),
  amount_vnd BIGINT NOT NULL CHECK (amount_vnd > 0),
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS antin_transactions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  journal_entry_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL,
  direction TEXT NOT NULL CHECK (direction IN ('DEBIT', 'CREDIT')),
  amount_vnd BIGINT NOT NULL CHECK (amount_vnd > 0),
  recipient_name TEXT NOT NULL,
  recipient_account TEXT NOT NULL,
  recipient_bank TEXT NOT NULL,
  category TEXT NOT NULL,
  note TEXT NOT NULL,
  risk_score INTEGER NOT NULL,
  verdict TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS antin_idempotency_records (
  key TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'COMPLETED')),
  status_code INTEGER NOT NULL,
  response_body JSONB NULL,
  created_at TIMESTAMPTZ NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS antin_threat_rules (
  id TEXT PRIMARY KEY,
  rule_type TEXT NOT NULL,
  pattern TEXT NOT NULL,
  severity TEXT NOT NULL,
  reason TEXT NOT NULL,
  status TEXT NOT NULL,
  source_case_id TEXT NULL,
  approved_by TEXT NULL,
  hit_count INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS antin_scam_scans (
  id TEXT PRIMARY KEY,
  user_id TEXT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS antin_secops_cases (
  id TEXT PRIMARY KEY,
  payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS antin_security_events (
  id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  severity TEXT NOT NULL,
  actor_email TEXT NULL,
  source_ip TEXT NOT NULL,
  endpoint TEXT NOT NULL,
  detail_vi TEXT NOT NULL,
  blocked BOOLEAN NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);

CREATE TABLE IF NOT EXISTS antin_audit_logs (
  id TEXT PRIMARY KEY,
  actor_email TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  target_id TEXT NOT NULL,
  detail_vi TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL
);
`;

async function persistStateInClient(
  client: PoolClient,
  state: DatabaseState
): Promise<void> {
  for (const user of state.users) {
    await client.query(
      `INSERT INTO antin_users (id, email, password_hash, full_name, role, title, avatar_initials, wallet_account_code, budget_limits, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (id) DO UPDATE SET
         email = EXCLUDED.email,
         password_hash = EXCLUDED.password_hash,
         full_name = EXCLUDED.full_name,
         role = EXCLUDED.role,
         title = EXCLUDED.title,
         avatar_initials = EXCLUDED.avatar_initials,
         wallet_account_code = EXCLUDED.wallet_account_code,
         budget_limits = EXCLUDED.budget_limits`,
      [
        user.id,
        user.email,
        user.passwordHash,
        user.fullName,
        user.role,
        user.title,
        user.avatarInitials,
        user.walletAccountCode,
        JSON.stringify(user.budgetLimits),
        user.createdAt,
      ]
    );
  }

  for (const acc of state.financialAccounts) {
    await client.query(
      `INSERT INTO antin_financial_accounts (id, code, owner_user_id, account_type, currency, balance_vnd, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO UPDATE SET
         balance_vnd = EXCLUDED.balance_vnd`,
      [
        acc.id,
        acc.code,
        acc.ownerUserId,
        acc.accountType,
        acc.currency,
        Math.trunc(acc.balanceVnd),
        acc.createdAt,
      ]
    );
  }

  // Immutable double-entry journal tables: append-only
  for (const entry of state.journalEntries) {
    await client.query(
      `INSERT INTO antin_journal_entries (id, idempotency_key, description, user_id, created_at)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (id) DO NOTHING`,
      [
        entry.id,
        entry.idempotencyKey,
        entry.description,
        entry.userId,
        entry.createdAt,
      ]
    );
  }

  for (const line of state.journalLines) {
    await client.query(
      `INSERT INTO antin_journal_lines (id, journal_entry_id, account_code, entry_type, amount_vnd, created_at)
       VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (id) DO NOTHING`,
      [
        line.id,
        line.journalEntryId,
        line.accountCode,
        line.entryType,
        Math.trunc(line.amountVnd),
        line.createdAt,
      ]
    );
  }

  for (const tx of state.transactions) {
    await client.query(
      `INSERT INTO antin_transactions (id, user_id, journal_entry_id, idempotency_key, direction, amount_vnd, recipient_name, recipient_account, recipient_bank, category, note, risk_score, verdict, status, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
       ON CONFLICT (id) DO UPDATE SET
         status = EXCLUDED.status`,
      [
        tx.id,
        tx.userId,
        tx.journalEntryId,
        tx.idempotencyKey,
        tx.direction,
        Math.trunc(tx.amountVnd),
        tx.recipientName,
        tx.recipientAccount,
        tx.recipientBank,
        tx.category,
        tx.note,
        tx.riskScore,
        tx.verdict,
        tx.status,
        tx.createdAt,
      ]
    );
  }

  for (const rec of state.idempotencyRecords) {
    await client.query(
      `INSERT INTO antin_idempotency_records (key, user_id, request_hash, status, status_code, response_body, created_at, updated_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       ON CONFLICT (key) DO UPDATE SET
         status = EXCLUDED.status,
         status_code = EXCLUDED.status_code,
         response_body = EXCLUDED.response_body,
         updated_at = EXCLUDED.updated_at`,
      [
        rec.key,
        rec.userId,
        rec.requestHash,
        rec.status,
        rec.statusCode,
        rec.responseBody ? JSON.stringify(rec.responseBody) : null,
        rec.createdAt,
        rec.updatedAt,
      ]
    );
  }

  for (const rule of state.threatRules) {
    await client.query(
      `INSERT INTO antin_threat_rules (id, rule_type, pattern, severity, reason, status, source_case_id, approved_by, hit_count, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (id) DO UPDATE SET
         status = EXCLUDED.status,
         hit_count = EXCLUDED.hit_count,
         approved_by = EXCLUDED.approved_by,
         reason = EXCLUDED.reason,
         severity = EXCLUDED.severity`,
      [
        rule.id,
        rule.ruleType,
        rule.pattern,
        rule.severity,
        rule.reason,
        rule.status,
        rule.sourceCaseId,
        rule.approvedBy,
        rule.hitCount,
        rule.createdAt,
      ]
    );
  }

  for (const scan of state.scamScans) {
    await client.query(
      `INSERT INTO antin_scam_scans (id, user_id, payload, created_at)
       VALUES ($1,$2,$3,$4)
       ON CONFLICT (id) DO UPDATE SET
         payload = EXCLUDED.payload`,
      [scan.id, scan.userId, JSON.stringify(scan), scan.createdAt]
    );
  }

  for (const c of state.secopsCases) {
    await client.query(
      `INSERT INTO antin_secops_cases (id, payload, created_at)
       VALUES ($1,$2,$3)
       ON CONFLICT (id) DO UPDATE SET
         payload = EXCLUDED.payload`,
      [c.id, JSON.stringify(c), c.createdAt]
    );
  }

  for (const evt of state.securityEvents) {
    await client.query(
      `INSERT INTO antin_security_events (id, event_type, severity, actor_email, source_ip, endpoint, detail_vi, blocked, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT (id) DO NOTHING`,
      [
        evt.id,
        evt.eventType,
        evt.severity,
        evt.actorEmail,
        evt.sourceIp,
        evt.endpoint,
        evt.detailVi,
        evt.blocked,
        evt.createdAt,
      ]
    );
  }

  for (const log of state.auditLogs) {
    await client.query(
      `INSERT INTO antin_audit_logs (id, actor_email, actor_role, action, target_id, detail_vi, created_at)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (id) DO NOTHING`,
      [
        log.id,
        log.actorEmail,
        log.actorRole,
        log.action,
        log.targetId,
        log.detailVi,
        log.createdAt,
      ]
    );
  }
}

async function readStateFromClient(client: PoolClient): Promise<DatabaseState> {
  const [
    usersRes,
    accountsRes,
    entriesRes,
    linesRes,
    txRes,
    idemRes,
    rulesRes,
    scansRes,
    casesRes,
    eventsRes,
    auditsRes,
  ] = await Promise.all([
    client.query("SELECT * FROM antin_users ORDER BY created_at ASC"),
    client.query("SELECT * FROM antin_financial_accounts ORDER BY created_at ASC"),
    client.query("SELECT * FROM antin_journal_entries ORDER BY created_at ASC"),
    client.query("SELECT * FROM antin_journal_lines ORDER BY created_at ASC"),
    client.query("SELECT * FROM antin_transactions ORDER BY created_at DESC"),
    client.query("SELECT * FROM antin_idempotency_records ORDER BY created_at DESC"),
    client.query("SELECT * FROM antin_threat_rules ORDER BY created_at DESC"),
    client.query("SELECT * FROM antin_scam_scans ORDER BY created_at DESC"),
    client.query("SELECT * FROM antin_secops_cases ORDER BY created_at DESC"),
    client.query("SELECT * FROM antin_security_events ORDER BY created_at DESC"),
    client.query("SELECT * FROM antin_audit_logs ORDER BY created_at DESC"),
  ]);

  const users: DbUser[] = usersRes.rows.map((r) => ({
    id: r.id,
    email: r.email,
    passwordHash: r.password_hash,
    fullName: r.full_name,
    role: r.role,
    title: r.title,
    avatarInitials: r.avatar_initials,
    walletAccountCode: r.wallet_account_code,
    budgetLimits: r.budget_limits as Record<BudgetCategory, number>,
    createdAt: new Date(r.created_at).toISOString(),
  }));

  const financialAccounts: FinancialAccount[] = accountsRes.rows.map((r) => ({
    id: r.id,
    code: r.code,
    ownerUserId: r.owner_user_id,
    accountType: r.account_type,
    currency: "VND",
    balanceVnd: Number(r.balance_vnd),
    createdAt: new Date(r.created_at).toISOString(),
  }));

  const journalEntries: JournalEntry[] = entriesRes.rows.map((r) => ({
    id: r.id,
    idempotencyKey: r.idempotency_key,
    description: r.description,
    userId: r.user_id,
    createdAt: new Date(r.created_at).toISOString(),
  }));

  const journalLines: JournalLine[] = linesRes.rows.map((r) => ({
    id: r.id,
    journalEntryId: r.journal_entry_id,
    accountCode: r.account_code,
    entryType: r.entry_type,
    amountVnd: Number(r.amount_vnd),
    createdAt: new Date(r.created_at).toISOString(),
  }));

  const transactions: DbTransaction[] = txRes.rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    journalEntryId: r.journal_entry_id,
    idempotencyKey: r.idempotency_key,
    direction: r.direction,
    amountVnd: Number(r.amount_vnd),
    recipientName: r.recipient_name,
    recipientAccount: r.recipient_account,
    recipientBank: r.recipient_bank,
    category: r.category,
    note: r.note,
    riskScore: Number(r.risk_score),
    verdict: r.verdict,
    status: r.status,
    createdAt: new Date(r.created_at).toISOString(),
  }));

  const idempotencyRecords: IdempotencyRecord[] = idemRes.rows.map((r) => ({
    key: r.key,
    userId: r.user_id,
    requestHash: r.request_hash,
    status: r.status,
    statusCode: Number(r.status_code),
    responseBody: r.response_body ?? null,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  }));

  const threatRules: ThreatRule[] = rulesRes.rows.map((r) => ({
    id: r.id,
    ruleType: r.rule_type,
    pattern: r.pattern,
    severity: r.severity,
    reason: r.reason,
    status: r.status,
    sourceCaseId: r.source_case_id,
    approvedBy: r.approved_by,
    hitCount: Number(r.hit_count),
    createdAt: new Date(r.created_at).toISOString(),
  }));

  const scamScans: DbScamScan[] = scansRes.rows.map((r) => r.payload as DbScamScan);
  const secopsCases: SecOpsCase[] = casesRes.rows.map((r) => r.payload as SecOpsCase);

  const securityEvents: SecurityEvent[] = eventsRes.rows.map((r) => ({
    id: r.id,
    eventType: r.event_type,
    severity: r.severity,
    actorEmail: r.actor_email,
    sourceIp: r.source_ip,
    endpoint: r.endpoint,
    detailVi: r.detail_vi,
    blocked: Boolean(r.blocked),
    createdAt: new Date(r.created_at).toISOString(),
  }));

  const auditLogs: AuditLogEntry[] = auditsRes.rows.map((r) => ({
    id: r.id,
    actorEmail: r.actor_email,
    actorRole: r.actor_role,
    action: r.action,
    targetId: r.target_id,
    detailVi: r.detail_vi,
    createdAt: new Date(r.created_at).toISOString(),
  }));

  return {
    version: 1,
    seededAt: new Date().toISOString(),
    users,
    financialAccounts,
    journalEntries,
    journalLines,
    transactions,
    idempotencyRecords,
    threatRules,
    scamScans,
    secopsCases,
    securityEvents,
    auditLogs,
  };
}

async function ensureSchemaBootstrapped(): Promise<void> {
  if (!schemaBootstrapPromise) {
    schemaBootstrapPromise = (async () => {
      const pool = getPool();
      const client = await pool.connect();
      try {
        await client.query("BEGIN");
        await client.query("SELECT pg_advisory_xact_lock($1)", [
          PG_ADVISORY_LOCK_KEY,
        ]);
        await client.query(SCHEMA_DDL);
        const countRes = await client.query<{ cnt: string }>(
          "SELECT COUNT(*)::text AS cnt FROM antin_users"
        );
        if (Number(countRes.rows[0]?.cnt ?? "0") === 0) {
          const initial = createInitialDatabaseState();
          await persistStateInClient(client, initial);
        }
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK").catch(() => undefined);
        schemaBootstrapPromise = null;
        throw err;
      } finally {
        client.release();
      }
    })();
  }
  await schemaBootstrapPromise;
}

export async function pgReadState(): Promise<DatabaseState> {
  await ensureSchemaBootstrapped();
  const pool = getPool();
  const client = await pool.connect();
  try {
    return await readStateFromClient(client);
  } finally {
    client.release();
  }
}

export async function pgMutateState<T>(
  mutator: (state: DatabaseState) => Promise<T> | T
): Promise<T> {
  await ensureSchemaBootstrapped();
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [
      PG_ADVISORY_LOCK_KEY,
    ]);
    const state = await readStateFromClient(client);
    const result = await mutator(state);
    await persistStateInClient(client, state);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function pgSeedInitialData(): Promise<DatabaseState> {
  await ensureSchemaBootstrapped();
  return pgReadState();
}

export async function pgResetDemoData(): Promise<DatabaseState> {
  await ensureSchemaBootstrapped();
  const pool = getPool();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [
      PG_ADVISORY_LOCK_KEY,
    ]);
    await client.query(`
      TRUNCATE TABLE
        antin_journal_lines,
        antin_journal_entries,
        antin_transactions,
        antin_idempotency_records,
        antin_scam_scans,
        antin_secops_cases,
        antin_threat_rules,
        antin_security_events,
        antin_audit_logs,
        antin_financial_accounts,
        antin_users
      RESTART IDENTITY CASCADE
    `);
    const fresh = createInitialDatabaseState();
    await persistStateInClient(client, fresh);
    await client.query("COMMIT");
    return fresh;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
