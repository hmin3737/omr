"use client";

import { useEffect, useMemo, useState } from "react";
import { resolveSystem } from "@/lib/csat";
import {
  isElectiveQuestion,
  resizeAnswerKey,
  type AnswerKeyPayload,
  type Elective,
  type QuestionType,
} from "@/lib/rawAnswers";
import {
  bulkAnswerKeyTemplates,
  listAnswerKeyTemplates,
  loadAnswerKeyTemplate,
  renameAnswerKeyTemplate,
  saveAnswerKeyTemplate,
  type AnswerKeyTemplateMeta,
  type BulkAction,
} from "@/lib/store";

function fmtDay(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, "0")}.${String(d.getDate()).padStart(2, "0")}`;
}

const ELECTIVE_LABEL: Record<Elective, string> = { 1: "확통", 2: "미적", 3: "기하" };

export default function AnswerKeyGrid({
  value,
  onChange,
  templateName,
  onTemplateNameChange,
}: {
  value: AnswerKeyPayload;
  onChange: (next: AnswerKeyPayload) => void;
  templateName: string;
  onTemplateNameChange: (name: string) => void;
}) {
  const [templates, setTemplates] = useState<AnswerKeyTemplateMeta[]>([]);
  const [archivedTemplates, setArchivedTemplates] = useState<AnswerKeyTemplateMeta[]>([]);
  const [showPicker, setShowPicker] = useState(false);
  const [pickerView, setPickerView] = useState<"active" | "archived">("active");
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    refreshTemplates();
  }, []);

  async function refreshTemplates() {
    try {
      const [active, arch] = await Promise.all([
        listAnswerKeyTemplates(),
        listAnswerKeyTemplates({ archived: true }),
      ]);
      setTemplates(active);
      setArchivedTemplates(arch);
      const ids = new Set([...active, ...arch].map((t) => t.id));
      setPicked((s) => new Set(Array.from(s).filter((id) => ids.has(id))));
    } catch {
      /* 목록 조회 실패는 무시 */
    }
  }

  const shownTemplates = pickerView === "active" ? templates : archivedTemplates;
  const pickedIds = shownTemplates.filter((t) => picked.has(t.id)).map((t) => t.id);
  const allPicked = shownTemplates.length > 0 && pickedIds.length === shownTemplates.length;

  function togglePicked(id: string) {
    setPicked((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function switchPickerView(v: "active" | "archived") {
    setPickerView(v);
    setPicked(new Set());
  }

  async function handleBulkTemplates(action: BulkAction) {
    if (!pickedIds.length) return;
    if (
      action === "delete" &&
      !window.confirm(`선택한 템플릿 ${pickedIds.length}개를 영구 삭제할까요? 되돌릴 수 없습니다.`)
    )
      return;
    setBusy(true);
    setNotice("");
    try {
      const { count } = await bulkAnswerKeyTemplates(action, pickedIds);
      setPicked(new Set());
      await refreshTemplates();
      setNotice(
        action === "archive"
          ? `템플릿 ${count}개를 보관했습니다.`
          : action === "restore"
            ? `템플릿 ${count}개를 복원했습니다.`
            : `템플릿 ${count}개를 영구 삭제했습니다.`
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "처리에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRenameTemplate(t: AnswerKeyTemplateMeta) {
    const next = window.prompt("새 템플릿 이름", t.name);
    if (next === null || !next.trim() || next.trim() === t.name) return;
    setNotice("");
    try {
      await renameAnswerKeyTemplate(t.id, next.trim());
      if (templateName === t.name) onTemplateNameChange(next.trim());
      await refreshTemplates();
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "이름 변경에 실패했습니다.");
    }
  }

  const legacy = resolveSystem(value) === "legacy";
  const totalPoints = useMemo(
    () => value.questions.reduce((sum, q) => sum + (Number(q.points) || 0), 0),
    [value.questions]
  );

  function updateConfig(questionCount: number, electiveStart: number) {
    onChange(resizeAnswerKey(value, questionCount, electiveStart));
  }

  function updateQuestion(number: number, patch: Partial<AnswerKeyPayload["questions"][number]>) {
    onChange({
      ...value,
      questions: value.questions.map((q) => (q.number === number ? { ...q, ...patch } : q)),
    });
  }

  // 정답 입력 칸에서 ↓/↑ 로 바로 다음/이전 문항의 같은 칸(공통 정답 또는 같은 선택과목)으로 이동
  function handleAnswerArrowKey(e: React.KeyboardEvent<HTMLInputElement>, number: number, col: "c" | Elective) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const targetNumber = number + (e.key === "ArrowDown" ? 1 : -1);
    const target = value.questions.find((q) => q.number === targetNumber);
    if (!target) return;
    const targetCol: "c" | Elective = !isElectiveQuestion(value, targetNumber) ? "c" : col === "c" ? 1 : col;
    const el = document.getElementById(`answer-${targetNumber}-${targetCol}`) as HTMLInputElement | null;
    el?.focus();
    el?.select();
  }

  async function handleLoadTemplate(id: string, name: string) {
    setBusy(true);
    setNotice("");
    try {
      const payload = await loadAnswerKeyTemplate(id);
      onChange(payload);
      onTemplateNameChange(name);
      setShowPicker(false);
      setNotice(`"${name}" 템플릿을 불러왔습니다.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "템플릿을 불러오지 못했습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveTemplate() {
    if (!templateName.trim()) {
      setNotice("템플릿 이름을 입력하세요.");
      return;
    }
    setBusy(true);
    setNotice("");
    try {
      await saveAnswerKeyTemplate(templateName.trim(), value);
      await refreshTemplates();
      setNotice(`"${templateName.trim()}" 이름으로 저장했습니다.`);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "템플릿 저장에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  }


  return (
    <div className="answer-key">
      <div className="answer-key-config">
        <label className="field-inline">
          총 문항 수
          <input
            type="number"
            min={1}
            value={value.questionCount}
            onChange={(e) => updateConfig(Number(e.target.value) || 1, value.electiveStart)}
          />
        </label>
        {legacy && (
          <label className="field-inline">
            선택과목 시작 번호
            <input
              type="number"
              min={1}
              value={value.electiveStart}
              onChange={(e) => updateConfig(value.questionCount, Number(e.target.value) || 1)}
            />
          </label>
        )}
        <span className={totalPoints === 100 ? "points-ok" : "points-warn"}>배점 합계 {totalPoints}점</span>
      </div>

      <div className="template-row">
        <input
          type="text"
          value={templateName}
          onChange={(e) => onTemplateNameChange(e.target.value)}
          placeholder="템플릿 이름 (예: 서바1회)"
        />
        <button type="button" className="btn-mini" onClick={() => setShowPicker((v) => !v)}>
          불러오기
        </button>
        <button type="button" className="btn-mini" onClick={handleSaveTemplate} disabled={busy}>
          템플릿으로 저장
        </button>
      </div>
      {showPicker && (
        <div className="template-picker">
          <div className="template-tabs">
            <button
              type="button"
              className={pickerView === "active" ? "template-tab active" : "template-tab"}
              onClick={() => switchPickerView("active")}
            >
              템플릿 <span className="saved-count">{templates.length}</span>
            </button>
            <button
              type="button"
              className={pickerView === "archived" ? "template-tab active" : "template-tab"}
              onClick={() => switchPickerView("archived")}
            >
              보관함 <span className="saved-count">{archivedTemplates.length}</span>
            </button>
          </div>
          {shownTemplates.length === 0 ? (
            <p className="template-empty">
              {pickerView === "active" ? "저장된 템플릿이 없습니다." : "보관한 템플릿이 없습니다."}
            </p>
          ) : (
            <>
              <div className="template-bulk">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={allPicked}
                    onChange={() => setPicked(allPicked ? new Set() : new Set(shownTemplates.map((t) => t.id)))}
                  />
                  전체 선택
                </label>
                <span className="bulk-count">{pickedIds.length ? `${pickedIds.length}개 선택` : ""}</span>
                {pickerView === "active" ? (
                  <button
                    type="button"
                    className="btn-mini"
                    disabled={!pickedIds.length || busy}
                    onClick={() => handleBulkTemplates("archive")}
                  >
                    보관
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn-mini"
                      disabled={!pickedIds.length || busy}
                      onClick={() => handleBulkTemplates("restore")}
                    >
                      복원
                    </button>
                    <button
                      type="button"
                      className="btn-mini danger"
                      disabled={!pickedIds.length || busy}
                      onClick={() => handleBulkTemplates("delete")}
                    >
                      영구 삭제
                    </button>
                  </>
                )}
              </div>
              <ul>
                {shownTemplates.map((t) => (
                  <li key={t.id}>
                    <input
                      type="checkbox"
                      checked={picked.has(t.id)}
                      onChange={() => togglePicked(t.id)}
                      aria-label={`${t.name} 선택`}
                    />
                    {pickerView === "active" ? (
                      <button type="button" className="template-name" onClick={() => handleLoadTemplate(t.id, t.name)}>
                        {t.name}
                      </button>
                    ) : (
                      <span className="template-name">{t.name}</span>
                    )}
                    {t.system === "legacy" && <span className="source-badge">구 체제</span>}
                    <span className="template-date">{fmtDay(t.archivedAt ?? t.updatedAt)}</span>
                    {pickerView === "active" && (
                      <button type="button" className="template-rename" onClick={() => handleRenameTemplate(t)}>
                        이름변경
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
      {notice && <p className="inline-notice">{notice}</p>}

      <div className="answer-grid-scroll">
        <table className="answer-grid">
          <thead>
            <tr>
              <th>번호</th>
              <th>유형</th>
              <th>배점</th>
              <th>정답</th>
            </tr>
          </thead>
          <tbody>
            {value.questions.map((q) => (
              <tr key={q.number}>
                <td>{q.number}</td>
                <td>
                  <select
                    value={q.type}
                    onChange={(e) => updateQuestion(q.number, { type: e.target.value as QuestionType })}
                  >
                    <option value="objective">객관식</option>
                    <option value="short">단답형</option>
                  </select>
                </td>
                <td>
                  <input
                    type="number"
                    className="points-input"
                    value={q.points}
                    onChange={(e) => updateQuestion(q.number, { points: Number(e.target.value) || 0 })}
                  />
                </td>
                <td>
                  {!isElectiveQuestion(value, q.number) ? (
                    <input
                      type="text"
                      id={`answer-${q.number}-c`}
                      className="answer-input"
                      value={q.answer}
                      onChange={(e) => updateQuestion(q.number, { answer: e.target.value })}
                      onKeyDown={(e) => handleAnswerArrowKey(e, q.number, "c")}
                    />
                  ) : (
                    <div className="elective-answers">
                      {([1, 2, 3] as Elective[]).map((e) => (
                        <label key={e} className="elective-answer">
                          {ELECTIVE_LABEL[e]}
                          <input
                            type="text"
                            id={`answer-${q.number}-${e}`}
                            className="answer-input"
                            value={q.answers[e]}
                            onChange={(ev) =>
                              updateQuestion(q.number, { answers: { ...q.answers, [e]: ev.target.value } })
                            }
                            onKeyDown={(ev) => handleAnswerArrowKey(ev, q.number, e)}
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
