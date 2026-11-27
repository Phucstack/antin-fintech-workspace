import { hashPassword } from "@/lib/auth/crypto";
import type { BudgetCategory, ThreatRule, SecOpsCase, SecurityEvent, AuditLogEntry } from "@/lib/types";
import type {
  DatabaseState,
  DbScamScan,
  DbTransaction,
  DbUser,
  FinancialAccount,
  JournalEntry,
  JournalLine,
} from "./types";

export const DEFAULT_BUDGET_LIMITS: Record<BudgetCategory, number> = {
  an_uong: 4_500_000,
  mua_sam: 5_000_000,
  hoa_don: 3_500_000,
  di_chuyen: 2_000_000,
  khac: 2_000_000,
};

export const SYSTEM_TREASURY_ACCOUNT = "SYSTEM_TREASURY_OPENING";
export const MERCHANT_SETTLEMENT_ACCOUNT = "MERCHANT_SETTLEMENT_POOL";

const SEED_BASE_TIME = Date.parse("2026-04-10T08:00:00.000Z");

function isoOffset(hoursAgo: number): string {
  return new Date(SEED_BASE_TIME - hoursAgo * 3600 * 1000).toISOString();
}

export function createInitialDatabaseState(): DatabaseState {
  const nowIso = new Date().toISOString();

  // Deterministic salts per demo account so password hashes are real scrypt outputs
  const consumerPasswordHash = hashPassword(
    "AnTinDemo#2026",
    "a1b2c3d4e5f60718293a4b5c6d7e8f90"
  );
  const secopsPasswordHash = hashPassword(
    "SecOpsDemo#2026",
    "908f7e6d5c4b3a291807f6e5d4c3b2a1"
  );

  const users: DbUser[] = [
    {
      id: "usr_minhanh",
      email: "minhanh@antin.vn",
      passwordHash: consumerPasswordHash,
      fullName: "Nguyễn Minh Anh",
      role: "consumer",
      title: "Khách hàng cá nhân",
      avatarInitials: "MA",
      walletAccountCode: "USER_WALLET_MINHANH",
      budgetLimits: { ...DEFAULT_BUDGET_LIMITS },
      createdAt: isoOffset(240),
    },
    {
      id: "usr_quocbao",
      email: "quocbao@antin.vn",
      passwordHash: secopsPasswordHash,
      fullName: "Trần Quốc Bảo",
      role: "secops_analyst",
      title: "Chuyên viên Fintech SecOps",
      avatarInitials: "QB",
      walletAccountCode: "USER_WALLET_QUOCBAO",
      budgetLimits: { ...DEFAULT_BUDGET_LIMITS },
      createdAt: isoOffset(240),
    },
  ];

  // 6 realistic initial Vietnamese transactions for Nguyen Minh Anh (Total spent = 4,500,000 VND)
  // Opening deposit = 29,000,000 VND -> Current wallet balance = 24,500,000 VND!
  const initialTxSpecs: Array<{
    id: string;
    journalId: string;
    idempotencyKey: string;
    amountVnd: number;
    recipientName: string;
    recipientAccount: string;
    recipientBank: string;
    category: BudgetCategory;
    note: string;
    hoursAgo: number;
  }> = [
    {
      id: "tx_seed_01",
      journalId: "je_seed_tx_01",
      idempotencyKey: "seed-idem-tx-01",
      amountVnd: 145_000,
      recipientName: "Highland Coffee",
      recipientAccount: "19034561122001",
      recipientBank: "Techcombank",
      category: "an_uong",
      note: "Thanh toán cà phê sáng và bánh mì tại Highland Coffee",
      hoursAgo: 96,
    },
    {
      id: "tx_seed_02",
      journalId: "je_seed_tx_02",
      idempotencyKey: "seed-idem-tx-02",
      amountVnd: 1_280_000,
      recipientName: "EVN Hà Nội",
      recipientAccount: "0011004099881",
      recipientBank: "Vietcombank",
      category: "hoa_don",
      note: "Thanh toán hóa đơn tiền điện tháng 04/2026",
      hoursAgo: 78,
    },
    {
      id: "tx_seed_03",
      journalId: "je_seed_tx_03",
      idempotencyKey: "seed-idem-tx-03",
      amountVnd: 965_000,
      recipientName: "Siêu thị WinMart",
      recipientAccount: "102938475601",
      recipientBank: "VPBank",
      category: "an_uong",
      note: "Mua thực phẩm tươi sống và nhu yếu phẩm tuần",
      hoursAgo: 54,
    },
    {
      id: "tx_seed_04",
      journalId: "je_seed_tx_04",
      idempotencyKey: "seed-idem-tx-04",
      amountVnd: 185_000,
      recipientName: "GrabBike",
      recipientAccount: "880011223344",
      recipientBank: "MB Bank",
      category: "di_chuyen",
      note: "Nạp ví di chuyển GrabBike đi làm trong tuần",
      hoursAgo: 38,
    },
    {
      id: "tx_seed_05",
      journalId: "je_seed_tx_05",
      idempotencyKey: "seed-idem-tx-05",
      amountVnd: 1_650_000,
      recipientName: "Cửa hàng Âm Thanh Minh Châu",
      recipientAccount: "0451000288391",
      recipientBank: "Vietcombank",
      category: "mua_sam",
      note: "Mua loa Bluetooth để bàn chính hãng có hóa đơn VAT",
      hoursAgo: 22,
    },
    {
      id: "tx_seed_06",
      journalId: "je_seed_tx_06",
      idempotencyKey: "seed-idem-tx-06",
      amountVnd: 275_000,
      recipientName: "Nhà thuốc Long Châu",
      recipientAccount: "110002889912",
      recipientBank: "ACB",
      category: "khac",
      note: "Mua vitamin tổng hợp và vật tư y tế gia đình",
      hoursAgo: 10,
    },
  ];

  const minhAnhOpeningVnd = 29_000_000;
  const quocBaoOpeningVnd = 15_000_000;
  const totalInitialSpendVnd = initialTxSpecs.reduce(
    (sum, item) => sum + item.amountVnd,
    0
  ); // 4,500,000 VND -> Minh Anh ends at exact 24,500,000 VND

  const financialAccounts: FinancialAccount[] = [
    {
      id: "acc_sys_treasury",
      code: SYSTEM_TREASURY_ACCOUNT,
      ownerUserId: null,
      accountType: "ASSET",
      currency: "VND",
      balanceVnd: -(minhAnhOpeningVnd + quocBaoOpeningVnd),
      createdAt: isoOffset(240),
    },
    {
      id: "acc_merchant_pool",
      code: MERCHANT_SETTLEMENT_ACCOUNT,
      ownerUserId: null,
      accountType: "LIABILITY",
      currency: "VND",
      balanceVnd: totalInitialSpendVnd,
      createdAt: isoOffset(240),
    },
    {
      id: "acc_wallet_minhanh",
      code: "USER_WALLET_MINHANH",
      ownerUserId: "usr_minhanh",
      accountType: "LIABILITY",
      currency: "VND",
      balanceVnd: minhAnhOpeningVnd - totalInitialSpendVnd, // 24,500,000 VND
      createdAt: isoOffset(240),
    },
    {
      id: "acc_wallet_quocbao",
      code: "USER_WALLET_QUOCBAO",
      ownerUserId: "usr_quocbao",
      accountType: "LIABILITY",
      currency: "VND",
      balanceVnd: quocBaoOpeningVnd,
      createdAt: isoOffset(240),
    },
  ];

  const journalEntries: JournalEntry[] = [
    {
      id: "je_opening_minhanh",
      idempotencyKey: "seed-opening-minhanh",
      description:
        "Bút toán nạp số dư khởi tạo ví khách hàng Nguyễn Minh Anh (29.000.000 VND)",
      userId: "usr_minhanh",
      createdAt: isoOffset(200),
    },
    {
      id: "je_opening_quocbao",
      idempotencyKey: "seed-opening-quocbao",
      description:
        "Bút toán nạp số dư khởi tạo ví chuyên viên Trần Quốc Bảo (15.000.000 VND)",
      userId: "usr_quocbao",
      createdAt: isoOffset(200),
    },
  ];

  const journalLines: JournalLine[] = [
    {
      id: "jl_open_ma_debit",
      journalEntryId: "je_opening_minhanh",
      accountCode: SYSTEM_TREASURY_ACCOUNT,
      entryType: "DEBIT",
      amountVnd: minhAnhOpeningVnd,
      createdAt: isoOffset(200),
    },
    {
      id: "jl_open_ma_credit",
      journalEntryId: "je_opening_minhanh",
      accountCode: "USER_WALLET_MINHANH",
      entryType: "CREDIT",
      amountVnd: minhAnhOpeningVnd,
      createdAt: isoOffset(200),
    },
    {
      id: "jl_open_qb_debit",
      journalEntryId: "je_opening_quocbao",
      accountCode: SYSTEM_TREASURY_ACCOUNT,
      entryType: "DEBIT",
      amountVnd: quocBaoOpeningVnd,
      createdAt: isoOffset(200),
    },
    {
      id: "jl_open_qb_credit",
      journalEntryId: "je_opening_quocbao",
      accountCode: "USER_WALLET_QUOCBAO",
      entryType: "CREDIT",
      amountVnd: quocBaoOpeningVnd,
      createdAt: isoOffset(200),
    },
  ];

  const transactions: DbTransaction[] = [];

  for (const spec of initialTxSpecs) {
    const ts = isoOffset(spec.hoursAgo);
    journalEntries.push({
      id: spec.journalId,
      idempotencyKey: spec.idempotencyKey,
      description: `Thanh toán cho ${spec.recipientName}: ${spec.note}`,
      userId: "usr_minhanh",
      createdAt: ts,
    });
    journalLines.push(
      {
        id: `jl_${spec.id}_debit`,
        journalEntryId: spec.journalId,
        accountCode: "USER_WALLET_MINHANH",
        entryType: "DEBIT",
        amountVnd: spec.amountVnd,
        createdAt: ts,
      },
      {
        id: `jl_${spec.id}_credit`,
        journalEntryId: spec.journalId,
        accountCode: MERCHANT_SETTLEMENT_ACCOUNT,
        entryType: "CREDIT",
        amountVnd: spec.amountVnd,
        createdAt: ts,
      }
    );
    transactions.push({
      id: spec.id,
      userId: "usr_minhanh",
      journalEntryId: spec.journalId,
      idempotencyKey: spec.idempotencyKey,
      direction: "DEBIT",
      amountVnd: spec.amountVnd,
      recipientName: spec.recipientName,
      recipientAccount: spec.recipientAccount,
      recipientBank: spec.recipientBank,
      category: spec.category,
      note: spec.note,
      riskScore: 6,
      verdict: "SAFE",
      status: "COMPLETED",
      createdAt: ts,
    });
  }

  // Sort transactions newest first
  transactions.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const threatRules: ThreatRule[] = [
    {
      id: "rule_phishing_vcb",
      ruleType: "domain",
      pattern: "vietcombank-xacminh-24h.xyz",
      severity: "CRITICAL",
      reason: "Website giả mạo ngân hàng đánh cắp mã OTP và mật khẩu đăng nhập",
      status: "ACTIVE",
      sourceCaseId: "case_phishing_wave_03",
      approvedBy: "quocbao@antin.vn",
      hitCount: 14,
      createdAt: isoOffset(48),
    },
    {
      id: "rule_mule_shipper",
      ruleType: "account",
      pattern: "9988776655",
      severity: "CRITICAL",
      reason: "Tài khoản trung gian nhận tiền lừa đảo giả danh shipper giao hàng",
      status: "ACTIVE",
      sourceCaseId: "case_shipper_mule_01",
      approvedBy: "quocbao@antin.vn",
      hitCount: 9,
      createdAt: isoOffset(30),
    },
    {
      id: "rule_keyword_shipper",
      ruleType: "keyword",
      pattern: "phi mo khoa don hang gap",
      severity: "HIGH",
      reason: "Kịch bản ép chuyển phí mở khóa đơn hàng giả mạo shipper",
      status: "ACTIVE",
      sourceCaseId: "case_shipper_mule_01",
      approvedBy: "quocbao@antin.vn",
      hitCount: 11,
      createdAt: isoOffset(28),
    },
    {
      id: "rule_phishing_shopee",
      ruleType: "domain",
      pattern: "nhanqua-shopee-vip.top",
      severity: "HIGH",
      reason: "Miền giả mạo chương trình trúng thưởng thương mại điện tử",
      status: "ACTIVE",
      sourceCaseId: "case_phishing_wave_03",
      approvedBy: "quocbao@antin.vn",
      hitCount: 7,
      createdAt: isoOffset(20),
    },
  ];

  const secopsCases: SecOpsCase[] = [
    {
      id: "case_shipper_mule_01",
      title: "Cụm tài khoản nhận tiền lừa đảo giả danh shipper thu phí mở đơn",
      category: "SCAM_REPORT",
      severity: "CRITICAL",
      status: "OPEN",
      summaryVi:
        "Phát hiện 6 phản ánh từ khách hàng về nhóm đối tượng giả danh nhân viên giao hàng, yêu cầu chuyển gấp 2.000.000 VND phí mở khóa đơn hàng vào tài khoản trung gian 9988776655 và liên kết với tài khoản phụ 8877665544.",
      indicatorType: "account",
      indicatorValue: "8877665544",
      sourceIp: "103.167.198.42",
      deviceFingerprint: "fp_android_9f3c21a8",
      linkedAccounts: ["9988776655", "8877665544", "minhanh@antin.vn"],
      reportCount: 6,
      aiTriage: null,
      publishedRuleId: null,
      createdAt: isoOffset(6),
      resolvedAt: null,
    },
    {
      id: "case_webhook_replay_02",
      title: "Nghi vấn tấn công phát lại chữ ký Webhook thanh toán (Replay Probe)",
      category: "REPLAY_ATTACK",
      severity: "HIGH",
      status: "OPEN",
      summaryVi:
        "Cổng nhận Webhook ghi nhận 4 yêu cầu liên tiếp dùng lại timestamp cũ quá 900 giây và chữ ký HMAC-SHA256 không khớp từ IP 45.142.212.19 nhằm cố gắng ghi có trùng lặp giao dịch.",
      indicatorType: "ip",
      indicatorValue: "45.142.212.19",
      sourceIp: "45.142.212.19",
      deviceFingerprint: "fp_curl_script_77b2",
      linkedAccounts: ["MERCHANT_SETTLEMENT_POOL"],
      reportCount: 4,
      aiTriage: null,
      publishedRuleId: null,
      createdAt: isoOffset(3),
      resolvedAt: null,
    },
    {
      id: "case_phishing_wave_03",
      title: "Đợt phát tán SMS Brandname giả mạo ngân hàng và trúng thưởng TMĐT",
      category: "PHISHING_WAVE",
      severity: "CRITICAL",
      status: "MITIGATED",
      summaryVi:
        "Chiến dịch giả mạo thông báo khóa tài khoản ngân hàng và nhận quà thương mại điện tử dẫn về miền vietcombank-xacminh-24h.xyz và nhanqua-shopee-vip.top. Đã phát hành luật chặn toàn hệ thống.",
      indicatorType: "domain",
      indicatorValue: "vietcombank-xacminh-24h.xyz",
      sourceIp: "185.220.101.64",
      deviceFingerprint: "fp_botnet_sms_04d9",
      linkedAccounts: ["9988776655"],
      reportCount: 14,
      aiTriage: {
        rootCauseVi:
          "Nhóm tấn công đăng ký tên miền mới dùng TLD rủi ro cao (.xyz, .top) kết hợp tin nhắn tạo áp lực khẩn cấp nhằm đánh cắp mã OTP giao dịch của khách hàng cá nhân.",
        attackChainSteps: [
          "Gửi tin nhắn giả danh ngân hàng thông báo tài khoản bị khóa tạm thời trong 2 giờ.",
          "Dẫn dụ nạn nhân truy cập vietcombank-xacminh-24h.xyz để nhập số tài khoản, mật khẩu và mã OTP.",
          "Tự động trích xuất phiên đăng nhập và luân chuyển tiền qua tài khoản trung gian 9988776655.",
        ],
        impactedScopeVi:
          "14 khách hàng cá nhân đã quét cảnh báo trước khi bấm liên kết; không phát sinh thất thoát sổ cái.",
        confidenceScore: 96,
        recommendedActions: [
          "Duy trì luật chặn tuyệt đối đối với miền vietcombank-xacminh-24h.xyz và nhanqua-shopee-vip.top.",
          "Tiếp tục giám sát các tên miền mới phát sinh chứa từ khóa xacminh hoặc nhanqua kết hợp TLD .xyz/.top.",
        ],
        proposedRule: {
          ruleType: "domain",
          pattern: "vietcombank-xacminh-24h.xyz",
          severity: "CRITICAL",
          reason: "Website giả mạo ngân hàng đánh cắp mã OTP và mật khẩu đăng nhập",
        },
        aiEngine: "gemini-2.5-flash",
        analyzedAt: isoOffset(49),
      },
      publishedRuleId: "rule_phishing_vcb",
      createdAt: isoOffset(50),
      resolvedAt: isoOffset(48),
    },
  ];

  const securityEvents: SecurityEvent[] = [
    {
      id: "evt_seed_01",
      eventType: "WEBHOOK_REPLAY_BLOCKED",
      severity: "CRITICAL",
      actorEmail: null,
      sourceIp: "45.142.212.19",
      endpoint: "/api/secops/webhook",
      detailVi:
        "Từ chối Webhook thanh toán có timestamp quá hạn 940 giây và chữ ký HMAC-SHA256 sai lệch.",
      blocked: true,
      createdAt: isoOffset(3),
    },
    {
      id: "evt_seed_02",
      eventType: "TRANSFER_BLOCKED_BY_SHIELD",
      severity: "CRITICAL",
      actorEmail: "minhanh@antin.vn",
      sourceIp: "14.161.32.88",
      endpoint: "/api/consumer/transfer",
      detailVi:
        "Lá chắn trước thanh toán đã chặn giao dịch tới STK 9988776655 khớp luật chặn CRITICAL toàn hệ thống.",
      blocked: true,
      createdAt: isoOffset(8),
    },
    {
      id: "evt_seed_03",
      eventType: "SCAM_SHIELD_BLOCKED",
      severity: "HIGH",
      actorEmail: "minhanh@antin.vn",
      sourceIp: "14.161.32.88",
      endpoint: "/api/scam/analyze",
      detailVi:
        "Phát hiện liên kết lừa đảo nhanqua-shopee-vip.top khớp danh sách chặn tên miền giả mạo.",
      blocked: true,
      createdAt: isoOffset(14),
    },
    {
      id: "evt_seed_04",
      eventType: "RATE_LIMIT_EXCEEDED",
      severity: "HIGH",
      actorEmail: null,
      sourceIp: "103.167.198.42",
      endpoint: "/api/auth/login",
      detailVi:
        "Giới hạn tốc độ cửa sổ trượt đã khóa tạm thời IP 103.167.198.42 do thử mật khẩu liên tục.",
      blocked: true,
      createdAt: isoOffset(19),
    },
    {
      id: "evt_seed_05",
      eventType: "THREAT_RULE_ACTIVATED",
      severity: "INFO",
      actorEmail: "quocbao@antin.vn",
      sourceIp: "10.20.4.15",
      endpoint: "/api/secops/rules",
      detailVi:
        "Chuyên viên Trần Quốc Bảo đã kích hoạt luật chặn tên miền vietcombank-xacminh-24h.xyz trên toàn hệ thống.",
      blocked: false,
      createdAt: isoOffset(48),
    },
  ];

  const auditLogs: AuditLogEntry[] = [
    {
      id: "aud_seed_01",
      actorEmail: "quocbao@antin.vn",
      actorRole: "secops_analyst",
      action: "THREAT_RULE_PUBLISHED",
      targetId: "rule_phishing_vcb",
      detailVi:
        "Phê duyệt và phát hành luật chặn CRITICAL cho tên miền vietcombank-xacminh-24h.xyz từ vụ việc case_phishing_wave_03.",
      createdAt: isoOffset(48),
    },
    {
      id: "aud_seed_02",
      actorEmail: "quocbao@antin.vn",
      actorRole: "secops_analyst",
      action: "THREAT_RULE_PUBLISHED",
      targetId: "rule_mule_shipper",
      detailVi:
        "Phê duyệt và phát hành luật chặn CRITICAL cho số tài khoản trung gian 9988776655.",
      createdAt: isoOffset(30),
    },
    {
      id: "aud_seed_03",
      actorEmail: "minhanh@antin.vn",
      actorRole: "consumer",
      action: "TRANSFER_COMPLETED",
      targetId: "tx_seed_06",
      detailVi:
        "Hoàn tất thanh toán sổ cái kép 275.000 VND tới Nhà thuốc Long Châu (đã xác minh cân bằng Nợ = Có).",
      createdAt: isoOffset(10),
    },
  ];

  const scamScans: DbScamScan[] = [
    {
      id: "scan_seed_01",
      userId: "usr_minhanh",
      inputType: "url",
      inputSummary: "https://nhanqua-shopee-vip.top/nhan-tai-nghe",
      riskScore: 96,
      verdict: "BLOCKED",
      scamCategory: "Giả mạo trúng thưởng thương mại điện tử",
      headline: "ĐÃ CHẶN: Tên miền nằm trong danh sách lừa đảo của AnTín SecOps",
      summaryVi:
        "Liên kết nhanqua-shopee-vip.top đã được đội Fintech SecOps xác nhận là trang giả mạo chương trình trúng thưởng nhằm thu thập thông tin thẻ và mã OTP.",
      redFlags: [
        {
          signal: "Khớp luật chặn tên miền đang hoạt động",
          severity: "CRITICAL",
          evidence: "nhanqua-shopee-vip.top",
          explanation:
            "Tên miền này thuộc danh sách chặn trực tiếp của hệ thống bảo vệ AnTín.",
        },
        {
          signal: "Đuôi tên miền rủi ro cao kết hợp thương hiệu lớn",
          severity: "HIGH",
          evidence: ".top + shopee",
          explanation:
            "Các sàn thương mại điện tử chính thức không dùng tên miền đuôi .top để tặng quà.",
        },
      ],
      matchedRules: [
        {
          ruleId: "rule_phishing_shopee",
          ruleType: "domain",
          pattern: "nhanqua-shopee-vip.top",
          reason: "Miền giả mạo chương trình trúng thưởng thương mại điện tử",
        },
      ],
      safeActions: [
        "Không truy cập liên kết và không nhập thông tin tài khoản hoặc mã OTP.",
        "Chỉ kiểm tra khuyến mãi trực tiếp bên trong ứng dụng chính thức của sàn.",
      ],
      aiEngine: "gemini-2.5-flash",
      modelLatencyMs: 842,
      extractedEntities: {
        urls: ["https://nhanqua-shopee-vip.top/nhan-tai-nghe"],
        accounts: [],
        phones: [],
        amounts: [],
      },
      escalatedCaseId: "case_phishing_wave_03",
      createdAt: isoOffset(14),
    },
  ];

  return {
    version: 1,
    seededAt: nowIso,
    users,
    financialAccounts,
    journalEntries,
    journalLines,
    transactions,
    idempotencyRecords: [],
    threatRules,
    scamScans,
    secopsCases,
    securityEvents,
    auditLogs,
  };
}
