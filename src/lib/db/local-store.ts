import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { createInitialDatabaseState } from "./seed";
import type { DatabaseState } from "./types";

let mutexTail: Promise<void> = Promise.resolve();

function getLocalDbPath(): string {
  const custom = process.env.ANTIN_LOCAL_DB_PATH?.trim();
  if (custom) {
    return path.resolve(custom);
  }
  return path.resolve(process.cwd(), "data", "antin-local-db.json");
}

async function runWithMutex<T>(fn: () => Promise<T>): Promise<T> {
  let release!: () => void;
  const nextLock = new Promise<void>((resolve) => {
    release = resolve;
  });
  const previousLock = mutexTail;
  mutexTail = previousLock.then(() => nextLock);
  await previousLock;
  try {
    return await fn();
  } finally {
    release();
  }
}

async function atomicWriteJson(filePath: string, state: DatabaseState): Promise<void> {
  const dir = path.dirname(filePath);
  await fs.mkdir(dir, { recursive: true });
  const suffix = `${process.pid}.${Date.now()}.${crypto.randomBytes(6).toString("hex")}`;
  const tmpPath = `${filePath}.${suffix}.tmp`;
  const payload = JSON.stringify(state, null, 2);

  await fs.writeFile(tmpPath, payload, { encoding: "utf8" });

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      await fs.rename(tmpPath, filePath);
      return;
    } catch (error) {
      lastError = error;
      const code = (error as NodeJS.ErrnoException)?.code;
      if (code === "EPERM" || code === "EBUSY" || code === "EACCES") {
        await new Promise((resolve) => setTimeout(resolve, 15 * (attempt + 1)));
        continue;
      }
      break;
    }
  }

  // Cleanup temp file on unrecoverable failure
  await fs.unlink(tmpPath).catch(() => undefined);
  throw lastError;
}

async function loadOrSeedUnlocked(filePath: string): Promise<DatabaseState> {
  try {
    const raw = await fs.readFile(filePath, "utf8");
    const parsed = JSON.parse(raw) as Partial<DatabaseState>;
    if (
      parsed &&
      Array.isArray(parsed.users) &&
      Array.isArray(parsed.financialAccounts) &&
      Array.isArray(parsed.journalEntries) &&
      Array.isArray(parsed.journalLines) &&
      Array.isArray(parsed.threatRules) &&
      parsed.users.length > 0
    ) {
      return {
        version: typeof parsed.version === "number" ? parsed.version : 1,
        seededAt: parsed.seededAt ?? new Date().toISOString(),
        users: parsed.users,
        financialAccounts: parsed.financialAccounts,
        journalEntries: parsed.journalEntries,
        journalLines: parsed.journalLines,
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        idempotencyRecords: Array.isArray(parsed.idempotencyRecords)
          ? parsed.idempotencyRecords
          : [],
        threatRules: parsed.threatRules,
        scamScans: Array.isArray(parsed.scamScans) ? parsed.scamScans : [],
        secopsCases: Array.isArray(parsed.secopsCases) ? parsed.secopsCases : [],
        securityEvents: Array.isArray(parsed.securityEvents)
          ? parsed.securityEvents
          : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
      };
    }
  } catch {
    // Missing or invalid local JSON file -> seed fresh deterministic state
  }

  const seeded = createInitialDatabaseState();
  await atomicWriteJson(filePath, seeded);
  return seeded;
}

export async function localReadState(): Promise<DatabaseState> {
  return runWithMutex(async () => {
    const filePath = getLocalDbPath();
    const state = await loadOrSeedUnlocked(filePath);
    return structuredClone(state);
  });
}

export async function localMutateState<T>(
  mutator: (state: DatabaseState) => Promise<T> | T
): Promise<T> {
  return runWithMutex(async () => {
    const filePath = getLocalDbPath();
    const state = await loadOrSeedUnlocked(filePath);
    const workingCopy = structuredClone(state);
    const result = await mutator(workingCopy);
    await atomicWriteJson(filePath, workingCopy);
    return result;
  });
}

export async function localSeedInitialData(): Promise<DatabaseState> {
  return runWithMutex(async () => {
    const filePath = getLocalDbPath();
    const state = await loadOrSeedUnlocked(filePath);
    return structuredClone(state);
  });
}

export async function localResetDemoData(): Promise<DatabaseState> {
  return runWithMutex(async () => {
    const filePath = getLocalDbPath();
    const fresh = createInitialDatabaseState();
    await atomicWriteJson(filePath, fresh);
    return structuredClone(fresh);
  });
}
