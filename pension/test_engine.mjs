// P1~P10 + E4 검산 자동 검사(엔진). 실행: node pension/test_engine.mjs (저장소 루트에서) — 종료코드 0 = 전부 통과
// E4 검산은 01_운영/결정/2026-12-05_주택연금_E4산식_확정.md 4-1·4-2·4-3을 그대로 옮긴 것이다.
import { createRequire } from "node:module"; import fs from "node:fs"; import path from "node:path"; import url from "node:url";
const here = path.dirname(url.fileURLToPath(import.meta.url));
const E = createRequire(import.meta.url)(path.join(here, "engine.js"));
const T = E.make(JSON.parse(fs.readFileSync(path.join(here, "data/table_20260601.json"), "utf8")));
const man = (v) => Math.round(v) / 10; // 천 원 → 만 원 한 자리
let fail = 0; const out = [];
const eq = (id, got, exp) => { const ok = JSON.stringify(got) === JSON.stringify(exp); if (!ok) fail++; out.push(`${ok ? "PASS" : "FAIL"} ${id}: ${JSON.stringify(got)}${ok ? "" : " (기대 " + JSON.stringify(exp) + ")"}`); };
eq("P1 65세 6억", man(T.monthly(65, 6).v), 151.7);
eq("P2 65세 3억 / 75세 3억", [man(T.monthly(65, 3).v), man(T.monthly(75, 3).v)], [75.8, 114.3]);
eq("P3 70세 11억 / 12억", [man(T.monthly(70, 11).v), man(T.monthly(70, 12).v)], [338.6, 341.4]);
eq("P4 75세 15억 금액", man(T.monthly(75, 15).v), 366.6);
eq("P4 12억 초과분", 15 - 12, 3);
eq("P4 천장 칸·미반영", [T.capCell(75), 15 - T.capCell(75)], [10, 5]);
eq("P5 80세 9억 / 12억", [man(T.monthly(80, 9).v), man(T.monthly(80, 12).v)], [406.0, 406.0]);
const m6 = E.toMgmt("permit", "2026-07", { y: 2026, m: 12 });
const end6 = E.addMonths({ y: 2026, m: 12 }, m6.years * 12);
eq("P6 관리처분까지(2026-12 기준)", [m6.years, end6.y, end6.y - 1957 - 1, end6.y - 1957], [2.2, 2029, 71, 72]);
const m6b = E.toMgmt("permit", "2026-07", { y: 2026, m: 11 });
eq("P6 참고(2026-11 기준, 기획서 계산 시점)", m6b.years, 2.3);
const j7 = E.judge({ ageYoung: 65, ageOld: null, pubMode: "gt", otherHouse: false, rebuild: false, live: "y" });
eq("P7 공시 초과", [j7.level, j7.bad.includes("부부 합산 공시가격 12억 원 초과")], ["어려움", true]);
eq("P8 공시 10억 0/3/5/7%", [0, .03, .05, .07].map(r => { const x = E.toCap(10, r); return x.kind === "ok" ? x.years : x.kind; }), ["never", 6.2, 3.7, 2.7]);
const y9 = man(T.monthly(65, 3).v), o9 = man(T.monthly(75, 3).v);
eq("P9 나이 차", [y9, o9, Math.round((o9 - y9) * 10) / 10], [75.8, 114.3, 38.5]);
const rows = []; for (let i = 0; i <= 10; i++) { const r = T.monthly(65 + i, 3); rows.push(r ? man(r.v) : "—"); }
eq("P10 해마다 표 양끝", [rows.length, rows[0], rows[10]], [11, 75.8, 114.3]);
eq("P10 표 밖 나이", T.monthly(91, 3), null);
// 표 칸 100% 일치(36세 × 12칸)
const tbl = JSON.parse(fs.readFileSync(path.join(here, "data/table_20260601.json"), "utf8"));
let cells = 0, miss = 0; for (const a of tbl.ages) for (let k = 1; k <= 12; k++) { cells++; if (T.monthly(a, k).v !== tbl.monthly[a][k - 1]) miss++; }
eq(`표 칸 일치 ${cells}칸`, miss, 0);
// HF 예상연금조회 5건(칸 사이) ±1천 원
const hf = [[65, 3.5, 885.43], [70, 5.25, 1616.28], [60, 7.8, 1643.73], [75, 9.5, 3622.53], [57, 1.5, 264.61]];
const errs = hf.map(([a, p, v]) => Math.round((T.monthly(a, p).v - v) * 100) / 100);
eq("HF 5건 오차 ±1천 원", errs.every(e => Math.abs(e) <= 1), true);
out.push("HF 5건 오차(천 원): " + errs.join(", "));

