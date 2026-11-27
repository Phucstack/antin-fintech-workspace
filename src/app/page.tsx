import React from "react";
import Link from "next/link";
import {
  ArrowRight,
  Brain,
  Fingerprint,
  LockKey,
  Scales,
  ShieldCheck,
  Sparkle,
  Wallet,
} from "@phosphor-icons/react/dist/ssr";
import { BrandMark } from "@/components/BrandMark";
import { FadeIn, RevealOnScroll } from "@/components/MotionPrimitives";
import {
  ClosedLoopWalkthrough,
  HeroGuideTrigger,
  LiveSystemTelemetryStrip,
} from "@/components/landing/LandingSections";

const ENGINEERING_PILLARS = [
  {
    icon: Brain,
    title: "Gemini 2.5 Flash đa phương thức & Tool Calling",
    summary:
      "Đọc hiểu văn bản, liên kết, ảnh biên lai giả và thực thi trực tiếp 5 công cụ truy vấn số dư, ngân sách cùng kho luật an ninh thật.",
  },
  {
    icon: Scales,
    title: "Sổ cái kép bất biến (Nợ = Có)",
    summary:
      "Mọi giao dịch thanh toán đều sinh cặp bút toán Nợ và Có cân bằng tuyệt đối, kiểm chứng tự động ở cả tầng khách hàng và SecOps.",
  },
  {
    icon: Fingerprint,
    title: "Idempotency-Key chống trừ tiền 2 lần",
    summary:
      "Mọi lệnh chuyển tiền gắn khóa duy nhất kèm hàm băm SHA-256 dữ liệu gửi lên, hoàn trả kết quả cũ khi bấm lặp và từ chối sửa đổi payload.",
  },
  {
    icon: LockKey,
    title: "RBAC khép kín & Webhook HMAC-SHA256",
    summary:
      "Phiên đăng nhập ký HMAC HttpOnly, chặn 403 khi vượt quyền SecOps, xác thực chữ ký webhook kèm chống phát lại trong cửa sổ 300 giây.",
  },
];

