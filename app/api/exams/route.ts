import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { EXAM_META_SELECT } from "@/lib/exam-select";
import { MAX_UPLOAD_BYTES, tooLargeResponse } from "@/lib/upload-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// 목록: 파일 내용(fileData)은 제외하고 메타데이터만 반환.
// 기본은 보관되지 않은 시험(최근 수정순), ?archived=1 이면 보관함(최근 보관순).
export async function GET(req: Request) {
  const archived = new URL(req.url).searchParams.get("archived") === "1";
  const exams = await prisma.exam.findMany({
    where: { archivedAt: archived ? { not: null } : null },
    orderBy: archived ? { archivedAt: "desc" } : { updatedAt: "desc" },
    select: EXAM_META_SELECT,
  });
  return NextResponse.json(exams);
}

// 새 시험 저장 (multipart/form-data: name, settings(JSON), note, classId, file,
// + 학생답안 모드: sourceType="raw", rawFile, answerKey(JSON) — file 은 채점 완료된 표준 채점결과)
export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const name = String(form.get("name") ?? "").trim();
    const settingsRaw = String(form.get("settings") ?? "");
    const note = String(form.get("note") ?? "");
    const classId = String(form.get("classId") ?? "");
    const file = form.get("file");
    const sourceType = String(form.get("sourceType") ?? "graded");
    const rawFile = form.get("rawFile");
    const answerKeyRaw = form.get("answerKey");

    if (!name) return NextResponse.json({ error: "시험명이 필요합니다." }, { status: 400 });
    if (!(file instanceof File))
      return NextResponse.json({ error: "파일이 필요합니다." }, { status: 400 });
    if (file.size > MAX_UPLOAD_BYTES) return tooLargeResponse();
    if (rawFile instanceof File && rawFile.size > MAX_UPLOAD_BYTES) return tooLargeResponse();

    const settings = settingsRaw ? JSON.parse(settingsRaw) : {};
    const buf = Buffer.from(await file.arrayBuffer());

    const created = await prisma.exam.create({
      data: {
        name,
        fileName: file.name,
        fileType: file.type,
        fileData: buf,
        settings,
        note,
        classId: classId || null,
        sourceType,
        ...(rawFile instanceof File
          ? {
              rawFileName: rawFile.name,
              rawFileType: rawFile.type,
              rawFileData: Buffer.from(await rawFile.arrayBuffer()),
            }
          : {}),
        ...(answerKeyRaw ? { answerKey: JSON.parse(String(answerKeyRaw)) } : {}),
      },
      select: EXAM_META_SELECT,
    });
    return NextResponse.json(created, { status: 201 });
  } catch (e) {
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "저장 실패" },
      { status: 500 }
    );
  }
}
