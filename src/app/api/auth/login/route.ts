import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSessionCookieHeader,
  checkSlidingWindowRateLimit,
  createSessionToken,
  extractClientIp,
  verifyPassword,
} from "@/lib/auth";
import {
  findUserByEmail,
  recordAuditLog,
  recordSecurityEvent,
  toAuthUser,
} from "@/lib/db";

const LoginSchema = z.object({
  email: z.string().trim().email("Email không hợp lệ."),
  password: z.string().min(1, "Vui lòng nhập mật khẩu."),
});

export async function POST(req: Request): Promise<NextResponse> {
  const clientIp = extractClientIp(req);
  const rl = checkSlidingWindowRateLimit({
    bucketKey: `login:${clientIp}`,
    limit: 20,
    windowMs: 60_000,
  });

  if (!rl.allowed) {
    await recordSecurityEvent({
      eventType: "RATE_LIMIT_EXCEEDED",
      severity: "HIGH",
      actorEmail: null,
      sourceIp: clientIp,
      endpoint: "/api/auth/login",
      detailVi: `Vượt ngưỡng tốc độ đăng nhập từ IP ${clientIp}. Yêu cầu tạm chặn trong ${rl.retryAfterSeconds} giây.`,
      blocked: true,
    });
    return NextResponse.json(
      {
        ok: false,
        error: `Bạn đã thử đăng nhập quá nhiều lần. Vui lòng thử lại sau ${rl.retryAfterSeconds} giây.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rl.retryAfterSeconds) },
      }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Dữ liệu JSON không hợp lệ." },
      { status: 400 }
    );
  }

  const parsed = LoginSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Thông tin đăng nhập chưa hợp lệ.",
      },
      { status: 400 }
    );
  }

  const normalizedEmail = parsed.data.email.toLowerCase();
  const user = await findUserByEmail(normalizedEmail);

  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    await recordSecurityEvent({
      eventType: "LOGIN_FAILED",
      severity: "MEDIUM",
      actorEmail: normalizedEmail,
      sourceIp: clientIp,
      endpoint: "/api/auth/login",
      detailVi: `Đăng nhập thất bại cho email ${normalizedEmail} từ IP ${clientIp}.`,
      blocked: true,
    });
    return NextResponse.json(
      { ok: false, error: "Email hoặc mật khẩu không chính xác." },
      { status: 401 }
    );
  }

  const authUser = toAuthUser(user);
  const token = createSessionToken(authUser);

  await recordAuditLog({
    actorEmail: authUser.email,
    actorRole: authUser.role,
    action: "USER_LOGIN",
    targetId: authUser.id,
    detailVi: `Đăng nhập thành công vào phiên làm việc AnTín (${authUser.role}) từ IP ${clientIp}.`,
  });

  const response = NextResponse.json(
    { ok: true, user: authUser },
    { status: 200 }
  );
  response.headers.set("Set-Cookie", buildSessionCookieHeader(token, req));
  return response;
}
