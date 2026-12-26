import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const { name, color, restore } = await req.json();
    const data: Prisma.ClassGroupUpdateInput = {};
    if (restore === true) data.deletedAt = null;
    if (name !== undefined) {
      const trimmed = String(name).trim();
      if (!trimmed) return NextResponse.json({ error: "반 이름은 비울 수 없습니다." }, { status: 400 });
      data.name = trimmed;
    }
    if (color !== undefined) data.color = String(color);
    const updated = await prisma.classGroup.update({
      where: { id: params.id },
      data,
      select: { id: true, name: true, color: true, deletedAt: true },
    });
    return NextResponse.json(updated);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
      return NextResponse.json({ error: "반을 찾을 수 없습니다." }, { status: 404 });
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "반 수정 실패" },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    // 소프트 삭제: 사용 중인 시험은 예전처럼 '반 없음'으로 돌리고,
    // 보관된 시험은 반 연결을 그대로 둬서 나중에 복원할 때 반 정보가 살아 있게 한다.
    await prisma.$transaction([
      prisma.exam.updateMany({
        where: { classId: params.id, archivedAt: null },
        data: { classId: null },
      }),
      prisma.classGroup.update({ where: { id: params.id }, data: { deletedAt: new Date() } }),
    ]);
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
      return NextResponse.json({ error: "반을 찾을 수 없습니다." }, { status: 404 });
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "반 삭제 실패" },
      { status: 500 }
    );
  }
}
