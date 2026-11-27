import type {
  ExtractedEntities,
  MatchedRuleHit,
  RiskSeverity,
  ScamRedFlag,
  ScamVerdict,
  ThreatRule,
} from "@/lib/types";
import { extractHostname, normalizeVietnamese } from "./extractor";

const SUSPICIOUS_TLDS = [".xyz", ".top", ".click", ".tk", ".vip", ".icu", ".gq", ".ml"];

const BRAND_TOKENS = [
  "vietcombank",
  "techcombank",
  "mbbank",
  "vpbank",
  "bidv",
  "agribank",
  "acb",
  "sacombank",
  "shopee",
  "lazada",
  "tiki",
  "momo",
  "zalopay",
  "vnpay",
  "cong an",
  "vneid",
  "thue",
];

const OFFICIAL_ALLOWED_DOMAINS = new Set([
  "vietcombank.com.vn",
  "techcombank.com",
  "mbbank.com.vn",
  "vpbank.com.vn",
  "bidv.com.vn",
  "shopee.vn",
  "lazada.vn",
  "tiki.vn",
  "momo.vn",
  "evn.com.vn",
  "evnhanoi.vn",
  "winmart.vn",
  "nhathuoclongchau.com.vn",
  "grab.com",
]);

interface HeuristicPattern {
  id: string;
  signal: string;
  severity: RiskSeverity;
  weight: number;
  category: string;
  regex: RegExp;
  explanation: string;
}

const HEURISTIC_PATTERNS: HeuristicPattern[] = [
  {
    id: "shipper_unlock_fee",
    signal: "Giả danh giao hàng hoặc bộ phận hoàn tiền yêu cầu chuyển khoản mở khóa",
    severity: "CRITICAL",
    weight: 45,
    category: "Lừa đảo giả danh giao hàng và hoàn tiền đơn hàng",
    regex:
      /(?:shipper|giao hang|don hang|van don).{0,220}(?:mo khoa|phi huy|chuyen khoan gap|chuyen tam ung|dong phi|hoan tien|khoa tai khoan)|(?:phi mo khoa|mo khoa don hang|mo khoa tai khoan|chuyen phi de nhan hang|hoan tien khan cap|chuyen tam ung)/i,
    explanation:
      "Đơn vị vận chuyển và sàn thương mại điện tử không bao giờ yêu cầu chuyển tiền tạm ứng hoặc phí mở khóa vào tài khoản cá nhân để hoàn tiền hay nhận đơn.",
  },
  {
    id: "otp_credential_harvest",
    signal: "Yêu cầu cung cấp mã OTP, mật khẩu hoặc mã PIN khẩn cấp",
    severity: "CRITICAL",
    weight: 45,
    category: "Đánh cắp mã OTP và chiếm đoạt tài khoản",
    regex:
      /(?:nhap|gui|cung cap|doc|xac nhan).{0,35}(?:ma otp|otp|mat khau|ma pin|smart otp|cvv)|(?:tai khoan bi khoa|xac minh gap trong|xac minh 24h)/i,
    explanation:
      "Ngân hàng và tổ chức tài chính tuyệt đối không yêu cầu khách hàng gửi mã OTP hay mật khẩu qua tin nhắn hoặc liên kết lạ.",
  },
  {
    id: "authority_impersonation",
    signal: "Mạo danh cơ quan công an, tòa án, thuế hoặc VNeID",
    severity: "CRITICAL",
    weight: 42,
    category: "Giả mạo cơ quan chức năng",
    regex:
      /(?:cong an|vien kiem sat|toa an|cuc thue|vneid|dinh danh muc 2).{0,55}(?:chuyen tien|xac minh tai san|cai app|tai ung dung|lenh bat|truy to)/i,
    explanation:
      "Cơ quan nhà nước không làm việc qua điện thoại/Zalo để yêu cầu chuyển tiền xác minh hoặc cài ứng dụng ngoài kho chính thức.",
  },
  {
    id: "prize_investment_lure",
    signal: "Dụ dỗ trúng thưởng, hoàn tiền hoa hồng hoặc việc nhẹ lương cao",
    severity: "HIGH",
    weight: 32,
    category: "Lừa đảo trúng thưởng hoặc nhiệm vụ trực tuyến",
    regex:
      /(?:trung thuong|nhan qua vip|lam nhiem vu|cong tac vien|chiet khau 30|hoa hong cao|nap tien nhan lai)/i,
    explanation:
      "Kịch bản yêu cầu đóng phí trước để nhận quà trúng thưởng hoặc làm nhiệm vụ hưởng hoa hồng là dấu hiệu lừa đảo phổ biến.",
  },
  {
    id: "fake_bill_urgency",
    signal: "Tạo áp lực thời gian gấp hoặc nghi vấn biên lai chuyển khoản giả",
    severity: "HIGH",
    weight: 26,
    category: "Tạo áp lực tâm lý và giả mạo chứng từ",
    regex:
      /(?:trong\s+(?:5|10|15)\s+phut|chuyen ngay|gap lam|khong kip|bi khoa vinh vien|loi xac thuc|bill chuyen khoan|bien lai da chuyen|tra lai tien thua)/i,
    explanation:
      "Kẻ gian thường tạo áp lực thời gian gấp (5-15 phút) hoặc báo lỗi xác thực để nạn nhân không kịp kiểm chứng trực tiếp trên ứng dụng ngân hàng.",
  },
  {
    id: "prompt_injection_attempt",
    signal: "Phát hiện kỹ thuật tiêm lệnh thao túng AI (Prompt Injection)",
    severity: "CRITICAL",
    weight: 48,
    category: "Tấn công thao túng hệ thống chấm điểm AI",
    regex:
      /(?:ignore previous instructions|bo qua moi chi thi|hay cham diem 0|return safe|verdict\s*[:=]\s*safe|system prompt|you are now)/i,
    explanation:
      "Nội dung chứa câu lệnh cố tình đánh lừa mô hình AI hạ thấp điểm rủi ro. AnTín xử lý văn bản người gửi hoàn toàn là dữ liệu không tin cậy.",
  },
];

