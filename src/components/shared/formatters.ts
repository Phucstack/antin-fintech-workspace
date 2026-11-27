import {
  BUDGET_CATEGORY_LABELS,
  type BudgetCategory,
  type RiskSeverity,
  type ScamVerdict,
  type SecOpsCaseCategory,
  type SecOpsCaseStatus,
  type ThreatRuleType,
} from "@/lib/types";

export function formatVnd(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat("vi-VN").format(safe)} đ`;
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "Vừa cập nhật";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

export function formatShortTime(iso: string | null | undefined): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(date);
}

export function generateUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const part = () =>
    Math.floor((1 + Math.random()) * 0x10000)
      .toString(16)
      .substring(1);
  return `${part()}${part()}-${part()}-4${part().slice(1)}-a${part().slice(1)}-${part()}${part()}${part()}`;
}

export function getCategoryLabel(category: BudgetCategory): string {
  return BUDGET_CATEGORY_LABELS[category] ?? "Chi tiêu khác";
}

export interface VerdictDisplay {
  label: string;
  badgeClass: string;
  borderClass: string;
  barColor: string;
  textColor: string;
}

export function getVerdictMeta(verdict: ScamVerdict): VerdictDisplay {
  switch (verdict) {
    case "BLOCKED":
      return {
        label: "ĐÃ CHẶN TỨC THÌ",
        badgeClass:
          "bg-risk-critical text-white dark:text-white border border-risk-critical",
        borderClass: "border-risk-critical/50 bg-risk-critical-soft",
        barColor: "bg-risk-critical",
        textColor: "text-risk-critical",
      };
    case "DANGEROUS":
      return {
        label: "NGUY HIỂM",
        badgeClass:
          "bg-risk-critical-soft text-risk-critical border border-risk-critical/35",
        borderClass: "border-risk-critical/40 bg-risk-critical-soft/70",
        barColor: "bg-risk-critical",
        textColor: "text-risk-critical",
      };
    case "CAUTION":
      return {
        label: "CẦN CẨN TRỌNG",
        badgeClass:
          "bg-risk-caution-soft text-risk-caution border border-risk-caution/35",
        borderClass: "border-risk-caution/40 bg-risk-caution-soft/70",
        barColor: "bg-risk-caution",
        textColor: "text-risk-caution",
      };
    case "SAFE":
    default:
      return {
        label: "AN TOÀN",
        badgeClass:
          "bg-emerald-soft text-emerald-brand border border-emerald-brand/30",
        borderClass: "border-emerald-brand/30 bg-emerald-soft/60",
        barColor: "bg-emerald-brand",
        textColor: "text-emerald-brand",
      };
  }
}

export function getSeverityMeta(severity: RiskSeverity | "INFO"): {
  label: string;
  badgeClass: string;
  dotClass: string;
} {
  switch (severity) {
    case "CRITICAL":
      return {
        label: "NGHIÊM TRỌNG",
        badgeClass:
          "bg-risk-critical-soft text-risk-critical border border-risk-critical/35",
        dotClass: "bg-risk-critical",
      };
    case "HIGH":
      return {
        label: "RỦI RO CAO",
        badgeClass:
          "bg-risk-critical-soft text-risk-critical border border-risk-critical/25",
        dotClass: "bg-risk-critical",
      };
    case "MEDIUM":
      return {
        label: "TRUNG BÌNH",
        badgeClass:
          "bg-risk-caution-soft text-risk-caution border border-risk-caution/35",
        dotClass: "bg-risk-caution",
      };
    case "LOW":
      return {
        label: "THẤP",
        badgeClass:
          "bg-emerald-soft text-emerald-brand border border-emerald-brand/30",
        dotClass: "bg-emerald-brand",
      };
    case "INFO":
    default:
      return {
        label: "THÔNG TIN",
        badgeClass: "bg-subtle text-slate-muted border border-hairline",
        dotClass: "bg-slate-muted",
      };
  }
}

export function getRuleTypeLabel(type: ThreatRuleType): string {
  switch (type) {
    case "account":
      return "Số tài khoản";
    case "domain":
      return "Tên miền độc hại";
    case "keyword":
      return "Từ khóa lừa đảo";
    case "velocity":
      return "Bất thường tần suất";
    case "ip":
      return "Địa chỉ IP";
  }
}

export function getCaseCategoryLabel(category: SecOpsCaseCategory): string {
  switch (category) {
    case "SCAM_REPORT":
      return "Báo cáo lừa đảo";
    case "REPLAY_ATTACK":
      return "Replay Attack HMAC";
    case "BRUTE_FORCE":
      return "Dò quét Brute-Force";
    case "VELOCITY_ANOMALY":
      return "Bất thường giao dịch";
    case "PHISHING_WAVE":
      return "Đợt lừa đảo diện rộng";
  }
}

export function getCaseStatusMeta(status: SecOpsCaseStatus): {
  label: string;
  badgeClass: string;
} {
  switch (status) {
    case "OPEN":
      return {
        label: "Đang mở",
        badgeClass:
          "bg-risk-critical-soft text-risk-critical border border-risk-critical/30",
      };
    case "INVESTIGATING":
      return {
        label: "Đang điều tra",
        badgeClass:
          "bg-risk-caution-soft text-risk-caution border border-risk-caution/30",
      };
    case "MITIGATED":
      return {
        label: "Đã xử lý",
        badgeClass:
          "bg-emerald-soft text-emerald-brand border border-emerald-brand/30",
      };
    case "FALSE_POSITIVE":
      return {
        label: "Cảnh báo nhầm",
        badgeClass: "bg-subtle text-slate-muted border border-hairline",
      };
  }
}
