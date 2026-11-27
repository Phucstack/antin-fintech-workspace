import crypto from "crypto";
import type { UserRole } from "@/lib/types";

const SCRYPT_KEYLEN = 64;
const SCRYPT_COST = 16384;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLELIZATION = 1;

export const SESSION_COOKIE_NAME = "antin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface SessionPayload {
  sub: string;
  email: string;
  role: UserRole;
  iat: number;
  exp: number;
}

function getSessionSecret(): string {
  const configured = process.env.AUTH_SESSION_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  return "antin-dev-local-session-secret-change-in-production-2026";
}

export function hashPassword(password: string, fixedSaltHex?: string): string {
  const saltHex = fixedSaltHex ?? crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, saltHex, SCRYPT_KEYLEN, {
    N: SCRYPT_COST,
    r: SCRYPT_BLOCK_SIZE,
    p: SCRYPT_PARALLELIZATION,
  });
  return `scrypt$${saltHex}$${derived.toString("hex")}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, saltHex, expectedHex] = parts;
  if (!saltHex || !expectedHex) {
    return false;
  }
  try {
    const derived = crypto.scryptSync(password, saltHex, SCRYPT_KEYLEN, {
      N: SCRYPT_COST,
      r: SCRYPT_BLOCK_SIZE,
      p: SCRYPT_PARALLELIZATION,
    });
    const expectedBuf = Buffer.from(expectedHex, "hex");
    if (derived.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derived, expectedBuf);
  } catch {
    return false;
  }
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLength = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + "=".repeat(padLength), "base64");
}

function signTokenBody(bodyB64: string): string {
  const hmac = crypto
    .createHmac("sha256", getSessionSecret())
    .update(bodyB64)
    .digest();
  return toBase64Url(hmac);
}

export function createSessionToken(user: {
  id: string;
  email: string;
  role: UserRole;
}): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    sub: user.id,
    email: user.email,
    role: user.role,
    iat: now,
    exp: now + SESSION_TTL_SECONDS,
  };
  const bodyB64 = toBase64Url(JSON.stringify(payload));
  const sigB64 = signTokenBody(bodyB64);
  return `${bodyB64}.${sigB64}`;
}

export function verifySessionToken(token: string): SessionPayload | null {
  if (!token || typeof token !== "string") {
    return null;
  }
  const segments = token.split(".");
  if (segments.length !== 2) {
    return null;
  }
  const [bodyB64, providedSigB64] = segments;
  if (!bodyB64 || !providedSigB64) {
    return null;
  }

  try {
    const expectedSigB64 = signTokenBody(bodyB64);
    const providedBuf = Buffer.from(providedSigB64, "utf8");
    const expectedBuf = Buffer.from(expectedSigB64, "utf8");
    if (providedBuf.length !== expectedBuf.length) {
      return null;
    }
    if (!crypto.timingSafeEqual(providedBuf, expectedBuf)) {
      return null;
    }

    const decoded = JSON.parse(
      fromBase64Url(bodyB64).toString("utf8")
    ) as Partial<SessionPayload>;

    if (
      typeof decoded.sub !== "string" ||
      typeof decoded.email !== "string" ||
      (decoded.role !== "consumer" && decoded.role !== "secops_analyst") ||
      typeof decoded.exp !== "number"
    ) {
      return null;
    }

    const now = Math.floor(Date.now() / 1000);
    if (decoded.exp <= now) {
      return null;
    }

    return {
      sub: decoded.sub,
      email: decoded.email,
      role: decoded.role,
      iat: typeof decoded.iat === "number" ? decoded.iat : now,
      exp: decoded.exp,
    };
  } catch {
    return null;
  }
}

function canonicalizeValue(value: unknown): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(canonicalizeValue);
  }
  const sortedKeys = Object.keys(value as Record<string, unknown>).sort();
  const out: Record<string, unknown> = {};
  for (const key of sortedKeys) {
    const v = (value as Record<string, unknown>)[key];
    if (v !== undefined) {
      out[key] = canonicalizeValue(v);
    }
  }
  return out;
}

export function sha256Canonical(payload: unknown): string {
  const canonicalJson = JSON.stringify(canonicalizeValue(payload));
  return crypto.createHash("sha256").update(canonicalJson, "utf8").digest("hex");
}

export function shouldUseSecureCookie(req?: Request): boolean {
  if (process.env.VERCEL === "1") {
    return true;
  }
  if (req) {
    const forwardedProto = req.headers
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    if (forwardedProto === "https") {
      return true;
    }
    if (forwardedProto === "http") {
      return false;
    }
    if (req.url.startsWith("https://")) {
      return true;
    }
    if (req.url.startsWith("http://")) {
      return false;
    }
  }
  return process.env.NODE_ENV === "production";
}

export function buildSessionCookieHeader(token: string, req?: Request): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${token}`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (shouldUseSecureCookie(req)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}

export function buildClearSessionCookieHeader(req?: Request): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    "HttpOnly",
    "SameSite=Lax",
    "Path=/",
    "Max-Age=0",
  ];
  if (shouldUseSecureCookie(req)) {
    parts.push("Secure");
  }
  return parts.join("; ");
}
