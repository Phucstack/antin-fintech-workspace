import { NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/ai";
import { getDbProvider, seedInitialData } from "@/lib/db";
import type { HealthResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse<HealthResponse>> {
  await seedInitialData();
  const geminiConfigured = isGeminiConfigured();

  const body: HealthResponse = {
    status: "ok",
    app: "AnTín Future Fintech Workspace",
    dbProvider: getDbProvider(),
    aiProvider: geminiConfigured ? "gemini-2.5-flash" : "deterministic-fallback",
    geminiConfigured,
    timestamp: new Date().toISOString(),
  };

  return NextResponse.json(body, { status: 200 });
}