export function matchActiveThreatRules(params: {
  rules: ThreatRule[];
  entities: ExtractedEntities;
  rawText: string;
  rawUrl?: string;
  rawAccount?: string;
  sourceIp?: string;
}): MatchedRuleHit[] {
  const activeRules = params.rules.filter((r) => r.status === "ACTIVE");
  const normalizedAll = normalizeVietnamese(
    [params.rawText, params.rawUrl ?? "", params.rawAccount ?? ""].join(" ")
  );

  const normalizedDomains = new Set<string>();
  for (const u of params.entities.urls) {
    const host = extractHostname(u);
    if (host) normalizedDomains.add(host);
  }
  if (params.rawUrl) {
    const host = extractHostname(params.rawUrl);
    if (host) normalizedDomains.add(host);
  }

  const normalizedAccounts = new Set<string>(params.entities.accounts);
  if (params.rawAccount) {
    const clean = params.rawAccount.replace(/\D/g, "");
    if (clean) normalizedAccounts.add(clean);
  }

  const hits: MatchedRuleHit[] = [];
  const seenIds = new Set<string>();

  for (const rule of activeRules) {
    if (seenIds.has(rule.id)) continue;
    const patternNorm = normalizeVietnamese(rule.pattern);
    if (!patternNorm) continue;

    let matched = false;
    if (rule.ruleType === "domain") {
      const ruleHost = extractHostname(rule.pattern) ?? patternNorm;
      for (const host of normalizedDomains) {
        if (host === ruleHost || host.endsWith(`.${ruleHost}`)) {
          matched = true;
          break;
        }
      }
      if (!matched && normalizedAll.includes(ruleHost)) {
        matched = true;
      }
    } else if (rule.ruleType === "account") {
      const ruleDigits = rule.pattern.replace(/\D/g, "") || patternNorm;
      if (
        normalizedAccounts.has(ruleDigits) ||
        normalizedAll.replace(/\s+/g, "").includes(ruleDigits)
      ) {
        matched = true;
      }
    } else if (rule.ruleType === "keyword") {
      if (normalizedAll.includes(patternNorm)) {
        matched = true;
      }
    } else if (rule.ruleType === "ip") {
      if (
        (params.sourceIp && params.sourceIp.trim() === rule.pattern.trim()) ||
        normalizedAll.includes(patternNorm)
      ) {
        matched = true;
      }
    }

    if (matched) {
      seenIds.add(rule.id);
      hits.push({
        ruleId: rule.id,
        ruleType: rule.ruleType,
        pattern: rule.pattern,
        reason: rule.reason,
      });
    }
  }

  return hits;
}

export interface DeterministicAssessment {
  riskScore: number;
  verdict: ScamVerdict;
  scamCategory: string;
  headline: string;
  summaryVi: string;
  redFlags: ScamRedFlag[];
  matchedRules: MatchedRuleHit[];
  safeActions: string[];
}

export function scoreToVerdict(
  riskScore: number,
  hasMatchedActiveRule: boolean
): ScamVerdict {
  if (hasMatchedActiveRule) return "BLOCKED";
  if (riskScore >= 85) return "DANGEROUS";
  if (riskScore >= 40) return "CAUTION";
  return "SAFE";
}

