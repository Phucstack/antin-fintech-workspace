"use client";

import React, { useState } from "react";
import {
  ArrowsClockwise,
  CheckCircle,
  Copy,
  Fingerprint,
  PaperPlaneRight,
  ShieldCheck,
  ShieldSlash,
  Warning,
  WarningCircle,
} from "@phosphor-icons/react";
import {
  BUDGET_CATEGORY_LABELS,
  type BudgetCategory,
  type CategorySpend,
  type LedgerTransaction,
  type ScamAnalysisResult,
  type TransferRequest,
  type TransferResponse,
} from "@/lib/types";
import {
  formatDateTime,
  formatVnd,
  generateUuid,
  getCategoryLabel,
  getVerdictMeta,
} from "@/components/shared/formatters";

interface WalletTransferPanelProps {
  categories: CategorySpend[];
  recentTransactions: LedgerTransaction[];
  recentScans: ScamAnalysisResult[];
  onRefreshOverview: () => Promise<void>;
}

const QUICK_TRANSFER_PRESETS: Array<{
  label: string;
  data: Omit<TransferRequest, "confirmCaution">;
}> = [
  {
    label: "Thanh toán an toàn: EVN Hà Nội (500.000 đ)",
    data: {
      recipientName: "Tổng Công ty Điện lực EVN Hà Nội",
      recipientAccount: "102030405060",
      recipientBank: "Vietcombank",
      amountVnd: 500000,
      category: "hoa_don",
      note: "Thanh toán tiền điện tháng này cho căn hộ Minh Anh",
    },
  },
  {
    label: "Thử chuyển vào STK bị chặn: 9988776655",
    data: {
      recipientName: "Tran Van Hung",
      recipientAccount: "9988776655",
      recipientBank: "MB Bank",
      amountVnd: 1500000,
      category: "mua_sam",
      note: "Phí mở khóa đơn hàng gấp shipper",
    },
  },
  {
    label: "Thử STK test vòng lặp: 6677889900",
    data: {
      recipientName: "Trung tam Hoan Tien 24h",
      recipientAccount: "6677889900",
      recipientBank: "VPBank",
      amountVnd: 1850000,
      category: "khac",
      note: "Chuyển tạm ứng mở khóa hoàn tiền đơn hàng",
    },
  },
];

