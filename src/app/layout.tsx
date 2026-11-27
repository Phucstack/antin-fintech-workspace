import type { Metadata } from "next";
import { Be_Vietnam_Pro, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/ThemeProvider";
import { Navbar } from "@/components/Navbar";
import { JudgeGuideModal } from "@/components/JudgeGuideModal";

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam-pro",
  display: "swap",
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "AnTín | Nền tảng Tài chính Số & An ninh AI",
  description:
    "Không gian tài chính số tích hợp Lá chắn Chống Lừa Đảo đa phương thức, Trợ lý mua sắm AI và Trung tâm Fintech SecOps khép kín.",
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('antin_theme');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (stored === 'dark' || (!stored && prefersDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="vi"
      suppressHydrationWarning
      className={`${beVietnamPro.variable} ${jetBrainsMono.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-[100dvh] bg-canvas text-ink antialiased selection:bg-emerald-soft selection:text-emerald-brand">
        <ThemeProvider>
          <div className="flex min-h-[100dvh] flex-col">
            <Navbar />
            <main className="flex-1">{children}</main>
          </div>
          <JudgeGuideModal />
        </ThemeProvider>
      </body>
    </html>
  );
}
