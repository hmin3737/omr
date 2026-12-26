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
  top30Mean: number;
}

const ReportView = forwardRef<HTMLDivElement, { report: StatReport }>(
  function ReportView({ report }, ref) {
    const o = report.options.selected;
    const showConv = o.percentile || o.standardScore || o.grade;
    const cutoff = report.options.cutoff;
    const total = report.count + report.removedCount + report.ungradedCount;

    // 시험 통계: 전체 + (구 체제 선택과목 분리 시) 과목별
    const rows: StatRow[] = [
      { label: "전체", count: report.count, mean: report.mean, stdev: report.stdev, top30Mean: report.top30Mean },
      ...(report.breakdown
        ? report.electiveStats.map((es) => ({
            label: es.short,
            count: es.count,
            mean: es.mean,
            stdev: es.stdev,
            top30Mean: es.top30Mean,
          }))
        : []),
    ];
    const showMeanRow = o.mean || o.stdev;
    const meanLabel = o.mean && o.stdev ? "평균 (표준편차)" : o.mean ? "평균" : "표준편차";
    const meanCell = (r: StatRow) =>
      o.mean && o.stdev ? (
        <>
          {r.mean}
          <span className="sd">({r.stdev})</span>
        </>
      ) : o.mean ? (
        r.mean
      ) : (
        r.stdev
      );
    const hasStats = o.count || showMeanRow || o.top30 || o.perfect;

    return (
      <div className="report" ref={ref}>
        <h2>{report.examName} 통계 자료</h2>

        <div className="flow">
          <span className="flow-term">
            전체 <b>{total}</b>명
          </span>
          <span className="flow-op">−</span>
          <span className="flow-term">
            미산출 <b>{report.ungradedCount}</b>명
          </span>
          <span className="flow-op">−</span>
          <span className="flow-term">
            허수 <b>{report.removedCount}</b>명
            {cutoff !== null && <span className="flow-note">({cutoff}점 이하)</span>}
          </span>
          <span className="flow-op">=</span>
          <span className="flow-term flow-end">
            분석 대상 <b>{report.count}</b>명
          </span>
        </div>

        {hasStats && <div className="section-title">시험 통계</div>}
        {hasStats && !report.breakdown && (
          <table className="stat-ledger">
            <tbody>
              {o.count && (
                <tr>
                  <th scope="row">응시자수</th>
                  <td>
                    {report.count}
                    <span className="u">명</span>
                  </td>
                </tr>
              )}
              {showMeanRow && (
                <tr>
                  <th scope="row">{meanLabel}</th>
                  <td>{meanCell(rows[0])}</td>
                </tr>
              )}
              {o.top30 && (
                <tr>
                  <th scope="row">상위 30% 평균</th>
                  <td>{report.top30Mean}</td>
                </tr>
              )}
              {o.perfect && <PerfectRow report={report} />}
            </tbody>
          </table>
        )}
        {hasStats && report.breakdown && (
          <table className="stat-grid">
            <thead>
              <tr>
                <th />
                {rows.map((r) => (
                  <th key={r.label}>{r.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {o.count && (
                <tr>
                  <th scope="row">응시자수</th>
                  {rows.map((r) => (
                    <td key={r.label}>{r.count}</td>
                  ))}
                </tr>
              )}
              {showMeanRow && (
                <tr>
                  <th scope="row">{meanLabel}</th>
                  {rows.map((r) => (
                    <td key={r.label}>{meanCell(r)}</td>
                  ))}
                </tr>
              )}
              {o.top30 && (
                <tr>
                  <th scope="row">상위 30% 평균</th>
                  {rows.map((r) => (
                    <td key={r.label}>{r.top30Mean}</td>
                  ))}
                </tr>
              )}
              {o.perfect && <PerfectRow report={report} colSpan={rows.length} />}
            </tbody>
          </table>
        )}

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

/**
 * 100점 줄: 인원을 크게, 그 옆에 명단. 만점자가 없으면 최고점과 그 학생들.
 * 선택과목 분리 시에는 이름 앞에 과목을 붙인다.
 */
function PerfectRow({ report, colSpan }: { report: StatReport; colSpan?: number }) {
  const hasPerfect = report.perfectCount > 0;
  const count = hasPerfect ? report.perfectCount : report.maxScoreCount;
  let names: string;
  const groupedCount = report.electiveStats.reduce((n, es) => n + es.perfectNames.length, 0);
  // 선택과목 코드가 비어 있는 만점자가 있으면 과목별로 나눌 수 없으므로 전체 명단을 쓴다
  if (hasPerfect && report.breakdown && groupedCount === report.perfectCount) {
    names = report.electiveStats
      .filter((es) => es.perfectNames.length)
      .map((es) => `${es.short} ${es.perfectNames.join(", ")}`)
      .join(" / ");
  } else {
    names = (hasPerfect ? report.perfectNames : report.maxScoreNames).join(", ");
  }
  return (
    <tr className="perfect-row">
      <th scope="row">{hasPerfect ? "100점" : `최고점 ${report.maxScore}점`}</th>
      <td colSpan={colSpan}>
        <span className="n">{count}</span>
        <span className="u">명</span>
        {names && <span className="names">{names}</span>}
      </td>
    </tr>
  );
}

export default ReportView;
