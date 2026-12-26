// 수능 수학 체제 구분.
//   - "2028": 2022 개정 교육과정 통합형 수능(2028학년도~). 선택과목 없음.
//             대수·미적분Ⅰ·확률과 통계 공통 30문항, 객관식 21 · 단답형 9, 100점.
//   - "legacy": 2022~2027학년도 체제. 공통(수학Ⅰ·Ⅱ) 22문항 + 선택(확통·미적·기하) 8문항.
// 구 체제는 설정에서 켰을 때만 새 시험에 고를 수 있고,
// 체제 정보가 없는 예전 시험·정답 템플릿은 선택과목 데이터를 보존하기 위해 구 체제로 본다.

export type CsatSystem = "2028" | "legacy";

export const CSAT_SYSTEM_LABEL: Record<CsatSystem, string> = {
  "2028": "2028 수능 (공통 30문항)",
  legacy: "구 수능 (선택과목 분리)",
};

export interface AppSettings {
  /** 구 수능 선택과목(확통·미적·기하) 체제를 새 시험에서도 고를 수 있게 한다 */
  legacyElective: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = { legacyElective: false };

/** 저장된 값에 체제가 없으면(=개편 이전에 만든 데이터) 구 체제로 본다 */
export function resolveSystem(v: { system?: CsatSystem | null } | null | undefined): CsatSystem {
  return v?.system === "2028" ? "2028" : "legacy";
}
