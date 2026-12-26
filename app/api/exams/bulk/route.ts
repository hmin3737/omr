import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Action = "archive" | "restore" | "delete";

// 여러 시험을 한 번에 보관 / 복원 / 영구 삭제한다.
// body: { action: "archive" | "restore" | "delete", ids: string[] }
export async function POST(req: Request) {
  try {
    const body = await req.json();
    const action = body?.action as Action;
    const ids: string[] = Array.isArray(body?.ids)
      ? body.ids.filter((v: unknown): v is string => typeof v === "string" && v !== "")
      : [];
    if (!["archive", "restore", "delete"].includes(action))
      return NextResponse.json({ error: "알 수 없는 작업입니다." }, { status: 400 });
    if (!ids.length) return NextResponse.json({ error: "선택한 시험이 없습니다." }, { status: 400 });

    if (action === "archive") {
      const r = await prisma.exam.updateMany({
        where: { id: { in: ids }, archivedAt: null },
        data: { archivedAt: new Date() },
      });
      return NextResponse.json({ count: r.count, restoredClasses: [] });
    }

    if (action === "delete") {
      // 영구 삭제는 보관함에 있는 시험만 허용 (실수로 사용 중인 시험을 지우지 않도록)
      const r = await prisma.exam.deleteMany({ where: { id: { in: ids }, archivedAt: { not: null } } });
      return NextResponse.json({ count: r.count, restoredClasses: [] });
    }

    // 복원: 시험이 속했던 반이 그사이 삭제됐다면 그 반도 함께 되살린다.
    const result = await prisma.$transaction(async (tx) => {
      const targets = await tx.exam.findMany({
        where: { id: { in: ids }, archivedAt: { not: null } },
        select: { classId: true },
      });
      const classIds = Array.from(
        new Set(targets.map((t) => t.classId).filter((v): v is string => !!v))
      );
      const deletedClasses = classIds.length
        ? await tx.classGroup.findMany({
            where: { id: { in: classIds }, deletedAt: { not: null } },
            select: { id: true, name: true },
          })
        : [];
      if (deletedClasses.length) {
        await tx.classGroup.updateMany({
          where: { id: { in: deletedClasses.map((c) => c.id) } },
          data: { deletedAt: null },
        });
      }
      const r = await tx.exam.updateMany({
        where: { id: { in: ids }, archivedAt: { not: null } },
        data: { archivedAt: null },
      });
      return { count: r.count, restoredClasses: deletedClasses.map((c) => c.name) };
    });
    return NextResponse.json(result);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "처리 실패" },
      { status: 500 }
    );
  }
}
