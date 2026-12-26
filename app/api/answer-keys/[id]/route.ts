import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  const template = await prisma.answerKeyTemplate.findUnique({ where: { id: params.id } });
  if (!template) return NextResponse.json({ error: "템플릿을 찾을 수 없습니다." }, { status: 404 });
  return NextResponse.json(template);
}

// 이름 변경
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  try {
    const { name } = await req.json();
    const trimmed = String(name ?? "").trim();
    if (!trimmed) return NextResponse.json({ error: "템플릿 이름은 비울 수 없습니다." }, { status: 400 });
    const updated = await prisma.answerKeyTemplate.update({
      where: { id: params.id },
      data: { name: trimmed },
      select: { id: true, name: true, updatedAt: true },
    });
    return NextResponse.json(updated);
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")
      return NextResponse.json(
        { error: "같은 이름의 템플릿이 이미 있습니다. (보관함 포함)" },
        { status: 409 }
      );
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
      return NextResponse.json({ error: "템플릿을 찾을 수 없습니다." }, { status: 404 });
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "이름 변경 실패" },
      { status: 500 }
    );
  }
}

export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    await prisma.answerKeyTemplate.delete({ where: { id: params.id } });
    return new NextResponse(null, { status: 204 });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025")
      return NextResponse.json({ error: "템플릿을 찾을 수 없습니다." }, { status: 404 });
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "삭제 실패" },
      { status: 500 }
    );
  }
}
