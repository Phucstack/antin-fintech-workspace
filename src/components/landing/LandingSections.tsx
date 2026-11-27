"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import {
  ArrowRight,
  Brain,
  CheckCircle,
  Compass,
  Gavel,
  Pulse,
  Scan,
  ShieldCheck,
} from "@phosphor-icons/react";
import type { HealthResponse } from "@/lib/types";
import { useAppShell } from "@/components/ThemeProvider";

export function HeroGuideTrigger() {
  const { setGuideOpen } = useAppShell();
  return (
    <button
      type="button"
      onClick={() => setGuideOpen(true)}
      className="btn-secondary px-5 py-3 text-sm sm:text-base"
    >
      <Compass size={18} weight="duotone" className="text-emerald-brand" />
      <span>Xem hướng dẫn 3 phút</span>
    </button>
  );
}

const LOOP_STEPS = [
  {
    id: "scan",
    number: "1",
    shortTitle: "Người dùng quét và báo cáo",
    headline: "Phát hiện đa phương thức trước khi chuyển tiền",
    description:
      "Khách hàng dán tin nhắn, liên kết, số tài khoản hoặc tải ảnh biên lai nghi ngờ. Gemini 2.5 Flash trích xuất thực thể, đối chiếu luật đang hiệu lực và cho phép báo cáo thẳng về đội SecOps.",
    surfaceLabel: "Không gian Người dùng",
    href: "/consumer",
    icon: Scan,
    signalLabel: "Đầu vào: Văn bản, URL, STK, Ảnh biên lai",
  },
  {
    id: "investigate",
    number: "2",
    shortTitle: "Fintech SecOps AI điều tra",
    headline: "Tổng hợp chuỗi tấn công và liên đới thực thể",
    description:
      "Báo cáo của người dùng xuất hiện ngay trong hàng đợi SecOps kèm IP, dấu vân tay thiết bị và đồ thị liên đới. Chuyên viên chạy AI Điều tra để dựng nguyên nhân gốc và đề xuất luật chặn.",
    surfaceLabel: "Trung tâm Fintech SecOps",
    href: "/secops",
    icon: Brain,
    signalLabel: "Đầu ra: Nguyên nhân gốc, Chuỗi tấn công, Luật đề xuất",
  },
  {
    id: "approve",
    number: "3",
    shortTitle: "Phê duyệt Luật 1 chạm",
    headline: "Chuyên viên kiểm soát cuối cùng, ghi vết kiểm toán",
    description:
      "Chuyên viên Fintech SecOps rà soát mẫu luật, bấm Phê duyệt & Phát hành Luật toàn hệ thống. Vụ việc tự chuyển sang Đã xử lý và toàn bộ thao tác được ghi vào Nhật ký Kiểm toán.",
    surfaceLabel: "Trung tâm Fintech SecOps",
    href: "/secops",
    icon: Gavel,
    signalLabel: "Cơ chế: Human-in-the-Loop + Audit Log",
  },
  {
    id: "protect",
    number: "4",
    shortTitle: "Bảo vệ cộng đồng tức thì",
    headline: "Chặn cứng giao dịch độc hại ngay ở tầng thanh toán",
    description:
      "Ngay sau khi luật kích hoạt, mọi phiên quét hoặc lệnh chuyển tiền liên quan của tất cả khách hàng đều nhận cảnh báo ĐÃ CHẶN TỨC THÌ và tăng bộ đếm hitCount theo thời gian thực.",
    surfaceLabel: "Lá chắn & Ví Sổ cái kép",
    href: "/consumer",
    icon: ShieldCheck,
    signalLabel: "Kết quả: Chặn giao dịch trước khi ghi sổ cái",
  },
];

