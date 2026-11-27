import crypto from "crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildSessionCookieHeader,
  createSessionToken,
  extractClientIp,
  hashPassword,
} from "@/lib/auth";
import {
  DEFAULT_BUDGET_LIMITS,
  generateId,
  mutateDbState,
  toAuthUser,
  type DbUser,
} from "@/lib/db";
import { createOpeningWalletInState } from "@/lib/fintech";

const RegisterSchema = z.object({
  email: z.string().trim().email("Địa chỉ email không hợp lệ."),
  password: z
    .string()
    .min(8, "Mật khẩu phải có tối thiểu 8 ký tự.")
    .max(128, "Mật khẩu quá dài."),
  fullName: z
    .string()
    .trim()
    .min(2, "Họ và tên phải có ít nhất 2 ký tự.")
    .max(80, "Họ và tên tối đa 80 ký tự."),
});

function buildAvatarInitials(fullName: string): string {
  const words = fullName
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "AT";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  const first = words[words.length - 2]?.[0] ?? "A";
  const last = words[words.length - 1]?.[0] ?? "T";
  return `${first}${last}`.toUpperCase();
}

export async function POST(req: Request): Promise<NextResponse> {
  const clientIp = extractClientIp(req);

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Dữ liệu JSON không hợp lệ." },
      { status: 400 }
    );
  }

  const parsed = RegisterSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Thông tin đăng ký chưa hợp lệ.",
      },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();
  const fullName = parsed.data.fullName;

  const outcome = await mutateDbState((state) => {
    const exists = state.users.some((u) => u.email.toLowerCase() === email);
    if (exists) {
      return { conflict: true as const };
    }

    const userId = generateId("usr");
    const walletSuffix = crypto.randomBytes(3).toString("hex").toUpperCase();
    const walletAccountCode = `USER_WALLET_${walletSuffix}`;
    const now = new Date().toISOString();

    // Public self-registration ALWAYS assigns least-privilege consumer role
    const newUser: DbUser = {
      id: userId,
      email,
      passwordHash: hashPassword(parsed.data.password),
      fullName,
      role: "consumer",
      title: "Khách hàng cá nhân",
      avatarInitials: buildAvatarInitials(fullName),
      walletAccountCode,
      budgetLimits: { ...DEFAULT_BUDGET_LIMITS },
      createdAt: now,
    };

    state.users.push(newUser);
    createOpeningWalletInState({
      state,
      userId,
      walletAccountCode,
      openingBalanceVnd: 10_000_000,
      ownerFullName: fullName,
    });

    state.auditLogs.unshift({
      id: generateId("aud"),
      actorEmail: email,
      actorRole: "consumer",
      action: "USER_REGISTERED",
      targetId: userId,
      detailVi: `Đăng ký tài khoản khách hàng mới ${fullName} (${email}) từ IP ${clientIp} và khởi tạo ví sổ cái kép 10.000.000 VND.`,
      createdAt: now,
    });

    return { conflict: false as const, user: toAuthUser(newUser) };
  });

  if (outcome.conflict) {
    return NextResponse.json(
      { ok: false, error: "Email này đã được đăng ký trên hệ thống AnTín." },
      { status: 409 }
    );
  }

  const token = createSessionToken(outcome.user);
  const response = NextResponse.json(
    { ok: true, user: outcome.user },
    { status: 201 }
  );
  response.headers.set("Set-Cookie", buildSessionCookieHeader(token, req));
  return response;
}
