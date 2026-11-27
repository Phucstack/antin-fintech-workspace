import { NextResponse } from "next/server";
import { extractClientIp } from "@/lib/auth";
import { recordSecurityEvent } from "@/lib/db";
import { verifyWebhookSignature } from "@/lib/fintech";

export async function POST(req: Request): Promise<NextResponse> {
  const clientIp = extractClientIp(req);
  const rawBody = await req.text();
  const signatureHeader = req.headers.get("X-Signature");
  const timestampHeader = req.headers.get("X-Timestamp");

  const verification = verifyWebhookSignature({
    rawBody,
    signatureHeader,
    timestampHeader,
  });

  if (!verification.valid) {
    await recordSecurityEvent({
      eventType:
        verification.reasonCode === "TIMESTAMP_EXPIRED"
          ? "WEBHOOK_REPLAY_BLOCKED"
          : "WEBHOOK_SIGNATURE_REJECTED",
      severity: "CRITICAL",
      actorEmail: null,
      sourceIp: clientIp,
      endpoint: "/api/secops/webhook",
      detailVi: `${verification.errorVi ?? "Xác thực chữ ký Webhook thất bại."} (Mã lý do: ${verification.reasonCode}).`,
      blocked: true,
    });

    return NextResponse.json(
      {
        ok: false,
        verified: false,
        reason: verification.reasonCode,
        error: verification.errorVi ?? "Chữ ký Webhook không hợp lệ.",
      },
      { status: 401 }
    );
  }

  let parsedPayload: Record<string, unknown> = {};
  try {
    parsedPayload = rawBody.trim() ? JSON.parse(rawBody) : {};
  } catch {
    return NextResponse.json(
      { ok: false, error: "Payload Webhook đã xác thực chữ ký nhưng không phải JSON hợp lệ." },
      { status: 400 }
    );
  }

  const evt = await recordSecurityEvent({
    eventType: "WEBHOOK_VERIFIED",
    severity: "INFO",
    actorEmail: null,
    sourceIp: clientIp,
    endpoint: "/api/secops/webhook",
    detailVi: `Xác thực thành công Webhook đối tác (HMAC-SHA256 hợp lệ, độ lệch ${verification.driftSeconds ?? 0} giây).`,
    blocked: false,
  });

  return NextResponse.json(
    {
      ok: true,
      verified: true,
      eventId: evt.id,
      receivedEventType:
        typeof parsedPayload.event === "string" ? parsedPayload.event : "unknown",
    },
    { status: 200 }
  );
}
