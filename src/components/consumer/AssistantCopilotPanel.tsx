"use client";

import React, { useRef, useState } from "react";
import {
  CaretDown,
  CaretUp,
  CheckCircle,
  Cpu,
  PaperPlaneTilt,
  ShieldCheck,
  ShieldSlash,
  Sparkle,
  Warning,
  WarningCircle,
  Wrench,
} from "@phosphor-icons/react";
import type {
  AssistantChatMessage,
  AssistantChatResponse,
  PreparedTransferDraft,
  TransferResponse,
} from "@/lib/types";
import {
  formatShortTime,
  formatVnd,
  generateUuid,
  getCategoryLabel,
  getVerdictMeta,
} from "@/components/shared/formatters";

interface AssistantCopilotPanelProps {
  onRefreshOverview: () => Promise<void>;
}

const PROMPT_CHIPS = [
  "Ngân sách mua sắm tháng này còn bao nhiêu?",
  "Kiểm tra shop bán tai nghe 3.2 triệu ở link nhanqua-shopee-vip.top",
  "Lập lệnh chuyển 500.000đ thanh toán tiền điện cho EVN Hà Nội",
  "Chuyển 2.000.000đ cho STK 9988776655 phí mở đơn",
];

interface DraftExecutionState {
  status: "idle" | "submitting" | "done" | "error";
  message?: string;
  txId?: string;
  newBalanceVnd?: number;
}

