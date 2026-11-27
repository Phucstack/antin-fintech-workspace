import { NextResponse } from "next/server";
import { z } from "zod";
import { runConsumerCopilot } from "@/lib/ai";
import { requireAuth } from "@/lib/auth";

const ChatRequestSchema = z.object({
  message: z
    .string()
    .trim()
    .min(1, "Vui lòng nhập câu hỏi hoặc yêu cầu cho trợ lý AnTín.")
    .max(2000, "Tin nhắn quá dài (tối đa 2.000 ký tự)."),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      })
    )
    .max(12)
    .optional(),
});

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireAuth(req);
  if (!auth.ok) {
    return auth.response;
  }

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Dữ liệu hội thoại JSON không hợp lệ." },
      { status: 400 }
    );
  }

  const parsed = ChatRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        ok: false,
        error: parsed.error.issues[0]?.message ?? "Yêu cầu hội thoại không hợp lệ.",
      },
      { status: 400 }
    );
  }

  const response = await runConsumerCopilot({
    user: auth.dbUser,
    message: parsed.data.message,
    history: parsed.data.history,
  });

  return NextResponse.json(response, { status: 200 });
}