/* ───────── E4 대출잔액 검산 — 01_운영/결정/2026-12-05_주택연금_E4산식_확정.md 4장 그대로 ─────────
 * 확정 식: 잔액(t+1) = (잔액(t) + 월지급금 + 개별인출금) × (1 + g/12) × (1 + r/12), 잔액(0) = 주택가격 × 1.0%
 * 조건: 60세 · 3억 · 월 632,200원 · r 4.47% · g 0.95% (단위 원, 엔진 내부는 반올림 없음)
 */
const RATE = JSON.parse(fs.readFileSync(path.join(here, "data/rate.json"), "utf8"));
const R = RATE.rate / 100, G = RATE.fee_annual / 100, M = 632200, B0 = 3000000;
const near = (id, got, exp, tol) => { const ok = Math.abs(got - exp) <= tol; if (!ok) fail++; out.push(`${ok ? "PASS" : "FAIL"} ${id}: ${got}${ok ? "" : " (기대 " + exp + " ±" + tol + ")"}`); };
// 데이터 파일이 확정 문서와 같은 값인지 먼저 본다(금리를 고치면 아래 기준점도 다시 뽑아야 한다)
eq("E4 rate.json 값(금리·연보증료·초기보증료)", [RATE.rate, RATE.fee_annual, RATE.fee_init], [4.47, 0.95, 1.0]);

// 4-1 손계산 고정점 — 세 행 ±0.01원
let Bx = B0;
const r41 = [[3000000.00, 3632200.00, 2875.49, 13540.66, 3648616.15],
             [3648616.15, 4280816.15, 3388.98, 15958.66, 4300163.79],
             [4300163.79, 4932363.79, 3904.79, 18387.60, 4954656.18]];
r41.forEach(([b, base, fee, intr, nxt], i) => {
  const x = E.balStep(Bx, M, 0, R, G);
  near(`E4 4-1 ${i}→${i + 1} 잔액(t)`, Bx, b, 0.01);
  near(`E4 4-1 ${i}→${i + 1} +월지급금`, Bx + M, base, 0.01);
  near(`E4 4-1 ${i}→${i + 1} 보증료`, x.fee, fee, 0.01);
  near(`E4 4-1 ${i}→${i + 1} 이자`, x.intr, intr, 0.01);
  near(`E4 4-1 ${i}→${i + 1} 잔액(t+1)`, x.B, nxt, 0.01);
  Bx = x.B;
});
// 4-1 기준점 두 개 ±1원
near("E4 4-1 잔액(120)", E.balAt(B0, M, R, G, 120), 106034029, 1);
near("E4 4-1 잔액(240)", E.balAt(B0, M, R, G, 240), 283041379, 1);

