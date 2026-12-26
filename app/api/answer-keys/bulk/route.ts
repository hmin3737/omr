import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 여러 정답 템플릿을 한 번에 보관 / 복원 / 영구 삭제(보관함에 있는 것만).
// body: { action: "archive" | "restore" | "delete", ids: string[] }
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = body?.action;
    const ids: string[] = Array.isArray(body?.ids)
      ? body.ids.filter((v: unknown): v is string => typeof v === "string" && v !== "")
      : [];
    if (!ids.length) return NextResponse.json({ error: "선택한 템플릿이 없습니다." }, { status: 400 });

    let count = 0;
    if (action === "archive") {
      count = (
        await prisma.answerKeyTemplate.updateMany({
          where: { id: { in: ids }, archivedAt: null },
          data: { archivedAt: new Date() },
        })
      ).count;
    } else if (action === "restore") {
      count = (
        await prisma.answerKeyTemplate.updateMany({
          where: { id: { in: ids }, archivedAt: { not: null } },
          data: { archivedAt: null },
        })
      ).count;
    } else if (action === "delete") {
      count = (
        await prisma.answerKeyTemplate.deleteMany({
          where: { id: { in: ids }, archivedAt: { not: null } },
        })
      ).count;
    } else {
      return NextResponse.json({ error: "알 수 없는 작업입니다." }, { status: 400 });
    }
    return NextResponse.json({ count });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "처리 실패" },
      { status: 500 }
    );
  }
}