export function ClosedLoopWalkthrough() {
  const [activeIndex, setActiveIndex] = useState(0);
  const prefersReduced = useReducedMotion();
  const activeStep = LOOP_STEPS[activeIndex];
  const ActiveIcon = activeStep.icon;

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="4 bước vòng lặp bảo vệ khép kín"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        {LOOP_STEPS.map((item, idx) => {
          const Icon = item.icon;
          const isSelected = idx === activeIndex;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveIndex(idx)}
              className={`group flex flex-col items-start rounded-2xl border p-4 text-left transition-all ${
                isSelected
                  ? "border-emerald-brand bg-emerald-soft/75 shadow-sm"
                  : "border-hairline bg-surface hover:border-emerald-brand/50 hover:bg-subtle/60"
              }`}
            >
              <div className="flex w-full items-center justify-between">
                <span
                  className={`inline-flex h-8 w-8 items-center justify-center rounded-xl font-mono text-xs font-bold ${
                    isSelected
                      ? "bg-emerald-brand text-white dark:text-[#041510]"
                      : "bg-subtle text-slate-muted"
                  }`}
                >
                  {item.number}
                </span>
                <Icon
                  size={20}
                  weight={isSelected ? "duotone" : "regular"}
                  className={
                    isSelected ? "text-emerald-brand" : "text-slate-muted"
                  }
                />
              </div>
              <p className="mt-3 text-sm font-bold text-ink">
                {item.shortTitle}
              </p>
              <p className="mt-1 text-xs text-slate-muted">
                {item.surfaceLabel}
              </p>
            </button>
          );
        })}
      </div>

      <motion.div
        key={activeStep.id}
        initial={prefersReduced ? false : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="surface-card rounded-2xl p-6 sm:p-8"
      >
        <div className="grid grid-cols-1 items-center gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <div className="inline-flex items-center gap-2 rounded-lg bg-emerald-soft px-2.5 py-1 text-xs font-semibold text-emerald-brand">
              <ActiveIcon size={16} weight="duotone" />
              <span>
                Bước {activeStep.number} / 4: {activeStep.surfaceLabel}
              </span>
            </div>
            <h3 className="mt-3 text-xl font-bold tracking-tight text-ink sm:text-2xl">
              {activeStep.headline}
            </h3>
            <p className="mt-2.5 max-w-[65ch] text-base leading-relaxed text-slate-muted">
              {activeStep.description}
            </p>
          </div>
          <div className="flex flex-col items-start gap-3 border-t border-hairline pt-4 lg:col-span-4 lg:items-end lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
            <p className="rounded-xl bg-subtle px-3 py-2 font-mono text-xs text-slate-muted">
              {activeStep.signalLabel}
            </p>
            <Link href={activeStep.href} className="btn-primary px-4 py-2.5 text-sm">
              <span>Mở {activeStep.surfaceLabel}</span>
              <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

export function LiveSystemTelemetryStrip() {
  const [health, setHealth] = useState<HealthResponse | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/health", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: HealthResponse | null) => {
        if (active && data) setHealth(data);
      })
      .catch(() => {
        // Silent fallback if backend not booted yet
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline bg-subtle/80 px-5 py-3.5 text-xs">
      <div className="flex items-center gap-2 font-semibold text-ink">
        <Pulse size={18} weight="duotone" className="text-emerald-brand" />
        <span>Trạng thái hạ tầng trực tiếp</span>
      </div>
      <div className="flex flex-wrap items-center gap-4 font-mono text-slate-muted">
        <span className="inline-flex items-center gap-1.5">
          <CheckCircle
            size={15}
            weight="fill"
            className="text-emerald-brand"
          />
          <span>
            AI:{" "}
            {health
              ? health.aiProvider === "gemini-2.5-flash"
                ? "Gemini 2.5 Flash"
                : "Deterministic Fallback"
              : "Gemini 2.5 Flash"}
          </span>
        </span>
        <span>
          Lưu trữ:{" "}
          {health
            ? health.dbProvider === "postgres"
              ? "PostgreSQL"
              : "Local Atomic JSON-WAL"
            : "Dual DB Engine"}
        </span>
      </div>
    </div>
  );
}
