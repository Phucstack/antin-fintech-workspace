"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Compass,
  Eye,
  EyeSlash,
  Key,
  ShieldCheck,
  SignIn,
  UserPlus,
  Wallet,
  WarningCircle,
} from "@phosphor-icons/react";
import type { AuthUser } from "@/lib/types";
import { useAppShell } from "@/components/ThemeProvider";
import { FadeIn } from "@/components/MotionPrimitives";

type AuthTab = "login" | "register";

const JUDGE_ACCOUNTS = [
  {
    name: "Nguyễn Minh Anh",
    roleLabel: "Khách hàng cá nhân",
    email: "minhanh@antin.vn",
    password: "AnTinDemo#2026",
    targetPath: "/consumer",
    summary:
      "Ví Sổ cái kép 24.500.000 đ, Lá chắn Chống Lừa Đảo đa phương thức và Trợ lý mua sắm AI.",
    icon: Wallet,
  },
  {
    name: "Trần Quốc Bảo",
    roleLabel: "Chuyên viên Fintech SecOps",
    email: "quocbao@antin.vn",
    password: "SecOpsDemo#2026",
    targetPath: "/secops",
    summary:
      "Hàng đợi điều tra AI, Đồ thị truy vết liên đới, mô phỏng tấn công và phê duyệt luật chặn toàn hệ thống.",
    icon: ShieldCheck,
  },
];

