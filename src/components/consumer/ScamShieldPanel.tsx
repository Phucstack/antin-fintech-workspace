"use client";

import React, { useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle,
  Clock,
  Cpu,
  FileImage,
  Flag,
  LinkSimple,
  MagnifyingGlass,
  ShieldCheck,
  ShieldSlash,
  ShieldWarning,
  Trash,
  UploadSimple,
  Warning,
  WarningCircle,
} from "@phosphor-icons/react";
import type { ScamAnalysisResult } from "@/lib/types";
import {
  formatDateTime,
  getSeverityMeta,
  getVerdictMeta,
} from "@/components/shared/formatters";

interface ScamShieldPanelProps {
  recentScans: ScamAnalysisResult[];
  onRefreshOverview: () => Promise<void>;
}

const PRESET_SCENARIOS = [
  {
    id: "fake-bill",
    label: "Ảnh mẫu: Biên lai giả mạo",
    sampleImagePath: "/samples/sample-fake-bill.jpg",
    text: "Người mua gửi ảnh chụp màn hình biên lai chuyển khoản 4.850.000đ qua MB Bank, hối thúc giao hàng ngay lập tức.",
    url: "",
    accountNumber: "9988776655",
    bankName: "MB Bank",
  },
  {
    id: "phishing-sms",
    label: "Ảnh mẫu: Tin nhắn giả ngân hàng",
    sampleImagePath: "/samples/sample-phishing-sms.jpg",
    text: "Tin nhắn tự xưng VCB-BaoMat24h báo giao dịch 18.500.000đ ở nước ngoài, yêu cầu bấm link hủy lệnh trong 10 phút.",
    url: "http://vietcombank-xacminh-24h.xyz",
    accountNumber: "",
    bankName: "Vietcombank",
  },
  {
    id: "shipper-scam",
    label: "Kịch bản: Giả shipper đòi phí",
    sampleImagePath: null,
    text: "Chào anh chị, em là shipper giao hàng. Đơn bị treo mã vận đơn, anh chị chuyển gấp 350.000đ phí mở khóa đơn hàng gấp vào STK 9988776655 MB Bank để em giao ngay trong 15 phút.",
    url: "",
    accountNumber: "9988776655",
    bankName: "MB Bank",
  },
  {
    id: "novel-loop",
    label: "Kịch bản: STK lừa đảo mới (Test vòng lặp)",
    sampleImagePath: null,
    text: "Bộ phận hoàn tiền khẩn cấp thông báo đơn hàng của quý khách gặp lỗi xác thực. Vui lòng chuyển tạm ứng 1.850.000đ vào STK 6677889900 tại VPBank và truy cập http://hoantien-vandon-nhanh.xyz trong 5 phút để mở khóa tài khoản và nhận lại tiền.",
    url: "http://hoantien-vandon-nhanh.xyz",
    accountNumber: "6677889900",
    bankName: "VPBank",
  },
] as const;

