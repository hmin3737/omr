// 저장된 시험을 서버(Prisma + Vercel Postgres)에 보관한다.
// 원본 채점결과 파일은 DB에 Bytes로 저장되며, 목록에서는 메타데이터만 받고
// 파일 내용은 필요할 때(통계 재생성·다운로드) API로 따로 가져온다.

import type { StatKey } from "./stats";
import type { AnswerKeyPayload } from "./rawAnswers";
import type { AppSettings, CsatSystem } from "./csat";

export interface ExamSettings {
  cutoff: string;
  lowThreshold: string;
  electiveStart: string;
  selected: Record<StatKey, boolean>;
  /** 수능 체제. 없으면(개편 이전에 저장한 시험) 구 체제로 본다 */
  system?: CsatSystem;
}

export interface ClassGroup {
  id: string;
  name: string;
  color: string;
  /** 소프트 삭제된 반이면 삭제 시각(ISO) */
  deletedAt?: string | null;
}

export type ExamSourceType = "graded" | "raw";

/** 목록/조회용 시험 메타데이터 (파일 내용 미포함) */
export interface SavedExam {
  id: string;
  name: string;
  fileName: string;
  fileType: string;
  settings: ExamSettings;
  note: string;
  classId: string | null;
  class: ClassGroup | null;
  sourceType: ExamSourceType;
  rawFileName: string | null;
  rawFileType: string | null;
  answerKey: AnswerKeyPayload | null;
  archivedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

interface RawExam {
  id: string;
  name: string;
  fileName: string;
  fileType: string;
  settings: ExamSettings;
  note?: string;
  classId?: string | null;
  class?: ClassGroup | null;
  sourceType?: ExamSourceType;
  rawFileName?: string | null;
  rawFileType?: string | null;
  answerKey?: AnswerKeyPayload | null;
  archivedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

function normalize(e: RawExam): SavedExam {
  return {
    ...e,
    note: e.note ?? "",
    classId: e.classId ?? null,
    class: e.class ?? null,
    sourceType: e.sourceType ?? "graded",
    rawFileName: e.rawFileName ?? null,
    rawFileType: e.rawFileType ?? null,
    answerKey: e.answerKey ?? null,
    archivedAt: e.archivedAt ? new Date(e.archivedAt).getTime() : null,
    createdAt: new Date(e.createdAt).getTime(),
    updatedAt: new Date(e.updatedAt).getTime(),
  };
}

async function readError(res: Response): Promise<string> {
  try {
    const body = await res.json();
    if (body && typeof body.error === "string") return body.error;
  } catch {
    /* ignore */
  }
  return `요청 실패 (${res.status})`;
}

/** 저장된 시험 목록. 기본은 보관되지 않은 시험(최근 수정순), archived=true 면 보관함 */
export async function listExams(opts: { archived?: boolean } = {}): Promise<SavedExam[]> {
  const res = await fetch(opts.archived ? "/api/exams?archived=1" : "/api/exams", { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  const data: RawExam[] = await res.json();
  return data.map(normalize);
}

export type BulkAction = "archive" | "restore" | "delete";

/** 여러 시험 보관 / 복원 / 영구 삭제(보관함에 있는 것만). 복원 때 함께 되살린 반 이름을 돌려준다. */
export async function bulkExams(
  action: BulkAction,
  ids: string[]
): Promise<{ count: number; restoredClasses: string[] }> {
  const res = await fetch("/api/exams/bulk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ids }),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

/** 앱 전역 설정 */
export async function getAppSettings(): Promise<AppSettings> {
  const res = await fetch("/api/settings", { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export async function saveAppSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const res = await fetch("/api/settings", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export interface RawExamInput {
  rawFile: File;
  answerKey: AnswerKeyPayload;
}

/** 새 시험 저장. raw를 넘기면 "학생답안" 모드 시험으로 저장(원본 응답 + 채점 키 스냅샷 함께 보관). */
export async function createExam(
  name: string,
  file: File,
  settings: ExamSettings,
  note: string,
  classId: string | null,
  raw?: RawExamInput
): Promise<SavedExam> {
  const form = new FormData();
  form.set("name", name);
  form.set("settings", JSON.stringify(settings));
  form.set("note", note);
  form.set("classId", classId ?? "");
  form.set("file", file);
  if (raw) {
    form.set("sourceType", "raw");
    form.set("rawFile", raw.rawFile);
    form.set("answerKey", JSON.stringify(raw.answerKey));
  }
  const res = await fetch("/api/exams", { method: "POST", body: form });
  if (!res.ok) throw new Error(await readError(res));
  return normalize(await res.json());
}

/** 기존 시험 수정 (전달한 항목만). classId는 null 전달 시 반 지정 해제. */
export async function updateExam(
  id: string,
  patch: {
    name?: string;
    settings?: ExamSettings;
    file?: File;
    note?: string;
    classId?: string | null;
    rawFile?: File;
    answerKey?: AnswerKeyPayload;
  }
): Promise<SavedExam> {
  const form = new FormData();
  if (patch.name !== undefined) form.set("name", patch.name);
  if (patch.settings !== undefined) form.set("settings", JSON.stringify(patch.settings));
  if (patch.note !== undefined) form.set("note", patch.note);
  if (patch.classId !== undefined) form.set("classId", patch.classId ?? "");
  if (patch.file !== undefined) form.set("file", patch.file);
  if (patch.rawFile !== undefined) {
    form.set("sourceType", "raw");
    form.set("rawFile", patch.rawFile);
  }
  if (patch.answerKey !== undefined) form.set("answerKey", JSON.stringify(patch.answerKey));
  const res = await fetch(`/api/exams/${id}`, { method: "PATCH", body: form });
  if (!res.ok) throw new Error(await readError(res));
  return normalize(await res.json());
}

/** 반 목록 (deleted=true 면 삭제된 반) */
export async function listClasses(opts: { deleted?: boolean } = {}): Promise<ClassGroup[]> {
  const res = await fetch(opts.deleted ? "/api/classes?deleted=1" : "/api/classes", { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

/** 삭제된 반 되살리기 */
export async function restoreClass(id: string): Promise<ClassGroup> {
  const res = await fetch(`/api/classes/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ restore: true }),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export async function createClass(name: string, color: string): Promise<ClassGroup> {
  const res = await fetch("/api/classes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, color }),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export async function updateClass(
  id: string,
  patch: { name?: string; color?: string }
): Promise<ClassGroup> {
  const res = await fetch(`/api/classes/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(patch),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export async function deleteClass(id: string): Promise<void> {
  const res = await fetch(`/api/classes/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(await readError(res));
}

/** 카테고리 팔레트 (반 색상 선택지) */
export const CLASS_COLORS = [
  "#2a78d6",
  "#1baf7a",
  "#eda100",
  "#008300",
  "#4a3aa7",
  "#e34948",
  "#e87ba4",
  "#eb6834",
];

export async function deleteExam(id: string): Promise<void> {
  const res = await fetch(`/api/exams/${id}`, { method: "DELETE" });
  if (!res.ok) throw new Error(await readError(res));
}

/** 원본 파일을 File 객체로 가져온다 (parseFile 등에 사용) */
export async function fetchExamFile(exam: SavedExam): Promise<File> {
  const res = await fetch(`/api/exams/${exam.id}/file`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  const blob = await res.blob();
  return new File([blob], exam.fileName, { type: exam.fileType });
}

/** 원본 파일 내려받기 (서버가 attachment 로 응답) */
export function downloadExamFile(exam: SavedExam): void {
  const a = document.createElement("a");
  a.href = `/api/exams/${exam.id}/file?download=1`;
  a.download = exam.fileName || "채점결과";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** 학생답안(raw) 원본을 File 객체로 가져온다 (재로딩용) */
export async function fetchExamRawFile(exam: SavedExam): Promise<File> {
  const res = await fetch(`/api/exams/${exam.id}/rawfile`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  const blob = await res.blob();
  return new File([blob], exam.rawFileName ?? "학생답안", { type: exam.rawFileType ?? "" });
}

/** 학생답안(raw) 원본 내려받기 */
export function downloadExamRawFile(exam: SavedExam): void {
  const a = document.createElement("a");
  a.href = `/api/exams/${exam.id}/rawfile?download=1`;
  a.download = exam.rawFileName || "학생답안";
  document.body.appendChild(a);
  a.click();
  a.remove();
}

/** 정답 템플릿 목록 (payload 미포함, 이름 검색/선택용) */
export interface AnswerKeyTemplateMeta {
  id: string;
  name: string;
  updatedAt: number;
  archivedAt: number | null;
  system: CsatSystem;
}

export async function listAnswerKeyTemplates(
  opts: { archived?: boolean } = {}
): Promise<AnswerKeyTemplateMeta[]> {
  const res = await fetch(opts.archived ? "/api/answer-keys?archived=1" : "/api/answer-keys", {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(await readError(res));
  const data: {
    id: string;
    name: string;
    updatedAt: string;
    archivedAt: string | null;
    system: CsatSystem;
  }[] = await res.json();
  return data.map((t) => ({
    ...t,
    updatedAt: new Date(t.updatedAt).getTime(),
    archivedAt: t.archivedAt ? new Date(t.archivedAt).getTime() : null,
  }));
}

/** 여러 템플릿 보관 / 복원 / 영구 삭제(보관함에 있는 것만) */
export async function bulkAnswerKeyTemplates(action: BulkAction, ids: string[]): Promise<{ count: number }> {
  const res = await fetch("/api/answer-keys/bulk", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, ids }),
  });
  if (!res.ok) throw new Error(await readError(res));
  return res.json();
}

export async function renameAnswerKeyTemplate(id: string, name: string): Promise<void> {
  const res = await fetch(`/api/answer-keys/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  if (!res.ok) throw new Error(await readError(res));
}

export async function loadAnswerKeyTemplate(id: string): Promise<AnswerKeyPayload> {
  const res = await fetch(`/api/answer-keys/${id}`, { cache: "no-store" });
  if (!res.ok) throw new Error(await readError(res));
  const data = await res.json();
  return data.payload as AnswerKeyPayload;
}

/** 이름 기준 upsert — 같은 이름의 템플릿이 있으면 갱신한다 (보관돼 있었다면 다시 꺼낸다) */
export async function saveAnswerKeyTemplate(name: string, payload: AnswerKeyPayload): Promise<void> {
  const res = await fetch("/api/answer-keys", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, payload }),
  });
  if (!res.ok) throw new Error(await readError(res));
}