export default function LoginPage() {
  const router = useRouter();
  const { setUser, setGuideOpen } = useAppShell();
  const [tab, setTab] = useState<AuthTab>("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [quickLoginEmail, setQuickLoginEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const performLogin = async (
    targetEmail: string,
    targetPassword: string,
    preferredRoute?: string
  ) => {
    setError(null);
    const res = await fetch("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({
        email: targetEmail.trim(),
        password: targetPassword,
      }),
    });

    const payload = (await res.json().catch(() => ({}))) as {
      user?: AuthUser;
      error?: string;
    };

    if (!res.ok || !payload.user) {
      throw new Error(
        payload.error || "Email hoặc mật khẩu chưa chính xác. Vui lòng thử lại."
      );
    }

    setUser(payload.user);
    const destination =
      preferredRoute ||
      (payload.user.role === "secops_analyst" ? "/secops" : "/consumer");
    router.push(destination);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError("Vui lòng nhập đầy đủ địa chỉ email và mật khẩu.");
      return;
    }

    if (tab === "register" && fullName.trim().length < 2) {
      setError("Vui lòng nhập họ tên đầy đủ (tối thiểu 2 ký tự).");
      return;
    }

    setSubmitting(true);
    try {
      if (tab === "login") {
        await performLogin(email, password);
      } else {
        const res = await fetch("/api/auth/register", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify({
            fullName: fullName.trim(),
            email: email.trim(),
            password,
          }),
        });
        const payload = (await res.json().catch(() => ({}))) as {
          user?: AuthUser;
          error?: string;
        };
        if (!res.ok || !payload.user) {
          throw new Error(
            payload.error ||
              "Không thể tạo tài khoản mới. Vui lòng kiểm tra thông tin."
          );
        }
        setUser(payload.user);
        router.push("/consumer");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Đã có lỗi xảy ra khi kết nối máy chủ."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickLogin = async (account: (typeof JUDGE_ACCOUNTS)[number]) => {
    setError(null);
    setQuickLoginEmail(account.email);
    try {
      await performLogin(account.email, account.password, account.targetPath);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể đăng nhập nhanh lúc này."
      );
    } finally {
      setQuickLoginEmail(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 md:py-14 lg:px-8">
      <FadeIn>
        <div className="mb-8 max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-ink sm:text-4xl">
            Đăng nhập vào AnTín
          </h1>
          <p className="mt-2 text-base text-slate-muted">
            Sử dụng tài khoản cá nhân hoặc chọn truy cập 1 chạm dành cho Ban
            Giám Khảo để kiểm thử cả hai không gian.
          </p>
        </div>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          <section className="surface-card rounded-2xl p-6 sm:p-8 lg:col-span-6">
            <div
              role="tablist"
              aria-label="Chế độ xác thực"
              className="grid grid-cols-2 gap-1 rounded-xl border border-hairline bg-subtle p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "login"}
                onClick={() => {
                  setTab("login");
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition-colors ${
                  tab === "login"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-slate-muted hover:text-ink"
                }`}
              >
                <SignIn size={16} weight="bold" />
                <span>Đăng nhập</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "register"}
                onClick={() => {
                  setTab("register");
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-semibold transition-colors ${
                  tab === "register"
                    ? "bg-surface text-ink shadow-xs"
                    : "text-slate-muted hover:text-ink"
                }`}
              >
                <UserPlus size={16} weight="bold" />
                <span>Đăng ký tài khoản mới</span>
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              {tab === "register" && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-fullname"
                    className="block text-sm font-semibold text-ink"
                  >
                    Họ và tên
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ví dụ: Lê Thảo Vy"
                    className="input-field"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email"
                  className="block text-sm font-semibold text-ink"
                >
                  Địa chỉ Email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tenban@antin.vn"
                  className="input-field"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-semibold text-ink"
                >
                  Mật khẩu
                </label>
                <div className="relative">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete={
                      tab === "login" ? "current-password" : "new-password"
                    }
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      tab === "login"
                        ? "Nhập mật khẩu của bạn"
                        : "Tối thiểu 8 ký tự"
                    }
                    className="input-field pr-11"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
                    className="absolute right-2.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-muted hover:bg-subtle hover:text-ink"
                  >
                    {showPassword ? <EyeSlash size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {tab === "register" && (
                  <p className="text-xs text-slate-muted">
                    Tài khoản đăng ký mới được khởi tạo vai trò Khách hàng với
                    sổ cái kép riêng biệt và mật khẩu băm scrypt có muối ngẫu
                    nhiên.
                  </p>
                )}
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-risk-critical/40 bg-risk-critical-soft p-3.5 text-sm text-risk-critical"
                >
                  <WarningCircle
                    size={19}
                    weight="fill"
                    className="mt-0.5 shrink-0"
                  />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || quickLoginEmail !== null}
                className="btn-primary w-full py-3 text-sm"
              >
                <span>
                  {submitting
                    ? "Đang xác thực..."
                    : tab === "login"
                      ? "Đăng nhập an toàn"
                      : "Tạo tài khoản và vào ví"}
                </span>
                <ArrowRight size={16} weight="bold" />
              </button>
            </form>
          </section>

          <section className="space-y-4 lg:col-span-6">
            <div className="rounded-2xl border border-emerald-brand/25 bg-emerald-soft/60 p-5 sm:p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold tracking-tight text-ink">
                    Đăng nhập nhanh cho Ban Giám Khảo (1 chạm)
                  </h2>
                  <p className="mt-1 text-sm text-slate-muted">
                    Gọi trực tiếp API xác thực thật, cấp cookie phiên ký
                    HMAC-SHA256 và chuyển thẳng tới không gian tương ứng.
                  </p>
                </div>
                <Key
                  size={24}
                  weight="duotone"
                  className="shrink-0 text-emerald-brand"
                />
              </div>

              <div className="mt-5 space-y-3.5">
                {JUDGE_ACCOUNTS.map((account) => {
                  const Icon = account.icon;
                  const isLoading = quickLoginEmail === account.email;
                  return (
                    <div
                      key={account.email}
                      className="rounded-2xl border border-hairline bg-surface p-5 shadow-xs transition-colors hover:border-emerald-brand/50"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
                            <Icon size={22} weight="duotone" />
                          </div>
                          <div>
                            <h3 className="text-base font-bold text-ink">
                              {account.name}
                            </h3>
                            <p className="text-xs font-semibold text-emerald-brand">
                              Vai trò: {account.roleLabel}
                            </p>
                          </div>
                        </div>
                      </div>

                      <p className="mt-3 text-sm leading-relaxed text-slate-muted">
                        {account.summary}
                      </p>

                      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-subtle px-3 py-2 font-mono text-xs text-slate-muted">
                        <span>Email: {account.email}</span>
                        <span>Mật khẩu: {account.password}</span>
                      </div>

                      <button
                        type="button"
                        disabled={submitting || quickLoginEmail !== null}
                        onClick={() => handleQuickLogin(account)}
                        className="btn-primary mt-4 w-full py-2.5 text-sm"
                      >
                        <span>
                          {isLoading
                            ? "Đang đăng nhập..."
                            : `Vào nhanh với tài khoản ${account.name}`}
                        </span>
                        <ArrowRight size={16} weight="bold" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4">
              <p className="text-sm text-slate-muted">
                Cần lộ trình kiểm thử nhanh 4 bước cho Ban Giám Khảo?
              </p>
              <button
                type="button"
                onClick={() => setGuideOpen(true)}
                className="btn-secondary px-4 py-2 text-xs"
              >
                <Compass
                  size={16}
                  weight="duotone"
                  className="text-emerald-brand"
                />
                <span>Mở hướng dẫn 3 phút</span>
              </button>
            </div>
          </section>
        </div>
      </FadeIn>
    </div>
  );
}
