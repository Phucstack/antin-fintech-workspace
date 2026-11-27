"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowCounterClockwise,
  ArrowRight,
  ChatCircleDots,
  CheckCircle,
  LockKey,
  Scales,
  ShieldCheck,
  SignIn,
  Wallet,
  WarningCircle,
} from "@phosphor-icons/react";
import type { ConsumerOverviewResponse } from "@/lib/types";
import { useAppShell } from "@/components/ThemeProvider";
import { FadeIn } from "@/components/MotionPrimitives";
import { formatVnd } from "@/components/shared/formatters";
import { ScamShieldPanel } from "@/components/consumer/ScamShieldPanel";
import { AssistantCopilotPanel } from "@/components/consumer/AssistantCopilotPanel";
import { WalletTransferPanel } from "@/components/consumer/WalletTransferPanel";

type ConsumerTab = "shield" | "copilot" | "wallet";

export default function ConsumerWorkspacePage() {
  const { setUser } = useAppShell();
  const [overview, setOverview] = useState<ConsumerOverviewResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [unauthorized, setUnauthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ConsumerTab>("shield");
  const [resetting, setResetting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const fetchOverview = useCallback(async () => {
    setError(null);
    try {
      const res = await fetch("/api/consumer/overview", {
        method: "GET",
        credentials: "same-origin",
        cache: "no-store",
      });
      if (res.status === 401) {
        setUnauthorized(true);
        setOverview(null);
        return;
      }
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(
          body.error || "Không thể tải dữ liệu Không gian Người dùng."
        );
      }
      const data = (await res.json()) as ConsumerOverviewResponse;
      setUnauthorized(false);
      setOverview(data);
      if (data.user) {
        setUser(data.user);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Lỗi kết nối máy chủ khi tải dữ liệu ví."
      );
    } finally {
      setLoading(false);
    }
  }, [setUser]);

  useEffect(() => {
    void fetchOverview();
  }, [fetchOverview]);

  const handleResetDemo = async () => {
    setResetting(true);
    setToast(null);
    try {
      const res = await fetch("/api/demo/reset", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!res.ok) {
        throw new Error("Không thể đặt lại dữ liệu demo.");
      }
      await fetchOverview();
      setToast("Đã khôi phục sạch toàn bộ dữ liệu demo ban đầu.");
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Đặt lại dữ liệu thất bại."
      );
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-28 animate-pulse rounded-2xl bg-subtle" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="h-24 animate-pulse rounded-2xl bg-subtle" />
          <div className="h-24 animate-pulse rounded-2xl bg-subtle" />
          <div className="h-24 animate-pulse rounded-2xl bg-subtle" />
          <div className="h-24 animate-pulse rounded-2xl bg-subtle" />
        </div>
        <div className="h-96 animate-pulse rounded-2xl bg-subtle" />
      </div>
    );
  }

  if (unauthorized) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <div className="surface-card rounded-2xl p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-soft text-emerald-brand">
            <LockKey size={28} weight="duotone" />
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink">
            Vui lòng đăng nhập để mở Không gian Người dùng
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-muted">
            Phiên làm việc hiện chưa được xác thực. Sử dụng nút đăng nhập nhanh
            1 chạm cho tài khoản Nguyễn Minh Anh để bắt đầu trải nghiệm.
          </p>
          <div className="mt-6 flex justify-center">
            <Link href="/login" className="btn-primary px-6 py-3 text-sm">
              <SignIn size={17} weight="bold" />
              <span>Đến trang Đăng nhập 1 chạm</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (error && !overview) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <div className="surface-card rounded-2xl p-8 text-center">
          <WarningCircle
            size={36}
            weight="duotone"
            className="mx-auto text-risk-critical"
          />
          <h1 className="mt-4 text-xl font-bold text-ink">
            Không thể tải Không gian Người dùng
          </h1>
          <p className="mt-2 text-sm text-slate-muted">{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchOverview();
            }}
            className="btn-primary mt-6 px-5 py-2.5 text-sm"
          >
            Thử tải lại
          </button>
        </div>
      </div>
    );
  }

  if (!overview) return null;

  const budgetPercent =
    overview.wallet.monthlyBudgetVnd > 0
      ? Math.round(
          (overview.wallet.monthlySpentVnd / overview.wallet.monthlyBudgetVnd) *
            100
        )
      : 0;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <FadeIn>
        <div className="flex flex-col gap-4 border-b border-hairline pb-6 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-brand">
              Không gian Tài chính & An ninh Cá nhân
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Xin chào, {overview.user.fullName}
            </h1>
            <p className="mt-1 text-sm text-slate-muted">
              Mã ví sổ cái:{" "}
              <span className="font-mono text-ink">
                {overview.wallet.accountCode}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/secops" className="btn-secondary px-4 py-2 text-xs">
              <span>Chuyển sang Fintech SecOps</span>
              <ArrowRight size={15} weight="bold" />
            </Link>
            <button
              type="button"
              disabled={resetting}
              onClick={handleResetDemo}
              className="btn-secondary px-4 py-2 text-xs"
            >
              <ArrowCounterClockwise size={15} />
              <span>{resetting ? "Đang đặt lại..." : "Đặt lại Demo"}</span>
            </button>
          </div>
        </div>

        {toast && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-brand/35 bg-emerald-soft px-4 py-3 text-xs font-semibold text-emerald-brand">
            <CheckCircle size={17} weight="fill" />
            <span>{toast}</span>
          </div>
        )}

        <section
          aria-label="Tóm tắt tài chính và an ninh"
          className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="surface-card rounded-2xl p-5">
            <p className="text-xs font-semibold text-slate-muted">
              Số dư Ví Sổ Cái Kép
            </p>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-ink">
              {formatVnd(overview.wallet.balanceVnd)}
            </p>
            <p className="mt-1.5 text-xs text-slate-muted">
              Khả dụng ngay cho thanh toán an toàn
            </p>
          </div>

          <div className="surface-card rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-muted">
                Kiểm chứng Sổ cái kép
              </p>
              <Scales
                size={18}
                weight="duotone"
                className="text-emerald-brand"
              />
            </div>
            <div className="mt-2.5">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${
                  overview.wallet.ledgerBalanced
                    ? "bg-emerald-soft text-emerald-brand"
                    : "bg-risk-critical-soft text-risk-critical"
                }`}
              >
                <CheckCircle size={14} weight="fill" />
                <span>
                  {overview.wallet.ledgerBalanced
                    ? "Sổ cái kép: Cân bằng (Nợ = Có)"
                    : "Cảnh báo lệch sổ cái"}
                </span>
              </span>
            </div>
            <p className="mt-2 font-mono text-[11px] tabular-nums text-slate-muted">
              Nợ {formatVnd(overview.wallet.totalDebitsVnd)} | Có{" "}
              {formatVnd(overview.wallet.totalCreditsVnd)}
            </p>
          </div>

          <div className="surface-card rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-muted">
                Chi tiêu tháng này
              </p>
              <span
                className={`font-mono text-xs font-bold tabular-nums ${
                  budgetPercent >= 90
                    ? "text-risk-critical"
                    : budgetPercent >= 75
                      ? "text-risk-caution"
                      : "text-emerald-brand"
                }`}
              >
                {budgetPercent}%
              </span>
            </div>
            <p className="mt-2 font-mono text-xl font-bold tabular-nums text-ink">
              {formatVnd(overview.wallet.monthlySpentVnd)}
            </p>
            <p className="mt-1 font-mono text-[11px] tabular-nums text-slate-muted">
              Hạn mức: {formatVnd(overview.wallet.monthlyBudgetVnd)}
            </p>
          </div>

          <div className="surface-card rounded-2xl p-5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-muted">
                Lá chắn SecOps đang bảo vệ
              </p>
              <ShieldCheck
                size={18}
                weight="duotone"
                className="text-emerald-brand"
              />
            </div>
            <p className="mt-2 font-mono text-2xl font-bold tabular-nums text-emerald-brand">
              {overview.activeRulesCount} luật
            </p>
            <p className="mt-1 text-xs text-slate-muted">
              Đã chặn{" "}
              <span className="font-mono font-semibold tabular-nums text-ink">
                {overview.blockedThreatsCount}
              </span>{" "}
              mối đe dọa toàn hệ thống
            </p>
          </div>
        </section>

        <div
          role="tablist"
          aria-label="Các chức năng Không gian Người dùng"
          className="mt-6 flex flex-wrap gap-2 border-b border-hairline pb-3"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "shield"}
            onClick={() => setActiveTab("shield")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
              activeTab === "shield"
                ? "bg-emerald-brand text-white dark:text-[#041510]"
                : "border border-hairline bg-surface text-slate-muted hover:border-emerald-brand/50 hover:text-ink"
            }`}
          >
            <ShieldCheck size={18} weight="duotone" />
            <span>Lá Chắn Chống Lừa Đảo</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "copilot"}
            onClick={() => setActiveTab("copilot")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
              activeTab === "copilot"
                ? "bg-emerald-brand text-white dark:text-[#041510]"
                : "border border-hairline bg-surface text-slate-muted hover:border-emerald-brand/50 hover:text-ink"
            }`}
          >
            <ChatCircleDots size={18} weight="duotone" />
            <span>Trợ lý AI Mua sắm & Tài chính</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "wallet"}
            onClick={() => setActiveTab("wallet")}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
              activeTab === "wallet"
                ? "bg-emerald-brand text-white dark:text-[#041510]"
                : "border border-hairline bg-surface text-slate-muted hover:border-emerald-brand/50 hover:text-ink"
            }`}
          >
            <Wallet size={18} weight="duotone" />
            <span>Ví Sổ Cái Kép & Chuyển Tiền An Toàn</span>
          </button>
        </div>

        <div className="mt-6">
          {activeTab === "shield" && (
            <ScamShieldPanel
              recentScans={overview.recentScans}
              onRefreshOverview={fetchOverview}
            />
          )}
          {activeTab === "copilot" && (
            <AssistantCopilotPanel onRefreshOverview={fetchOverview} />
          )}
          {activeTab === "wallet" && (
            <WalletTransferPanel
              categories={overview.categories}
              recentTransactions={overview.recentTransactions}
              recentScans={overview.recentScans}
              onRefreshOverview={fetchOverview}
            />
          )}
        </div>
      </FadeIn>
    </div>
  );
}
