import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { resolveSystem, type CsatSystem } from "@/lib/csat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 목록: 이름·수정일·체제만 반환 (다른 분반에서 검색용).
// 기본은 사용 중인 템플릿, ?archived=1 이면 보관함.
export async function GET(req: Request) {
  const archived = new URL(req.url).searchParams.get("archived") === "1";
  const templates = await prisma.answerKeyTemplate.findMany({
    where: { archivedAt: archived ? { not: null } : null },
    orderBy: archived ? { archivedAt: "desc" } : { updatedAt: "desc" },
    select: { id: true, name: true, updatedAt: true, archivedAt: true, payload: true },
  });
  return NextResponse.json(
    templates.map(({ payload, ...t }) => ({
      ...t,
      system: resolveSystem(payload as { system?: CsatSystem } | null),
    }))
  );
}

// 이름 기준 upsert: 같은 이름이 있으면 갱신(보관돼 있었다면 다시 꺼냄), 없으면 새로 생성
export async function PUT(req: Request) {
  try {
    const { name, payload } = await req.json();
    const trimmed = String(name ?? "").trim();
    if (!trimmed) return NextResponse.json({ error: "템플릿 이름이 필요합니다." }, { status: 400 });
    if (!payload) return NextResponse.json({ error: "정답 데이터가 필요합니다." }, { status: 400 });

    const saved = await prisma.answerKeyTemplate.upsert({
      where: { name: trimmed },
      update: { payload, archivedAt: null },
      create: { name: trimmed, payload },
      select: { id: true, name: true, updatedAt: true },
    });
    return NextResponse.json(saved);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "저장 실패" },
      { status: 500 }
    );
  }
}
