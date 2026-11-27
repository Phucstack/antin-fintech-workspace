import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSecOps } from "@/lib/auth";
import { generateId, mutateDbState } from "@/lib/db";

const PatchRuleSchema = z.object({
  status: z.enum(["ACTIVE", "DISABLED"]).optional(),
});

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireSecOps(req);
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  let desiredStatus: "ACTIVE" | "DISABLED" | undefined;

  try {
    const text = await req.text();
    if (text.trim().length > 0) {
      const parsed = PatchRuleSchema.safeParse(JSON.parse(text));
      if (!parsed.success) {
        return NextResponse.json(
          { ok: false, error: "Trạng thái luật chặn không hợp lệ." },
          { status: 400 }
        );
      }
      desiredStatus = parsed.data.status;
    }
  } catch {
    return NextResponse.json(
      { ok: false, error: "Dữ liệu JSON không hợp lệ." },
      { status: 400 }
    );
  }

  const updated = await mutateDbState((state) => {
    const rule = state.threatRules.find((r) => r.id === id);
    if (!rule) {
      return null;
    }

    const nextStatus: "ACTIVE" | "DISABLED" =
      desiredStatus ?? (rule.status === "ACTIVE" ? "DISABLED" : "ACTIVE");
    rule.status = nextStatus;

    state.auditLogs.unshift({
      id: generateId("aud"),
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "THREAT_RULE_TOGGLED",
      targetId: rule.id,
      detailVi: `Chuyển trạng thái luật chặn ${rule.ruleType} "${rule.pattern}" sang ${nextStatus}.`,
      createdAt: new Date().toISOString(),
    });

    return rule;
  });

  if (!updated) {
    return NextResponse.json(
      { ok: false, error: `Không tìm thấy luật chặn ${id}.` },
      { status: 404 }
    );
  }

  return NextResponse.json({ ok: true, rule: updated }, { status: 200 });
}
