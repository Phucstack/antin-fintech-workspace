"use client";

import React, { useState } from "react";
import {
  ClipboardText,
  Pulse,
  ShieldCheck,
  ToggleLeft,
  ToggleRight,
} from "@phosphor-icons/react";
import type {
  AuditLogEntry,
  SecurityEvent,
  ThreatRule,
} from "@/lib/types";
import {
  formatDateTime,
  getRuleTypeLabel,
  getSeverityMeta,
} from "@/components/shared/formatters";

interface RulesAndLogsPanelProps {
  rules: ThreatRule[];
  securityEvents: SecurityEvent[];
  auditLogs: AuditLogEntry[];
  onToggleRule: (rule: ThreatRule) => Promise<void>;
  togglingRuleId: string | null;
}

type LogTab = "rules" | "events" | "audit";

export function RulesAndLogsPanel({
  rules,
  securityEvents,
  auditLogs,
  onToggleRule,
  togglingRuleId,
}: RulesAndLogsPanelProps) {
  const [activeTab, setActiveTab] = useState<LogTab>("rules");
  const [eventFilter, setEventFilter] = useState<"all" | "blocked" | "critical">(
    "all"
  );

  const filteredEvents = securityEvents.filter((ev) => {
    if (eventFilter === "blocked") return ev.blocked;
    if (eventFilter === "critical")
      return ev.severity === "CRITICAL" || ev.severity === "HIGH";
    return true;
  });

  return (
    <section className="surface-card overflow-hidden rounded-2xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-5 py-4 sm:px-6">
        <div
          role="tablist"
          aria-label="Quản lý luật chặn và nhật ký an ninh"
          className="flex flex-wrap gap-2"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "rules"}
            onClick={() => setActiveTab("rules")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === "rules"
                ? "bg-emerald-brand text-white dark:text-[#041510]"
                : "border border-hairline bg-surface text-slate-muted hover:text-ink"
            }`}
          >
            <ShieldCheck size={16} weight="duotone" />
            <span>Luật Chặn Toàn Hệ Thống ({rules.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "events"}
            onClick={() => setActiveTab("events")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === "events"
                ? "bg-emerald-brand text-white dark:text-[#041510]"
                : "border border-hairline bg-surface text-slate-muted hover:text-ink"
            }`}
          >
            <Pulse size={16} weight="duotone" />
            <span>Sự kiện An ninh mạng ({securityEvents.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "audit"}
            onClick={() => setActiveTab("audit")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
              activeTab === "audit"
                ? "bg-emerald-brand text-white dark:text-[#041510]"
                : "border border-hairline bg-surface text-slate-muted hover:text-ink"
            }`}
          >
            <ClipboardText size={16} weight="duotone" />
            <span>Nhật ký Kiểm toán ({auditLogs.length})</span>
          </button>
        </div>

        {activeTab === "events" && (
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: "all", label: "Tất cả" },
                { id: "critical", label: "Cao / Nghiêm trọng" },
                { id: "blocked", label: "Đã chặn" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setEventFilter(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  eventFilter === opt.id
                    ? "bg-emerald-soft text-emerald-brand"
                    : "text-slate-muted hover:bg-subtle hover:text-ink"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === "rules" && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-hairline bg-subtle/70 text-[11px] font-semibold text-slate-muted">
                <th className="px-5 py-3">Trạng thái</th>
                <th className="px-4 py-3">Loại & Mẫu nhận diện</th>
                <th className="px-4 py-3">Mức độ</th>
                <th className="px-4 py-3">Lý do & Nguồn duyệt</th>
                <th className="px-4 py-3 text-right">Lượt đã chặn</th>
                <th className="px-5 py-3 text-right">Điều khiển trực tiếp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {rules.map((rule) => {
                const sev = getSeverityMeta(rule.severity);
                const isActive = rule.status === "ACTIVE";
                const isBusy = togglingRuleId === rule.id;
                return (
                  <tr
                    key={rule.id}
                    className="transition-colors hover:bg-subtle/40"
                  >
                    <td className="whitespace-nowrap px-5 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                          isActive
                            ? "bg-emerald-soft text-emerald-brand"
                            : "bg-subtle text-slate-muted"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            isActive ? "bg-emerald-brand" : "bg-slate-muted"
                          }`}
                        />
                        <span>{isActive ? "ĐANG BẬT" : "TẠM TẮT"}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3.5">
                      <span className="text-[11px] font-semibold text-slate-muted">
                        {getRuleTypeLabel(rule.ruleType)}
                      </span>
                      <p className="mt-0.5 font-mono text-xs font-bold text-ink">
                        {rule.pattern}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5">
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${sev.badgeClass}`}
                      >
                        {sev.label}
                      </span>
                    </td>
                    <td className="max-w-xs px-4 py-3.5">
                      <p className="text-ink">{rule.reason}</p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-muted">
                        {rule.approvedBy ? `Duyệt bởi: ${rule.approvedBy}` : "Khởi tạo hệ thống"}
                        {rule.sourceCaseId ? ` | Case: ${rule.sourceCaseId}` : ""}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3.5 text-right font-mono text-sm font-bold tabular-nums text-ink">
                      {rule.hitCount}
                    </td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={isActive}
                        disabled={isBusy}
                        onClick={() => void onToggleRule(rule)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          isActive
                            ? "border-emerald-brand/40 bg-emerald-soft text-emerald-brand hover:bg-subtle"
                            : "border-hairline bg-surface text-slate-muted hover:border-emerald-brand hover:text-ink"
                        }`}
                      >
                        {isActive ? (
                          <ToggleRight size={18} weight="fill" />
                        ) : (
                          <ToggleLeft size={18} />
                        )}
                        <span>
                          {isBusy
                            ? "Đang cập nhật..."
                            : isActive
                              ? "Tắt luật"
                              : "Bật luật"}
                        </span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === "events" && (
        <div className="overflow-x-auto">
          {filteredEvents.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-muted">
              Không có sự kiện an ninh nào khớp bộ lọc hiện tại.
            </div>
          ) : (
            <table className="w-full min-w-[780px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-hairline bg-subtle/70 text-[11px] font-semibold text-slate-muted">
                  <th className="px-5 py-3">Thời gian</th>
                  <th className="px-4 py-3">Sự kiện & Mức độ</th>
                  <th className="px-4 py-3">Endpoint & IP</th>
                  <th className="px-4 py-3">Tác nhân</th>
                  <th className="px-4 py-3">Chi tiết</th>
                  <th className="px-5 py-3 text-right">Hành động</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {filteredEvents.map((ev) => {
                  const sev = getSeverityMeta(ev.severity);
                  return (
                    <tr
                      key={ev.id}
                      className="transition-colors hover:bg-subtle/40"
                    >
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-slate-muted">
                        {formatDateTime(ev.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="font-mono font-semibold text-ink">
                          {ev.eventType}
                        </p>
                        <span
                          className={`mt-1 inline-block rounded-lg px-2 py-0.5 text-[10px] font-bold ${sev.badgeClass}`}
                        >
                          {sev.label}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px]">
                        <p className="text-ink">{ev.endpoint}</p>
                        <p className="text-slate-muted">{ev.sourceIp}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-muted">
                        {ev.actorEmail || "Ẩn danh / External"}
                      </td>
                      <td className="max-w-sm px-4 py-3 text-ink">
                        {ev.detailVi}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-right">
                        <span
                          className={`rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold ${
                            ev.blocked
                              ? "bg-risk-critical-soft text-risk-critical"
                              : "bg-subtle text-slate-muted"
                          }`}
                        >
                          {ev.blocked ? "ĐÃ CHẶN" : "GHI NHẬN"}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === "audit" && (
        <div className="overflow-x-auto">
          {auditLogs.length === 0 ? (
            <div className="px-6 py-10 text-center text-sm text-slate-muted">
              Chưa có bản ghi kiểm toán nào.
            </div>
          ) : (
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-hairline bg-subtle/70 text-[11px] font-semibold text-slate-muted">
                  <th className="px-5 py-3">Thời gian</th>
                  <th className="px-4 py-3">Người thực hiện</th>
                  <th className="px-4 py-3">Hành động</th>
                  <th className="px-4 py-3">Đối tượng</th>
                  <th className="px-5 py-3">Mô tả chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {auditLogs.map((log) => (
                  <tr
                    key={log.id}
                    className="transition-colors hover:bg-subtle/40"
                  >
                    <td className="whitespace-nowrap px-5 py-3 font-mono text-slate-muted">
                      {formatDateTime(log.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-mono font-semibold text-ink">
                        {log.actorEmail}
                      </p>
                      <span className="text-[11px] text-emerald-brand">
                        {log.actorRole === "secops_analyst"
                          ? "Chuyên viên SecOps"
                          : "Khách hàng"}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-ink">
                      {log.action}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-[11px] text-slate-muted">
                      {log.targetId}
                    </td>
                    <td className="px-5 py-3 text-ink">{log.detailVi}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}
