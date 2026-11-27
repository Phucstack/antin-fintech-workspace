"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Compass,
  List,
  Moon,
  ShieldCheck,
  SignIn,
  SignOut,
  Sun,
  UserCircle,
  X,
} from "@phosphor-icons/react";
import { BrandMark } from "@/components/BrandMark";
import { useAppShell } from "@/components/ThemeProvider";

const NAV_ITEMS = [
  { href: "/", label: "Trang chủ" },
  { href: "/consumer", label: "Người dùng" },
  { href: "/secops", label: "Fintech SecOps" },
];

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme, setGuideOpen, user, authLoading, logout } =
    useAppShell();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setMobileOpen(false);
      router.push("/login");
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-hairline bg-surface/92 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <div className="flex items-center gap-6">
          <Link
            href="/"
            className="flex items-center rounded-xl py-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-brand"
            aria-label="AnTín Trang chủ"
          >
            <BrandMark />
          </Link>

          <nav
            aria-label="Điều hướng chính"
            className="hidden items-center gap-1 md:flex"
          >
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`whitespace-nowrap rounded-xl px-3.5 py-2 text-sm font-medium transition-colors ${
                    active
                      ? "bg-emerald-soft text-emerald-brand font-semibold"
                      : "text-slate-muted hover:bg-subtle hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="hidden items-center gap-2.5 md:flex">
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="btn-secondary px-3 py-1.5 text-sm"
          >
            <Compass size={17} weight="duotone" className="text-emerald-brand" />
            <span>Hướng dẫn 3 phút</span>
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark"
                ? "Chuyển sang giao diện sáng"
                : "Chuyển sang giao diện tối"
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-hairline bg-surface text-slate-muted transition-colors hover:border-emerald-brand hover:bg-subtle hover:text-ink"
          >
            {theme === "dark" ? (
              <Sun size={18} weight="duotone" />
            ) : (
              <Moon size={18} weight="duotone" />
            )}
          </button>

          {authLoading ? (
            <div className="h-9 w-28 animate-pulse rounded-xl bg-subtle" />
          ) : user ? (
            <div className="flex items-center gap-2">
              <Link
                href={user.role === "secops_analyst" ? "/secops" : "/consumer"}
                className="flex items-center gap-2 rounded-xl border border-hairline bg-subtle/70 px-2.5 py-1.5 transition-colors hover:border-emerald-brand"
              >
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-brand text-xs font-bold text-white dark:text-[#041510]">
                  {user.avatarInitials}
                </span>
                <span className="max-w-[130px] truncate text-xs font-semibold text-ink">
                  {user.fullName}
                </span>
                <span className="rounded-md bg-emerald-soft px-1.5 py-0.5 text-[11px] font-semibold text-emerald-brand">
                  {user.role === "secops_analyst" ? "SecOps" : "Khách hàng"}
                </span>
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                disabled={loggingOut}
                aria-label="Đăng xuất"
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-hairline bg-surface px-3 text-sm font-medium text-slate-muted transition-colors hover:border-risk-critical/50 hover:text-risk-critical"
              >
                <SignOut size={16} />
                <span className="hidden lg:inline">Đăng xuất</span>
              </button>
            </div>
          ) : (
            <Link href="/login" className="btn-primary px-4 py-2 text-sm">
              <SignIn size={16} weight="bold" />
              <span>Đăng nhập</span>
            </Link>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={
              theme === "dark"
                ? "Chuyển sang giao diện sáng"
                : "Chuyển sang giao diện tối"
            }
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-hairline bg-surface text-slate-muted"
          >
            {theme === "dark" ? (
              <Sun size={18} weight="duotone" />
            ) : (
              <Moon size={18} weight="duotone" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? "Đóng menu" : "Mở menu"}
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-hairline bg-surface text-ink"
          >
            {mobileOpen ? <X size={20} /> : <List size={20} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="border-b border-hairline bg-surface px-4 pb-5 pt-3 shadow-lg md:hidden">
          <nav className="flex flex-col gap-1" aria-label="Điều hướng di động">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/"
                  ? pathname === "/"
                  : pathname?.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                    active
                      ? "bg-emerald-soft text-emerald-brand font-semibold"
                      : "text-slate-muted hover:bg-subtle hover:text-ink"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="mt-3 flex flex-col gap-2 border-t border-hairline pt-3">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setGuideOpen(true);
              }}
              className="btn-secondary w-full py-2.5 text-sm"
            >
              <Compass size={17} weight="duotone" className="text-emerald-brand" />
              <span>Hướng dẫn 3 phút</span>
            </button>

            {user ? (
              <div className="flex items-center justify-between rounded-xl border border-hairline bg-subtle p-3">
                <div className="flex items-center gap-2.5">
                  {user.role === "secops_analyst" ? (
                    <ShieldCheck
                      size={22}
                      weight="duotone"
                      className="text-emerald-brand"
                    />
                  ) : (
                    <UserCircle
                      size={22}
                      weight="duotone"
                      className="text-emerald-brand"
                    />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-ink">
                      {user.fullName}
                    </p>
                    <p className="text-xs text-slate-muted">{user.title}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  disabled={loggingOut}
                  className="rounded-lg border border-hairline bg-surface px-3 py-1.5 text-xs font-semibold text-risk-critical"
                >
                  Đăng xuất
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                onClick={() => setMobileOpen(false)}
                className="btn-primary w-full py-2.5 text-sm"
              >
                <SignIn size={16} weight="bold" />
                <span>Đăng nhập</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
