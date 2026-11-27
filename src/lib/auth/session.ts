import { NextResponse } from "next/server";
import { findUserById, recordSecurityEvent, toAuthUser, type DbUser } from "@/lib/db";
import type { AuthUser } from "@/lib/types";
import { SESSION_COOKIE_NAME, verifySessionToken } from "./crypto";

export function extractClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "127.0.0.1";
}

export function extractCookieValue(req: Request, name: string): string | null {
  const cookieHeader = req.headers.get("cookie");
  if (!cookieHeader) {
    return null;
  }
  const pairs = cookieHeader.split(";");
  for (const pair of pairs) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function getSessionDbUser(req: Request): Promise<DbUser | null> {
  const token = extractCookieValue(req, SESSION_COOKIE_NAME);
  if (!token) {
    return null;
  }
  const payload = verifySessionToken(token);
  if (!payload) {
    return null;
  }
  const dbUser = await findUserById(payload.sub);
  if (!dbUser) {
    return null;
  }
  if (dbUser.email.toLowerCase() !== payload.email.toLowerCase()) {
    return null;
  }
  return dbUser;
}

export async function getSessionUser(req: Request): Promise<AuthUser | null> {
  const dbUser = await getSessionDbUser(req);
  return dbUser ? toAuthUser(dbUser) : null;
}

export type AuthGuardResult =
  | { ok: true; user: AuthUser; dbUser: DbUser }
  | { ok: false; response: NextResponse };

export async function requireAuth(req: Request): Promise<AuthGuardResult> {
  const dbUser = await getSessionDbUser(req);
  if (!dbUser) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error: "Phiên đăng nhập không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.",
        },
        { status: 401 }
      ),
    };
  }
  return { ok: true, user: toAuthUser(dbUser), dbUser };
}

export async function requireSecOps(req: Request): Promise<AuthGuardResult> {
  const auth = await requireAuth(req);
  if (!auth.ok) {
    return auth;
  }

  if (auth.user.role !== "secops_analyst") {
    let endpoint = "/api/secops";
    try {
      endpoint = new URL(req.url).pathname;
    } catch {
      // Keep default endpoint label
    }

    await recordSecurityEvent({
      eventType: "RBAC_FORBIDDEN_ACCESS",
      severity: "HIGH",
      actorEmail: auth.user.email,
      sourceIp: extractClientIp(req),
      endpoint,
      detailVi: `Tài khoản vai trò ${auth.user.role} (${auth.user.email}) cố truy cập tài nguyên chỉ dành cho chuyên viên Fintech SecOps tại ${endpoint}.`,
      blocked: true,
    });

    return {
      ok: false,
      response: NextResponse.json(
        {
          ok: false,
          error:
            "Truy cập bị từ chối (403 Forbidden): Khu vực này chỉ dành cho vai trò chuyên viên Fintech SecOps.",
          requiredRole: "secops_analyst",
          currentRole: auth.user.role,
        },
        { status: 403 }
      ),
    };
  }

  return auth;
}
