"use client";

import React, { useEffect } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Brain,
  CheckCircle,
  LockKey,
  ShieldCheck,
  ShieldWarning,
  X,
} from "@phosphor-icons/react";
import { useAppShell } from "@/components/ThemeProvider";

const GUIDE_STEPS = [
  {
    step: "Bước 1",
    title: "Đăng nhập 1 chạm vai trò Khách hàng",
    detail:
      "Tại trang Đăng nhập, chọn Nguyễn Minh Anh (minhanh@antin.vn). Quan sát số dư ví Sổ cái kép 24.500.000 đ với trạng thái Nợ = Có và thử quét Ảnh mẫu Biên lai giả mạo bằng Gemini 2.5 Flash.",
    icon: ShieldCheck,
    href: "/login",
    cta: "Mở trang Đăng nhập",
  },
  {
    step: "Bước 2",
    title: "Quét và Báo cáo STK lừa đảo mới (Test vòng lặp)",
    detail:
      "Trong tab Lá Chắn Chống Lừa Đảo, bấm chip Kịch bản: STK lừa đảo mới (6677889900). Sau khi AI chấm điểm nguy hiểm, bấm Báo cáo ngay cho Đội Fintech SecOps để đẩy vụ việc thật sang trung tâm điều hành.",
    icon: ShieldWarning,
    href: "/consumer",
    cta: "Mở Không gian Người dùng",
  },
  {
    step: "Bước 3",
    title: "Kiểm chứng RBAC 403, AI Điều tra và Phê duyệt Luật",
    detail:
      "Thử mở /secops bằng tài khoản Khách hàng để thấy cơ chế bảo vệ RBAC 403 Forbidden. Sau đó chuyển nhanh 1 chạm sang Trần Quốc Bảo, bấm Chạy AI Điều tra và Phê duyệt & Phát hành Luật toàn hệ thống.",
    icon: Brain,
    href: "/secops",
    cta: "Mở Trung tâm SecOps",
  },
  {
    step: "Bước 4",
    title: "Kiểm chứng Chặn tức thì và Idempotency-Key",
    detail:
      "Quay lại /consumer, quét lại STK 6677889900 hoặc thử chuyển tiền để thấy hệ thống báo ĐÃ CHẶN TỨC THÌ. Tiếp tục thử nút gửi lại cùng Idempotency-Key trong tab Ví để kiểm chứng chống trừ tiền 2 lần.",
    icon: LockKey,
    href: "/consumer",
    cta: "Quay lại kiểm chứng",
  },
];

export function JudgeGuideModal() {
  const { guideOpen, setGuideOpen } = useAppShell();
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!guideOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setGuideOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [guideOpen, setGuideOpen]);

  return (
    <AnimatePresence>
      {guideOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="judge-guide-title"
        >
          <motion.div
            initial={prefersReduced ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReduced ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setGuideOpen(false)}
            className="fixed inset-0 bg-ink/40 backdrop-blur-[2px]"
          />

          <motion.aside
            initial={prefersReduced ? false : { x: "100%" }}
            animate={{ x: 0 }}
            exit={prefersReduced ? undefined : { x: "100%" }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex h-full w-full max-w-xl flex-col border-l border-hairline bg-surface shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-hairline px-6 py-5">
              <div>
                <h2
                  id="judge-guide-title"
                  className="text-lg font-bold tracking-tight text-ink"
                >
                  Hướng dẫn kiểm thử nhanh 3 phút
                </h2>
                <p className="mt-1 text-sm text-slate-muted">
                  Trải nghiệm toàn bộ vòng lặp bảo vệ khép kín giữa Khách hàng và
                  Đội Fintech SecOps trên dữ liệu thật.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Đóng hướng dẫn"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-hairline bg-surface text-slate-muted hover:border-emerald-brand hover:text-ink"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
              <div className="rounded-2xl border border-emerald-brand/25 bg-emerald-soft/70 p-4">
                <p className="text-xs font-semibold text-emerald-brand">
                  Tài khoản kiểm thử có sẵn (băm mật khẩu scrypt thật)
                </p>
                <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div className="rounded-xl border border-hairline bg-surface p-3">
                    <p className="text-xs font-bold text-ink">
                      Nguyễn Minh Anh (Khách hàng)
                    </p>
                    <p className="mt-1 font-mono text-xs text-slate-muted">
                      minhanh@antin.vn
                    </p>
                    <p className="font-mono text-xs text-emerald-brand">
                      AnTinDemo#2026
                    </p>
                  </div>
                  <div className="rounded-xl border border-hairline bg-surface p-3">
                    <p className="text-xs font-bold text-ink">
                      Trần Quốc Bảo (Fintech SecOps)
                    </p>
                    <p className="mt-1 font-mono text-xs text-slate-muted">
                      quocbao@antin.vn
                    </p>
                    <p className="font-mono text-xs text-emerald-brand">
                      SecOpsDemo#2026
                    </p>
                  </div>
                </div>
              </div>

              <ol className="space-y-3">
                {GUIDE_STEPS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <li
                      key={item.step}
                      className="rounded-2xl border border-hairline bg-surface p-4"
                    >
                      <div className="flex items-start gap-3">
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
                          <Icon size={20} weight="duotone" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="rounded-lg bg-subtle px-2 py-0.5 font-mono text-xs font-semibold text-emerald-brand">
                              {item.step}
                            </span>
                            <h3 className="text-sm font-bold text-ink">
                              {item.title}
                            </h3>
                          </div>
                          <p className="mt-1.5 text-sm leading-relaxed text-slate-muted">
                            {item.detail}
                          </p>
                          <Link
                            href={item.href}
                            onClick={() => setGuideOpen(false)}
                            className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-brand hover:underline"
                          >
                            <span>{item.cta}</span>
                            <ArrowRight size={14} weight="bold" />
                          </Link>
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ol>

              <div className="flex items-start gap-2.5 rounded-xl border border-hairline bg-subtle p-3.5 text-xs text-slate-muted">
                <CheckCircle
                  size={18}
                  weight="duotone"
                  className="mt-0.5 shrink-0 text-emerald-brand"
                />
                <span>
                  Mọi lúc trong phiên thử nghiệm, bạn có thể bấm nút Đặt lại Demo
                  ở thanh tiêu đề trong Không gian Người dùng hoặc Fintech SecOps
                  để khôi phục sạch toàn bộ dữ liệu gốc.
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-hairline px-6 py-4">
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                className="btn-secondary px-4 py-2 text-sm"
              >
                Đóng
              </button>
              <Link
                href="/login"
                onClick={() => setGuideOpen(false)}
                className="btn-primary px-5 py-2 text-sm"
              >
                <span>Bắt đầu kiểm thử ngay</span>
                <ArrowRight size={16} weight="bold" />
              </Link>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}