export function WalletTransferPanel({
  categories,
  recentTransactions,
  recentScans,
  onRefreshOverview,
}: WalletTransferPanelProps) {
  const [recipientName, setRecipientName] = useState(
    "Tổng Công ty Điện lực EVN Hà Nội"
  );
  const [recipientAccount, setRecipientAccount] = useState("102030405060");
  const [recipientBank, setRecipientBank] = useState("Vietcombank");
  const [amountInput, setAmountInput] = useState("500000");
  const [category, setCategory] = useState<BudgetCategory>("hoa_don");
  const [note, setNote] = useState("Thanh toán hóa đơn điện hàng tháng");

  const [idempotencyKey, setIdempotencyKey] = useState<string>(() =>
    generateUuid()
  );
  const [lastCompletedKey, setLastCompletedKey] = useState<string | null>(null);
  const [lastCompletedBody, setLastCompletedBody] =
    useState<TransferRequest | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [responseState, setResponseState] = useState<TransferResponse | null>(
    null
  );

  const applyPreset = (preset: (typeof QUICK_TRANSFER_PRESETS)[number]) => {
    setRecipientName(preset.data.recipientName);
    setRecipientAccount(preset.data.recipientAccount);
    setRecipientBank(preset.data.recipientBank);
    setAmountInput(String(preset.data.amountVnd));
    setCategory(preset.data.category);
    setNote(preset.data.note);
    setIdempotencyKey(generateUuid());
    setResponseState(null);
    setError(null);
  };

  const submitTransfer = async (
    payload: TransferRequest,
    keyToUse: string,
    isReplayTest = false
  ) => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/consumer/transfer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": keyToUse,
        },
        credentials: "same-origin",
        body: JSON.stringify(payload),
      });

      const data = (await res.json().catch(() => ({}))) as TransferResponse;
      if (!res.ok && !data.blocked && !data.requiresCautionConfirm) {
        throw new Error(
          data.error || "Giao dịch không thành công. Vui lòng kiểm tra lại."
        );
      }

      setResponseState(data);

      if (data.ok && data.transaction && !isReplayTest) {
        setLastCompletedKey(keyToUse);
        setLastCompletedBody(payload);
        setIdempotencyKey(generateUuid());
      }

      await onRefreshOverview();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể kết nối máy chủ thanh toán."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleFormSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const numericAmount = Number(amountInput.replace(/[^0-9]/g, ""));
    if (!recipientName.trim() || !recipientAccount.trim() || !recipientBank.trim()) {
      setError("Vui lòng điền đầy đủ tên người nhận, số tài khoản và ngân hàng.");
      return;
    }
    if (!Number.isFinite(numericAmount) || numericAmount < 1000) {
      setError("Số tiền chuyển tối thiểu là 1.000 đ.");
      return;
    }

    const reqBody: TransferRequest = {
      recipientName: recipientName.trim(),
      recipientAccount: recipientAccount.trim(),
      recipientBank: recipientBank.trim(),
      amountVnd: numericAmount,
      category,
      note: note.trim() || "Chuyển tiền qua ví AnTín",
    };

    await submitTransfer(reqBody, idempotencyKey, false);
  };

  const handleConfirmCaution = async () => {
    const numericAmount = Number(amountInput.replace(/[^0-9]/g, ""));
    const reqBody: TransferRequest = {
      recipientName: recipientName.trim(),
      recipientAccount: recipientAccount.trim(),
      recipientBank: recipientBank.trim(),
      amountVnd: numericAmount,
      category,
      note: note.trim() || "Chuyển tiền qua ví AnTín",
      confirmCaution: true,
    };
    const freshKey = generateUuid();
    setIdempotencyKey(freshKey);
    await submitTransfer(reqBody, freshKey, false);
  };

  const handleReplaySameKey = async () => {
    if (!lastCompletedKey || !lastCompletedBody) return;
    await submitTransfer(lastCompletedBody, lastCompletedKey, true);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="surface-card rounded-2xl p-5 sm:p-6 lg:col-span-7">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold tracking-tight text-ink">
                Chuyển Tiền & Thanh Toán Sổ Cái Kép
              </h2>
              <p className="mt-1 text-sm text-slate-muted">
                Mọi giao dịch đều qua Lá Chắn Tiền Thanh Toán và gắn khóa
                Idempotency-Key chống trừ tiền 2 lần.
              </p>
            </div>
            <ShieldCheck
              size={24}
              weight="duotone"
              className="shrink-0 text-emerald-brand"
            />
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            {QUICK_TRANSFER_PRESETS.map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => applyPreset(preset)}
                className="rounded-xl border border-hairline bg-subtle/80 px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-emerald-brand hover:bg-emerald-soft hover:text-emerald-brand"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <form onSubmit={handleFormSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="tx-recipient"
                  className="block text-sm font-semibold text-ink"
                >
                  Người nhận / Nhà cung cấp
                </label>
                <input
                  id="tx-recipient"
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="input-field"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="tx-account"
                  className="block text-sm font-semibold text-ink"
                >
                  Số tài khoản
                </label>
                <input
                  id="tx-account"
                  type="text"
                  value={recipientAccount}
                  onChange={(e) => setRecipientAccount(e.target.value)}
                  className="input-field font-mono text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="tx-bank"
                  className="block text-sm font-semibold text-ink"
                >
                  Ngân hàng
                </label>
                <input
                  id="tx-bank"
                  type="text"
                  value={recipientBank}
                  onChange={(e) => setRecipientBank(e.target.value)}
                  className="input-field"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="tx-amount"
                  className="block text-sm font-semibold text-ink"
                >
                  Số tiền (VND)
                </label>
                <input
                  id="tx-amount"
                  type="number"
                  min={1000}
                  step={1000}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  className="input-field font-mono text-sm tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="tx-category"
                  className="block text-sm font-semibold text-ink"
                >
                  Danh mục
                </label>
                <select
                  id="tx-category"
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as BudgetCategory)
                  }
                  className="input-field"
                >
                  {(
                    Object.keys(BUDGET_CATEGORY_LABELS) as BudgetCategory[]
                  ).map((key) => (
                    <option key={key} value={key}>
                      {BUDGET_CATEGORY_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="tx-note"
                className="block text-sm font-semibold text-ink"
              >
                Nội dung chuyển tiền
              </label>
              <input
                id="tx-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="input-field"
              />
            </div>

            <div className="rounded-xl border border-hairline bg-subtle/75 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                  <Fingerprint
                    size={16}
                    weight="duotone"
                    className="text-emerald-brand"
                  />
                  <span>Header Idempotency-Key (UUID tự sinh)</span>
                </span>
                <button
                  type="button"
                  onClick={() => setIdempotencyKey(generateUuid())}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-brand hover:underline"
                >
                  <ArrowsClockwise size={13} />
                  <span>Tạo khóa mới</span>
                </button>
              </div>
              <p className="mt-1.5 break-all font-mono text-xs text-slate-muted">
                {idempotencyKey}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-risk-critical/40 bg-risk-critical-soft p-3.5 text-sm text-risk-critical"
              >
                <WarningCircle
                  size={18}
                  weight="fill"
                  className="mt-0.5 shrink-0"
                />
                <span>{error}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="submit"
                disabled={submitting}
                className="btn-primary flex-1 py-3 text-sm"
              >
                <PaperPlaneRight size={17} weight="bold" />
                <span>
                  {submitting
                    ? "Đang kiểm tra an ninh & ghi sổ cái..."
                    : "Thực hiện chuyển tiền an toàn"}
                </span>
              </button>

              {lastCompletedKey && lastCompletedBody && (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleReplaySameKey}
                  className="btn-secondary px-4 py-3 text-xs"
                >
                  <Copy size={16} />
                  <span>Thử gửi lại cùng Idempotency-Key</span>
                </button>
              )}
            </div>
          </form>

          {responseState && (
            <div className="mt-5">
              {responseState.blocked ? (
                <div className="rounded-2xl border border-risk-critical/50 bg-risk-critical-soft p-4">
                  <div className="flex items-start gap-3">
                    <ShieldSlash
                      size={22}
                      weight="fill"
                      className="mt-0.5 shrink-0 text-risk-critical"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-risk-critical">
                        GIAO DỊCH BỊ CHẶN CỨNG (Điểm rủi ro{" "}
                        <span className="font-mono tabular-nums">
                          {responseState.riskAssessment.riskScore}/100
                        </span>
                        )
                      </p>
                      <p className="mt-1 text-xs font-semibold text-ink">
                        {responseState.riskAssessment.headline}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-slate-muted">
                        {responseState.riskAssessment.summaryVi}
                      </p>
                      {responseState.riskAssessment.matchedRules.length > 0 && (
                        <div className="mt-2 space-y-1">
                          {responseState.riskAssessment.matchedRules.map(
                            (r) => (
                              <p
                                key={r.ruleId}
                                className="rounded-lg bg-surface px-2.5 py-1.5 font-mono text-[11px] text-risk-critical"
                              >
                                Luật kích hoạt: [{r.ruleType}] {r.pattern} -{" "}
                                {r.reason}
                              </p>
                            )
                          )}
                        </div>
                      )}
                      <p className="mt-2 text-xs font-semibold text-emerald-brand">
                        Số dư ví Sổ cái kép của bạn không hề bị khấu trừ.
                      </p>
                    </div>
                  </div>
                </div>
              ) : responseState.requiresCautionConfirm ? (
                <div className="rounded-2xl border border-risk-caution/50 bg-risk-caution-soft p-4">
                  <div className="flex items-start gap-3">
                    <Warning
                      size={22}
                      weight="fill"
                      className="mt-0.5 shrink-0 text-risk-caution"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-risk-caution">
                        Cần xác nhận thận trọng (Điểm rủi ro{" "}
                        <span className="font-mono tabular-nums">
                          {responseState.riskAssessment.riskScore}/100
                        </span>
                        )
                      </p>
                      <p className="mt-1 text-xs text-ink">
                        {responseState.riskAssessment.headline}
                      </p>
                      <p className="mt-1 text-xs text-slate-muted">
                        {responseState.riskAssessment.summaryVi}
                      </p>
                      <button
                        type="button"
                        disabled={submitting}
                        onClick={handleConfirmCaution}
                        className="btn-secondary mt-3 border-risk-caution/60 px-4 py-2 text-xs text-risk-caution hover:bg-surface"
                      >
                        Tôi đã xác minh người nhận và tiếp tục chuyển
                      </button>
                    </div>
                  </div>
                </div>
              ) : responseState.idempotentReplay ? (
                <div className="rounded-2xl border border-emerald-brand/45 bg-emerald-soft p-4">
                  <div className="flex items-start gap-3">
                    <Fingerprint
                      size={22}
                      weight="duotone"
                      className="mt-0.5 shrink-0 text-emerald-brand"
                    />
                    <div>
                      <p className="text-sm font-bold text-emerald-brand">
                        Đã chống trừ tiền 2 lần nhờ Idempotency-Key
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-ink">
                        Hệ thống phát hiện yêu cầu trùng khóa{" "}
                        <span className="font-mono font-semibold">
                          {lastCompletedKey}
                        </span>{" "}
                        với cùng nội dung SHA-256 nên trả về nguyên vẹn biên lai
                        gốc mà không trừ thêm bất kỳ đồng nào.
                      </p>
                      {responseState.transaction && (
                        <p className="mt-1.5 font-mono text-xs text-slate-muted">
                          Mã GD gốc: {responseState.transaction.id} | Bút toán:{" "}
                          {responseState.transaction.journalEntryId}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ) : responseState.ok && responseState.transaction ? (
                <div className="rounded-2xl border border-emerald-brand/40 bg-emerald-soft/75 p-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle
                      size={22}
                      weight="fill"
                      className="mt-0.5 shrink-0 text-emerald-brand"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-emerald-brand">
                        Chuyển tiền thành công và đã cân bằng Sổ cái kép
                      </p>
                      <p className="mt-1 text-xs text-ink">
                        Đã chuyển{" "}
                        <span className="font-mono font-bold tabular-nums">
                          {formatVnd(responseState.transaction.amountVnd)}
                        </span>{" "}
                        tới {responseState.transaction.recipientName}.
                        {typeof responseState.newBalanceVnd === "number"
                          ? ` Số dư mới: ${formatVnd(responseState.newBalanceVnd)}.`
                          : ""}
                      </p>
                      <p className="mt-1 font-mono text-[11px] text-slate-muted">
                        Bút toán sổ cái: {responseState.transaction.journalEntryId}{" "}
                        | Bấm nút &ldquo;Thử gửi lại cùng Idempotency-Key&rdquo; phía trên để
                        kiểm chứng chống trừ tiền 2 lần.
                      </p>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          )}
        </section>

        <section className="surface-card flex flex-col justify-between rounded-2xl p-5 sm:p-6 lg:col-span-5">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-ink">
              Ngân sách theo Danh mục
            </h2>
            <p className="mt-1 text-sm text-slate-muted">
              Theo dõi trực tiếp tỷ lệ sử dụng hạn mức chi tiêu trong tháng.
            </p>

            <div className="mt-5 space-y-4">
              {categories.map((item) => {
                const clamped = Math.min(100, Math.max(0, item.percentUsed));
                const barClass =
                  item.percentUsed >= 100
                    ? "bg-risk-critical"
                    : item.percentUsed >= 80
                      ? "bg-risk-caution"
                      : "bg-emerald-brand";
                return (
                  <div key={item.category}>
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-semibold text-ink">
                        {item.label}
                      </span>
                      <span className="font-mono tabular-nums text-slate-muted">
                        <strong className="text-ink">
                          {formatVnd(item.spentVnd)}
                        </strong>{" "}
                        / {formatVnd(item.limitVnd)} ({Math.round(item.percentUsed)}%)
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-subtle">
                      <div
                        className={`h-full rounded-full transition-all ${barClass}`}
                        style={{ width: `${clamped}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-6 border-t border-hairline pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-muted">
              Quét an ninh mới nhất ({recentScans.length})
            </h3>
            {recentScans.length === 0 ? (
              <p className="mt-2 text-xs text-slate-muted">
                Chưa có phiên quét nào trong lịch sử.
              </p>
            ) : (
              <div className="mt-2.5 space-y-2">
                {recentScans.slice(0, 3).map((scan) => {
                  const meta = getVerdictMeta(scan.verdict);
                  return (
                    <div
                      key={scan.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-hairline bg-subtle/50 px-3 py-2 text-xs"
                    >
                      <span className="truncate font-medium text-ink">
                        {scan.headline}
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-2 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      <section className="surface-card overflow-hidden rounded-2xl">
        <div className="border-b border-hairline px-5 py-4 sm:px-6">
          <h2 className="text-base font-bold text-ink">
            Nhật ký Giao dịch Sổ cái kép ({recentTransactions.length})
          </h2>
          <p className="mt-0.5 text-xs text-slate-muted">
            Mỗi giao dịch hoàn tất tương ứng một cặp bút toán Nợ và Có bất biến.
          </p>
        </div>

        {recentTransactions.length === 0 ? (
          <div className="px-6 py-10 text-center text-sm text-slate-muted">
            Chưa phát sinh giao dịch nào trong ví.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-hairline bg-subtle/70 text-[11px] font-semibold text-slate-muted">
                  <th className="px-5 py-3">Thời gian</th>
                  <th className="px-4 py-3">Người nhận & Tài khoản</th>
                  <th className="px-4 py-3">Danh mục</th>
                  <th className="px-4 py-3 text-right">Số tiền</th>
                  <th className="px-4 py-3">Đánh giá AI</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-5 py-3">Mã bút toán</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {recentTransactions.map((tx) => {
                  const vMeta = getVerdictMeta(tx.verdict);
                  return (
                    <tr
                      key={tx.id}
                      className="transition-colors hover:bg-subtle/40"
                    >
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-slate-muted">
                        {formatDateTime(tx.createdAt)}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">
                          {tx.recipientName}
                        </p>
                        <p className="font-mono text-[11px] text-slate-muted">
                          {tx.recipientAccount} - {tx.recipientBank}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-muted">
                        {getCategoryLabel(tx.category)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right font-mono font-bold tabular-nums text-ink">
                        {tx.direction === "DEBIT" ? "-" : "+"}
                        {formatVnd(tx.amountVnd)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${vMeta.badgeClass}`}
                        >
                          {vMeta.label} ({tx.riskScore})
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`rounded-lg px-2 py-0.5 font-mono text-[10px] font-bold ${
                            tx.status === "BLOCKED"
                              ? "bg-risk-critical-soft text-risk-critical"
                              : "bg-emerald-soft text-emerald-brand"
                          }`}
                        >
                          {tx.status === "BLOCKED" ? "ĐÃ CHẶN" : "HOÀN TẤT"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-mono text-[11px] text-slate-muted">
                        {tx.journalEntryId || "-"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
