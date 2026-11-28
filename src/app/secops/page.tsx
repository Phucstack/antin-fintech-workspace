"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowCounterClockwise,
  ArrowRight,
  Brain,
  CheckCircle,
  Cpu,
  DeviceMobile,
  Gavel,
  Globe,
  Lightning,
  LockKey,
  Scales,
  ShieldCheck,
  ShieldWarning,
  SignIn,
  WarningCircle,
} from "@phosphor-icons/react";
import type {
  AiTriageReport,
  AuthUser,
  ProposedRuleDraft,
  RiskSeverity,
  SecOpsCase,
  SecOpsDashboardResponse,
  ThreatRule,
  ThreatRuleType,
} from "@/lib/types";
import { useAppShell } from "@/components/ThemeProvider";
import { FadeIn } from "@/components/MotionPrimitives";
import {
  formatDateTime,
  getCaseCategoryLabel,
  getCaseStatusMeta,
  getRuleTypeLabel,
  getSeverityMeta,
} from "@/components/shared/formatters";
import { ThreatGraphPanel } from "@/components/secops/ThreatGraphPanel";
import { RulesAndLogsPanel } from "@/components/secops/RulesAndLogsPanel";

type CaseFilter = "all" | "open" | "mitigated";

export default function SecOpsWorkspacePage() {
  const { setUser } = useAppShell();
  const [dashboard, setDashboard] = useState<SecOpsDashboardResponse | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [authState, setAuthState] = useState<"ok" | "unauth" | "forbidden">(
    "ok"
  );
  const [error, setError] = useState<string | null>(null);
  const [switchingRole, setSwitchingRole] = useState(false);

  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [caseFilter, setCaseFilter] = useState<CaseFilter>("all");

  const [investigating, setInvestigating] = useState(false);
  const [publishingRule, setPublishingRule] = useState(false);
  const [togglingRuleId, setTogglingRuleId] = useState<string | null>(null);
  const [simulatingScenario, setSimulatingScenario] = useState<string | null>(
    null
  );
  const [resetting, setResetting] = useState(false);

  const [banner, setBanner] = useState<{
    tone: "emerald" | "caution" | "critical";
    title: string;
    detail: string;
    showConsumerCta?: boolean;
  } | null>(null);

  const [draftRule, setDraftRule] = useState<ProposedRuleDraft | null>(null);

  const fetchDashboard = useCallback(
    async (preferCaseId?: string) => {
      setError(null);
      try {
        const res = await fetch("/api/secops/dashboard", {
          method: "GET",
          credentials: "same-origin",
          cache: "no-store",
        });

        if (res.status === 401) {
          setAuthState("unauth");
          setDashboard(null);
          return;
        }
        if (res.status === 403) {
          setAuthState("forbidden");
          setDashboard(null);
          return;
        }
        if (!res.ok) {
          const body = (await res.json().catch(() => ({}))) as {
            error?: string;
          };
          throw new Error(
            body.error || "Không thể tải bảng điều khiển Fintech SecOps."
          );
        }

        const data = (await res.json()) as SecOpsDashboardResponse;
        setAuthState("ok");
        setDashboard(data);
        if (data.user) {
          setUser(data.user);
        }

        setSelectedCaseId((prev) => {
          if (preferCaseId && data.cases.some((c) => c.id === preferCaseId)) {
            return preferCaseId;
          }
          if (prev && data.cases.some((c) => c.id === prev)) {
            return prev;
          }
          const firstOpen = data.cases.find(
            (c) => c.status === "OPEN" || c.status === "INVESTIGATING"
          );
          return firstOpen?.id ?? data.cases[0]?.id ?? null;
        });
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Lỗi kết nối máy chủ Trung tâm SecOps."
        );
      } finally {
        setLoading(false);
      }
    },
    [setUser]
  );

  useEffect(() => {
    void fetchDashboard();
  }, [fetchDashboard]);

  const selectedCase: SecOpsCase | null = useMemo(() => {
    if (!dashboard || !selectedCaseId) return null;
    return dashboard.cases.find((c) => c.id === selectedCaseId) ?? null;
  }, [dashboard, selectedCaseId]);

  useEffect(() => {
    if (selectedCase?.aiTriage?.proposedRule) {
      setDraftRule({ ...selectedCase.aiTriage.proposedRule });
    } else if (selectedCase) {
      setDraftRule({
        ruleType: selectedCase.indicatorType,
        pattern: selectedCase.indicatorValue,
        severity: selectedCase.severity,
        reason: `Chặn từ vụ việc ${selectedCase.id}: ${selectedCase.title}`,
      });
    } else {
      setDraftRule(null);
    }
  }, [selectedCase]);

  const filteredCases = useMemo(() => {
    if (!dashboard) return [];
    return dashboard.cases.filter((c) => {
      if (caseFilter === "open") {
        return c.status === "OPEN" || c.status === "INVESTIGATING";
      }
      if (caseFilter === "mitigated") {
        return c.status === "MITIGATED" || c.status === "FALSE_POSITIVE";
      }
      return true;
    });
  }, [caseFilter, dashboard]);

  const handleQuickSecOpsLogin = async () => {
    setSwitchingRole(true);
    setError(null);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          email: "quocbao@antin.vn",
          password: "SecOpsDemo#2026",
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        user?: AuthUser;
        error?: string;
      };
      if (!res.ok || !payload.user) {
        throw new Error(
          payload.error || "Không thể chuyển sang tài khoản SecOps."
        );
      }
      setUser(payload.user);
      setLoading(true);
      await fetchDashboard();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể đăng nhập tài khoản SecOps."
      );
    } finally {
      setSwitchingRole(false);
    }
  };

  const handleInvestigate = async (targetCase: SecOpsCase) => {
    setInvestigating(true);
    setError(null);
    try {
      const res = await fetch(`/api/secops/cases/${targetCase.id}/investigate`, {
        method: "POST",
        credentials: "same-origin",
      });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        case?: SecOpsCase;
        aiTriage?: AiTriageReport;
        error?: string;
      };

      if (!res.ok || !payload.ok) {
        throw new Error(
          payload.error || "Không thể chạy AI Điều tra cho vụ việc này."
        );
      }

      if (payload.aiTriage?.proposedRule) {
        setDraftRule({ ...payload.aiTriage.proposedRule });
      }

      setBanner({
        tone: "emerald",
        title: `Hoàn tất AI Điều tra cho vụ việc ${targetCase.id}`,
        detail:
          "Gemini 2.5 Flash đã dựng chuỗi tấn công và đề xuất mẫu luật chặn. Rà soát và bấm Phê duyệt & Phát hành Luật toàn hệ thống bên dưới.",
      });
      await fetchDashboard(targetCase.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Lỗi khi chạy tác nhân AI Điều tra."
      );
    } finally {
      setInvestigating(false);
    }
  };

  const handlePublishRule = async () => {
    if (!selectedCase || !draftRule) return;
    if (!draftRule.pattern.trim() || !draftRule.reason.trim()) {
      setError("Vui lòng nhập đầy đủ mẫu nhận diện và lý do phát hành luật.");
      return;
    }

    setPublishingRule(true);
    setError(null);
    try {
      const res = await fetch("/api/secops/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          ruleType: draftRule.ruleType,
          pattern: draftRule.pattern.trim(),
          severity: draftRule.severity,
          reason: draftRule.reason.trim(),
          sourceCaseId: selectedCase.id,
        }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        rule?: ThreatRule;
        error?: string;
      };
      if (!res.ok || !payload.ok || !payload.rule) {
        throw new Error(
          payload.error || "Không thể phê duyệt và phát hành luật mới."
        );
      }

      setBanner({
        tone: "emerald",
        title: `Đã phát hành luật ${payload.rule.id} bảo vệ toàn hệ thống`,
        detail: `Mẫu [${getRuleTypeLabel(payload.rule.ruleType)}] "${payload.rule.pattern}" đã chuyển trạng thái ĐANG BẬT. Vụ việc ${selectedCase.id} đã chuyển sang Đã xử lý và ghi nhật ký kiểm toán.`,
        showConsumerCta: true,
      });
      await fetchDashboard(selectedCase.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Lỗi khi phát hành luật chặn."
      );
    } finally {
      setPublishingRule(false);
    }
  };

  const handleToggleRule = async (rule: ThreatRule) => {
    setTogglingRuleId(rule.id);
    setError(null);
    const nextStatus = rule.status === "ACTIVE" ? "DISABLED" : "ACTIVE";
    try {
      const res = await fetch(`/api/secops/rules/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ status: nextStatus }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
      };
      if (!res.ok || !payload.ok) {
        throw new Error(payload.error || "Không thể đổi trạng thái luật.");
      }
      setBanner({
        tone: "emerald",
        title: `Đã cập nhật trạng thái luật ${rule.pattern}`,
        detail:
          nextStatus === "ACTIVE"
            ? "Luật đã được kích hoạt trở lại trên toàn bộ cổng kiểm tra khách hàng."
            : "Luật đã tạm tắt và ghi nhận vào Nhật ký Kiểm toán.",
      });
      await fetchDashboard(selectedCaseId ?? undefined);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Lỗi khi cập nhật trạng thái luật."
      );
    } finally {
      setTogglingRuleId(null);
    }
  };

  const handleSimulateAttack = async (
    scenario: "replay_attack" | "brute_force" | "scam_wave"
  ) => {
    setSimulatingScenario(scenario);
    setError(null);
    try {
      const res = await fetch("/api/secops/simulate-attack", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ scenario }),
      });
      const payload = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        case?: SecOpsCase;
        messageVi?: string;
        error?: string;
      };
      if (!res.ok || !payload.ok) {
        throw new Error(
          payload.error || "Không thể chạy mô phỏng tấn công lúc này."
        );
      }

      setBanner({
        tone: "caution",
        title: "Đã ghi nhận sự cố từ kịch bản Mô phỏng Tấn công An toàn",
        detail:
          payload.messageVi ||
          "Hệ thống đã phát sinh sự kiện an ninh và mở vụ việc mới trên hàng đợi SecOps.",
      });
      await fetchDashboard(payload.case?.id);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Lỗi khi chạy mô phỏng tấn công."
      );
    } finally {
      setSimulatingScenario(null);
    }
  };

  const handleResetDemo = async () => {
    setResetting(true);
    setError(null);
    try {
      const res = await fetch("/api/demo/reset", {
        method: "POST",
        credentials: "same-origin",
      });
      if (!res.ok) {
        throw new Error("Không thể đặt lại dữ liệu demo.");
      }
      setBanner({
        tone: "emerald",
        title: "Đã khôi phục dữ liệu demo gốc",
        detail:
          "Toàn bộ hàng đợi vụ việc, luật chặn, sổ cái kép và nhật ký an ninh đã trở về trạng thái sạch ban đầu.",
      });
      await fetchDashboard();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Không thể đặt lại dữ liệu."
      );
    } finally {
      setResetting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <div className="h-24 animate-pulse rounded-2xl bg-subtle" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-20 animate-pulse rounded-2xl bg-subtle" />
          ))}
        </div>
        <div className="h-[460px] animate-pulse rounded-2xl bg-subtle" />
      </div>
    );
  }

  if (authState === "forbidden") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <FadeIn>
          <div className="surface-card rounded-2xl border-risk-critical/40 p-7 sm:p-8">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-risk-critical-soft text-risk-critical">
                <LockKey size={26} weight="duotone" />
              </div>
              <div>
                <span className="rounded-lg bg-risk-critical-soft px-2.5 py-1 font-mono text-xs font-bold text-risk-critical">
                  HTTP 403 FORBIDDEN
                </span>
                <h1 className="mt-3 text-2xl font-bold tracking-tight text-ink">
                  Cơ chế Bảo vệ Phân quyền RBAC (403 Forbidden)
                </h1>
                <p className="mt-2 text-sm leading-relaxed text-slate-muted">
                  Bạn đang đăng nhập bằng tài khoản Khách hàng cá nhân. API{" "}
                  <span className="font-mono text-ink">
                    GET /api/secops/dashboard
                  </span>{" "}
                  đã từ chối truy cập ở tầng máy chủ với mã 403 và tự động ghi
                  lại một sự kiện an ninh vượt quyền vào Nhật ký SecOps.
                </p>
              </div>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-risk-critical/40 bg-risk-critical-soft px-3.5 py-2.5 text-xs text-risk-critical">
                {error}
              </div>
            )}

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={switchingRole}
                onClick={handleQuickSecOpsLogin}
                className="btn-primary px-5 py-3 text-sm"
              >
                <ShieldCheck size={18} weight="bold" />
                <span>
                  {switchingRole
                    ? "Đang chuyển sang tài khoản SecOps..."
                    : "Chuyển nhanh 1 chạm sang Trần Quốc Bảo (SecOps)"}
                </span>
              </button>
              <Link href="/consumer" className="btn-secondary px-4 py-3 text-sm">
                Quay lại Không gian Người dùng
              </Link>
            </div>
          </div>
        </FadeIn>
      </div>
    );
  }

  if (authState === "unauth") {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 sm:px-6">
        <div className="surface-card rounded-2xl p-8 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-soft text-emerald-brand">
            <ShieldCheck size={28} weight="duotone" />
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-ink">
            Xác thực Chuyên viên Fintech SecOps
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slate-muted">
            Cần phiên đăng nhập vai trò Chuyên viên Fintech SecOps để mở buồng
            điều hành điều tra và quản trị luật chặn toàn hệ thống.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              disabled={switchingRole}
              onClick={handleQuickSecOpsLogin}
              className="btn-primary px-5 py-3 text-sm"
            >
              <ShieldCheck size={17} weight="bold" />
              <span>
                {switchingRole
                  ? "Đang đăng nhập..."
                  : "Đăng nhập nhanh: Trần Quốc Bảo"}
              </span>
            </button>
            <Link href="/login" className="btn-secondary px-4 py-3 text-sm">
              <SignIn size={16} />
              <span>Trang Đăng nhập</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (error && !dashboard) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 sm:px-6">
        <div className="surface-card rounded-2xl p-8 text-center">
          <WarningCircle
            size={36}
            weight="duotone"
            className="mx-auto text-risk-critical"
          />
          <h1 className="mt-4 text-xl font-bold text-ink">
            Không thể tải Trung tâm Fintech SecOps
          </h1>
          <p className="mt-2 text-sm text-slate-muted">{error}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void fetchDashboard();
            }}
            className="btn-primary mt-6 px-5 py-2.5 text-sm"
          >
            Thử tải lại
          </button>
        </div>
      </div>
    );
  }

  if (!dashboard) return null;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-6 lg:px-8">
      <FadeIn>
        <div className="flex flex-col gap-4 border-b border-hairline pb-5 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-xs font-semibold text-emerald-brand">
              Không gian Tương lai Fintech SecOps
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
              Trung tâm Điều tra & Phòng thủ Thời gian thực
            </h1>
            <p className="mt-1 text-sm text-slate-muted">
              Chuyên viên trực ca:{" "}
              <strong className="text-ink">{dashboard.user.fullName}</strong> (
              <span className="font-mono text-xs">{dashboard.user.email}</span>)
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link href="/consumer" className="btn-secondary px-4 py-2 text-xs">
              <span>Sang Không gian Người dùng</span>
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

        <section
          aria-label="Chỉ số điều hành Fintech SecOps"
          className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
        >
          <div className="surface-card rounded-2xl p-4">
            <p className="text-[11px] font-semibold text-slate-muted">
              Vụ việc đang mở
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ink">
              {dashboard.metrics.openCases}
            </p>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <p className="text-[11px] font-semibold text-slate-muted">
              Mức Nghiêm trọng
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-risk-critical">
              {dashboard.metrics.criticalCases}
            </p>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <p className="text-[11px] font-semibold text-slate-muted">
              Luật đang hiệu lực
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-emerald-brand">
              {dashboard.metrics.activeRules}
            </p>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <p className="text-[11px] font-semibold text-slate-muted">
              Mối đe dọa đã chặn
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ink">
              {dashboard.metrics.threatsBlockedTotal}
            </p>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <p className="text-[11px] font-semibold text-slate-muted">
              Thời gian điều tra TB
            </p>
            <p className="mt-1.5 font-mono text-2xl font-bold tabular-nums text-ink">
              {dashboard.metrics.avgTriageSeconds}s
            </p>
          </div>
          <div className="surface-card rounded-2xl p-4">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-semibold text-slate-muted">
                Sổ cái kép
              </p>
              <Scales
                size={15}
                weight="duotone"
                className="text-emerald-brand"
              />
            </div>
            <p
              className={`mt-2 inline-flex items-center gap-1 rounded-lg px-2 py-0.5 font-mono text-xs font-bold ${
                dashboard.metrics.ledgerInvariantOk
                  ? "bg-emerald-soft text-emerald-brand"
                  : "bg-risk-critical-soft text-risk-critical"
              }`}
            >
              <CheckCircle size={13} weight="fill" />
              <span>
                {dashboard.metrics.ledgerInvariantOk ? "CÂN BẰNG" : "LỆCH"}
              </span>
            </p>
          </div>
        </section>

        <section
          aria-label="Thanh mô phỏng tấn công an toàn"
          className="mt-5 flex flex-col gap-3 rounded-2xl border border-hairline bg-subtle/75 p-4 lg:flex-row lg:items-center lg:justify-between"
        >
          <div className="flex items-center gap-2.5">
            <Lightning
              size={20}
              weight="duotone"
              className="shrink-0 text-emerald-brand"
            />
            <div>
              <p className="text-xs font-bold text-ink">
                Thanh Mô phỏng Tấn công An toàn (Kiểm thử trực tiếp)
              </p>
              <p className="text-[11px] text-slate-muted">
                Kích hoạt sự cố giả lập an toàn để quan sát AI điều tra, đồ thị
                truy vết và phát hành luật.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={simulatingScenario !== null}
              onClick={() => void handleSimulateAttack("replay_attack")}
              className="btn-secondary px-3 py-2 text-xs"
            >
              {simulatingScenario === "replay_attack"
                ? "Đang mô phỏng..."
                : "Mô phỏng Replay Attack HMAC"}
            </button>
            <button
              type="button"
              disabled={simulatingScenario !== null}
              onClick={() => void handleSimulateAttack("brute_force")}
              className="btn-secondary px-3 py-2 text-xs"
            >
              {simulatingScenario === "brute_force"
                ? "Đang mô phỏng..."
                : "Mô phỏng Brute-Force API"}
            </button>
            <button
              type="button"
              disabled={simulatingScenario !== null}
              onClick={() => void handleSimulateAttack("scam_wave")}
              className="btn-secondary px-3 py-2 text-xs"
            >
              {simulatingScenario === "scam_wave"
                ? "Đang mô phỏng..."
                : "Mô phỏng Đợt lừa đảo Shipper"}
            </button>
          </div>
        </section>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2.5 rounded-xl border border-risk-critical/40 bg-risk-critical-soft p-3.5 text-sm text-risk-critical"
          >
            <WarningCircle
              size={18}
              weight="fill"
              className="mt-0.5 shrink-0"
            />
            <span>{error}</span>
          </div>
        )}

        {banner && (
          <div
            className={`mt-4 flex flex-col justify-between gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center ${
              banner.tone === "emerald"
                ? "border-emerald-brand/40 bg-emerald-soft text-ink"
                : banner.tone === "caution"
                  ? "border-risk-caution/45 bg-risk-caution-soft text-ink"
                  : "border-risk-critical/45 bg-risk-critical-soft text-ink"
            }`}
          >
            <div className="flex items-start gap-3">
              <CheckCircle
                size={20}
                weight="fill"
                className={`mt-0.5 shrink-0 ${
                  banner.tone === "emerald"
                    ? "text-emerald-brand"
                    : banner.tone === "caution"
                      ? "text-risk-caution"
                      : "text-risk-critical"
                }`}
              />
              <div>
                <p className="text-sm font-bold text-ink">{banner.title}</p>
                <p className="mt-0.5 text-xs text-slate-muted">
                  {banner.detail}
                </p>
              </div>
            </div>
            {banner.showConsumerCta && (
              <Link
                href="/consumer"
                className="btn-primary shrink-0 px-4 py-2 text-xs"
              >
                <span>Sang /consumer kiểm chứng Chặn tức thì</span>
                <ArrowRight size={14} weight="bold" />
              </Link>
            )}
          </div>
        )}

        <section
          aria-label="Hàng đợi vụ việc và bảng điều tra"
          className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12"
        >
          <div className="surface-card flex flex-col overflow-hidden rounded-2xl lg:col-span-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline px-5 py-4">
              <h2 className="text-base font-bold text-ink">
                Hàng đợi Vụ việc ({filteredCases.length})
              </h2>
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: "all", label: "Tất cả" },
                    { id: "open", label: "Đang mở" },
                    { id: "mitigated", label: "Đã xử lý" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setCaseFilter(item.id)}
                    className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      caseFilter === item.id
                        ? "bg-emerald-soft text-emerald-brand"
                        : "text-slate-muted hover:bg-subtle hover:text-ink"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="max-h-[680px] divide-y divide-hairline overflow-y-auto">
              {filteredCases.length === 0 ? (
                <div className="px-5 py-12 text-center text-xs text-slate-muted">
                  Không có vụ việc nào trong bộ lọc này.
                </div>
              ) : (
                filteredCases.map((item) => {
                  const sev = getSeverityMeta(item.severity);
                  const statusMeta = getCaseStatusMeta(item.status);
                  const isSelected = selectedCase?.id === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setSelectedCaseId(item.id)}
                      className={`block w-full px-5 py-4 text-left transition-colors ${
                        isSelected
                          ? "bg-emerald-soft/65"
                          : "hover:bg-subtle/60"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${sev.badgeClass}`}
                          >
                            {sev.label}
                          </span>
                          <span className="rounded-lg border border-hairline bg-surface px-2 py-0.5 text-[10px] font-medium text-slate-muted">
                            {getCaseCategoryLabel(item.category)}
                          </span>
                        </div>
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>

                      <p className="mt-2 text-sm font-bold text-ink">
                        {item.title}
                      </p>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] text-slate-muted">
                        <span className="truncate text-ink">
                          [{item.indicatorType}] {item.indicatorValue}
                        </span>
                        <span className="shrink-0 tabular-nums">
                          {item.reportCount} báo cáo
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          <div className="surface-card rounded-2xl p-5 sm:p-6 lg:col-span-7">
            {selectedCase ? (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline pb-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-hairline bg-subtle px-2 py-0.5 font-mono text-[11px] font-semibold text-ink">
                        {selectedCase.id}
                      </span>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                          getSeverityMeta(selectedCase.severity).badgeClass
                        }`}
                      >
                        {getSeverityMeta(selectedCase.severity).label}
                      </span>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                          getCaseStatusMeta(selectedCase.status).badgeClass
                        }`}
                      >
                        {getCaseStatusMeta(selectedCase.status).label}
                      </span>
                    </div>
                    <h2 className="mt-2.5 text-lg font-bold tracking-tight text-ink sm:text-xl">
                      {selectedCase.title}
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-slate-muted">
                      {selectedCase.summaryVi}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="rounded-xl border border-hairline bg-subtle/60 p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-muted">
                      <ShieldWarning size={14} className="text-risk-critical" />
                      <span>Chỉ dấu chính</span>
                    </p>
                    <p className="mt-1 break-all font-mono text-xs font-bold text-ink">
                      {selectedCase.indicatorValue}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-muted">
                      Loại: {getRuleTypeLabel(selectedCase.indicatorType)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-hairline bg-subtle/60 p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-muted">
                      <Globe size={14} className="text-emerald-brand" />
                      <span>Địa chỉ IP nguồn</span>
                    </p>
                    <p className="mt-1 font-mono text-xs font-bold text-ink">
                      {selectedCase.sourceIp}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-muted">
                      {formatDateTime(selectedCase.createdAt)}
                    </p>
                  </div>

                  <div className="rounded-xl border border-hairline bg-subtle/60 p-3">
                    <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-muted">
                      <DeviceMobile size={14} className="text-emerald-brand" />
                      <span>Dấu vân tay thiết bị</span>
                    </p>
                    <p className="mt-1 break-all font-mono text-xs font-bold text-ink">
                      {selectedCase.deviceFingerprint}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-muted">
                      {selectedCase.reportCount} lượt ghi nhận
                    </p>
                  </div>
                </div>

                {selectedCase.linkedAccounts.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-muted">
                      Tài khoản liên đới:
                    </span>
                    {selectedCase.linkedAccounts.map((acc) => (
                      <span
                        key={acc}
                        className="rounded-lg border border-hairline bg-subtle px-2.5 py-1 font-mono text-xs font-semibold text-ink"
                      >
                        {acc}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-brand/25 bg-emerald-soft/50 p-4">
                  <div className="flex items-center gap-2.5">
                    <Brain
                      size={22}
                      weight="duotone"
                      className="shrink-0 text-emerald-brand"
                    />
                    <div>
                      <p className="text-xs font-bold text-ink">
                        Tác nhân AI Điều tra & Tổng hợp Luật Chặn
                      </p>
                      <p className="text-[11px] text-slate-muted">
                        Phân tích hồ sơ vụ việc, sự kiện liên quan và đề xuất
                        luật phòng thủ sẵn sàng phê duyệt.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={investigating}
                    onClick={() => void handleInvestigate(selectedCase)}
                    className="btn-primary px-4 py-2.5 text-xs"
                  >
                    <Cpu size={16} weight="bold" />
                    <span>
                      {investigating
                        ? "Đang chạy AI Điều tra..."
                        : selectedCase.aiTriage
                          ? "Chạy lại AI Điều tra (Gemini 2.5 Flash)"
                          : "Chạy AI Điều tra (Gemini 2.5 Flash)"}
                    </span>
                  </button>
                </div>

                {selectedCase.aiTriage && (
                  <div className="space-y-4 rounded-2xl border border-hairline bg-subtle/40 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-ink">
                        Báo cáo Điều tra AI
                      </h3>
                      <div className="flex items-center gap-2 font-mono text-[11px]">
                        <span className="rounded-lg border border-hairline bg-surface px-2 py-0.5 text-ink">
                          {selectedCase.aiTriage.aiEngine !== "deterministic-fallback"
                            ? `Gemini AI (${selectedCase.aiTriage.aiEngine})`
                            : "Fallback cục bộ"}
                        </span>
                        <span className="rounded-lg bg-emerald-soft px-2 py-0.5 font-bold tabular-nums text-emerald-brand">
                          Độ tin cậy: {selectedCase.aiTriage.confidenceScore}%
                        </span>
                      </div>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-ink">
                        Nguyên nhân gốc
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-muted">
                        {selectedCase.aiTriage.rootCauseVi}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-ink">
                        Chuỗi tấn công từng bước
                      </p>
                      <ol className="mt-1.5 space-y-1.5">
                        {selectedCase.aiTriage.attackChainSteps.map(
                          (step, idx) => (
                            <li
                              key={idx}
                              className="flex items-start gap-2 text-xs text-slate-muted"
                            >
                              <span className="mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-md bg-emerald-soft font-mono text-[10px] font-bold text-emerald-brand">
                                {idx + 1}
                              </span>
                              <span>{step}</span>
                            </li>
                          )
                        )}
                      </ol>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-hairline bg-surface p-3">
                        <p className="text-xs font-bold text-ink">
                          Phạm vi ảnh hưởng
                        </p>
                        <p className="mt-1 text-xs leading-relaxed text-slate-muted">
                          {selectedCase.aiTriage.impactedScopeVi}
                        </p>
                      </div>
                      <div className="rounded-xl border border-hairline bg-surface p-3">
                        <p className="text-xs font-bold text-ink">
                          Hành động khuyến nghị
                        </p>
                        <ul className="mt-1 space-y-1">
                          {selectedCase.aiTriage.recommendedActions.map(
                            (act, idx) => (
                              <li
                                key={idx}
                                className="flex items-start gap-1.5 text-xs text-slate-muted"
                              >
                                <CheckCircle
                                  size={14}
                                  weight="fill"
                                  className="mt-0.5 shrink-0 text-emerald-brand"
                                />
                                <span>{act}</span>
                              </li>
                            )
                          )}
                        </ul>
                      </div>
                    </div>
                  </div>
                )}

                {draftRule && (
                  <div className="rounded-2xl border border-emerald-brand/35 bg-surface p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Gavel
                          size={18}
                          weight="duotone"
                          className="text-emerald-brand"
                        />
                        <h3 className="text-sm font-bold text-ink">
                          Luật Chặn Đề Xuất (Phê duyệt 1 chạm)
                        </h3>
                      </div>
                      {selectedCase.publishedRuleId && (
                        <span className="rounded-lg bg-emerald-soft px-2.5 py-1 font-mono text-[11px] font-bold text-emerald-brand">
                          Đã phát hành: {selectedCase.publishedRuleId}
                        </span>
                      )}
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div className="space-y-1">
                        <label
                          htmlFor="rule-type"
                          className="block text-[11px] font-semibold text-slate-muted"
                        >
                          Loại luật
                        </label>
                        <select
                          id="rule-type"
                          value={draftRule.ruleType}
                          onChange={(e) =>
                            setDraftRule({
                              ...draftRule,
                              ruleType: e.target.value as ThreatRuleType,
                            })
                          }
                          className="input-field py-2 text-xs"
                        >
                          <option value="account">Số tài khoản</option>
                          <option value="domain">Tên miền độc hại</option>
                          <option value="keyword">Từ khóa lừa đảo</option>
                          <option value="ip">Địa chỉ IP</option>
                          <option value="velocity">Bất thường tần suất</option>
                        </select>
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="rule-pattern"
                          className="block text-[11px] font-semibold text-slate-muted"
                        >
                          Mẫu nhận diện (Pattern)
                        </label>
                        <input
                          id="rule-pattern"
                          type="text"
                          value={draftRule.pattern}
                          onChange={(e) =>
                            setDraftRule({
                              ...draftRule,
                              pattern: e.target.value,
                            })
                          }
                          className="input-field py-2 font-mono text-xs"
                        />
                      </div>

                      <div className="space-y-1">
                        <label
                          htmlFor="rule-severity"
                          className="block text-[11px] font-semibold text-slate-muted"
                        >
                          Mức độ rủi ro
                        </label>
                        <select
                          id="rule-severity"
                          value={draftRule.severity}
                          onChange={(e) =>
                            setDraftRule({
                              ...draftRule,
                              severity: e.target.value as RiskSeverity,
                            })
                          }
                          className="input-field py-2 text-xs"
                        >
                          <option value="CRITICAL">NGHIÊM TRỌNG</option>
                          <option value="HIGH">RỦI RO CAO</option>
                          <option value="MEDIUM">TRUNG BÌNH</option>
                          <option value="LOW">THẤP</option>
                        </select>
                      </div>
                    </div>

                    <div className="mt-3 space-y-1">
                      <label
                        htmlFor="rule-reason"
                        className="block text-[11px] font-semibold text-slate-muted"
                      >
                        Lý do chặn hiển thị cho người dùng
                      </label>
                      <input
                        id="rule-reason"
                        type="text"
                        value={draftRule.reason}
                        onChange={(e) =>
                          setDraftRule({
                            ...draftRule,
                            reason: e.target.value,
                          })
                        }
                        className="input-field py-2 text-xs"
                      />
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                      <p className="text-[11px] text-slate-muted">
                        Kích hoạt tức thì trên cả Lá Chắn Chống Lừa Đảo và Cổng
                        Chuyển Tiền Sổ Cái Kép.
                      </p>
                      <button
                        type="button"
                        disabled={publishingRule}
                        onClick={() => void handlePublishRule()}
                        className="btn-primary px-5 py-2.5 text-xs"
                      >
                        <ShieldCheck size={16} weight="bold" />
                        <span>
                          {publishingRule
                            ? "Đang phát hành luật..."
                            : selectedCase.publishedRuleId
                              ? "Phát hành thêm luật bảo vệ"
                              : "Phê duyệt & Phát hành Luật toàn hệ thống"}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex h-full min-h-[340px] flex-col items-center justify-center text-center">
                <ShieldCheck
                  size={34}
                  weight="duotone"
                  className="text-emerald-brand"
                />
                <p className="mt-3 text-sm font-bold text-ink">
                  Chọn một vụ việc ở hàng đợi bên trái để bắt đầu điều tra
                </p>
              </div>
            )}
          </div>
        </section>

        <div className="mt-6">
          <ThreatGraphPanel
            nodes={dashboard.threatGraph.nodes}
            edges={dashboard.threatGraph.edges}
          />
        </div>

        <div className="mt-6">
          <RulesAndLogsPanel
            rules={dashboard.rules}
            securityEvents={dashboard.securityEvents}
            auditLogs={dashboard.auditLogs}
            onToggleRule={handleToggleRule}
            togglingRuleId={togglingRuleId}
          />
        </div>
      </FadeIn>
    </div>
  );
}
