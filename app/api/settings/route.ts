import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { DEFAULT_APP_SETTINGS, type AppSettings } from "@/lib/csat";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KEY = "general";

async function read(): Promise<AppSettings> {
  const row = await prisma.appSetting.findUnique({ where: { key: KEY } });
  const v = (row?.value ?? {}) as Partial<AppSettings>;
  return { ...DEFAULT_APP_SETTINGS, ...v };
}

export async function GET() {
  try {
    return NextResponse.json(await read());
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "설정을 불러오지 못했습니다." },
      { status: 500 }
    );
  }
}

// 전달한 항목만 덮어쓴다
export async function PUT(req: Request) {
  try {
    const body = await req.json();
    const next: AppSettings = { ...(await read()) };
    if (typeof body?.legacyElective === "boolean") next.legacyElective = body.legacyElective;
    const value = { ...next };
    await prisma.appSetting.upsert({
      where: { key: KEY },
      create: { key: KEY, value },
      update: { value },
    });
    return NextResponse.json(next);
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "설정 저장 실패" },
      { status: 500 }
    );
  }
}