// 4-2 독립 재구현 대조 — 반복식(balAt) vs 닫힌 식(balClosed), 3개 사례 × 10·20·30년 ±1원
const CASES = [[3, 632200, "60세 3억"], [6, 1847170, "70세 6억"], [9, 4060880, "80세 9억"]];
let worst = 0;
for (const [eok, m, nm] of CASES) for (const yrs of [10, 20, 30]) {
  const b0 = eok * 100000000 * 0.01, N = yrs * 12;
  const d = Math.abs(E.balAt(b0, m, R, G, N) - E.balClosed(b0, m, R, G, N));
  worst = Math.max(worst, d);
  near(`E4 4-2 ${nm} ${yrs}년 반복식=닫힌식`, d, 0, 1);
}
out.push("E4 4-2 반복식·닫힌식 최대 차이(원): " + worst);
// 4-2 민감도 표(확정 문서 3장) 대조 — 억·만 반올림 기준으로 같은 값이 나오는지
eq("E4 3장 60세 3억 10년 ≒ 1억 603만", Math.round(E.balAt(3000000, 632200, R, G, 120) / 10000), 10603);
eq("E4 3장 60세 3억 20년 ≒ 2억 8,304만", Math.round(E.balAt(3000000, 632200, R, G, 240) / 10000), 28304);
eq("E4 3장 60세 3억 30년 ≒ 5억 8,713만", Math.round(E.balAt(3000000, 632200, R, G, 360) / 10000), 58713);
eq("E4 3장 70세 6억 10년 ≒ 3억 506만", Math.round(E.balAt(6000000, 1847170, R, G, 120) / 10000), 30506);
eq("E4 3장 70세 6억 20년 ≒ 8억 1,883만", Math.round(E.balAt(6000000, 1847170, R, G, 240) / 10000), 81883);
eq("E4 3장 80세 9억 10년 ≒ 6억 6,346만", Math.round(E.balAt(9000000, 4060880, R, G, 120) / 10000), 66346);
eq("E4 3장 80세 9억 20년 ≒ 17억 8,778만", Math.round(E.balAt(9000000, 4060880, R, G, 240) / 10000), 178778);

// 4-3 성질 검사 4종
const q = (1 + G / 12) * (1 + R / 12);
near("E4 4-3 ① 월지급금 0 → 주택가격×0.01×q^N (3억·240개월 = 8,854,061원)", E.balAt(3000000, 0, R, G, 240), 8854061, 1);
near("E4 4-3 ① 같은 값이 닫힌 식에서도", E.balClosed(3000000, 0, R, G, 240), 3000000 * Math.pow(q, 240), 0.01);
eq("E4 4-3 ② r=0·g=0 → 주택가격×0.01 + 월지급금×N", E.balAt(3000000, M, 0, 0, 240), 3000000 + M * 240);
{ // ③ 잔액은 매달 늘어난다 / r·g를 올리면 잔액도 커진다
  const run = E.balRun({ B0: B0, monthly: M, r: R, g: G, months: 360 });
  let up = true; for (let t = 1; t < run.length; t++) if (!(run[t].B > run[t - 1].B)) up = false;
  eq("E4 4-3 ③ 잔액이 매달 늘어남(360개월)", up, true);
  eq("E4 4-3 ③ r 올리면 잔액 커짐", E.balAt(B0, M, R + 0.01, G, 240) > E.balAt(B0, M, R, G, 240), true);
  eq("E4 4-3 ③ g 올리면 잔액 커짐", E.balAt(B0, M, R, G + 0.01, 240) > E.balAt(B0, M, R, G, 240), true);
}
{ // ④ t시점 인출금은 이후 잔액을 인출금 × q^(N−t)만큼만 늘린다
  const t0 = 60, W = 50000000, N = 240;
  const d = E.balAt(B0, M, R, G, N, { [t0]: W }) - E.balAt(B0, M, R, G, N);
  near("E4 4-3 ④ 인출금 효과 = 인출금 × q^(N−t)", d, W * Math.pow(q, N - t0), 1);
}
// 화면이 쓰는 초기보증료: 주택가격 × 1.0%, 주택가격에 12억 상한(원문 미확인 가정, 확정 문서 6장)
eq("E4 초기보증료 7억(천 원)", E.initFee(7, RATE.fee_init / 100, RATE.fee_init_cap_eok), 7000);
eq("E4 초기보증료 15억은 12억으로 막음(천 원)", E.initFee(15, RATE.fee_init / 100, RATE.fee_init_cap_eok), 12000);
console.log(out.join("\n")); console.log(fail ? `FAIL ${fail}` : "ALL PASS"); process.exit(fail ? 1 : 0);
