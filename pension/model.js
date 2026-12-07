/* 주택연금 계산기 확장판 — 상태 · 계산(VM) · 질문 지도 · 가정 칩 · 블로그 연결
 * 시제품 v4.2(02_공통자산/브랜드/시안/웹계산기_1204_UX/작동시제품_v3/src/core2.js)를 옮긴 것.
 * 월지급금·판정·마감선은 engine.js 그대로. E4 대출잔액도 engine.js의 확정 식을 쓴다.
 *   확정 식: 01_운영/결정/2026-12-05_주택연금_E4산식_확정.md 1장
 * 금리·보증료율·불확실성 문구는 data/rate.json 한 곳에서만 읽는다.
 */
var JX = (function () {
  "use strict";
  var E, T, MD, RATE, HF;
  var now = new Date(), REF = { y: now.getFullYear(), m: now.getMonth() + 1 };
  var EX = { young: 68, old: 73, price: 7, reb: "y", stage: "permit", passYM: "2026-07", pubMode: "num", pub: 6, other: "n", live: "y", rate: 4,
    hg: 0, ir: 4.47, hz: 90, delay: 2, quit: 10, cmp: 20 };
  var S = JSON.parse(JSON.stringify(EX));

  /* ---------- 블로그·브랜드 연결 ---------- */
  var BLOG = "https://blog.naver.com/rebuildingseoul";
  var SITE = "https://rebuildingseoul.github.io/calc/pension/";
  var POSTS = {
    p1: { t: "주택연금 ① 가입 조건·수령액 2026", u: "https://m.blog.naver.com/rebuildingseoul/224483865890", d: "공개" },
    /* ②편 자리: 공개 확인 뒤 u를 "https://m.blog.naver.com/rebuildingseoul/224507690069", d를 "공개"로 채움(1204-PX_3) */
    p2: { t: "주택연금 ② 받는 방식·주의점", u: BLOG, d: "12/8 공개 예정" },
    p3: { t: "주택연금 ③ 재건축 아파트와 주택연금", u: BLOG, d: "12/15 공개 예정" },
    s9: { t: "쇼츠 · 75세까지 기다리면 더 받을까?", u: "https://youtube.com/shorts/6YXTU51s_K0", d: "89초" }
  };
  var MASCOT = "../assets/mascot-head.png";   // 질문 페이지에서는 app.js가 JB_BASE로 다시 잡는다

  /* ---------- 질문 지도 58개 — id · 묶음 · 질문 · 우선순위 · 화면(구현된 답) · 관련 글 ---------- */
  var G = { A: "나도 들 수 있나", B: "매달 얼마 받나", C: "비용은 얼마나", D: "언제 가입하나", E: "목돈이 필요하면", F: "가입한 뒤 생활", G: "해지하면", H: "내가 떠나면(상속)", I: "다른 길과 비교", J: "절차" };
  var Q = [
    ["A1","A","몇 살부터? 부부 중 한 명만 55세면 되나","P0","elig","p1"],["A2","A","집값 기준이 시세인가 공시가격인가(12억)","P0","elig","p1"],
    ["A3","A","집이 두 채인데 되나","P0","elig","p1"],["A4","A","이사 중이라 잠깐 2주택이면?","P2",null,"p1"],
    ["A5","A","어떤 집이 되나(오피스텔·상가주택)","P2",null,"p1"],["A6","A","실거주 안 해도 되나","P0","elig","p1"],
    ["A7","A","주택담보대출이 남아 있으면?","P2",null,"p2"],["A8","A","전세·월세 준 집은?","P2","trust","p2"],
    ["A9","A","공동명의·배우자 명의면?","P2",null,"p1"],["A10","A","재건축 단지는 언제까지?","P0","dead","p3"],
    ["A11","A","우대형 대상인가","P2",null,"p2"],["A12","A","공시가격이 오르면 가입이 막히나","P0","dead","p3"],
    ["B1","B","우리 집이면 월 얼마","P0","pay","p1"],["B2","B","1억당 얼마, 비싼 집은 왜 덜 늘어나나","P0","pay","p1"],
    ["B3","B","부부 나이 차가 크면 얼마나 깎이나","P0","pay","p1"],["B4","B","배우자가 먼저 떠나면 줄어드나","P1","trust","p2"],
    ["B5","B","지급방식별로 얼마","P2",null,"p2"],["B6","B","우대형이면 얼마 더","P2",null,"p2"],
    ["B7","B","평생 다 합치면 얼마 받나","P1","keep","p1"],["B8","B","물가가 오르면 실제 가치는","P2",null,"p1"],
    ["B9","B","내년에 금액이 바뀌나","P2",null,"p1"],["B10","B","집값이 떨어지면 연금도 줄어드나","P1","heir","p1"],
    ["C1","C","가입비(초기보증료)는 얼마","P0","cost","p2"],["C2","C","매년 보증료·이자는 얼마나 쌓이나","P0","cost","p2"],
    ["C3","C","이자를 매달 내야 하나","P0","cost","p2"],["C4","C","금리가 오르면?","P1","cost","p2"],
    ["C5","C","세금 혜택(등록면허세·소득공제·재산세)","P2",null,"p2"],
    ["D1","D","1·2년 늦추면 월 얼마 더","P1","delay","s9"],["D2","D","늦춘 동안 못 받은 돈까지 따지면","P1","delay","s9"],
    ["D3","D","재건축·공시가격 마감 전에 가입해야 하나","P0","dead","p3"],["D4","D","지금 vs 2027년 조정 뒤","P2",null,"p1"],
    ["E1","E","목돈은 얼마까지 꺼낼 수 있나","P1","lump","p2"],["E2","E","꺼내면 월지급금이 얼마로 줄어드나","P1","lump","p2"],
    ["E3","E","재건축 분담금을 연금으로 낼 수 있나","P1","lump","p3"],["E4","E","주담대를 연금으로 갚고 나머지 받기","P2",null,"p2"],
    ["F1","F","계속 살아야 하나","P1","life","p2"],["F2","F","이사 가도 되나","P1","life","p2"],
    ["F3","F","집이 재건축되면 연금은?","P1","life","p3"],["F4","F","집을 팔 수 있나","P2","quit","p2"],
    ["F5","F","압류되나","P2","life","p2"],["F6","F","건보료·기초연금에 영향 있나","P2","life","p2"],["F7","F","이혼·재혼하면","P2",null,"p2"],
    ["G1","G","집값이 올랐는데 해지하면 이득인가","P1","quit","p2"],["G2","G","해지하면 얼마 갚아야 하나","P1","quit","p2"],
    ["G3","G","초기보증료 돌려받나","P1","quit","p2"],["G4","G","다시 가입할 수 있나","P1","quit","p2"],
    ["H1","H","배우자는 계속 받나","P1","trust","p2"],["H2","H","둘 다 떠나면 자녀에게 얼마 남나","P0","heir","p2"],
    ["H3","H","대출이 집값보다 커지면 자녀가 갚나","P0","heir","p2"],["H4","H","자녀가 집을 지키려면","P2",null,"p2"],
    ["H5","H","상속세는","P2",null,"p2"],["H6","H","저당권 vs 신탁, 뭘 고르나","P1","trust","p2"],
    ["I1","I","그냥 버티기 vs 가입: 10·20년 뒤","P1","keep","p3"],["I2","I","팔고 작은 집 vs 주택연금","P2",null,"p3"],
    ["I3","I","12억 넘는 집은 방법이 없나","P2",null,"p1"],["I4","I","나한테 맞나","P2",null,"p1"],
    ["J1","J","어디서·어떻게 신청, 서류","P2",null,"p1"],["J2","J","HF는 시세를 어떻게 정하나","P2",null,"p1"]
  ].map(function (a) { return { id: a[0], g: a[1], q: a[2], p: a[3], scr: a[4], post: a[5] }; });

  /* ---------- 숫자 표시 ---------- */
  function man(v) { return (Math.round(v) / 10).toFixed(1).replace(/\.0$/, ""); }          // 천원 → 만 원(소수 1)
  function eok(v) { if (Math.round(v / 10) === 0) return "0원"; var e = v / 100000; return Math.abs(e) >= 1 ? (Math.round(e * 10) / 10).toFixed(1) + "억" : Math.round(v / 10).toLocaleString("ko-KR") + "만"; } // 천원 → 억/만
  function ym(o) { return o.y + "년 " + o.m + "월"; }
  function ymDot(o) { return o.y + "." + o.m; }
  function esc(t) { return String(t).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }

  /* ---------- 최대 인출한도(E1, 표 칸 사이 직선) ---------- */
  function maxDraw(age, price) {
    var g = MD[String(age)]; if (!g || !(price >= 1)) return null;
    var p = Math.min(price, 12), k = Math.floor(p + 1e-9);
    if (Math.abs(p - k) < 1e-9) return g[k - 1];
    return g[k - 1] + (g[k] - g[k - 1]) * (p - k);
  }

  /* ---------- E4 대출잔액(확정 식) ----------
   * 잔액(t+1) = (잔액 + 월지급금 + 인출금) x (1 + g/12) x (1 + r/12), 잔액(0) = 주택가격 x 1.0%
   * 단위는 천 원(HF 표와 같음). 초기보증료의 '주택가격'에 12억 상한을 쓰는지는 원문 미확인(engine.initFee 주석).
   */
  function sim(m, P, ir, years) {
    var init = E.initFee(P, RATE.fee_init / 100, RATE.fee_init_cap_eok);
    var rows = E.balRun({ B0: init, monthly: m, r: ir / 100, g: RATE.fee_annual / 100, months: years * 12 });
    var out = [];
    for (var t = 0; t <= years * 12; t += 12) out.push(rows[t]);
    return { init: init, yrs: out };
  }
  function house(P, hg, n) { return P * 100000 * Math.pow(1 + hg / 100, n); } // 천원

  function vm() {
    var s = S, Y = s.young, O = s.old, P = s.price;
    if (!(Y > 0) || !(P > 0)) return { ready: false };
    var r = T.monthly(Y, P);
    var pm = s.pubMode === "num" ? (s.pub > 0 ? "num" : "unk") : (s.pubMode || "unk");
    var j = E.judge({ ageYoung: Y, ageOld: O > 0 ? O : null, pubMode: pm, pub: s.pub, otherHouse: s.other === "y", rebuild: s.reb === "y", stage: s.stage, live: s.live });
    var missing = [];
    if (pm === "unk") missing.push("공시가격");
    if (!(O > 0)) missing.push("나이 많은 분 나이");
    var gap = null;
    if (r && O > Y) { var o = T.monthly(O, P); if (o) gap = { age: O, o: o.v, diff: o.v - r.v }; }
    var per = null;
    if (r) { var K0 = T.capCell(Y), X = (K0 !== null && P > K0) ? K0 : Math.min(P, 12); per = { base: X, partial: X < P || P > 12, v: r.v / X }; }
    // 마감선
    var m = s.reb === "y" ? E.toMgmt(s.stage || "", s.passYM, REF) : null;
    var c = s.pubMode === "num" && s.pub > 0 ? E.toCap(s.pub, s.rate / 100) : null;
    var y1 = m && m.kind === "ok" ? m.years : null, y2 = c && c.kind === "ok" ? c.years : null;
    var real = y1 !== null && y2 !== null ? Math.min(y1, y2) : (y1 !== null ? y1 : y2);
    var closed = (m && m.kind === "passed") || (c && c.kind === "over" && s.other !== "y");
    if (closed) real = null;                                 // 이미 닫힌 경우 마감선을 진짜 마감선처럼 보이지 않게
    var which = real === null ? null : (real === y1 ? "mgmt" : "cap");
    var end = real === null ? null : E.addMonths(REF, real * 12);
    // 늦추면(D1·D2)
    var delays = [];
    if (r) for (var k = 1; k <= 3; k++) {
      var rk = T.monthly(Y + k, P); if (!rk) break;
      var okDead = real === null || k <= real + 1e-9;
      var miss = k * 12 * r.v, plus = rk.v - r.v, be = plus > 0 ? Y + k + miss / plus / 12 : null;
      delays.push({ k: k, age: Y + k, v: rk.v, plus: plus, miss: miss, be: be, ok: okDead && !closed });
    }
    // E4
    var hz = Math.max(s.hz - Y, 1), sm = r ? sim(r.v, P, s.ir, Math.max(hz, 30)) : null;
    function at(n, hg) { if (!sm) return null; var x = sm.yrs[Math.min(n, sm.yrs.length - 1)], H = house(P, hg, n); return { n: n, B: x.B, H: H, left: Math.max(0, H - x.B), over: x.B > H, paid: x.paid, intr: x.intr, fee: x.fee }; }
    var cross = null;
    if (sm) for (var n = 0; n < sm.yrs.length; n++) if (sm.yrs[n].B > house(P, s.hg, n)) { cross = { n: n, age: Y + n }; break; }
    var heir = sm ? { n: hz, age: s.hz, lo: at(hz, 0), hi: at(hz, s.hg) } : null;
    var cost = sm ? { init: sm.init, y10: at(10, s.hg) } : null;
    var quit = sm ? at(s.quit, s.hg) : null;
    var keep = sm ? { a: at(s.cmp, s.hg), hold: house(P, s.hg, s.cmp) } : null;
    var lump = r ? { max: maxDraw(Y, P) } : null;
    return { ready: true, s: s, Y: Y, P: P, r: r, j: j, missing: missing, gap: gap, per: per, m: m, c: c, real: real, which: which, end: end, closed: closed,
      delays: delays, sm: sm, at: at, cross: cross, heir: heir, cost: cost, quit: quit, keep: keep, lump: lump,
      outOfTable: !r ? (Y < 55 || Y > 90 ? "어린 쪽 " + Y + "세는 HF 표(55~90세)에 칸이 없어요." : "시세 1억 원 미만은 HF 표에 칸이 없어요.") : null };
  }

  /* ---------- 문장 ---------- */
  function deadText(v) {
    if (v.closed) return { b: "새로 가입할 수 없어요", s: v.m && v.m.kind === "passed" ? "관리처분계획인가 이후 단계예요." : "부부 합산 공시가격이 이미 12억 원을 넘었어요." };
    if (v.real === null) {
      if (v.s.reb === "y" && v.m && v.m.kind === "needdate") return { b: "단계 통과 연·월이 필요해요", s: "그래야 관리처분인가까지 남은 기간을 셀 수 있어요." };
      if (v.s.reb === "y" && v.m && v.m.kind === "noavg") return { b: "조합설립 전은 평균을 드리지 않아요", s: "단계별 편차가 너무 커요." };
      if (v.c && v.c.kind === "never") return { b: "지금 조건이면 마감선 없음", s: "공시가격 상승률 가정 0% — 오르면 생겨요." };
      if (v.s.pubMode !== "num") return { b: "공시가격 숫자를 넣으면 계산돼요", s: "12억 원을 넘는 때가 두 번째 마감선이에요." };
      return { b: "마감선 없음", s: "" };
    }
    return { b: v.end.y + "년 " + v.end.m + "월쯤", s: (v.which === "mgmt" ? "관리처분계획인가 평균 시점" : "공시가격 12억 원 도달(연 " + v.s.rate + "% 가정)") + " · 약 " + v.real + "년 남음" };
  }
  var LV = { "가능": "ok", "조건부": "cond", "어려움": "bad" };
  function judgeHTML(j) {
    return '<ul class="why">' + j.bad.map(function (t) { return '<li class="b">' + esc(t) + "</li>"; }).join("") +
      j.cond.map(function (t) { return '<li class="c">' + esc(t) + "</li>"; }).join("") +
      j.ok.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>";
  }

  /* ---------- 고정 안내 블록(질문 지도 출처 그대로) ---------- */
  var INFO = {
    trust: '<table class="tb"><tr><th></th><th>신탁방식</th><th>저당권방식</th></tr>' +
      '<tr><td>먼저 떠나면 배우자</td><td>자녀 동의 없이 그대로 이어받음</td><td>상속인 동의 + 6개월 안에 채무인수</td></tr>' +
      '<tr><td>세 놓기</td><td>보증금 있는 임대도 가능</td><td>보증금 없는 월세만</td></tr>' +
      '<tr><td>배우자 몫 금액</td><td colspan="2">어느 쪽이든 줄지 않고 100% 그대로</td></tr></table>' +
      '<p class="src">출처: 한국주택금융공사 상품 안내 · 찾기 쉬운 생활법령 ‘주택연금’</p>',
    life: '<ul class="chk"><li><b>계속 살아야 하나</b> 부부 모두 1년 이상 비우면 지급이 정지되고 갚아야 할 수 있어요. 질병 치료·자녀 봉양 등 예외가 있어요.</li>' +
      '<li><b>이사</b> 담보주택을 바꿔 계속 받을 수 있어요. 비용이 들 수 있어요.</li>' +
      '<li><b>재건축되면</b> 이주비대출을 못 받을 수 있어요. 새 아파트로 옮겨 계속 받아요.</li>' +
      '<li><b>압류</b> 지킴이통장으로 받으면 월 250만 원까지 압류되지 않아요.</li>' +
      '<li><b>건보료</b> 연금은 소득으로 잡히지 않아요. 지역가입자라면 집에 붙는 보험료는 그대로예요.</li></ul>' +
      '<p class="src">출처: 찾기 쉬운 생활법령 ‘주택연금’ · 한국주택금융공사 ‘대상주택의 재개발/재건축’</p>'
  };
  var FINE = "HF 월지급금 표(2026.6.1)로 계산한 참고용 추정이에요. 확정 금액은 HF 상담으로 정해지고, 가입을 권하는 계산기가 아니에요. 대출잔액·자녀 몫·비용은 가정 금리로 계산한 추정이에요. 입력한 값은 이 화면 밖으로 나가지 않아요.";

  /* ---------- 금리 글귀 채우기 · 불확실성 문구(E4 확정 문서 5장 — 그대로) ----------
     금리 숫자·기준월은 data/rate.json 한 곳에만 있다. COFIX 새 공시(다음 2026-12-15)마다 그 파일만 고친다. */
  function fill(t) { return String(t).replace(/\{(\w+)\}/g, function (_, k) { return RATE[k] === undefined ? "{" + k + "}" : RATE[k]; }); }
  function uncertainty() {
    return '<div class="unc">' + RATE.uncertainty.map(function (t) { return "<p>" + fill(t) + "</p>"; }).join("") + "</div>";
  }

  /* ---------- 입력 ---------- */
  var listeners = [];
  function onChange(fn) { listeners.push(fn); }
  function set(k, v) { S[k] = ["rate", "hg", "ir", "hz", "delay", "quit", "cmp"].indexOf(k) >= 0 ? Number(v) : v; fire(); }
  function fire() { sync(document); listeners.forEach(function (f) { f(); }); }
  function parse(k, v) { v = String(v).replace(/[,\s]/g, ""); if (k === "passYM") return v; if (v === "") return null; return /^\d+(\.\d{1,2})?$/.test(v) ? Number(v) : NaN; }
  function sync(root) {
    Array.prototype.forEach.call(root.querySelectorAll("input[data-k]"), function (el) {
      if (document.activeElement === el) return; var v = S[el.dataset.k];
      el.value = v === null || v === undefined || (typeof v === "number" && isNaN(v)) ? "" : v;
    });
    Array.prototype.forEach.call(root.querySelectorAll(".chp[data-k]"), function (b) { b.setAttribute("aria-pressed", String(S[b.dataset.k]) === b.dataset.v ? "true" : "false"); });
    Array.prototype.forEach.call(root.querySelectorAll("[data-show]"), function (el) {
      var p = el.dataset.show.split(":"), ok = p[1].split(",").indexOf(String(S[p[0]])) >= 0;
      if (p[0] === "stage" && S.reb !== "y") ok = false; el.hidden = !ok;
    });
  }
  function bind(root) {
    root.addEventListener("input", function (e) { var k = e.target.dataset && e.target.dataset.k; if (!k || !e.target.matches("input") || e.target.type === "month") return; S[k] = parse(k, e.target.value); listeners.forEach(function (f) { f(); }); sync(document); });
    root.addEventListener("change", function (e) { var k = e.target.dataset && e.target.dataset.k; if (k && e.target.type === "month") { S[k] = e.target.value; fire(); } });
    root.addEventListener("click", function (e) { var b = e.target.closest && e.target.closest(".chp[data-k]"); if (b) set(b.dataset.k, b.dataset.v); });
  }
  function reset(ex) { var src = ex ? EX : { young: null, old: null, price: null, reb: "n", stage: null, passYM: "", pubMode: "unk", pub: null, other: "n", live: "y", rate: 0, hg: 0, ir: RATE.rate, hz: 90, delay: 2, quit: 10, cmp: 20 }; Object.keys(src).forEach(function (k) { S[k] = src[k]; }); fire(); }

  function chips(k, opts, cls) { return '<div class="chips ' + (cls || "") + '" role="group">' + opts.map(function (o) { return '<button type="button" class="chp" data-k="' + k + '" data-v="' + o[0] + '" aria-pressed="false">' + o[1] + "</button>"; }).join("") + "</div>"; }
  function numIn(k, unit, label, ph) { return '<label class="fl"><span class="fk">' + label + '</span><span class="fi"><input data-k="' + k + '" inputmode="decimal" autocomplete="off" placeholder="' + (ph || "") + '"><em>' + unit + "</em></span></label>"; }
  var FIELDS = {
    young: function () { return numIn("young", "세", "부부 중 나이가 적은 분 (만 나이)", "예: 68"); },
    old: function () { return numIn("old", "세", "나이가 많은 분 (모르면 비워 두기)", "예: 73"); },
    price: function () { return numIn("price", "억 원", "집 시세", "예: 7"); },
    pub: function () { return '<div class="fl"><span class="fk">부부 합산 공시가격 <small>가입 기준은 시세가 아니라 이것</small></span>' + chips("pubMode", [["le", "12억 이하"], ["gt", "12억 초과"], ["unk", "모름"], ["num", "숫자로"]]) +
      '<span class="fi" data-show="pubMode:num" style="margin-top:10px"><input data-k="pub" inputmode="decimal" autocomplete="off" placeholder="예: 6"><em>억 원</em></span></div>'; },
    other: function () { return '<div class="fl"><span class="fk">다른 집</span>' + chips("other", [["n", "없음"], ["y", "있음"]]) + "</div>"; },
    live: function () { return '<div class="fl"><span class="fk">그 집에 살고 있나요</span>' + chips("live", [["y", "네"], ["ex", "아니요(예외 사유)"], ["n", "아니요"]]) + "</div>"; },
    reb: function () { return '<div class="fl"><span class="fk">재건축·재개발 단지</span>' + chips("reb", [["n", "아니요"], ["y", "네"]]) +
      '<div data-show="reb:y" style="margin-top:12px">' + chips("stage", [["pre", "조합설립 전"], ["union", "조합설립인가"], ["permit", "사업시행인가"], ["mgmt", "관리처분인가 이후"]]) +
      '<span class="fk" style="margin-top:12px" data-show="stage:union,permit">그 단계를 통과한 연·월</span><span class="fi" data-show="stage:union,permit"><input data-k="passYM" type="month"></span></div></div>'; }
  };
  function form(keys) { return keys.map(function (k) { return FIELDS[k](); }).join(""); }

  /* ---------- 가정 상자 — 항목마다 이름·뜻·칩(값 + 근거 한마디) ----------
     근거: 01_운영/결정/2026-12-05_주택연금_가정칩_기준_메모문구.md 3장. 금리 칩 3개는 data/rate.json에서 읽는다. */
  var ASM;
  function buildASM() {
    ASM = [
      ["hg", "집값 상승률", "해마다 집값이 이만큼 오른다고 보고 계산해요. 0%는 물가를 빼면 실제 가치가 줄어드는 가장 보수적인 가정이에요.",
        [["0", "0%", "안 오름"], ["2", "2%", "물가만큼"], ["4", "4%", "전국 과거 평균"], ["6", "6%", "서울 과거 평균"]]],
      ["ir", "대출 금리", "주택연금 대출에 붙는 이자율이에요. 6개월마다 바뀌어요.",
        RATE.chips.map(function (c) { return [String(c.v), c.v + "%", c.label]; })],
      ["rate", "공시가격 상승률", "공시가격 = 정부가 해마다 정하는 세금 기준 가격(보통 시세의 70% 안팎). 부부 합산 12억 원을 넘으면 새로 가입할 수 없어서, 가입 마감 계산에만 써요.",
        [["0", "0%", "안 오름"], ["4", "4%", "전국 과거 평균"], ["9", "9%", "2026년 전국"], ["19", "19%", "2026년 서울"]]]
    ];
  }
  function assume() {
    return '<div class="asm2"><div class="ah"><b>계산에 넣은 가정</b><span>예측이 아니에요. 바꿔 보면 결과가 바로 바뀌어요.</span></div>' +
      ASM.map(function (r) {
        return '<div class="ar"><div class="an"><b>' + r[1] + '</b><span>' + r[2] + '</span>' +
          (r[0] === "rate" ? '<em data-show="pubMode:le,gt,unk">공시가격을 숫자로 넣어야 마감 계산에 반영돼요.</em>' : '') + '</div>' +
          '<div class="ac" style="grid-template-columns:repeat(' + r[3].length + ',minmax(0,1fr))">' +
          r[3].map(function (o) { return '<button type="button" class="chp" data-k="' + r[0] + '" data-v="' + o[0] + '" aria-pressed="false"><b>' + o[1] + '</b><small>' + o[2] + '</small></button>'; }).join('') + '</div></div>';
      }).join('') + '<p class="as">' + fill(RATE.basis) + '</p>' + uncertainty() + '</div>';
  }
  // 작은 가정 줄: 이름 + 값 칩만, 선택한 칩의 기준은 한 줄 요약으로. 자세한 뜻·근거는 '기준 보기'(assume()).
  var SHORT = { hg: "집값 상승률", ir: "대출 금리", rate: "공시가격 상승률" };
  function assumeMini() {
    var sel = ASM.map(function (r) { var o = r[3].filter(function (x) { return String(S[r[0]]) === x[0]; })[0]; return ({ hg: "집값", ir: "금리", rate: "공시가격" })[r[0]] + " " + (o ? o[1] + "(" + o[2] + ")" : S[r[0]] + "%"); });
    return '<div class="asm3"><div class="h3"><b>계산에 넣은 가정</b><span>예측 아님</span><button type="button" data-asmh>기준 보기</button></div>' +
      ASM.map(function (r) {
        return '<div class="r3' + (r[0] === "rate" && S.pubMode !== "num" ? " off" : "") + '"><span>' + SHORT[r[0]] + '</span><div class="c3">' +
          r[3].map(function (o) { return '<button type="button" class="chp" data-k="' + r[0] + '" data-v="' + o[0] + '" aria-pressed="false">' + o[1] + '</button>'; }).join('') + '</div></div>';
      }).join('') + '<p class="s3">' + sel.join(' · ') + (S.pubMode !== "num" ? ' · 공시가격은 숫자로 넣어야 마감에 반영' : '') + '</p></div>';
  }
  function postLink(key, label) { var p = POSTS[key]; return '<a class="post" href="' + p.u + '" target="_blank" rel="noopener"><i></i><span><small>' + (label || "전반장 브리핑에서 자세히") + "</small>" + esc(p.t) + "</span><em>" + p.d + "</em></a>"; }
  function brandFoot() {
    return '<div class="bfoot"><img class="mas" alt="전반장" src="' + MASCOT + '"><div><b>전반장 브리핑</b><span>송파 재건축·재개발 · 주택연금 계산식 공개</span></div>' +
      '<a class="nb" href="' + BLOG + '" target="_blank" rel="noopener">블로그 새 글 받기</a></div>';
  }

  function init(table, rate, base) {
    E = window.PensionEngine; HF = table; RATE = rate;
    T = E.make(table); MD = table.max_draw;
    if (base) MASCOT = base + "assets/mascot-head.png";
    S.ir = EX.ir = RATE.rate;
    buildASM();
  }

  return { init: init, S: S, EX: EX, vm: vm, man: man, eok: eok, ym: ym, ymDot: ymDot, esc: esc, deadText: deadText, judgeHTML: judgeHTML, LV: LV, INFO: INFO, FINE: FINE,
    Q: Q, G: G, POSTS: POSTS, BLOG: BLOG, SITE: SITE, uncertainty: uncertainty, fill: fill,
    form: form, assume: assume, assumeMini: assumeMini, chips: chips, postLink: postLink, brandFoot: brandFoot, bind: bind, sync: sync, onChange: onChange, set: set, fire: fire, reset: reset, REF: REF,
    get T() { return T; }, get RATE() { return RATE; }, get MASCOT() { return MASCOT; } };
})();
