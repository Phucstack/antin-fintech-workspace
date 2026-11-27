import crypto from "crypto";

export const WEBHOOK_MAX_DRIFT_SECONDS = 300;

export function getWebhookSecret(): string {
  const configured = process.env.WEBHOOK_HMAC_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  return "antin-dev-local-webhook-hmac-secret-change-in-production-2026";
}

export function signWebhookPayload(
  rawBody: string,
  timestampSeconds: number,
  secretOverride?: string
): string {
  const secret = secretOverride ?? getWebhookSecret();
  const digest = crypto
    .createHmac("sha256", secret)
    .update(`${timestampSeconds}.${rawBody}`, "utf8")
    .digest("hex");
  return `sha256=${digest}`;
}

export interface WebhookVerificationResult {
  valid: boolean;
  reasonCode:
    | "OK"
    | "MISSING_HEADERS"
    | "INVALID_TIMESTAMP"
    | "TIMESTAMP_EXPIRED"
    | "INVALID_SIGNATURE_FORMAT"
    | "SIGNATURE_MISMATCH";
  errorVi?: string;
  driftSeconds?: number;
}

export function verifyWebhookSignature(params: {
  rawBody: string;
  signatureHeader: string | null;
  timestampHeader: string | null;
  nowMs?: number;
  secretOverride?: string;
}): WebhookVerificationResult {
  const { rawBody, signatureHeader, timestampHeader } = params;
  if (!signatureHeader || !timestampHeader) {
    return {
      valid: false,
      reasonCode: "MISSING_HEADERS",
      errorVi: "Thiếu header bảo mật X-Signature hoặc X-Timestamp bắt buộc.",
    };
  }

  const parsedTs = Number(timestampHeader.trim());
  if (!Number.isFinite(parsedTs) || parsedTs <= 0) {
    return {
      valid: false,
      reasonCode: "INVALID_TIMESTAMP",
      errorVi: "Giá trị X-Timestamp không phải dấu thời gian Unix hợp lệ.",
    };
  }

  const nowSeconds = Math.floor((params.nowMs ?? Date.now()) / 1000);
  const driftSeconds = Math.abs(nowSeconds - Math.trunc(parsedTs));
  if (driftSeconds > WEBHOOK_MAX_DRIFT_SECONDS) {
    return {
      valid: false,
      reasonCode: "TIMESTAMP_EXPIRED",
      driftSeconds,
      errorVi: `Webhook bị từ chối chống tấn công phát lại (Replay Attack): độ lệch thời gian ${driftSeconds} giây vượt ngưỡng 300 giây.`,
    };
  }

  const trimmedSig = signatureHeader.trim();
  if (!trimmedSig.startsWith("sha256=")) {
    return {
      valid: false,
      reasonCode: "INVALID_SIGNATURE_FORMAT",
      errorVi: "Định dạng X-Signature không hợp lệ, yêu cầu tiền tố sha256=.",
    };
  }

  const providedHex = trimmedSig.slice("sha256=".length);
  if (!/^[a-fA-F0-9]{64}$/.test(providedHex)) {
    return {
      valid: false,
      reasonCode: "INVALID_SIGNATURE_FORMAT",
      errorVi: "Chuỗi chữ ký HMAC-SHA256 không đủ 64 ký tự hex hợp lệ.",
    };
  }

  const expectedHeader = signWebhookPayload(
    rawBody,
    Math.trunc(parsedTs),
    params.secretOverride
  );
  const expectedHex = expectedHeader.slice("sha256=".length);

  const providedBuf = Buffer.from(providedHex.toLowerCase(), "hex");
  const expectedBuf = Buffer.from(expectedHex.toLowerCase(), "hex");
  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return {
      valid: false,
      reasonCode: "SIGNATURE_MISMATCH",
      driftSeconds,
      errorVi:
        "Chữ ký HMAC-SHA256 không khớp với nội dung gói tin, nghi vấn giả mạo dữ liệu.",
    };
  }

  return {
    valid: true,
    reasonCode: "OK",
    driftSeconds,
  };
}
