import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSecOps } from "@/lib/auth";
import { generateId, mutateDbState } from "@/lib/db";
import { signWebhookPayload, verifyWebhookSignature } from "@/lib/fintech";
import type { SecOpsCase, SecurityEvent } from "@/lib/types";

const SimulateSchema = z.object({
  scenario: z
    .enum(["replay_attack", "brute_force", "scam_wave"])
    .optional(),
  type: z.enum(["replay_attack", "brute_force", "scam_wave"]).optional(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireSecOps(req);
  if (!auth.ok) {
    return auth.response;
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Dữ liệu JSON mô phỏng không hợp lệ." },
      { status: 400 }
    );
  }

  const parsed = SimulateSchema.safeParse(rawBody);
  const scenario = parsed.success
    ? parsed.data.scenario ?? parsed.data.type
    : undefined;

  if (!scenario) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Vui lòng chọn kịch bản mô phỏng hợp lệ: replay_attack, brute_force hoặc scam_wave.",
      },
      { status: 400 }
    );
  }

  const now = new Date().toISOString();

  // For replay_attack, actually run our real HMAC + 300s timestamp verification engine!
  let realReplayDetail = "";
  if (scenario === "replay_attack") {
    const expiredTs = Math.floor(Date.now() / 1000) - 960;
    const samplePayload = JSON.stringify({
      event: "payment.settled",
      amountVnd: 18_500_000,
      txRef: "SIM_REPLAY_TX_2026",
    });
    const staleSignature = signWebhookPayload(samplePayload, expiredTs);
    const verification = verifyWebhookSignature({
      rawBody: samplePayload,
      signatureHeader: staleSignature,
      timestampHeader: String(expiredTs),
    });
    realReplayDetail =
      verification.errorVi ??
      "Từ chối gói tin Webhook quá hạn thời gian 960 giây.";
  }

  const outcome = await mutateDbState((state) => {
    let createdCase: SecOpsCase;
    let createdEvent: SecurityEvent;
    let messageVi: string;

    if (scenario === "replay_attack") {
      const attackerIp = "194.26.135.88";
      createdEvent = {
        id: generateId("evt"),
        eventType: "WEBHOOK_REPLAY_BLOCKED",
        severity: "CRITICAL",
        actorEmail: null,
        sourceIp: attackerIp,
        endpoint: "/api/secops/webhook",
        detailVi: `${realReplayDetail} (IP tấn công: ${attackerIp}).`,
        blocked: true,
        createdAt: now,
      };
      createdCase = {
        id: generateId("case"),
        title: "Phát hiện tấn công phát lại Webhook thanh toán HMAC quá hạn 960 giây",
        category: "REPLAY_ATTACK",
        severity: "CRITICAL",
        status: "OPEN",
        summaryVi: `Hệ thống xác thực HMAC-SHA256 đã chặn trực tiếp gói tin phát lại thanh toán 18.500.000 VND từ IP ${attackerIp} với timestamp lệch 960 giây vượt ngưỡng 300 giây.`,
        indicatorType: "ip",
        indicatorValue: attackerIp,
        sourceIp: attackerIp,
        deviceFingerprint: "fp_python_replay_bot_91a",
        linkedAccounts: ["MERCHANT_SETTLEMENT_POOL"],
        reportCount: 3,
        aiTriage: null,
        publishedRuleId: null,
        createdAt: now,
        resolvedAt: null,
      };
      messageVi =
        "Đã mô phỏng thành công cuộc tấn công Replay Attack HMAC: bộ xác thực trả mã 401 và tạo hồ sơ SecOps mới.";
    } else if (scenario === "brute_force") {
      const attackerIp = "91.240.118.203";
      createdEvent = {
        id: generateId("evt"),
        eventType: "BRUTE_FORCE_RATE_LIMITED",
        severity: "HIGH",
        actorEmail: "minhanh@antin.vn",
        sourceIp: attackerIp,
        endpoint: "/api/auth/login",
        detailVi: `Bộ giới hạn tốc độ cửa sổ trượt đã khóa IP ${attackerIp} sau 20 lần thử dò mật khẩu liên tiếp trong 12 giây.`,
        blocked: true,
        createdAt: now,
      };
      createdCase = {
        id: generateId("case"),
        title: "Đợt tấn công dò mật khẩu tự động Brute-Force vào API đăng nhập",
        category: "BRUTE_FORCE",
        severity: "HIGH",
        status: "OPEN",
        summaryVi: `IP ${attackerIp} thực hiện 20 lượt đăng nhập thất bại liên tiếp nhắm vào tài khoản khách hàng minhanh@antin.vn và đã bị khóa bởi Rate Limiter.`,
        indicatorType: "ip",
        indicatorValue: attackerIp,
        sourceIp: attackerIp,
        deviceFingerprint: "fp_headless_credstuff_44c",
        linkedAccounts: ["minhanh@antin.vn"],
        reportCount: 20,
        aiTriage: null,
        publishedRuleId: null,
        createdAt: now,
        resolvedAt: null,
      };
      messageVi =
        "Đã mô phỏng thành công đợt Brute-Force API: Rate Limiter ghi nhận cảnh báo HIGH và mở vụ việc điều tra.";
    } else {
      const muleAccount = "7788990011";
      const attackerIp = "103.149.252.61";
      createdEvent = {
        id: generateId("evt"),
        eventType: "COORDINATED_SCAM_WAVE_DETECTED",
        severity: "CRITICAL",
        actorEmail: "minhanh@antin.vn",
        sourceIp: attackerIp,
        endpoint: "/api/scam/report",
        detailVi: `Phát hiện đợt lừa đảo giả danh shipper mới gom tiền về tài khoản trung gian ${muleAccount} với 5 báo cáo trong 10 phút.`,
        blocked: false,
        createdAt: now,
      };
      createdCase = {
        id: generateId("case"),
        title: `Đợt lừa đảo giả danh shipper mới gom tiền vào STK ${muleAccount}`,
        category: "SCAM_REPORT",
        severity: "CRITICAL",
        status: "OPEN",
        summaryVi: `Ghi nhận 5 khách hàng liên tiếp nhận tin nhắn giả danh shipper yêu cầu chuyển gấp 1.850.000 VND vào STK mới ${muleAccount} kèm đường link mở khóa đơn hàng.`,
        indicatorType: "account",
        indicatorValue: muleAccount,
        sourceIp: attackerIp,
        deviceFingerprint: "fp_emulator_mule_farm_12e",
        linkedAccounts: [muleAccount, "9988776655", "minhanh@antin.vn"],
        reportCount: 5,
        aiTriage: null,
        publishedRuleId: null,
        createdAt: now,
        resolvedAt: null,
      };
      messageVi = `Đã mô phỏng đợt lừa đảo Shipper mới (STK ${muleAccount}): sẵn sàng chạy AI Điều tra và Phát hành Luật chặn toàn hệ thống.`;
    }

    state.securityEvents.unshift(createdEvent);
    state.secopsCases.unshift(createdCase);
    state.auditLogs.unshift({
      id: generateId("aud"),
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "ATTACK_SIMULATION_EXECUTED",
      targetId: createdCase.id,
      detailVi: `Chuyên viên ${auth.user.fullName} chạy kịch bản mô phỏng an toàn "${scenario}" tạo vụ việc ${createdCase.id}.`,
      createdAt: now,
    });

    return { createdCase, createdEvent, messageVi };
  });

  return NextResponse.json(
    {
      ok: true,
      scenario,
      case: outcome.createdCase,
      event: outcome.createdEvent,
      messageVi: outcome.messageVi,
    },
    { status: 201 }
  );
}