export function ScamShieldPanel({
  recentScans,
  onRefreshOverview,
}: ScamShieldPanelProps) {
  const [text, setText] = useState("");
  const [url, setUrl] = useState("");
  const [accountNumber, setAccountNumber] = useState("");
  const [bankName, setBankName] = useState("");
  const [sampleImagePath, setSampleImagePath] = useState<string | null>(null);
  const [uploadedPreview, setUploadedPreview] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [imageMimeType, setImageMimeType] = useState<string | null>(null);
  const [imageFileName, setImageFileName] = useState<string | null>(null);

  const [analyzing, setAnalyzing] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ScamAnalysisResult | null>(
    recentScans[0] ?? null
  );
  const [reportedCaseId, setReportedCaseId] = useState<string | null>(null);
  const [reportNotice, setReportNotice] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP).");
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setError("Kích thước ảnh tối đa 6MB. Vui lòng chọn ảnh nhẹ hơn.");
      return;
    }
    setError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === "string" ? reader.result : "";
      const commaIdx = dataUrl.indexOf(",");
      if (commaIdx === -1) return;
      setSampleImagePath(null);
      setUploadedPreview(dataUrl);
      setImageBase64(dataUrl.slice(commaIdx + 1));
      setImageMimeType(file.type || "image/jpeg");
      setImageFileName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const clearImage = () => {
    setSampleImagePath(null);
    setUploadedPreview(null);
    setImageBase64(null);
    setImageMimeType(null);
    setImageFileName(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const applyPreset = (preset: (typeof PRESET_SCENARIOS)[number]) => {
    setError(null);
    setReportNotice(null);
    setReportedCaseId(null);
    setText(preset.text);
    setUrl(preset.url);
    setAccountNumber(preset.accountNumber);
    setBankName(preset.bankName);
    setUploadedPreview(null);
    setImageBase64(null);
    setImageMimeType(null);
    setImageFileName(null);
    setSampleImagePath(preset.sampleImagePath);
  };

  const handleAnalyze = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setReportNotice(null);
    setReportedCaseId(null);

    if (
      !text.trim() &&
      !url.trim() &&
      !accountNumber.trim() &&
      !imageBase64 &&
      !sampleImagePath
    ) {
      setError(
        "Vui lòng nhập ít nhất một dữ liệu (tin nhắn, liên kết, số tài khoản hoặc ảnh chụp) để phân tích."
      );
      return;
    }

    setAnalyzing(true);
    try {
      const bodyPayload: Record<string, string> = {};
      if (text.trim()) bodyPayload.text = text.trim();
      if (url.trim()) bodyPayload.url = url.trim();
      if (accountNumber.trim()) bodyPayload.accountNumber = accountNumber.trim();
      if (bankName.trim()) bodyPayload.bankName = bankName.trim();
      if (imageBase64 && imageMimeType) {
        bodyPayload.imageBase64 = imageBase64;
        bodyPayload.imageMimeType = imageMimeType;
      } else if (sampleImagePath) {
        bodyPayload.sampleImagePath = sampleImagePath;
      }

      const res = await fetch("/api/scam/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify(bodyPayload),
      });

      const raw = (await res.json().catch(() => ({}))) as {
        analysis?: ScamAnalysisResult;
        result?: ScamAnalysisResult;
        error?: string;
      } & Partial<ScamAnalysisResult>;

      if (!res.ok) {
        throw new Error(
          raw.error || "Không thể phân tích nội dung lúc này. Vui lòng thử lại."
        );
      }

      const parsed: ScamAnalysisResult | null =
        raw.analysis ??
        raw.result ??
        (raw.id && typeof raw.riskScore === "number"
          ? (raw as ScamAnalysisResult)
          : null);

      if (!parsed) {
        throw new Error("Phản hồi phân tích không đúng định dạng mong đợi.");
      }

      setResult(parsed);
      if (parsed.escalatedCaseId) {
        setReportedCaseId(parsed.escalatedCaseId);
      }
      await onRefreshOverview();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Lỗi kết nối tới dịch vụ Lá Chắn AI."
      );
    } finally {
      setAnalyzing(false);
    }
  };

  const handleReportToSecOps = async () => {
    if (!result) return;
    setReporting(true);
    setError(null);
    setReportNotice(null);

    const primaryAccount =
      accountNumber.trim() || result.extractedEntities.accounts[0] || "";
    const primaryUrl = url.trim() || result.extractedEntities.urls[0] || "";
    const indicatorType = primaryAccount
      ? "account"
      : primaryUrl
        ? "domain"
        : "keyword";
    const indicatorValue =
      primaryAccount ||
      primaryUrl ||
      text.trim().slice(0, 64) ||
      result.inputSummary.slice(0, 64);

    try {
      const res = await fetch("/api/scam/report", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          analysisId: result.id,
          scanId: result.id,
          title: `Báo cáo từ khách hàng: ${result.headline}`,
          summaryVi: result.summaryVi,
          indicatorType,
          indicatorValue,
          accountNumber: primaryAccount || undefined,
          url: primaryUrl || undefined,
          text: text.trim() || result.inputSummary,
          riskScore: result.riskScore,
          category: "SCAM_REPORT",
        }),
      });

      const payload = (await res.json().catch(() => ({}))) as {
        caseId?: string;
        case?: { id: string };
        secopsCase?: { id: string };
        id?: string;
        error?: string;
      };

      if (!res.ok) {
        throw new Error(
          payload.error || "Không thể gửi báo cáo sang Đội Fintech SecOps."
        );
      }

      const createdId =
        payload.caseId ||
        payload.case?.id ||
        payload.secopsCase?.id ||
        payload.id ||
        "CASE-NEW";
      setReportedCaseId(createdId);
      setReportNotice(
        `Đã chuyển hồ sơ sang Trung tâm Fintech SecOps với mã vụ việc ${createdId}.`
      );
      await onRefreshOverview();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không thể gửi báo cáo lúc này."
      );
    } finally {
      setReporting(false);
    }
  };

  const activePreviewSrc = uploadedPreview || sampleImagePath;
  const verdictMeta = result ? getVerdictMeta(result.verdict) : null;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      <div className="space-y-5 lg:col-span-6">
        <div className="surface-card rounded-2xl p-5 sm:p-6">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-ink">
                Quét Đa Phương Thức Chống Lừa Đảo
              </h2>
              <p className="mt-1 text-sm text-slate-muted">
                Kiểm tra tin nhắn, liên kết, số tài khoản hoặc ảnh chụp biên lai
                trước khi thực hiện giao dịch.
              </p>
            </div>
            <ShieldCheck
              size={24}
              weight="duotone"
              className="shrink-0 text-emerald-brand"
            />
          </div>

          <div className="mt-4">
            <p className="text-xs font-semibold text-slate-muted">
              Mẫu kiểm thử nhanh 1 chạm cho Ban Giám Khảo:
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {PRESET_SCENARIOS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="rounded-xl border border-hairline bg-subtle/80 px-3 py-1.5 text-left text-xs font-semibold text-ink transition-colors hover:border-emerald-brand hover:bg-emerald-soft hover:text-emerald-brand"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleAnalyze} className="mt-5 space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="scam-text"
                className="block text-sm font-semibold text-ink"
              >
                Nội dung tin nhắn SMS / Zalo / Email nghi ngờ
              </label>
              <textarea
                id="scam-text"
                rows={4}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Dán tin nhắn đòi phí mở đơn, thông báo trúng thưởng hoặc cảnh báo khóa tài khoản..."
                className="input-field resize-y"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="scam-url"
                className="block text-sm font-semibold text-ink"
              >
                Đường dẫn / Website liên quan (tùy chọn)
              </label>
              <div className="relative">
                <input
                  id="scam-url"
                  type="text"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="Ví dụ: http://vietcombank-xacminh-24h.xyz"
                  className="input-field pl-10 font-mono text-sm"
                />
                <LinkSimple
                  size={17}
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-muted"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label
                  htmlFor="scam-account"
                  className="block text-sm font-semibold text-ink"
                >
                  Số tài khoản người nhận
                </label>
                <input
                  id="scam-account"
                  type="text"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="Ví dụ: 6677889900"
                  className="input-field font-mono text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="scam-bank"
                  className="block text-sm font-semibold text-ink"
                >
                  Ngân hàng
                </label>
                <input
                  id="scam-bank"
                  type="text"
                  list="vn-banks-scam"
                  value={bankName}
                  onChange={(e) => setBankName(e.target.value)}
                  placeholder="MB Bank, Vietcombank, VPBank..."
                  className="input-field"
                />
                <datalist id="vn-banks-scam">
                  <option value="Vietcombank" />
                  <option value="MB Bank" />
                  <option value="Techcombank" />
                  <option value="VPBank" />
                  <option value="BIDV" />
                  <option value="ACB" />
                  <option value="TPBank" />
                </datalist>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-semibold text-ink">
                Ảnh chụp biên lai hoặc tin nhắn (tùy chọn)
              </label>

              {activePreviewSrc ? (
                <div className="flex items-center gap-4 rounded-xl border border-emerald-brand/35 bg-emerald-soft/45 p-3">
                  <img
                    src={activePreviewSrc}
                    alt="Xem trước ảnh phân tích lừa đảo"
                    className="h-20 w-20 shrink-0 rounded-lg border border-hairline bg-surface object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">
                      {imageFileName
                        ? imageFileName
                        : sampleImagePath === "/samples/sample-fake-bill.jpg"
                          ? "Ảnh mẫu: Biên lai chuyển khoản giả mạo"
                          : "Ảnh mẫu: Tin nhắn giả mạo ngân hàng"}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-slate-muted">
                      {sampleImagePath
                        ? sampleImagePath
                        : `${imageMimeType || "image"} (Base64 sẵn sàng)`}
                    </p>
                    <button
                      type="button"
                      onClick={clearImage}
                      className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-risk-critical hover:underline"
                    >
                      <Trash size={14} />
                      <span>Gỡ ảnh này</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleFile(file);
                  }}
                  className={`flex flex-col items-center justify-center rounded-xl border border-dashed px-4 py-5 text-center transition-colors ${
                    dragActive
                      ? "border-emerald-brand bg-emerald-soft/60"
                      : "border-hairline bg-subtle/60 hover:border-emerald-brand/60"
                  }`}
                >
                  <UploadSimple
                    size={24}
                    weight="duotone"
                    className="text-emerald-brand"
                  />
                  <p className="mt-2 text-sm font-medium text-ink">
                    Kéo thả ảnh biên lai vào đây hoặc chọn từ máy
                  </p>
                  <p className="mt-0.5 text-xs text-slate-muted">
                    Hỗ trợ JPG, PNG, WEBP dưới 6MB. Gemini 2.5 Flash đọc trực tiếp nội dung ảnh.
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn-secondary mt-3 px-3.5 py-1.5 text-xs"
                  >
                    <FileImage size={15} />
                    <span>Chọn tệp ảnh</span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleFile(file);
                    }}
                  />
                </div>
              )}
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

            <button
              type="submit"
              disabled={analyzing}
              className="btn-primary w-full py-3 text-sm"
            >
              <MagnifyingGlass size={18} weight="bold" />
              <span>
                {analyzing
                  ? "Đang phân tích bằng Gemini 2.5 Flash & kho luật SecOps..."
                  : "Phân tích mức độ an toàn ngay"}
              </span>
            </button>
          </form>
        </div>

        {recentScans.length > 0 && (
          <div className="surface-card rounded-2xl p-5">
            <h3 className="text-sm font-bold text-ink">
              Lịch sử quét gần đây ({recentScans.length})
            </h3>
            <div className="mt-3 space-y-2">
              {recentScans.slice(0, 5).map((scan) => {
                const meta = getVerdictMeta(scan.verdict);
                const selected = result?.id === scan.id;
                return (
                  <button
                    key={scan.id}
                    type="button"
                    onClick={() => {
                      setResult(scan);
                      setReportedCaseId(scan.escalatedCaseId);
                      setReportNotice(null);
                    }}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      selected
                        ? "border-emerald-brand bg-emerald-soft/50"
                        : "border-hairline bg-surface hover:bg-subtle/70"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-ink">
                        {scan.headline || scan.inputSummary}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-muted">
                        {formatDateTime(scan.createdAt)}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`font-mono text-xs font-bold tabular-nums ${meta.textColor}`}
                      >
                        {scan.riskScore}/100
                      </span>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <div className="lg:col-span-6">
        {analyzing ? (
          <div className="surface-card space-y-4 rounded-2xl p-6">
            <div className="flex items-center justify-between">
              <div className="h-6 w-48 animate-pulse rounded-lg bg-subtle" />
              <div className="h-7 w-28 animate-pulse rounded-lg bg-subtle" />
            </div>
            <div className="h-24 animate-pulse rounded-xl bg-subtle" />
            <div className="h-32 animate-pulse rounded-xl bg-subtle" />
            <div className="h-20 animate-pulse rounded-xl bg-subtle" />
          </div>
        ) : result && verdictMeta ? (
          <div className="surface-card space-y-5 rounded-2xl p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-5">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-lg px-2.5 py-1 text-xs font-bold ${verdictMeta.badgeClass}`}
                  >
                    {verdictMeta.label}
                  </span>
                  <span className="rounded-lg border border-hairline bg-subtle px-2.5 py-1 text-xs font-medium text-slate-muted">
                    {result.scamCategory}
                  </span>
                </div>
                <h3 className="mt-3 text-xl font-bold tracking-tight text-ink">
                  {result.headline}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-muted">
                  {result.summaryVi}
                </p>
              </div>

              <div className="flex shrink-0 flex-col items-center rounded-2xl border border-hairline bg-subtle/80 px-4 py-3 text-center">
                <span className="text-[11px] font-semibold text-slate-muted">
                  Điểm rủi ro
                </span>
                <span
                  className={`mt-0.5 font-mono text-3xl font-bold tabular-nums ${verdictMeta.textColor}`}
                >
                  {result.riskScore}
                </span>
                <span className="font-mono text-[11px] text-slate-muted">
                  / 100
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-muted">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-subtle px-2.5 py-1 font-medium text-ink">
                <Cpu
                  size={15}
                  weight="duotone"
                  className="text-emerald-brand"
                />
                <span>
                  {result.aiEngine && result.aiEngine !== "deterministic-fallback"
                    ? `Gemini AI (${result.aiEngine})`
                    : "Bộ quy tắc dự phòng cục bộ"}
                </span>
              </span>
              <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                <Clock size={14} />
                <span>{result.modelLatencyMs} ms</span>
              </span>
              <span className="font-mono">{formatDateTime(result.createdAt)}</span>
            </div>

            {result.matchedRules.length > 0 && (
              <div className="rounded-2xl border border-risk-critical/45 bg-risk-critical-soft p-4">
                <div className="flex items-start gap-3">
                  <ShieldSlash
                    size={22}
                    weight="fill"
                    className="mt-0.5 shrink-0 text-risk-critical"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-risk-critical">
                      Khớp trực tiếp {result.matchedRules.length} Luật Chặn đang
                      hiệu lực từ Trung tâm Fintech SecOps
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {result.matchedRules.map((rule) => (
                        <li
                          key={rule.ruleId}
                          className="rounded-xl border border-risk-critical/25 bg-surface/90 px-3 py-2 text-xs"
                        >
                          <span className="font-mono font-semibold text-risk-critical">
                            [{rule.ruleType}] {rule.pattern}
                          </span>
                          <p className="mt-0.5 text-slate-muted">{rule.reason}</p>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

            {result.redFlags.length > 0 && (
              <div>
                <h4 className="text-sm font-bold text-ink">
                  Dấu hiệu bất thường phát hiện ({result.redFlags.length})
                </h4>
                <div className="mt-2.5 space-y-2.5">
                  {result.redFlags.map((flag, idx) => {
                    const sev = getSeverityMeta(flag.severity);
                    return (
                      <div
                        key={`${flag.signal}-${idx}`}
                        className="rounded-xl border border-hairline bg-subtle/50 p-3.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink">
                            <Warning
                              size={16}
                              weight="duotone"
                              className="text-risk-caution"
                            />
                            {flag.signal}
                          </span>
                          <span
                            className={`rounded-lg px-2 py-0.5 text-[11px] font-bold ${sev.badgeClass}`}
                          >
                            {sev.label}
                          </span>
                        </div>
                        {flag.evidence && (
                          <p className="mt-1.5 rounded-lg border border-hairline bg-surface px-2.5 py-1.5 font-mono text-xs text-ink">
                            Bằng chứng: &ldquo;{flag.evidence}&rdquo;
                          </p>
                        )}
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-muted">
                          {flag.explanation}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {(result.extractedEntities.accounts.length > 0 ||
              result.extractedEntities.urls.length > 0 ||
              result.extractedEntities.phones.length > 0 ||
              result.extractedEntities.amounts.length > 0) && (
              <div>
                <h4 className="text-sm font-bold text-ink">
                  Thực thể trích xuất tự động
                </h4>
                <div className="mt-2 flex flex-wrap gap-2">
                  {result.extractedEntities.accounts.map((acc) => (
                    <span
                      key={`acc-${acc}`}
                      className="rounded-lg border border-hairline bg-subtle px-2.5 py-1 font-mono text-xs text-ink"
                    >
                      STK: {acc}
                    </span>
                  ))}
                  {result.extractedEntities.urls.map((item) => (
                    <span
                      key={`url-${item}`}
                      className="rounded-lg border border-risk-critical/30 bg-risk-critical-soft px-2.5 py-1 font-mono text-xs text-risk-critical"
                    >
                      URL: {item}
                    </span>
                  ))}
                  {result.extractedEntities.phones.map((phone) => (
                    <span
                      key={`phone-${phone}`}
                      className="rounded-lg border border-hairline bg-subtle px-2.5 py-1 font-mono text-xs text-ink"
                    >
                      SĐT: {phone}
                    </span>
                  ))}
                  {result.extractedEntities.amounts.map((amt) => (
                    <span
                      key={`amt-${amt}`}
                      className="rounded-lg border border-hairline bg-subtle px-2.5 py-1 font-mono text-xs text-ink"
                    >
                      Số tiền: {amt}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {result.safeActions.length > 0 && (
              <div className="rounded-2xl border border-emerald-brand/25 bg-emerald-soft/45 p-4">
                <h4 className="text-sm font-bold text-emerald-brand">
                  Khuyến nghị hành động an toàn
                </h4>
                <ul className="mt-2 space-y-1.5">
                  {result.safeActions.map((action, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs leading-relaxed text-ink"
                    >
                      <CheckCircle
                        size={16}
                        weight="fill"
                        className="mt-0.5 shrink-0 text-emerald-brand"
                      />
                      <span>{action}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="border-t border-hairline pt-4">
              {reportedCaseId ? (
                <div className="rounded-2xl border border-emerald-brand/35 bg-emerald-soft p-4">
                  <p className="text-sm font-bold text-emerald-brand">
                    Đã gửi hồ sơ về Trung tâm Fintech SecOps
                  </p>
                  <p className="mt-1 text-xs text-ink">
                    {reportNotice ||
                      `Mã vụ việc đã tạo trên hàng đợi SecOps: ${reportedCaseId}. Chuyên viên có thể chạy AI Điều tra và phê duyệt luật chặn toàn hệ thống.`}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2.5">
                    <span className="rounded-lg border border-emerald-brand/30 bg-surface px-2.5 py-1 font-mono text-xs font-semibold text-ink">
                      Case ID: {reportedCaseId}
                    </span>
                    <Link
                      href="/secops"
                      className="btn-primary px-4 py-2 text-xs"
                    >
                      <span>Mở vụ việc tại Fintech SecOps</span>
                      <ArrowRight size={14} weight="bold" />
                    </Link>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-2 text-xs text-slate-muted">
                    <ShieldWarning
                      size={18}
                      weight="duotone"
                      className="mt-0.5 shrink-0 text-risk-caution"
                    />
                    <span>
                      Phát hiện dấu hiệu lừa đảo mới? Gửi ngay cho đội Fintech
                      SecOps để ban hành luật chặn bảo vệ toàn cộng đồng.
                    </span>
                  </div>
                  <button
                    type="button"
                    disabled={reporting}
                    onClick={handleReportToSecOps}
                    className="btn-secondary shrink-0 border-risk-critical/45 px-4 py-2.5 text-xs font-bold text-risk-critical hover:border-risk-critical hover:bg-risk-critical-soft"
                  >
                    <Flag size={16} weight="duotone" />
                    <span>
                      {reporting
                        ? "Đang gửi hồ sơ..."
                        : "Báo cáo ngay cho Đội Fintech SecOps"}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="surface-card flex h-full min-h-[360px] flex-col items-center justify-center rounded-2xl p-8 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-soft text-emerald-brand">
              <ShieldCheck size={30} weight="duotone" />
            </div>
            <h3 className="mt-4 text-lg font-bold text-ink">
              Sẵn sàng phân tích đa phương thức
            </h3>
            <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-muted">
              Chọn một kịch bản mẫu ở cột bên trái hoặc dán tin nhắn, số tài
              khoản, ảnh chụp biên lai để nhận điểm rủi ro và khuyến nghị an
              toàn tức thì.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