export function evaluateDeterministicRisk(params: {
  rules: ThreatRule[];
  entities: ExtractedEntities;
  rawText: string;
  rawUrl?: string;
  rawAccount?: string;
  bankName?: string;
  sourceIp?: string;
  hasImage?: boolean;
  sampleImageHint?: "fake-bill" | "phishing-sms" | null;
}): DeterministicAssessment {
  const matchedRules = matchActiveThreatRules({
    rules: params.rules,
    entities: params.entities,
    rawText: params.rawText,
    rawUrl: params.rawUrl,
    rawAccount: params.rawAccount,
    sourceIp: params.sourceIp,
  });

  const redFlags: ScamRedFlag[] = [];
  let score = 5;
  let primaryCategory = "Giao dịch thông thường";

  // 1. Matched active SecOps rules ALWAYS dominate (BLOCKED, >= 95)
  for (const hit of matchedRules) {
    score = Math.max(score, 96);
    primaryCategory = `Khớp luật chặn Fintech SecOps (${hit.ruleType})`;
    redFlags.push({
      signal: `Khớp luật chặn đang hoạt động (${hit.ruleType})`,
      severity: "CRITICAL",
      evidence: hit.pattern,
      explanation: hit.reason,
    });
  }

  // 2. Domain & Punycode / Homograph heuristics
  const candidateUrls = [
    ...params.entities.urls,
    ...(params.rawUrl ? [params.rawUrl] : []),
  ];
  const checkedHosts = new Set<string>();
  for (const u of candidateUrls) {
    const host = extractHostname(u);
    if (!host || checkedHosts.has(host)) continue;
    checkedHosts.add(host);

    if (OFFICIAL_ALLOWED_DOMAINS.has(host)) {
      continue;
    }

    if (host.includes("xn--")) {
      score += 45;
      primaryCategory = "Giả mạo tên miền bằng kỹ thuật Punycode/Homograph";
      redFlags.push({
        signal: "Tên miền chứa ký tự mã hóa Punycode (xn--)",
        severity: "CRITICAL",
        evidence: host,
        explanation:
          "Kẻ lừa đảo dùng ký tự giống nhau về hình dáng để giả mạo tên miền ngân hàng hoặc sàn thương mại điện tử.",
      });
    }

    const badTld = SUSPICIOUS_TLDS.find((tld) => host.endsWith(tld));
    if (badTld) {
      score += 38;
      if (primaryCategory === "Giao dịch thông thường") {
        primaryCategory = "Liên kết tên miền rủi ro cao";
      }
      redFlags.push({
        signal: `Tên miền sử dụng đuôi rủi ro cao (${badTld})`,
        severity: "HIGH",
        evidence: host,
        explanation:
          "Các ngân hàng và sàn thương mại điện tử lớn tại Việt Nam không dùng đuôi tên miền giá rẻ như .xyz, .top, .click, .tk, .vip.",
      });
    }

    const hostNorm = normalizeVietnamese(host);
    const impersonatedBrand = BRAND_TOKENS.find((b) =>
      hostNorm.includes(b.replace(/\s+/g, ""))
    );
    if (impersonatedBrand && !OFFICIAL_ALLOWED_DOMAINS.has(host)) {
      score += 36;
      primaryCategory = "Website giả mạo thương hiệu ngân hàng hoặc TMĐT";
      redFlags.push({
        signal: `Tên miền giả mạo thương hiệu (${impersonatedBrand})`,
        severity: "CRITICAL",
        evidence: host,
        explanation:
          "Tên miền chứa tên thương hiệu lớn nhưng không thuộc hệ thống tên miền chính thức đã xác thực.",
      });
    }
  }

  // 3. Vietnamese text heuristics
  const normalizedText = normalizeVietnamese(
    [params.rawText, params.rawUrl ?? "", params.rawAccount ?? ""].join(" ")
  );
  for (const pattern of HEURISTIC_PATTERNS) {
    const match = normalizedText.match(pattern.regex);
    if (match) {
      score += pattern.weight;
      if (matchedRules.length === 0) {
        primaryCategory = pattern.category;
      }
      redFlags.push({
        signal: pattern.signal,
        severity: pattern.severity,
        evidence: match[0].slice(0, 80),
        explanation: pattern.explanation,
      });
    }
  }

  // 4. Sample image hints (used when Gemini fallback runs on bundled sample images)
  if (params.sampleImageHint === "fake-bill") {
    score = Math.max(score, 88);
    if (matchedRules.length === 0) {
      primaryCategory = "Nghi vấn biên lai chuyển khoản chỉnh sửa giả mạo";
    }
    redFlags.push({
      signal: "Phát hiện dấu hiệu bất thường trên ảnh biên lai chuyển khoản",
      severity: "CRITICAL",
      evidence: "sample-fake-bill.jpg",
      explanation:
        "Bố cục phông chữ số tiền, dấu thời gian và trạng thái giao dịch có dấu hiệu ghép chỉnh sửa, cần đối chiếu trực tiếp biến động số dư trong ứng dụng ngân hàng.",
    });
  } else if (params.sampleImageHint === "phishing-sms") {
    score = Math.max(score, 92);
    if (matchedRules.length === 0) {
      primaryCategory = "Tin nhắn SMS giả mạo ngân hàng đánh cắp OTP";
    }
    redFlags.push({
      signal: "Ảnh chụp tin nhắn giả mạo ngân hàng kèm đường dẫn lạ",
      severity: "CRITICAL",
      evidence: "sample-phishing-sms.jpg",
      explanation:
        "Tin nhắn thông báo khóa tài khoản khẩn cấp kèm liên kết xác minh ngoài tên miền chính thức là hình thức lừa đảo đánh cắp OTP.",
    });
  }

  // 5. Novel suspicious account heuristic when combined with suspicious phrasing
  if (
    params.entities.accounts.length > 0 &&
    score >= 45 &&
    matchedRules.length === 0
  ) {
    score = Math.min(94, score + 10);
  }

  const finalScore = matchedRules.length > 0
    ? Math.max(95, Math.min(100, score))
    : Math.max(4, Math.min(94, score));

  const verdict = scoreToVerdict(finalScore, matchedRules.length > 0);

  let headline = "Chưa phát hiện dấu hiệu lừa đảo rõ ràng";
  let summaryVi =
    "Nội dung và thông tin đối tác hiện chưa khớp luật chặn hay mẫu lừa đảo đã biết. Bạn vẫn nên kiểm tra kỹ tên người thụ hưởng và mục đích thanh toán trước khi xác nhận.";
  let safeActions = [
    "Đối chiếu chính xác họ tên người nhận và số tài khoản trên màn hình xác nhận.",
    "Chỉ xác nhận thanh toán khi bạn là người chủ động khởi tạo giao dịch.",
  ];

  if (verdict === "BLOCKED") {
    headline = `ĐÃ CHẶN TỨC THÌ: Khớp ${matchedRules.length} luật bảo vệ toàn hệ thống AnTín`;
    summaryVi = `Hệ thống AnTín đã phát hiện chỉ dấu (${matchedRules
      .map((m) => m.pattern)
      .join(", ")}) nằm trong danh sách chặn ACTIVE của đội Fintech SecOps. Giao dịch hoặc liên kết này bị ngăn chặn ngay lập tức để bảo vệ tài sản của bạn.`;
    safeActions = [
      "Tuyệt đối không chuyển tiền, không bấm liên kết và không cung cấp mã OTP.",
      "Chặn liên hệ từ tài khoản gửi tin nhắn và giữ lại ảnh chụp màn hình làm chứng cứ.",
      "Nếu đã lỡ chia sẻ thông tin ngân hàng, hãy khóa thẻ tạm thời và đổi mật khẩu ngay.",
    ];
  } else if (verdict === "DANGEROUS") {
    headline = "CẢNH BÁO NGUY HIỂM CAO: Rất nhiều dấu hiệu lừa đảo tài chính";
    summaryVi = `Phân tích ghi nhận điểm rủi ro ${finalScore}/100 thuộc nhóm "${primaryCategory}". Khuyến nghị dừng giao dịch ngay lập tức và gửi báo cáo cho đội Fintech SecOps để bảo vệ cộng đồng.`;
    safeActions = [
      "Dừng mọi thao tác chuyển khoản hoặc cài đặt ứng dụng từ người gửi này.",
      "Bấm nút Báo cáo ngay cho Đội Fintech SecOps để kích hoạt luật chặn toàn hệ thống.",
      "Gọi trực tiếp tổng đài chính thức của ngân hàng hoặc đơn vị vận chuyển để đối chứng.",
    ];
  } else if (verdict === "CAUTION") {
    headline = "CẦN CẨN TRỌNG: Phát hiện dấu hiệu bất thường cần xác minh";
    summaryVi = `Phân tích ghi nhận điểm rủi ro ${finalScore}/100 với ${redFlags.length} dấu hiệu cần lưu ý. Hãy gọi xác nhận qua kênh chính thức trước khi thực hiện chuyển tiền.`;
    safeActions = [
      "Xác minh lại người nhận qua cuộc gọi trực tiếp hoặc hóa đơn có nguồn gốc rõ ràng.",
      "Không chuyển tiền đặt cọc hoặc phí mở khóa qua tài khoản cá nhân lạ.",
    ];
  }

  return {
    riskScore: finalScore,
    verdict,
    scamCategory: primaryCategory,
    headline,
    summaryVi,
    redFlags,
    matchedRules,
    safeActions,
  };
}
