import { NextResponse } from "next/server";
import {
  getActiveGeminiModel,
  getLastGeminiError,
  isGeminiConfigured,
} from "@/lib/ai";
import { getDbProvider, seedInitialData } from "@/lib/db";
import type { HealthResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  let dbError: string | null = null;
  try {
    await seedInitialData();
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    dbError = msg;
    console.error("[health] seedInitialData failed:", msg);
  }

  const geminiConfigured = isGeminiConfigured();
  const aiLastError = getLastGeminiError();

  const body: HealthResponse = {
    status: dbError ? "degraded" : "ok",
    app: "AnTín Future Fintech Workspace",
    dbProvider: getDbProvider(),
    aiProvider: geminiConfigured
      ? getActiveGeminiModel()
      : "deterministic-fallback",
    geminiConfigured,
    timestamp: new Date().toISOString(),
    ...(dbError ? { dbError } : {}),
    ...(aiLastError ? { aiLastError } : {}),
  };

  return NextResponse.json(body, { status: dbError ? 503 : 200 });
}
