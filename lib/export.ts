import * as XLSX from "xlsx";
import { jsPDF } from "jspdf";
import html2canvas from "html2canvas-pro";
import { ELECTIVE_SHORT, type StatReport, type StatKey } from "./stats";

const STAT_LABELS: Record<StatKey, string> = {
  count: "응시자수",
  mean: "평균",
  stdev: "표준편차",
  perfect: "100점 수",
  top30: "상위 30% 평균",
  percentile: "무보정 백분위",
  standardScore: "무보정 표준점수",
  grade: "무보정 등급",
};

/** 통계 요약 표(머리글 + 전체 행 + 선택과목별 행). 화면의 '시험 통계' 표와 같은 구성. */
function summaryTable(report: StatReport): (string | number)[][] {
  const o = report.options.selected;
  const showMax = o.perfect && report.perfectCount === 0;
  const head: string[] = [];
  if (report.breakdown) head.push("구분");
  if (o.count) head.push(STAT_LABELS.count);
  if (o.mean) head.push(STAT_LABELS.mean);
  if (o.stdev) head.push(STAT_LABELS.stdev);
  if (o.perfect) head.push(STAT_LABELS.perfect);
  if (showMax) head.push("최고점");
  if (o.top30) head.push(STAT_LABELS.top30);
  if (!head.length || (report.breakdown && head.length === 1)) return [];

  const groups = [
    {
      label: "전체",
      count: report.count,
      mean: report.mean,
      stdev: report.stdev,
      perfectCount: report.perfectCount,
      maxScore: report.maxScore,
      maxScoreCount: report.maxScoreCount,
      top30Mean: report.top30Mean,
    },
    ...(report.breakdown ? report.electiveStats.map((es) => ({ ...es, label: es.short })) : []),
  ];
  const rows: (string | number)[][] = [head];
  for (const g of groups) {
    const line: (string | number)[] = [];
    if (report.breakdown) line.push(g.label);
    if (o.count) line.push(g.count);
    if (o.mean) line.push(g.mean);
    if (o.stdev) line.push(g.stdev);
    if (o.perfect) line.push(g.perfectCount);
    if (showMax) line.push(`${g.maxScore}점 (${g.maxScoreCount}명)`);
    if (o.top30) line.push(g.top30Mean);
    rows.push(line);
  }
  return rows;
}

/** 100점(또는 최고점) 명단 행 */
function nameRows(report: StatReport): (string | number)[][] {
  if (!report.options.selected.perfect) return [];
  if (report.perfectCount > 0) {
    if (report.breakdown) {
      return report.electiveStats
        .filter((es) => es.perfectNames.length)
        .map((es) => [`100점 명단 (${es.short})`, es.perfectNames.join(", ")]);
    }
    return report.perfectNames.length ? [["100점 명단", report.perfectNames.join(", ")]] : [];
  }
  return report.maxScoreNames.length
    ? [[`최고점(${report.maxScore}점) 명단`, report.maxScoreNames.join(", ")]]
    : [];
}

function buildStatAoa(report: StatReport): (string | number)[][] {
  const aoa: (string | number)[][] = [];
  const cutoff = report.options.cutoff;

  aoa.push([`${report.examName} 통계 자료`]);
  aoa.push([]);
  aoa.push([
    "점수 산출",
    cutoff !== null ? `허수 제거 (${cutoff}점 이하)` : "허수 제거",
    "미산출 제외",
    "분석 대상",
  ]);
  aoa.push([report.count + report.removedCount, report.removedCount, report.ungradedCount, report.count]);

  // 시험 통계
  const summary = summaryTable(report);
  if (summary.length) {
    aoa.push([]);
    aoa.push(["시험 통계"]);
    aoa.push(...summary);
  }
  const names = nameRows(report);
  if (names.length) {
    aoa.push([]);
    aoa.push(...names);
  }

  // 정답률 낮은 문제
  aoa.push([]);
  aoa.push([`정답률 ${report.options.lowAccuracyThreshold}% 미만 문제`]);
  if (report.lowAccuracy.length) {
    const head: (string | number)[] = ["문항", "전체(%)"];
    if (report.breakdown) {
      for (const e of report.electivesPresent) head.push(`${ELECTIVE_SHORT[e]}(%)`);
    }
    head.push("정답 인원");
    aoa.push(head);
    for (const q of report.lowAccuracy) {
      const line: (string | number)[] = [
        q.label + (q.electiveTag ? ` (${q.electiveTag})` : ""),
        q.correctRate,
      ];
      if (report.breakdown) {
        for (const e of report.electivesPresent) {
          const v = q.perElective?.[e];
          line.push(v === null || v === undefined ? "-" : v);
        }
      }
      line.push(`${q.correctCount}/${q.total}`);
      aoa.push(line);
    }
  } else {
    aoa.push(["해당 문항 없음"]);
  }

  // 원점수 환산표 (선택 항목 중 백분위/표준점수/등급이 있을 때)
  const o = report.options.selected;
  if (o.percentile || o.standardScore || o.grade) {
    aoa.push([]);
    aoa.push(["원점수 환산표"]);
    const head = ["원점수"];
    if (o.standardScore) head.push("표준점수");
    if (o.percentile) head.push("백분위");
    if (o.grade) head.push("등급");
    aoa.push(head);
    for (const row of report.conversion) {
      const line: (string | number)[] = [row.rawScore];
      if (o.standardScore) line.push(row.standardScore);
      if (o.percentile) line.push(row.percentile);
      if (o.grade) line.push(row.grade);
      aoa.push(line);
    }
  }

  return aoa;
}

function buildStatSheet(report: StatReport): XLSX.WorkSheet {
  const ws = XLSX.utils.aoa_to_sheet(buildStatAoa(report));
  ws["!cols"] = [{ wch: 18 }, { wch: 20 }, { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 16 }, { wch: 14 }];
  return ws;
}

export function buildXlsx(report: StatReport): void {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, buildStatSheet(report), "통계");
  XLSX.writeFile(wb, `${sanitize(report.examName)}_통계.xlsx`);
}

/** 이메일 첨부용: 통계 xlsx를 base64로 반환 */
export function statXlsxBase64(report: StatReport): { base64: string; filename: string; mimeType: string } {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, buildStatSheet(report), "통계");
  const buf: ArrayBuffer = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  let binary = "";
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
  return {
    base64: btoa(binary),
    filename: `${sanitize(report.examName)}_통계.xlsx`,
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  };
}

export async function buildPdf(el: HTMLElement, report: StatReport): Promise<void> {
  const canvas = await html2canvas(el, {
    scale: 2,
    backgroundColor: "#ffffff",
    useCORS: true,
  });
  const img = canvas.toDataURL("image/png");

  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const pageW = pdf.internal.pageSize.getWidth();
  const pageH = pdf.internal.pageSize.getHeight();
  const margin = 8;
  const maxW = pageW - margin * 2;
  const maxH = pageH - margin * 2;

  // 한 페이지에 들어가도록 비율 유지하며 축소
  const ratio = Math.min(maxW / canvas.width, maxH / canvas.height);
  const w = canvas.width * ratio;
  const h = canvas.height * ratio;
  pdf.addImage(img, "PNG", (pageW - w) / 2, margin, w, h);
  pdf.save(`${sanitize(report.examName)}_통계.pdf`);
}

export function sanitize(name: string): string {
  return (name || "통계자료").replace(/[\\/:*?"<>|]/g, "_").trim();
}
