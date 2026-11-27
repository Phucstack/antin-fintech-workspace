import { NextResponse } from "next/server";
import { buildClearSessionCookieHeader } from "@/lib/auth";

export async function POST(req: Request): Promise<NextResponse> {
  const response = NextResponse.json({ ok: true }, { status: 200 });
  response.headers.set("Set-Cookie", buildClearSessionCookieHeader(req));
  return response;
}