export default function LandingPage() {
  return (
    <div className="bg-canvas text-ink">
      <section className="mx-auto flex min-h-[calc(100dvh-4rem)] max-w-7xl items-center px-4 pb-12 pt-12 sm:px-6 md:pt-16 lg:px-8">
        <div className="grid w-full grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          <FadeIn className="lg:col-span-6">
            <p className="inline-flex items-center gap-2 rounded-lg border border-emerald-brand/25 bg-emerald-soft px-3 py-1 text-xs font-semibold text-emerald-brand">
              <ShieldCheck size={15} weight="duotone" />
              <span>Nền tảng Tài chính Số & An ninh AI</span>
            </p>

            <h1 className="mt-5 text-3xl font-bold leading-[1.15] tracking-tight text-ink sm:text-4xl lg:text-[36px] xl:text-[44px]">
              Tài chính số an tâm,
              <br />
              <span className="text-emerald-brand">lá chắn AI phản ứng tức thì.</span>
            </h1>

            <p className="mt-5 max-w-[52ch] text-base leading-relaxed text-slate-muted sm:text-lg">
              Kết nối trợ lý thanh toán người dùng với trung tâm Fintech SecOps
              trong vòng lặp chống lừa đảo khép kín.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/login"
                className="btn-primary px-6 py-3 text-sm sm:text-base"
              >
                <span>Trải nghiệm ngay</span>
                <ArrowRight size={18} weight="bold" />
              </Link>
              <HeroGuideTrigger />
            </div>
          </FadeIn>

          <FadeIn delay={0.08} className="lg:col-span-6">
            <div className="overflow-hidden rounded-2xl border border-hairline bg-surface shadow-[0_20px_50px_-24px_rgba(15,23,42,0.18)]">
              <img
                src="/images/hero-workspace.jpg"
                alt="Khối khiên thủy tinh AnTín đặt trên lớp kính xanh ngọc lục bảo và nhôm phay dưới ánh sáng tự nhiên"
                className="h-auto w-full object-cover"
                width={1280}
                height={720}
              />
            </div>
          </FadeIn>
        </div>
      </section>

      <section className="border-t border-hairline bg-surface/60 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <RevealOnScroll>
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                Vòng lặp bảo vệ khép kín 4 bước
              </h2>
              <p className="mt-2.5 text-base leading-relaxed text-slate-muted">
                Dữ liệu không nằm rời rạc: một cảnh báo từ người dùng đi thẳng vào
                hàng đợi SecOps và quay lại bảo vệ toàn cộng đồng ngay lập tức.
              </p>
            </div>
            <div className="mt-8">
              <ClosedLoopWalkthrough />
            </div>
          </RevealOnScroll>
        </div>
      </section>

      <section className="border-t border-hairline py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <RevealOnScroll>
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                Hai không gian liên thông trên cùng lõi dữ liệu
              </h2>
              <p className="mt-2.5 text-base leading-relaxed text-slate-muted">
                Thiết kế tách biệt theo vai trò thực tế nhưng đồng bộ trạng thái
                luật chặn và sổ cái theo thời gian thực.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="surface-card flex flex-col justify-between rounded-2xl p-7 sm:p-8 lg:col-span-7">
                <div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
                    <Wallet size={24} weight="duotone" />
                  </div>
                  <h3 className="mt-5 text-xl font-bold tracking-tight text-ink sm:text-2xl">
                    Trợ lý AI & Lá chắn Người dùng
                  </h3>
                  <p className="mt-2.5 max-w-[58ch] text-sm leading-relaxed text-slate-muted sm:text-base">
                    Dành cho giao dịch thường ngày: kiểm tra độ an toàn trước khi
                    chuyển tiền, quét ảnh biên lai và tin nhắn giả mạo, quản lý
                    ngân sách theo danh mục và xác nhận phiếu lệnh thanh toán do
                    trợ lý AI soạn sẵn.
                  </p>

                  <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div className="rounded-xl border border-hairline bg-subtle/70 p-3.5">
                      <p className="text-xs font-bold text-ink">
                        Lá Chắn Chống Lừa Đảo
                      </p>
                      <p className="mt-1 text-xs text-slate-muted">
                        Quét văn bản, link, STK và ảnh biên lai đa phương thức.
                      </p>
                    </div>
                    <div className="rounded-xl border border-hairline bg-subtle/70 p-3.5">
                      <p className="text-xs font-bold text-ink">
                        Trợ lý Mua sắm AI
                      </p>
                      <p className="mt-1 text-xs text-slate-muted">
                        Gọi công cụ kiểm tra ngân sách, chỉ tạo lệnh chờ xác nhận.
                      </p>
                    </div>
                    <div className="rounded-xl border border-hairline bg-subtle/70 p-3.5">
                      <p className="text-xs font-bold text-ink">
                        Ví Sổ Cái Kép
                      </p>
                      <p className="mt-1 text-xs text-slate-muted">
                        Cân bằng Nợ = Có, bảo vệ chống trừ tiền lặp bằng UUID.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="mt-7">
                  <Link
                    href="/consumer"
                    className="btn-secondary px-5 py-2.5 text-sm"
                  >
                    <span>Vào Không gian Người dùng</span>
                    <ArrowRight size={16} weight="bold" />
                  </Link>
                </div>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-emerald-brand/30 bg-[#047857] p-7 text-white shadow-[0_18px_40px_-20px_rgba(4,120,87,0.5)] dark:bg-[#064E3B] sm:p-8 lg:col-span-5">
                <div>
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/15 text-white">
                    <Sparkle size={24} weight="duotone" />
                  </div>
                  <h3 className="mt-5 text-xl font-bold tracking-tight text-white sm:text-2xl">
                    Không gian Tương lai Fintech SecOps
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-emerald-50/90 sm:text-base">
                    Buồng điều hành tập trung cho chuyên viên an ninh tài chính:
                    tiếp nhận báo cáo lừa đảo, mô phỏng tấn công an toàn, điều
                    tra chuỗi xâm nhập bằng AI và phát hành luật phòng thủ chỉ
                    với một chạm.
                  </p>

                  <div className="mt-6 space-y-2.5 text-sm text-emerald-50">
                    <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5">
                      Điều tra vụ việc tự động bằng Gemini 2.5 Flash
                    </div>
                    <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5">
                      Đồ thị truy vết liên đới IP, thiết bị, tên miền và STK
                    </div>
                    <div className="rounded-xl border border-white/15 bg-white/10 px-3.5 py-2.5">
                      Kiểm soát bật/tắt luật trực tiếp và nhật ký kiểm toán
                    </div>
                  </div>
                </div>

                <div className="mt-7">
                  <Link
                    href="/secops"
                    className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-5 py-2.5 text-sm font-semibold text-[#047857] transition-colors hover:bg-emerald-50"
                  >
                    <span>Mở Trung tâm Fintech SecOps</span>
                    <ArrowRight size={16} weight="bold" />
                  </Link>
                </div>
              </div>
            </div>
          </RevealOnScroll>
        </div>
      </section>

      <section className="border-t border-hairline bg-surface/60 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <RevealOnScroll>
            <div className="max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">
                Cam kết kỹ thuật thực thụ
              </h2>
              <p className="mt-2.5 text-base leading-relaxed text-slate-muted">
                Mọi cơ chế an toàn tài chính và điều phối AI đều vận hành bằng
                logic máy chủ thật, sẵn sàng kiểm chứng trực tiếp.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2">
              {ENGINEERING_PILLARS.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="surface-card rounded-2xl p-6"
                  >
                    <div className="flex items-start gap-4">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-soft text-emerald-brand">
                        <Icon size={22} weight="duotone" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold text-ink">
                          {item.title}
                        </h3>
                        <p className="mt-1.5 text-sm leading-relaxed text-slate-muted">
                          {item.summary}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <LiveSystemTelemetryStrip />
          </RevealOnScroll>
        </div>
      </section>

      <footer className="border-t border-hairline bg-surface py-10">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6 lg:px-8">
          <div>
            <BrandMark />
            <p className="mt-2 max-w-md text-sm text-slate-muted">
              AnTín: Nền tảng tài chính số lấy con người làm trung tâm, vận hành
              bằng AI và an ninh khép kín.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/consumer"
              className="text-sm font-medium text-slate-muted hover:text-emerald-brand"
            >
              Người dùng
            </Link>
            <Link
              href="/secops"
              className="text-sm font-medium text-slate-muted hover:text-emerald-brand"
            >
              Fintech SecOps
            </Link>
            <Link href="/login" className="btn-primary px-5 py-2.5 text-sm">
              <span>Trải nghiệm ngay</span>
              <ArrowRight size={16} weight="bold" />
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
