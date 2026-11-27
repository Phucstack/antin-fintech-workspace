import { NextResponse } from "next/server";
import { investigateCaseWithAI } from "@/lib/ai";
import { requireSecOps } from "@/lib/auth";
import { generateId, mutateDbState, readDbState } from "@/lib/db";

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
): Promise<NextResponse> {
  const auth = await requireSecOps(req);
  if (!auth.ok) {
    return auth.response;
  }

  const { id } = await context.params;
  const snapshot = await readDbState();
  const targetCase = snapshot.secopsCases.find((c) => c.id === id);

  if (!targetCase) {
    return NextResponse.json(
      { ok: false, error: `Không tìm thấy hồ sơ vụ việc ${id}.` },
      { status: 404 }
    );
  }

  const relatedEvents = snapshot.securityEvents.filter(
    (evt) =>
      evt.sourceIp === targetCase.sourceIp ||
      evt.detailVi
        .toLowerCase()
        .includes(targetCase.indicatorValue.toLowerCase()) ||
      (evt.actorEmail && targetCase.linkedAccounts.includes(evt.actorEmail))
  );

  const aiTriage = await investigateCaseWithAI({
    secopsCase: targetCase,
    relatedEvents,
    existingRules: snapshot.threatRules,
  });

  const updatedCase = await mutateDbState((state) => {
    const found = state.secopsCases.find((c) => c.id === id);
    if (!found) {
      return null;
    }

    found.aiTriage = aiTriage;
    if (found.status === "OPEN") {
      found.status = "INVESTIGATING";
    }

    state.auditLogs.unshift({
      id: generateId("aud"),
      actorEmail: auth.user.email,
      actorRole: auth.user.role,
      action: "CASE_AI_INVESTIGATED",
      targetId: found.id,
      detailVi: `Chạy AI Điều tra (${aiTriage.aiEngine}, độ tin cậy ${aiTriage.confidenceScore}%) cho vụ việc ${found.id}. Đề xuất luật chặn ${aiTriage.proposedRule.ruleType}: ${aiTriage.proposedRule.pattern}.`,
      createdAt: new Date().toISOString(),
    });

    return found;
  });

  if (!updatedCase) {
    return NextResponse.json(
      { ok: false, error: `Hồ sơ vụ việc ${id} không còn tồn tại.` },
      { status: 404 }
    );
  }

  return NextResponse.json(
    {
      ok: true,
      case: updatedCase,
      aiTriage,
    },
    { status: 200 }
  );
}
