/* 주택연금 계산기 엔진 v2 (2026-12-05 확장판) — v1 + E4 대출잔액 — 화면과 테스트(test_engine.mjs)가 함께 쓴다.
 * 표: data/table_20260601.json (HF 일반주택 일람표 '26.6월, 종신·정액형, 부부 중 연소자, 천 원)
 * 칸 값은 표 그대로. 칸 사이는 직선 보간, 단 위 칸이 그 나이 천장이면 '아래 칸 + 1억당 비율'로 올리고 천장에서 멈춘다
 * (HF 예상연금조회 5건 대조 최대 오차 0.93천 원 — 20_시리즈/S4-계산기/주택연금/원문/예상연금조회_20261203/대조.md).
 * 새 숫자를 만들지 않는다: 표 밖(55세 미만·90세 초과·1억 미만)은 null.
 */
(function (root) {
  "use strict";
  // 단계 구간 평균(서울 재건축, 손익분기 계산기 14-1과 같은 값·출처): 조합설립→사업시행 3.4 · 사업시행→관리처분 2.6
  var AVG = { union: 3.4, permit: 2.6 };
  var CAP_PUBLIC = 12; // 부부 합산 공시가격 상한(억)

  function r1(x) { return Math.round(x * 10) / 10; }

  function make(table) {
    var M = table.monthly;
    function row(age) { return M[String(age)] || null; }
    function cap(age) { var g = row(age); return g ? g[11] : null; }
    // 1억당 비율: 천장에 닿지 않은 가장 큰 칸 ÷ 억(표의 천 원 미만 버림 영향이 가장 작다)
    function rate(age) {
      var g = row(age), c = cap(age);
      for (var k = 11; k >= 1; k--) if (g[k - 1] < c) return g[k - 1] / k;
      return g[0];
    }
    // 표에서 천장 금액이 처음 나오는 칸(12억 전). 없으면 null
    function capCell(age) {
      var g = row(age), c = cap(age);
      for (var k = 1; k < 12; k++) if (g[k - 1] >= c) return k;
      return null;
    }
    // 월지급금(천 원). price: 시세(억). 12억 넘으면 12억으로 계산
    function monthly(age, price) {
      var g = row(age);
      if (!g || !(price >= 1)) return null;
      var p = Math.min(price, 12), k = Math.floor(p + 1e-9);
      if (Math.abs(p - k) < 1e-9) return { v: g[k - 1], exact: true };
      var lo = g[k - 1], hi = g[k], c = cap(age);
      var v = (hi >= c && lo < c) ? Math.min(lo + rate(age) * (p - k), c) : lo + (hi - lo) * (p - k);
      return { v: v, exact: false };
    }
    return { monthly: monthly, cap: cap, capCell: capCell, rate: rate, ages: table.ages, row: row };
  }

  // 만 나이: 생년월(YYYY-MM)과 기준 연월. 생일 달이 지금 달과 같으면 지난 것으로 본다(화면에 안내)
  function ageFromYM(ym, ref) {
    var by = +ym.slice(0, 4), bm = +ym.slice(5, 7);
    return ref.y - by - (ref.m < bm ? 1 : 0);
  }
  function monthsBetween(ym, ref) { return (ref.y * 12 + ref.m) - (+ym.slice(0, 4) * 12 + +ym.slice(5, 7)); }
  function addMonths(ref, n) { var t = ref.y * 12 + (ref.m - 1) + Math.round(n); return { y: Math.floor(t / 12), m: t % 12 + 1 }; }

  // D3 ① 관리처분인가까지 평균 남은 기간(년). stage: "pre"|"union"|"permit"|"mgmt"
  function toMgmt(stage, passedYM, ref) {
    if (stage === "pre") return { kind: "noavg" };
    if (stage === "mgmt") return { kind: "passed" };
    if (!/^\d{4}-\d{2}$/.test(passedYM || "")) return { kind: "needdate" };
    var mo = monthsBetween(passedYM, ref);
    if (mo < 0) return { kind: "future" };
    var e = mo / 12, cur = r1(AVG[stage] - e), late = e > AVG[stage];
    if (cur < 0.5) cur = 0.5;
    var T = stage === "union" ? r1(cur + AVG.permit) : cur;
    return { kind: "ok", years: T, elapsedMonths: mo, cur: cur, late: late, stage: stage };
  }

  // D3 ② 공시가격(억)이 12억을 넘는 데 걸리는 해(가정 상승률 r, 0.03 = 3%)
  function toCap(pub, r) {
    if (!(pub > 0)) return { kind: "none" };
    if (pub > CAP_PUBLIC) return { kind: "over" };
    if (!(r > 0)) return { kind: "never" };
    return { kind: "ok", years: r1(Math.log(CAP_PUBLIC / pub) / Math.log(1 + r)) };
  }

  // D1 판정. in: {ageYoung, ageOld, pubMode:'le'|'gt'|'unk'|'num', pub, otherHouse, rebuild, stage, live:'y'|'ex'|'n'}
  function judge(i) {
    var bad = [], cond = [], ok = [];
    var oldest = Math.max(i.ageYoung == null ? -1 : i.ageYoung, i.ageOld == null ? -1 : i.ageOld);
    if (oldest < 0) cond.push("나이를 넣어 주세요");
    else if (oldest < 55) bad.push("부부 중 만 55세 이상인 사람이 없음");
    else ok.push("나이: 부부 중 1명 만 55세 이상");
    var over = i.pubMode === "gt" || (i.pubMode === "num" && i.pub > CAP_PUBLIC);
    if (over && i.otherHouse) cond.push("부부 합산 공시가격 12억 원 초과 — 다주택이면 3년 안에 처분해 12억 원 이하가 되는 조건으로 가능");
    else if (over) bad.push("부부 합산 공시가격 12억 원 초과");
    else if (i.pubMode === "unk") cond.push("부부 합산 공시가격 12억 원 이하인지 확인 필요(부동산 공시가격 알리미)");
    else ok.push("공시가격: 부부 합산 12억 원 이하" + (i.otherHouse ? "(다른 집 포함 합산)" : ""));
    if (i.live === "y") ok.push("실거주: 그 집에 살고 있음");
    else if (i.live === "ex") cond.push("실거주 예외(질병 치료·자녀 봉양·노인주거복지시설 입주 등) — 2026년 6월 1일 이후 신규 신청부터");
    else bad.push("그 집에 살고 있지 않음(예외 사유 없음)");
    if (i.rebuild) {
      if (i.stage === "mgmt") bad.push("관리처분계획인가 이후 단계 — 신규 가입 불가");
      else if (!i.stage) cond.push("재건축 단계를 골라 주세요(관리처분계획인가 전까지만 가입 가능)");
      else ok.push("재건축 단계: 관리처분인가 전 — 가능(마감선 아래 확인)");
    }
    var level = bad.length ? "어려움" : cond.length ? "조건부" : "가능";
    return { level: level, bad: bad, cond: cond, ok: ok };
  }

  /* ── E4 대출잔액 — 확정 식 (01_운영/결정/2026-12-05_주택연금_E4산식_확정.md 1장) ─────────────
   *   잔액(t+1) = (잔액(t) + 월지급금(t) + 개별인출금(t)) x (1 + g/12) x (1 + r/12)
   *   잔액(0)   = 주택가격 x 초기보증료율(1.0%)
   *   r = 연 대출금리(소수), g = 연보증료율(소수). '일할 계산'은 1/12로 처리한다(확정 문서 2-2).
   *   잔액(t)의 뜻: t개월이 지난 시점, (t+1)번째 지급 직전의 잔액.
   *   단위는 부르는 쪽이 정한다(원이든 천 원이든 한 단위로만 넣으면 된다).
   *   보증료를 먼저 붙이고 그 보증료에도 그 달 이자가 붙는 곱셈형이다(확정 문서 2-3).
   */
  function balStep(B, m, draw, r, g) {
    var base = B + m + (draw || 0), f = base * g / 12, i = (base + f) * r / 12;
    return { B: base + f + i, fee: f, intr: i };
  }
  // opt: {B0, monthly, r, g, months, draws} draws = {개월수: 인출금}. 돌려주는 배열은 길이 months+1(0개월 포함)
  function balRun(opt) {
    var B = opt.B0, paid = 0, intr = 0, fee = 0, d = opt.draws || {};
    var out = [{ n: 0, B: B, paid: 0, intr: 0, fee: 0, draw: 0 }], drawn = 0;
    for (var t = 0; t < opt.months; t++) {
      var w = d[t] || 0, x = balStep(B, opt.monthly, w, opt.r, opt.g);
      B = x.B; paid += opt.monthly; intr += x.intr; fee += x.fee; drawn += w;
      out.push({ n: t + 1, B: B, paid: paid, intr: intr, fee: fee, draw: drawn });
    }
    return out;
  }
  function balAt(B0, m, r, g, N, draws) { return balRun({ B0: B0, monthly: m, r: r, g: g, months: N, draws: draws })[N].B; }
  // 닫힌 식(검산용, 인출금 0일 때). q = (1+g/12)(1+r/12)
  function balClosed(B0, m, r, g, N) {
    var q = (1 + g / 12) * (1 + r / 12);
    if (q === 1) return B0 + m * N;
    return B0 * Math.pow(q, N) + m * (Math.pow(q, N + 1) - q) / (q - 1);
  }
  // 초기보증료 = 주택가격 x 초기보증료율. 주택가격에 상한이 걸리는지는 원문 미확인(확정 문서 6장)
  //   → 시제품이 쓴 min(시세, 12억)을 그대로 둔다. 12억 이하 집은 영향이 없다. 바꾸려면 PE/PX 확인 뒤.
  function initFee(priceEok, initRate, capEok) {
    var p = capEok ? Math.min(priceEok, capEok) : priceEok;
    return p * 100000 * initRate;   // 억 -> 천 원 x 보증료율
  }

  var api = { make: make, ageFromYM: ageFromYM, addMonths: addMonths, toMgmt: toMgmt, toCap: toCap, judge: judge, r1: r1, AVG: AVG,
    balStep: balStep, balRun: balRun, balAt: balAt, balClosed: balClosed, initFee: initFee, CAP_PUBLIC: CAP_PUBLIC };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.PensionEngine = api;
})(this);
