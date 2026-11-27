import { NextResponse } from "next/server";
import { requireAuth, resetRateLimiter } from "@/lib/auth";
import { recordAuditLog, resetDemoData } from "@/lib/db";

export async function POST(req: Request): Promise<NextResponse> {
  const auth = await requireAuth(req);
  if (!auth.ok) {
    return auth.response;
  }

  await resetDemoData();
  resetRateLimiter();

  await recordAuditLog({
    actorEmail: auth.user.email,
    actorRole: auth.user.role,
    action: "DEMO_STATE_RESET",
    targetId: "antin_demo_workspace",
    detailVi: `Người dùng ${auth.user.fullName} đã đặt lại toàn bộ dữ liệu demo AnTín về trạng thái khởi tạo cân bằng sổ cái kép.`,
  });

  return NextResponse.json(
    {
      ok: true,
      messageVi:
        "Đã đặt lại toàn bộ dữ liệu demo AnTín về trạng thái ban đầu cân bằng sổ cái kép.",
    },
    { status: 200 }
  );
}
