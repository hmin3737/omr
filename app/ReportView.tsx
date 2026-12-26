import { forwardRef } from "react";
import type { StatReport } from "@/lib/stats";

const SHORT: Record<number, string> = { 1: "확통", 2: "미적", 3: "기하" };
function shortLabel(e: number) {
  return SHORT[e] ?? String(e);
}

interface StatRow {
  label: string;
  count: number;
  mean: number;
  stdev: number;
  perfectCount: number;
  maxScore: number;
  maxScoreCount: number;
  top30Mean: number;
}

const ReportView = forwardRef<HTMLDivElement, { report: StatReport }>(
  function ReportView({ report }, ref) {
    const o = report.options.selected;
    const showConv = o.percentile || o.standardScore || o.grade;
    const cutoff = report.options.cutoff;

    // 시험 통계 표: 전체 한 줄 + (구 체제 선택과목 분리 시) 과목별 줄
    const rows: StatRow[] = [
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
      ...(report.breakdown
        ? report.electiveStats.map((es) => ({
            label: es.short,
            count: es.count,
            mean: es.mean,
            stdev: es.stdev,
            perfectCount: es.perfectCount,
            maxScore: es.maxScore,
            maxScoreCount: es.maxScoreCount,
            top30Mean: es.top30Mean,
          }))
        : []),
    ];
    // 만점자가 없으면 '최고점' 열을 함께 보여준다
    const showMax = o.perfect && report.perfectCount === 0;
    const hasStatCols = o.count || o.mean || o.stdev || o.perfect || o.top30;

    return (
      <div className="report" ref={ref}>
        <h2>{report.examName} 통계 자료</h2>

        <table className="grid-table meta-table">
          <thead>
            <tr>
              <th>점수 산출</th>
              <th>허수 제거{cutoff !== null ? ` (${cutoff}점 이하)` : ""}</th>
              <th>미산출 제외</th>
              <th>분석 대상</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{report.count + report.removedCount}명</td>
              <td>{report.removedCount}명</td>
              <td>{report.ungradedCount}명</td>
              <td>
                <b>{report.count}명</b>
              </td>
            </tr>
          </tbody>
        </table>

        {hasStatCols && (
          <>
            <div className="section-title">시험 통계</div>
            <table className="grid-table stat-table">
              <thead>
                <tr>
                  {report.breakdown && <th>구분</th>}
                  {o.count && <th>응시자수</th>}
                  {o.mean && <th>평균</th>}
                  {o.stdev && <th>표준편차</th>}
                  {o.perfect && <th>100점 수</th>}
                  {showMax && <th>최고점</th>}
                  {o.top30 && <th>상위 30% 평균</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label}>
                    {report.breakdown && <th scope="row">{r.label}</th>}
                    {o.count && <td>{r.count}명</td>}
                    {o.mean && <td>{r.mean}</td>}
                    {o.stdev && <td>{r.stdev}</td>}
                    {o.perfect && <td>{r.perfectCount}명</td>}
                    {showMax && (
                      <td>
                        {r.maxScore}점 ({r.maxScoreCount}명)
                      </td>
                    )}
                    {o.top30 && <td>{r.top30Mean}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}

        {o.perfect && <PerfectNames report={report} />}

        <div className="section-title">
          정답률 {report.options.lowAccuracyThreshold}% 미만 문제
        </div>
        {report.lowAccuracy.length ? (
          <table className="wide">
            <thead>
              <tr>
                <th>문항</th>
                <th>전체</th>
                {report.breakdown &&
                  report.electivesPresent.map((e) => <th key={e}>{shortLabel(e)}</th>)}
                <th>정답 인원</th>
              </tr>
            </thead>
            <tbody>
              {report.lowAccuracy.map((q) => (
                <tr key={q.label}>
                  <td className="q">
                    {q.label}
                    {q.electiveTag ? ` (${q.electiveTag})` : ""}
                  </td>
                  <td>{q.correctRate}%</td>
                  {report.breakdown &&
                    report.electivesPresent.map((e) => {
                      const v = q.perElective?.[e];
                      return <td key={e}>{v === null || v === undefined ? "-" : `${v}%`}</td>;
                    })}
                  <td>
                    {q.correctCount}/{q.total}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="report-empty">해당 기준 미만의 문항이 없습니다.</p>
        )}

        {showConv && (
          <>
            <div className="section-title">원점수 환산표</div>
            <table className="wide">
              <thead>
                <tr>
                  <th>원점수</th>
                  {o.standardScore && <th>표준점수</th>}
                  {o.percentile && <th>백분위</th>}
                  {o.grade && <th>등급</th>}
                </tr>
              </thead>
              <tbody>
                {report.conversion.map((r) => (
                  <tr key={r.rawScore}>
                    <td>{r.rawScore}</td>
                    {o.standardScore && <td>{r.standardScore}</td>}
                    {o.percentile && <td>{r.percentile}</td>}
                    {o.grade && <td>{r.grade}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    );
  }
);

/** 100점(만점) 학생 명단. 만점자가 없으면 최고점 학생 명단을 보여준다. */
function PerfectNames({ report }: { report: StatReport }) {
  const hasPerfect = report.perfectCount > 0;
  const title = hasPerfect ? "100점 명단" : `최고점(${report.maxScore}점) 명단`;

  if (report.breakdown && hasPerfect) {
    const groups = report.electiveStats.filter((es) => es.perfectNames.length > 0);
    if (!groups.length) return null;
    return (
      <table className="grid-table names-table">
        <thead>
          <tr>
            <th colSpan={2}>{title}</th>
          </tr>
        </thead>
        <tbody>
          {groups.map((es) => (
            <tr key={es.elective}>
              <th scope="row">{es.short}</th>
              <td>{es.perfectNames.join(", ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
    );
  }

  const names = hasPerfect ? report.perfectNames : report.maxScoreNames;
  if (!names.length) return null;
  return (
    <table className="grid-table names-table">
      <tbody>
        <tr>
          <th scope="row">{title}</th>
          <td>{names.join(", ")}</td>
        </tr>
      </tbody>
    </table>
  );
}

export default ReportView;
