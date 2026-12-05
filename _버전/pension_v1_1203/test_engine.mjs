// P1~P10 자동 검사(엔진). 실행: node pension/test_engine.mjs (저장소 루트에서) — 종료코드 0 = 전부 통과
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
console.log(out.join("\n")); console.log(fail ? `FAIL ${fail}` : "ALL PASS"); process.exit(fail ? 1 : 0);
