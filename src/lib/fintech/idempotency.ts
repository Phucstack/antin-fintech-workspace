import { sha256Canonical } from "@/lib/auth/crypto";
import type { DatabaseState, IdempotencyRecord } from "@/lib/db";
import type { TransferRequest, TransferResponse } from "@/lib/types";

export function computeTransferPayloadHash(payload: TransferRequest): string {
  return sha256Canonical({
    recipientName: payload.recipientName.trim(),
    recipientAccount: payload.recipientAccount.replace(/\s+/g, ""),
    recipientBank: payload.recipientBank.trim(),
    amountVnd: Math.trunc(payload.amountVnd),
    category: payload.category,
    note: payload.note.trim(),
  });
}

export type IdempotencyLookup =
  | { kind: "miss" }
  | { kind: "replay"; statusCode: number; body: TransferResponse }
  | { kind: "mismatch"; error: string }
  | { kind: "in_flight"; error: string };

export function lookupIdempotencyInState(params: {
  state: DatabaseState;
  key: string;
  userId: string;
  requestHash: string;
}): IdempotencyLookup {
  const existing = params.state.idempotencyRecords.find(
    (r) => r.key === params.key && r.userId === params.userId
  );

  if (!existing) {
    return { kind: "miss" };
  }

  if (existing.requestHash !== params.requestHash) {
    return {
      kind: "mismatch",
      error: "Idempotency-Key đã được dùng cho payload khác",
    };
  }

  if (existing.status === "PENDING") {
    return {
      kind: "in_flight",
      error: "Giao dịch với Idempotency-Key này đang được xử lý, vui lòng chờ.",
    };
  }

  if (existing.responseBody) {
    return {
      kind: "replay",
      statusCode: existing.statusCode,
      body: {
        ...existing.responseBody,
        idempotentReplay: true,
      },
    };
  }

  return { kind: "miss" };
}

export function saveIdempotencyCompletedInState(params: {
  state: DatabaseState;
  key: string;
  userId: string;
  requestHash: string;
  statusCode: number;
  responseBody: TransferResponse;
}): void {
  const now = new Date().toISOString();
  const idx = params.state.idempotencyRecords.findIndex(
    (r) => r.key === params.key && r.userId === params.userId
  );

  const record: IdempotencyRecord = {
    key: params.key,
    userId: params.userId,
    requestHash: params.requestHash,
    status: "COMPLETED",
    statusCode: params.statusCode,
    responseBody: params.responseBody,
    createdAt: idx >= 0 ? params.state.idempotencyRecords[idx].createdAt : now,
    updatedAt: now,
  };

  if (idx >= 0) {
    params.state.idempotencyRecords[idx] = record;
  } else {
    params.state.idempotencyRecords.unshift(record);
  }
}