export function AssistantCopilotPanel({
  onRefreshOverview,
}: AssistantCopilotPanelProps) {
  const [messages, setMessages] = useState<AssistantChatMessage[]>([
    {
      id: "welcome-msg",
      role: "assistant",
      content:
        "Xin chào! Tôi là Trợ lý AI Mua sắm & Tài chính AnTín. Tôi có thể kiểm tra số dư và ngân sách thực tế của bạn, rà soát độ an toàn của shop hoặc số tài khoản, và chuẩn bị sẵn phiếu chuyển tiền chờ bạn tự tay xác nhận.",
      createdAt: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openTraces, setOpenTraces] = useState<Record<string, boolean>>({});
  const [draftStates, setDraftStates] = useState<
    Record<string, DraftExecutionState>
  >({});

  const endRef = useRef<HTMLDivElement | null>(null);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;
    setError(null);

    const userMsg: AssistantChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: trimmed,
      createdAt: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setInput("");
    setSending(true);

    try {
      const res = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory
            .filter((m) => m.id !== "welcome-msg")
            .slice(-8)
            .map((m) => ({ role: m.role, content: m.content })),
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as Partial<
        AssistantChatResponse
      > & { error?: string };

      if (!res.ok || !payload.reply) {
        throw new Error(
          payload.error || "Trợ lý AI tạm thời chưa phản hồi. Vui lòng thử lại."
        );
      }

      const assistantId = `ai-${Date.now()}`;
      const aiMsg: AssistantChatMessage = {
        id: assistantId,
        role: "assistant",
        content: payload.reply,
        toolTraces: payload.toolTraces ?? [],
        preparedTransfer: payload.preparedTransfer ?? null,
        budgetAlert: payload.budgetAlert ?? null,
        aiEngine: payload.aiEngine,
        createdAt: payload.createdAt || new Date().toISOString(),
      };

      setMessages((prev) => [...prev, aiMsg]);
      if ((payload.toolTraces?.length ?? 0) > 0) {
        setOpenTraces((prev) => ({ ...prev, [assistantId]: true }));
      }
      setTimeout(() => {
        endRef.current?.scrollIntoView({ behavior: "smooth" });
      }, 60);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Đã có lỗi kết nối đến Trợ lý AI."
      );
    } finally {
      setSending(false);
    }
  };

  const executePreparedTransfer = async (
    msgId: string,
    draft: PreparedTransferDraft
  ) => {
    setDraftStates((prev) => ({
      ...prev,
      [msgId]: { status: "submitting" },
    }));

    try {
      const idempotencyKey = generateUuid();
      const res = await fetch("/api/consumer/transfer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKey,
        },
        credentials: "same-origin",
        body: JSON.stringify({
          recipientName: draft.recipientName,
          recipientAccount: draft.recipientAccount,
          recipientBank: draft.recipientBank,
          amountVnd: draft.amountVnd,
          category: draft.category,
          note: draft.note,
          confirmCaution: draft.verdict === "CAUTION",
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as Partial<
        TransferResponse
      >;

      if (!res.ok || !payload.ok || payload.blocked) {
        setDraftStates((prev) => ({
          ...prev,
          [msgId]: {
            status: "error",
            message:
              payload.error ||
              payload.riskAssessment?.headline ||
              "Giao dịch bị chặn bởi Lá Chắn An Ninh trước khi ghi sổ cái.",
          },
        }));
        return;
      }

      setDraftStates((prev) => ({
        ...prev,
        [msgId]: {
          status: "done",
          txId: payload.transaction?.id,
          newBalanceVnd: payload.newBalanceVnd,
          message: "Đã thanh toán thành công và ghi nhận sổ cái kép cân bằng.",
        },
      }));
      await onRefreshOverview();
    } catch (err) {
      setDraftStates((prev) => ({
        ...prev,
        [msgId]: {
          status: "error",
          message:
            err instanceof Error
              ? err.message
              : "Không thể thực hiện lệnh thanh toán.",
        },
      }));
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-4">
        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
              <Sparkle size={20} weight="duotone" />
            </div>
            <div>
              <h2 className="text-base font-bold text-ink">
                Gợi ý câu lệnh thực tế
              </h2>
              <p className="text-xs text-slate-muted">
                Chạm để kích hoạt Function Calling trên dữ liệu ví thật
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-2.5">
            {PROMPT_CHIPS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={sending}
                onClick={() => void sendMessage(prompt)}
                className="w-full rounded-xl border border-hairline bg-subtle/70 px-3.5 py-3 text-left text-xs font-medium leading-relaxed text-ink transition-colors hover:border-emerald-brand hover:bg-emerald-soft/60 disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        <div className="surface-card rounded-2xl p-5">
          <h3 className="text-sm font-bold text-ink">
            Nguyên tắc Human-in-the-Loop
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-muted">
            Trợ lý AI chỉ có quyền tra cứu ngân sách, quét rủi ro và lập phiếu
            lệnh thanh toán nháp. Không bao giờ tự ý trừ tiền khi chưa có thao
            tác xác nhận trực tiếp từ người dùng kèm khóa Idempotency-Key.
          </p>
        </div>
      </div>

      <div className="surface-card flex min-h-[580px] flex-col overflow-hidden rounded-2xl lg:col-span-8">
        <div className="flex items-center justify-between border-b border-hairline px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Cpu size={20} weight="duotone" className="text-emerald-brand" />
            <div>
              <h2 className="text-sm font-bold text-ink">
                Trợ lý AI Mua sắm & Tài chính AnTín
              </h2>
              <p className="text-xs text-slate-muted">
                Kết nối trực tiếp 5 công cụ truy vấn sổ cái và Lá chắn Chống Lừa
                Đảo
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            const traces = msg.toolTraces ?? [];
            const tracesOpen = Boolean(openTraces[msg.id]);
            const draft = msg.preparedTransfer;
            const draftState = draftStates[msg.id] ?? { status: "idle" };

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  isUser ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-2xl px-4 py-3.5 text-sm leading-relaxed sm:max-w-[85%] ${
                    isUser
                      ? "bg-emerald-brand text-white dark:text-[#041510]"
                      : "border border-hairline bg-subtle/70 text-ink"
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.content}</p>

                  {!isUser && msg.aiEngine && (
                    <div className="mt-2.5 flex items-center gap-2 text-[11px] text-slate-muted">
                      <span className="rounded-md border border-hairline bg-surface px-2 py-0.5 font-mono">
                        {msg.aiEngine !== "deterministic-fallback"
                          ? `Gemini AI (${msg.aiEngine})`
                          : "Fallback cục bộ"}
                      </span>
                      <span className="font-mono">
                        {formatShortTime(msg.createdAt)}
                      </span>
                    </div>
                  )}
                </div>

                {!isUser && msg.budgetAlert && (
                  <div className="mt-2 flex max-w-[92%] items-start gap-2 rounded-xl border border-risk-caution/45 bg-risk-caution-soft px-3.5 py-2.5 text-xs text-risk-caution sm:max-w-[85%]">
                    <Warning
                      size={16}
                      weight="fill"
                      className="mt-0.5 shrink-0"
                    />
                    <span className="font-medium">{msg.budgetAlert}</span>
                  </div>
                )}

                {!isUser && traces.length > 0 && (
                  <div className="mt-2 w-full max-w-[92%] rounded-xl border border-hairline bg-surface sm:max-w-[85%]">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenTraces((prev) => ({
                          ...prev,
                          [msg.id]: !prev[msg.id],
                        }))
                      }
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-ink hover:bg-subtle/60"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Wrench
                          size={15}
                          weight="duotone"
                          className="text-emerald-brand"
                        />
                        <span>
                          Lịch sử gọi công cụ thật ({traces.length} công cụ)
                        </span>
                      </span>
                      {tracesOpen ? (
                        <CaretUp size={14} />
                      ) : (
                        <CaretDown size={14} />
                      )}
                    </button>

                    {tracesOpen && (
                      <div className="space-y-2 border-t border-hairline px-3.5 py-3">
                        {traces.map((trace, index) => (
                          <div
                            key={`${trace.toolName}-${index}`}
                            className="rounded-lg border border-hairline bg-subtle/60 p-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-mono font-semibold text-ink">
                                {trace.toolName}
                              </span>
                              <span
                                className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase ${
                                  trace.status === "blocked"
                                    ? "bg-risk-critical-soft text-risk-critical"
                                    : trace.status === "warning"
                                      ? "bg-risk-caution-soft text-risk-caution"
                                      : "bg-emerald-soft text-emerald-brand"
                                }`}
                              >
                                {trace.status}
                              </span>
                            </div>
                            <p className="mt-1 text-slate-muted">
                              {trace.resultSummary}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {!isUser && draft && (
                  <div className="mt-2.5 w-full max-w-[92%] rounded-2xl border border-hairline bg-surface p-4 shadow-xs sm:max-w-[85%]">
                    {(() => {
                      const vMeta = getVerdictMeta(draft.verdict);
                      return (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline pb-3">
                            <div className="flex items-center gap-2">
                              {draft.safeToProceed ? (
                                <ShieldCheck
                                  size={20}
                                  weight="duotone"
                                  className="text-emerald-brand"
                                />
                              ) : (
                                <ShieldSlash
                                  size={20}
                                  weight="fill"
                                  className="text-risk-critical"
                                />
                              )}
                              <span className="text-xs font-bold text-ink">
                                Phiếu Lệnh Thanh Toán Chờ Xác Nhận
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`font-mono text-xs font-bold tabular-nums ${vMeta.textColor}`}
                              >
                                Rủi ro {draft.riskScore}/100
                              </span>
                              <span
                                className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${vMeta.badgeClass}`}
                              >
                                {vMeta.label}
                              </span>
                            </div>
                          </div>

                          <div className="mt-3 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                            <div>
                              <span className="text-slate-muted">Người nhận:</span>
                              <p className="font-semibold text-ink">
                                {draft.recipientName}
                              </p>
                            </div>
                            <div>
                              <span className="text-slate-muted">
                                Số tiền thanh toán:
                              </span>
                              <p className="font-mono text-base font-bold tabular-nums text-emerald-brand">
                                {formatVnd(draft.amountVnd)}
                              </p>
                            </div>
                            <div>
                              <span className="text-slate-muted">
                                Tài khoản & Ngân hàng:
                              </span>
                              <p className="font-mono text-ink">
                                {draft.recipientAccount} ({draft.recipientBank})
                              </p>
                            </div>
                            <div>
                              <span className="text-slate-muted">Danh mục:</span>
                              <p className="font-medium text-ink">
                                {getCategoryLabel(draft.category)}
                              </p>
                            </div>
                          </div>

                          <p className="mt-2.5 rounded-xl bg-subtle px-3 py-2 text-xs text-slate-muted">
                            Nội dung: {draft.note}
                          </p>
                          <p className="mt-2 text-xs text-slate-muted">
                            Đánh giá an ninh: {draft.riskHeadline}
                          </p>

                          <div className="mt-3.5">
                            {!draft.safeToProceed ? (
                              <div className="flex items-start gap-2 rounded-xl border border-risk-critical/40 bg-risk-critical-soft p-3 text-xs font-semibold text-risk-critical">
                                <ShieldSlash
                                  size={18}
                                  weight="fill"
                                  className="mt-0.5 shrink-0"
                                />
                                <span>
                                  Đã chặn giao dịch rủi ro cao: AnTín khóa nút
                                  xác nhận để bảo vệ số dư sổ cái của bạn.
                                </span>
                              </div>
                            ) : draftState.status === "done" ? (
                              <div className="flex items-start gap-2 rounded-xl border border-emerald-brand/35 bg-emerald-soft p-3 text-xs text-emerald-brand">
                                <CheckCircle
                                  size={18}
                                  weight="fill"
                                  className="mt-0.5 shrink-0"
                                />
                                <div>
                                  <p className="font-bold">
                                    {draftState.message}
                                  </p>
                                  {draftState.txId && (
                                    <p className="mt-0.5 font-mono text-ink">
                                      Mã GD: {draftState.txId}
                                      {typeof draftState.newBalanceVnd ===
                                      "number"
                                        ? ` | Số dư mới: ${formatVnd(draftState.newBalanceVnd)}`
                                        : ""}
                                    </p>
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="space-y-2">
                                {draftState.status === "error" && (
                                  <p className="rounded-xl border border-risk-critical/35 bg-risk-critical-soft px-3 py-2 text-xs text-risk-critical">
                                    {draftState.message}
                                  </p>
                                )}
                                <button
                                  type="button"
                                  disabled={draftState.status === "submitting"}
                                  onClick={() =>
                                    void executePreparedTransfer(msg.id, draft)
                                  }
                                  className="btn-primary w-full py-2.5 text-xs"
                                >
                                  <ShieldCheck size={16} weight="bold" />
                                  <span>
                                    {draftState.status === "submitting"
                                      ? "Đang thực thi qua Sổ cái kép..."
                                      : "Xác nhận thanh toán an toàn"}
                                  </span>
                                </button>
                              </div>
                            )}
                          </div>
                        </>
                      );
                    })()}
                  </div>
                )}
              </div>
            );
          })}

          {sending && (
            <div className="flex items-center gap-2 rounded-2xl border border-hairline bg-subtle/70 px-4 py-3 text-xs text-slate-muted">
              <Sparkle
                size={16}
                weight="duotone"
                className="animate-pulse text-emerald-brand"
              />
              <span>
                Trợ lý AI đang gọi công cụ kiểm tra số dư, ngân sách và kho luật
                an ninh...
              </span>
            </div>
          )}

          <div ref={endRef} />
        </div>

        {error && (
          <div className="mx-5 mb-2 flex items-center gap-2 rounded-xl border border-risk-critical/40 bg-risk-critical-soft px-3.5 py-2.5 text-xs text-risk-critical">
            <WarningCircle size={16} weight="fill" className="shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="border-t border-hairline bg-surface p-4"
        >
          <label htmlFor="copilot-input" className="sr-only">
            Nhập yêu cầu cho Trợ lý AI AnTín
          </label>
          <div className="flex items-center gap-2.5">
            <input
              id="copilot-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Hỏi về ngân sách, kiểm tra link shop hoặc yêu cầu lập lệnh chuyển tiền..."
              className="input-field flex-1"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="btn-primary px-4 py-2.5 text-sm"
            >
              <PaperPlaneTilt size={17} weight="bold" />
              <span className="hidden sm:inline">Gửi</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
