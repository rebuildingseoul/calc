/* 주택연금 계산기 확장판 — 한 화면(판정 띠·카드 6장·앞으로 N년·가정·더 궁금한 것·전체 질문)과 답 창.
 * 시제품 v4.2(작동시제품_v3/src/p5.html + p3.html의 scen·simAt·chart)를 옮긴 것.
 * 시제품과 달라진 곳(구현 지시서 4·8장):
 *   - 질문 주소가 해시(#q-h2)가 아니라 실제 경로(/calc/pension/q/h2/)다. 옛 해시로 들어오면 경로로 옮긴다.
 *   - 노랑 시험 띠·T1~T4 시험 기록기(localStorage)는 전부 뺐다.
 *   - 마스코트·글꼴은 저장소 assets 파일을 쓴다(base64 내장 없음).
 *   - 답 창 스크롤 잠금을 position:fixed 방식으로 바꿨다(iOS 사파리에서 뒤 화면이 움직이지 않게).
 *   - 카톡으로 보낼 한 장에 PNG 저장·공유 버튼을 실제로 붙였다(Web Share API 우선, 안 되면 저장).
 */
(function () {
  "use strict";
  var J = JX, K = JB2, $ = function (id) { return document.getElementById(id); };

  /* ---------- 주소 ---------- */
  // /calc/pension/ 또는 /calc/pension/q/<id>/ 둘 다에서 돌아간다. ROOT = 계산기 폴더 주소.
  var PATH = location.pathname.replace(/index\.html$/, "");
  var mRoot = PATH.match(/^(.*\/)q\/[a-j]\d+\/$/i);
  var ROOT = mRoot ? mRoot[1] : PATH.replace(/[^/]*$/, "");
  var qPath = function (id) { return ROOT + "q/" + id.toLowerCase() + "/"; };
  var qIdOf = function (p) { var m = String(p).match(/\/q\/([a-j]\d+)\/$/i); return m ? m[1].toUpperCase() : null; };

  /* ---------- 기동: 표·금리 파일을 읽고 시작 ---------- */
  Promise.all([
    fetch(ROOT + "data/table_20260601.json").then(function (x) { return x.json(); }),
    fetch(ROOT + "data/rate.json").then(function (x) { return x.json(); })
  ]).then(function (a) {
    J.init(a[0], a[1], ROOT + "../");
    $("mas").src = J.MASCOT;
    start();
  }).catch(function () {
    $("frm").innerHTML = '<p class="fine">HF 표를 불러오지 못했어요. 새로고침해 주세요.</p>';
  });

  function start() {
  var FORM = J.form(["young", "price"]) + '<p class="opt">아래는 몰라도 돼요 — 기본값으로 계산해요</p>' + J.form(["old", "pub", "other", "live", "reb"]);
  $("frm").innerHTML = FORM;
  J.bind($("app"));
  var ASMX = false, OPENER = null, QOPEN = false, MT = "bal", VIEW = "home", ANS = null, TARGET = null, LAST = null, PUSHED = false;
  J.S._cmp = "2";
  var cmpN = function () { return +J.S._cmp; };
  var REP = { elig: "A1", pay: "B1", dead: "A10", heir: "H2", cost: "C1", delay: "D1", quit: "G2", lump: "E1", keep: "I1", trust: "H6", life: "F1" };
  var TABS = [
    ["delay", "늦추면", function (v) { return v.delays[0] && v.delays[0].ok ? "+" + J.man(v.delays[0].plus) + "만" : "—"; },
      function (v) { var d = v.delays[0]; return d && d.ok ? "1년 늦게 들면 매달 더 받아요" + (d.be ? ". 못 받은 돈은 " + Math.floor(d.be) + "세쯤 따라잡아요" : "") : "마감이 가까워 늦추기 어려워요"; }],
    ["quit", "해지하면", function (v) { return v.quit ? J.eok(v.quit.B) + " 상환" : "—"; },
      function (v) { return v.s.quit + "년 뒤 그만두면 갚을 돈. 같은 집은 3년간 재가입 불가"; }],
    ["lump", "목돈", function (v) { return v.lump && v.lump.max ? J.eok(v.lump.max) + "까지" : "—"; },
      function () { return "한 번에 꺼낼 수 있는 최대 금액. 꺼내면 월액이 줄어요"; }],
    ["keep", "버티기 vs 가입", function (v) { return v.keep ? J.eok(v.keep.a.paid) + " 받음" : "—"; },
      function (v) { return v.keep ? v.s.cmp + "년 가입하면 받는 돈. 대신 집에 대출 " + J.eok(v.keep.a.B) + "이 붙어요" : ""; }],
    ["trust", "신탁 vs 저당권", function () { return "배우자 승계"; },
      function () { return "배우자가 이어받으면 금액은 그대로예요. 신탁방식은 자녀 동의가 필요 없고, 저당권방식은 필요해요"; }],
    ["life", "가입 뒤 생활", function () { return "거주·이사"; },
      function () { return "부부 모두 1년 넘게 비우면 지급 정지. 이사는 집을 바꿔 계속 받아요"; }]];
  var ready = function () { return J.S.young > 0 && J.S.price > 0; };

  /* ---------- 판정 띠 ---------- */
  function band(v) {
    var d = J.deadText(v);
    return '<div class="band"><span class="lv ' + J.LV[v.j.level] + '"><i></i>' + v.j.level + '</span><span class="t">' + v.Y + "세" + (v.s.old ? "·" + v.s.old + "세" : "") + " · " + v.P + "억" + (v.s.reb === "y" ? " · 재건축" : "") + '<small>마감 ' + J.esc(d.b) + (v.missing.length ? " · 보류: " + v.missing.join("·") : "") + '</small></span><button type="button" class="g" data-card="우리 집 주택연금 한 장">한 장</button><button type="button" data-edit>수정</button></div>';
  }
  /* ---------- 카드 6장 ---------- */
  function cards(v) {
    var d = J.deadText(v);
    var cx = v.cross && v.cross.age <= v.s.hz ? v.cross : null;
    var deadLine = function (v, d) {
      if (v.real !== null) { var mo = Math.round(v.real * 12), y = Math.floor(mo / 12), m = mo % 12; return '<div class="s dl">마감까지 약 <b>' + (y ? y + "년" : "") + (y && m ? " " : "") + (m ? m + "개월" : "") + "</b> 남았어요</div>"; }
      return d.s ? '<div class="s dl">' + J.esc(d.s) + "</div>" : "";
    };
    var eokMan = function (t) { var e = Math.floor(t / 100000), m = Math.round((t - e * 100000) / 10); if (m >= 10000) { e++; m -= 10000; } return (e ? e + "억" + (m ? " " : "") : "") + (m || !e ? m.toLocaleString("ko-KR") + "만" : ""); };
    var left = v.real !== null ? Math.max(4, Math.min(100, v.real / 6 * 100)) : (v.closed ? 0 : 100);
    var gx = { "어려움": 16, "조건부": 50, "가능": 84 }[v.j.level];
    var C = [
      ["elig", "우리 집도 들 수 있나요", '<span class="lv ' + J.LV[v.j.level] + '"><i></i>' + v.j.level + "</span>", '<div class="gg"><i style="left:' + gx + '%"></i></div><div class="gl"><span>어려움</span><span>조건부</span><span>가능</span></div>' + (v.missing.length ? '<div class="s">보류: ' + v.missing.join("·") + "</div>" : "")],
      ["pay", "매달 얼마 받나요", '<span class="hl">' + J.man(v.r.v) + "</span><u>만 원</u>", '<div class="s">' + (v.gap ? "많은 쪽 나이 기준이면 +" + J.man(v.gap.diff) + "만" : "평생 · 정액형") + "</div>"],
      ["heir", "자녀에게 얼마 남나요", J.eok(v.heir.hi.left), '<div class="s hbase"><span>기준: ' + v.s.hz + "세 ·</span> <span>집값상승률 연 " + v.s.hg + "%</span></div>" +
        (cx ? '<div class="s xs"><b>' + cx.age + "세</b>부터 대출이 집값을 넘어요. 넘은 빚은 자녀가 갚지 않아요.</div>"
            : '<dl class="hv"><dt>집값</dt><dd>' + eokMan(v.heir.hi.H) + "</dd><dt>대출</dt><dd>" + eokMan(v.heir.hi.B) + "</dd></dl>")],
      ["dead", "언제까지 가입해야 하나요", J.esc(d.b.replace("쯤", "")), '<div class="bar"><i style="width:' + left + '%"></i></div><div class="gl"><span>지금</span><span>' + (v.closed ? "마감 지남" : v.which === "cap" ? "공시 12억" : v.which === "mgmt" ? "관리처분 평균" : "6년+") + "</span></div>" + deadLine(v, d)],
      ["cost", "비용이 얼마나 드나요", J.eok(v.cost.init) + "<u> 가입비</u>", '<div class="s">10년 뒤 이자·보증료 ' + J.eok(v.cost.y10.intr + v.cost.y10.fee) + " · 추정</div>"],
      ["quit", "중간에 그만두면요", J.eok(v.quit.B) + "<u> 상환</u>", '<div class="s">' + v.s.quit + "년 뒤 갚을 돈 · 추정</div>"]
    ];
    return '<div class="cards">' + C.map(function (c) { return '<button type="button" class="card" data-ans="' + c[0] + '"><span class="q">' + c[1] + '</span><span><span class="v">' + c[2] + "</span>" + c[3] + "</span></button>"; }).join("") + "</div>";
  }
  /* ---------- 앞으로 N년 ---------- */
  function ahead(v) {
    return '<div class="sec">앞으로 ' + (v.s.hz - v.Y) + '년<span>지금 가입 vs 늦게 가입</span></div><div class="box"><div class="scn">지금 가입 vs ' + J.chips("_cmp", [["1", "1년 뒤"], ["2", "2년 뒤"], ["3", "3년 뒤"]], "mini") + '</div><div class="vs" id="vs"></div>' +
      '<div class="mt">' + [["bal", "대출잔액"], ["paid", "받은 돈"], ["left", "자녀 몫"]].map(function (m) { return '<button type="button" data-mt="' + m[0] + '" aria-pressed="' + (MT === m[0]) + '">' + m[1] + "</button>"; }).join("") + "</div>" +
      '<div class="fig"><svg id="ch" role="img" aria-label="나이별 대출잔액과 집값"></svg></div><div class="lgd" id="lgd"></div><div class="sum" id="sum"></div></div>';
  }
  function vsFill(v) {
    var CMP = cmpN(), a = scen(v, 0), b = scen(v, CMP);
    $("vs").innerHTML = '<div class="h"></div><div class="h n">지금 가입</div><div class="h n">' + CMP + '년 뒤 가입</div>' +
      '<div>월액</div><div class="n">' + J.man(a.r) + '만</div><div class="n">' + (b && b.ok ? J.man(b.r) + "만" : '<span class="dim">마감 뒤</span>') + "</div>" +
      "<div>" + v.s.hz + '세까지 받는 돈</div><div class="n">' + J.eok(a.paid) + '</div><div class="n">' + (b && b.ok ? J.eok(b.paid) : "—") + "</div>" +
      "<div>" + v.s.hz + '세 남는 몫<small>' + (v.s.hg ? "집값 해마다 " + v.s.hg + "%" : "집값 안 오르면") + '</small></div><div class="n">' + J.eok(a.left) + '</div><div class="n">' + (b && b.ok ? J.eok(b.left) : "—") + "</div>";
  }
  /* ---------- 시나리오·그래프(시제품 p3.html) ---------- */
  function scen(v, k, hg) {
    if (hg == null) hg = v.s.hg;                        // k년 뒤 가입 → 어린 쪽 hz세 시점
    var r = k ? J.T.monthly(v.Y + k, v.P) : v.r; if (!r) return null;
    var ok = k === 0 || (!v.closed && (v.real === null || k <= v.real + 1e-9));
    var n = Math.max(v.s.hz - v.Y - k, 0), a = v.sm ? simAt(r.v, v.P, v.s.ir, n) : null;
    if (!a) return null;
    var H = v.P * 100000 * Math.pow(1 + hg / 100, n + k);
    return { r: r.v, ok: ok, paid: a.paid, B: a.B, left: Math.max(0, H - a.B) };
  }
  function simAt(m, P, ir, n) {
    var R = J.RATE, B0 = window.PensionEngine.initFee(P, R.fee_init / 100, R.fee_init_cap_eok);
    var x = window.PensionEngine.balRun({ B0: B0, monthly: m, r: ir / 100, g: R.fee_annual / 100, months: n * 12 })[n * 12];
    return { B: x.B, paid: x.paid };
  }
  function chart(v) {
    var N = Math.max(v.s.hz - v.Y, 5), W = 320, Hh = 190, L = 34, R = 8, T0 = 10, Bt = 22;
    var yrs = v.sm.yrs.slice(0, N + 1);
    var Hs = function (n) { return v.P * 100000 * Math.pow(1 + v.s.hg / 100, n); }, H0 = function () { return v.P * 100000; };
    var ser = MT === "bal" ? [{ v: yrs.map(function (y) { return H0(y.n); }), c: "c-h0", n: "집값(0%)", d: "" },
        v.s.hg ? { v: yrs.map(function (y) { return Hs(y.n); }), c: "c-hs", n: "집값(" + v.s.hg + "%)", d: "5 4" } : null,
        { v: yrs.map(function (y) { return y.B; }), c: "c-bal", n: "대출잔액", d: "", w: 3 }].filter(Boolean)
      : MT === "paid" ? [{ v: yrs.map(function (y) { return y.paid; }), c: "c-bal", n: "받은 연금 누계", d: "", w: 3 }]
      : [{ v: yrs.map(function (y) { return Math.max(0, H0(y.n) - y.B); }), c: "c-h0", n: "남는 몫(집값 0%)", d: "" },
        v.s.hg ? { v: yrs.map(function (y) { return Math.max(0, Hs(y.n) - y.B); }), c: "c-bal", n: "남는 몫(집값 " + v.s.hg + "%)", d: "", w: 3 } : null].filter(Boolean);
    var all = []; ser.forEach(function (s) { all = all.concat(s.v); });
    var mx = Math.max.apply(null, all) * 1.08 || 1;
    var X = function (n) { return L + (W - L - R) * n / N; }, Y;
    var g = "";
    var st = [0.5, 1, 2, 2.5, 5, 10, 20].map(function (x) { return x * 100000; }).find(function (x) { return x * 4 >= mx; }) || mx / 4;
    var top = st * Math.ceil(mx / st);
    Y = function (val) { return T0 + (Hh - T0 - Bt) * (1 - val / top); };
    for (var i = 0; i <= top / st; i++) {
      var val = st * i;
      g += '<line class="c-grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(val) + '" y2="' + Y(val) + '"/><text class="c-ax" x="' + (L - 4) + '" y="' + (Y(val) + 4) + '" text-anchor="end">' + (Math.round(val / 10000) / 10) + "억</text>";
    }
    for (var n = 0; n <= N; n += 5) g += '<text class="c-ax" x="' + X(n) + '" y="' + (Hh - 6) + '" text-anchor="middle">' + (v.Y + n) + "세</text>";
    if (v.real !== null && v.real < N) g += '<line class="c-dead" x1="' + X(v.real) + '" x2="' + X(v.real) + '" y1="' + T0 + '" y2="' + (Hh - Bt) + '" stroke-width="2" stroke-dasharray="3 3"/><text class="c-deadt" x="' + (X(v.real) + 4) + '" y="' + (T0 + 10) + '">가입 마감</text>';
    ser.forEach(function (s) { g += '<polyline class="' + s.c + '" fill="none" stroke-width="' + (s.w || 2) + '" stroke-dasharray="' + s.d + '" points="' + s.v.map(function (val, n) { return X(n) + "," + Y(val); }).join(" ") + '"/>'; });
    if (MT === "bal" && v.cross && v.cross.n <= N) g += '<circle class="c-cross" cx="' + X(v.cross.n) + '" cy="' + Y(yrs[v.cross.n].B) + '" r="5"/><text class="c-crosst" x="' + (X(v.cross.n) - 6) + '" y="' + (Y(yrs[v.cross.n].B) - 9) + '" text-anchor="end">' + v.cross.age + "세 잔액>집값</text>";
    $("ch").setAttribute("viewBox", "0 0 " + W + " " + Hh); $("ch").innerHTML = g;
    $("lgd").innerHTML = ser.map(function (s) { return '<span><i class="' + s.c + '"></i>' + s.n + "</span>"; }).join("") + '<span class="tag tmp">추정 · 금리 ' + v.s.ir + "%</span>";
    var last = yrs[N];
    $("sum").innerHTML = MT === "bal" ? (v.cross && v.cross.age <= v.s.hz ? (v.s.hg ? "집값이 해마다 " + v.s.hg + "% 오르면 <b>" : "집값이 안 오르면 <b>") + v.cross.age + "세쯤</b> 대출잔액이 집값을 넘어요. 넘은 부분은 자녀가 갚지 않아요(비소구)." : v.s.hz + "세까지 대출잔액이 집값을 넘지 않아요.")
      : MT === "paid" ? v.s.hz + "세까지 받는 연금 합계 <b>" + J.eok(last.paid) + "</b>(물가 빼고 단순 합)." : v.s.hz + "세 시점 남는 몫 <b>" + K.B.heir(v).big + "</b>.";
  }
  /* ---------- 더 궁금한 것 ---------- */
  function more(v) {
    return '<div class="sec">더 궁금한 것<span>누르면 자세히 떠요</span></div><div class="tabs">' + TABS.map(function (t) { return '<button type="button" data-tab="' + t[0] + '"><span class="tn">' + t[1] + "</span><b>" + t[2](v) + '</b><span class="td">' + J.esc(t[3](v)) + '</span><i class="ta">자세히 ›</i></button>'; }).join("") + "</div>";
  }
  /* ---------- 전체 질문 ---------- */
  function qlist(f) {
    if (!QOPEN && !f) { $("ql").innerHTML = '<p class="qhint">' + Object.keys(J.G).map(function (g) { return J.G[g]; }).join(" · ") + "</p>"; return; }
    var by = {};
    J.Q.filter(function (q) { return !f || q.q.indexOf(f) >= 0; }).forEach(function (q) { (by[q.g] = by[q.g] || []).push(q); });
    $("ql").innerHTML = Object.keys(by).map(function (g) {
      return '<div class="grp"><h3>' + g + ". " + J.G[g] + "</h3>" + by[g].map(function (q) {
        return q.scr ? '<button type="button" class="qi" data-q="' + q.id + '"><span>' + J.esc(q.q) + '</span><i class="p0">● 계산</i></button>'
                     : '<a class="qi" href="' + J.POSTS[q.post].u + '" target="_blank" rel="noopener"><span>' + J.esc(q.q) + "</span><i>글로</i></a>";
      }).join("") + "</div>";
    }).join("") || '<p class="lead" style="margin-top:12px">맞는 질문이 없어요.</p>';
  }
  /* ---------- 한 화면 ---------- */
  function home(v) {
    var x = band(v) + '<h1>우리 집 주택연금</h1><p class="lead">카드를 누르면 자세한 답이 위에 떠요. 숫자는 위 조건 기준이에요.</p>' + cards(v);
    x += ahead(v) + '<div style="margin-top:8px">' + J.assumeMini() + "</div>" + more(v);
    x += '<div class="sec">전체 질문 ' + J.Q.length + '개<span>● = 바로 계산 · 나머지 = 글</span></div><input class="srch" id="srch" placeholder="질문 찾기 — 예: 상속, 이사, 해지" autocomplete="off" aria-label="질문 찾기"><div id="ql"></div><button type="button" class="qtog" data-qtog>' + (QOPEN ? "전체 질문 접기 ▲" : "전체 질문 " + J.Q.length + "개 펼치기 ▼") + "</button>";
    x += '<div class="sec">근거 글</div>' + J.postLink("p1", "주택연금 시리즈 1편") + J.postLink("p2", "주택연금 시리즈 2편") + J.postLink("p3", "주택연금 시리즈 3편");
    x += '<div class="share"><button type="button" class="btn" data-card="우리 집 주택연금 한 장">카톡으로 보낼 한 장</button></div><p class="fine">' + J.FINE + "</p>" + J.brandFoot();
    return x;
  }
  function related(v, cur) {
    var pri = [];
    if (v.gap && v.gap.diff > 100) pri.push("B3");
    if (v.s.reb === "y") pri.push("A10");
    pri.push("H2", "C2", "D2", "G2", "E1", "H6");
    return pri.map(function (id) { return K.qById(id); }).filter(function (q) { return q && q.scr !== cur; })
      .filter(function (q, i, a) { return a.findIndex(function (x) { return x.scr === q.scr; }) === i; }).slice(0, 3);
  }
  function answer(v, id) {
    var q = K.qById(id), b = K.B[q.scr](v);
    $("ast").textContent = q.g + ". " + J.G[q.g];
    var h = '<div class="ans"><h2 id="asq" tabindex="-1">' + J.esc(q.q) + "</h2>" +
      '<p style="margin-top:14px" class="big">' + b.big + '</p><p class="r1">' + J.esc(b.why || "") + '</p><div style="margin-top:12px">' + b.body + "</div></div>";
    if (["heir", "cost", "quit", "keep", "dead"].indexOf(q.scr) >= 0) {
      h += '<div style="margin-top:12px">' + (ASMX ? J.assume().replace("<b>계산에 넣은 가정</b>", '<b>계산에 넣은 가정</b><button type="button" class="asfold" data-asmh>기준 접기 ▲</button>') : J.assumeMini()) + "</div>";
      // E4(대출잔액)를 쓰는 답에는 불확실성 문구를 가정 상자 아래에 붙인다(E4 확정 문서 5장)
      if (!ASMX && ["heir", "cost", "quit", "keep"].indexOf(q.scr) >= 0) h += '<div class="asm3" style="margin-top:8px">' + J.uncertainty() + "</div>";
    }
    h += '<div class="sec">같이 보는 질문</div><div class="rel">' + related(v, q.scr).map(function (r) { return '<button type="button" data-q="' + r.id + '">' + J.esc(r.q) + " →</button>"; }).join("") + "</div>";
    h += J.postLink(q.post) + '<div class="share"><button type="button" class="btn ghost" data-cp="' + id + '">이 질문 링크 복사</button><button type="button" class="btn" data-close>닫기</button></div>';
    return h;
  }
  function render() {
    var v = J.vm();
    if (!v.ready || !v.r) { $("main").innerHTML = '<p class="fine">' + (v.outOfTable || "나이와 시세를 넣어 주세요.") + '</p><button type="button" class="btn" data-edit>조건 고치기</button>'; return; }
    var srch = $("srch") ? $("srch").value : "";
    $("main").innerHTML = home(v); qlist(srch); if (srch) $("srch").value = srch;
    vsFill(v); chart(v);
    $("srch").addEventListener("input", function (e) { qlist(e.target.value.trim()); });
    if (VIEW === "ans" && ANS) {
      $("asb").innerHTML = answer(v, ANS);
      if ($("as").hidden) { $("as").hidden = false; }
      if (LAST !== ANS) $("ap").scrollTop = 0;
      LAST = ANS;
    } else if (!$("as").hidden) { $("as").hidden = true; LAST = null; }
    J.sync(document);
  }
  /* ---------- 흐름: 처음엔 입력 먼저 ---------- */
  function showInp(msg) {
    $("as").hidden = true; VIEW = "home"; ANS = null; LAST = null; PUSHED = false;
    $("main").hidden = true; $("inp").hidden = false;
    $("inMsg").hidden = !msg; if (msg) $("inMsg").textContent = msg;
    $("go").disabled = !ready(); J.sync(document); window.scrollTo(0, 0);
  }
  function showMain() { $("inp").hidden = true; $("main").hidden = false; render(); }

  /* ---------- 스크롤 잠금(iOS 사파리에서도 뒤 화면이 움직이지 않게) ---------- */
  var lockY = 0;
  function lock(on) {
    var b = document.body;
    if (on) { if (b.classList.contains("locked")) return; lockY = window.scrollY || window.pageYOffset || 0; b.style.top = -lockY + "px"; b.classList.add("locked"); }
    else { if (!b.classList.contains("locked")) return; b.classList.remove("locked"); b.style.top = ""; window.scrollTo(0, lockY); }
  }

  /* ---------- 답 창: 주소는 실제 경로(/q/h2/), 뒤로 가기 = 창 닫기 ---------- */
  function openAns(id) {
    var p = qPath(id);
    if (VIEW !== "ans" && location.pathname !== p) { history.pushState(null, "", p); PUSHED = true; }
    else history.replaceState(null, "", p);
    if (VIEW !== "ans") {
      var a = document.activeElement;
      OPENER = a && a.closest("#main") ? (a.dataset.ans ? '[data-ans="' + a.dataset.ans + '"]' : a.dataset.tab ? '[data-tab="' + a.dataset.tab + '"]' : a.dataset.q ? '#main [data-q="' + a.dataset.q + '"]' : null) : null;
    }
    if (ANS !== id) ASMX = false;
    VIEW = "ans"; ANS = id; render(); J.sync(document);
    var hq = $("asq"); if (hq) hq.focus({ preventScroll: true });
  }
  function closeAns() {
    if (VIEW !== "ans") return;
    if (PUSHED) { PUSHED = false; history.back(); return; }   /* popstate가 닫는다 */
    history.replaceState(null, "", ROOT); VIEW = "home"; ANS = null; render(); backFocus();
  }
  function backFocus() {
    ASMX = false; var sel = OPENER; OPENER = null;
    if (sel) setTimeout(function () { var o = document.querySelector(sel); if (o) o.focus({ preventScroll: true }); }, 0);
  }
  function onNav() {
    if ($("main").hidden || !ready()) return route();
    var id = qIdOf(location.pathname.replace(/index\.html$/, "")), q = id ? J.Q.find(function (x) { return x.id === id; }) : null;
    if (q && q.scr) { if (ANS !== q.id || VIEW !== "ans") { VIEW = "ans"; ANS = q.id; render(); } }
    else if (VIEW === "ans") { PUSHED = false; VIEW = "home"; ANS = null; render(); backFocus(); }
  }
  function route() {
    var id = qIdOf(location.pathname.replace(/index\.html$/, "")) || window.JB_Q || null;
    var q = id ? J.Q.find(function (x) { return x.id === String(id).toUpperCase(); }) : null;
    if (q && !q.scr) { window.open(J.POSTS[q.post].u, "_blank"); }
    if (q && q.scr) {
      if (!ready() || $("main").hidden) { TARGET = q.id; return showInp("‘" + q.q + "’ — 우리 집 조건을 넣으면 바로 그 답으로 가요."); }
      return openAns(q.id);
    }
    showInp();
  }
  function editSheet() { $("sht").textContent = "우리 집 조건 — 고치면 바로 반영"; $("shb").innerHTML = FORM; $("sh").hidden = false; J.sync(document); }

  /* ---------- 카톡으로 보낼 한 장: 미리보기 + PNG 저장·공유 ---------- */
  function cardSheet(title) {
    var v = J.vm();
    $("sht").textContent = title;
    $("shb").innerHTML = '<div id="scw">' + K.card(v, title) + '</div><div class="share"><button type="button" class="btn" id="shareimg">이미지로 공유</button><button type="button" class="btn ghost" id="saveimg">이미지 저장</button></div>';
    $("sh").hidden = false;
  }
  function cardCanvas(v, title) {
    var D = K.cardData(v, title), S = 2, W = 360 * S;
    var cv = document.createElement("canvas"), x = cv.getContext("2d");
    var f = function (w, s) { return w + " " + (s * S) + 'px "Pretendard Variable", Pretendard, sans-serif'; };
    var pad = 16 * S, rows = D.rows.length;
    // 높이: 머리 68 + 조건 28 + 행 41씩 + 비소구 글 + 가정 줄 + 주소 띠 34
    x.font = f(500, 13.5);
    var wrap = function (t, w) { var out = [], line = ""; t.split(" ").forEach(function (word) { var tryline = line ? line + " " + word : word; if (x.measureText(tryline).width > w) { out.push(line); line = word; } else line = tryline; }); if (line) out.push(line); return out; };
    var l2 = wrap(D.note, W - pad * 2), l3 = (x.font = f(500, 13), wrap(D.foot, W - pad * 2));
    var H = 68 * S + 28 * S + rows * 41 * S + (8 + l2.length * 20) * S + (8 + l3.length * 19 + 10) * S + 34 * S;
    cv.width = W; cv.height = Math.round(H);
    var css = getComputedStyle(document.documentElement);
    var col = function (n) { return css.getPropertyValue(n).trim(); };
    x.fillStyle = col("--jb-surface"); x.fillRect(0, 0, W, H);
    // 머리
    x.fillStyle = col("--jb-ink-bg"); x.fillRect(0, 0, W, 68 * S);
    x.fillStyle = col("--jb-text-on-ink-sub"); x.font = f(500, 11.5); x.fillText(D.head, 66 * S, 26 * S);
    x.fillStyle = col("--jb-text-on-ink"); x.font = f(800, 17); x.fillText(D.title, 66 * S, 48 * S);
    var im = $("mas");
    if (im && im.complete) { x.save(); x.beginPath(); x.arc(36 * S, 34 * S, 20 * S, 0, 6.2832); x.clip(); x.fillStyle = col("--jb-surface"); x.fill(); x.drawImage(im, 16 * S, 14 * S, 40 * S, 40 * S); x.restore(); }
    var y = 68 * S;
    x.fillStyle = col("--jb-text-sub"); x.font = f(500, 13); y += 20 * S; x.fillText(D.cond, pad, y); y += 8 * S;
    D.rows.forEach(function (r) {
      x.strokeStyle = col("--jb-border-subtle"); x.lineWidth = S; x.beginPath(); x.moveTo(0, y + .5 * S); x.lineTo(W, y + .5 * S); x.stroke();
      x.fillStyle = col("--jb-text-sub"); x.font = f(500, 14); x.fillText(r[0], pad, y + 26 * S);
      x.fillStyle = col("--jb-primary"); x.font = f(800, 17); x.textAlign = "right"; x.fillText(r[1], W - pad, y + 27 * S); x.textAlign = "left";
      y += 41 * S;
    });
    x.fillStyle = col("--jb-text-sub"); x.font = f(500, 13.5); y += 8 * S;
    l2.forEach(function (t) { y += 20 * S; x.fillText(t, pad, y); });
    x.font = f(500, 13); y += 8 * S;
    l3.forEach(function (t) { y += 19 * S; x.fillText(t, pad, y); });
    y += 10 * S;
    x.fillStyle = col("--jb-pin"); x.fillRect(0, y, W, H - y);
    x.fillStyle = col("--jb-ink-bg"); x.font = f(800, 13); x.fillText(D.addr, pad, y + 21 * S);
    x.textAlign = "right"; x.fillText("전반장", W - pad, y + 21 * S); x.textAlign = "left";
    return cv;
  }
  function cardBlob(title, cb) {
    var cv = cardCanvas(J.vm(), title);
    cv.toBlob(function (b) { cb(b); }, "image/png");
  }
  function saveCard(title) {
    cardBlob(title, function (b) {
      var u = URL.createObjectURL(b), a = document.createElement("a");
      a.href = u; a.download = "주택연금-한장.png"; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
      K.toast("이미지를 저장했어요");
    });
  }
  function shareCard(title) {
    cardBlob(title, function (b) {
      var file = null;
      try { file = new File([b], "주택연금-한장.png", { type: "image/png" }); } catch (e) { file = null; }
      if (file && navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share) {
        navigator.share({ files: [file], title: "우리 집 주택연금", text: J.SITE }).catch(function () {});
      } else { saveCard(title); }   /* 공유를 못 쓰는 브라우저(카톡 인앱 등)에서는 저장으로 내려간다 */
    });
  }

  /* ---------- 누르기 ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target.closest("[data-ans],[data-q],[data-tab],[data-mt],[data-cp],[data-card],[data-edit],[data-close],[data-asmh],[data-qtog],#go,#exf,#shareimg,#saveimg");
    if (!t) return;
    if (t.hasAttribute("data-close")) { closeAns(); return; }
    if (t.hasAttribute("data-qtog")) { QOPEN = !QOPEN; var y = $("srch").getBoundingClientRect().top; render(); if (!QOPEN) window.scrollBy(0, $("srch").getBoundingClientRect().top - y); return; }
    if (t.hasAttribute("data-asmh") && t.closest("#as")) { ASMX = !ASMX; render(); var k = $("asb").querySelector("[data-asmh]"); if (k) k.focus(); return; }
    if (t.hasAttribute("data-asmh")) { $("sht").textContent = "가정의 뜻과 기준"; $("shb").innerHTML = J.assume(); $("sh").hidden = false; J.sync(document); return; }
    if (t.dataset.ans) openAns(REP[t.dataset.ans]);
    else if (t.dataset.q) openAns(t.dataset.q);
    else if (t.dataset.tab) openAns(REP[t.dataset.tab]);
    else if (t.dataset.mt) { MT = t.dataset.mt; render(); }
    else if (t.dataset.cp) K.copy(location.origin + qPath(t.dataset.cp));
    else if (t.dataset.card) cardSheet(t.dataset.card);
    else if (t.hasAttribute("data-edit")) editSheet();
    else if (t.id === "exf") J.reset(true);
    else if (t.id === "shareimg") shareCard($("sht").textContent);
    else if (t.id === "saveimg") saveCard($("sht").textContent);
    else if (t.id === "go") { showMain(); window.scrollTo(0, 0); if (TARGET) { var id = TARGET; TARGET = null; openAns(id); } }
  });
  $("shx").onclick = function () { $("sh").hidden = true; };
  {
    var pg = document.querySelector(".pg");
    var upd = function () { var on = !$("as").hidden || !$("sh").hidden; pg.inert = on; lock(on); $("as").inert = !$("as").hidden && !$("sh").hidden; };
    new MutationObserver(upd).observe($("as"), { attributes: true, attributeFilter: ["hidden"] });
    new MutationObserver(function () { upd(); if (!$("sh").hidden) $("shx").focus({ preventScroll: true }); }).observe($("sh"), { attributes: true, attributeFilter: ["hidden"] });
  }
  /* 바깥(어두운 곳) 누르기·Esc·아래로 끌기 = 닫기 */
  $("sh").addEventListener("click", function (e) { if (e.target === $("sh")) $("sh").hidden = true; });
  $("as").addEventListener("click", function (e) { if (e.target === $("as")) closeAns(); });
  document.addEventListener("keydown", function (e) {
    if (e.key !== "Tab") return;
    var m = !$("sh").hidden ? $("sh") : !$("as").hidden ? $("as") : null; if (!m) return;
    var f = [].slice.call(m.querySelectorAll('button,a[href],input,[tabindex="-1"]')).filter(function (x) { return x.offsetParent !== null; });
    if (!f.length) return;
    var i = f.indexOf(document.activeElement), last = f.length - 1;
    if (e.shiftKey && i <= 0) { e.preventDefault(); f[last].focus(); }
    else if (!e.shiftKey && (i === last || i < 0)) { e.preventDefault(); f[0].focus(); }
  });
  document.addEventListener("keydown", function (e) { if (e.key !== "Escape") return; if (!$("sh").hidden) $("sh").hidden = true; else closeAns(); });
  {
    var y0 = null, dy = 0, P = $("ap");
    P.addEventListener("touchstart", function (e) { y0 = e.target.closest("#agrab,.sh") ? e.touches[0].clientY : null; dy = 0; }, { passive: true });
    P.addEventListener("touchmove", function (e) { if (y0 === null) return; dy = e.touches[0].clientY - y0; if (dy > 0) P.style.transform = "translateY(" + dy + "px)"; else { y0 = null; P.style.transform = ""; } }, { passive: true });
    P.addEventListener("touchend", function () { P.style.transform = ""; if (y0 !== null && dy > 90) closeAns(); y0 = null; });
  }
  J.onChange(function () { if (!$("main").hidden) render(); $("go").disabled = !ready(); });
  window.addEventListener("popstate", onNav);

  /* 옛 해시 주소(#q-h2)로 들어오면 실제 경로로 옮긴다 — 구현 지시서 4장 */
  var hm = location.hash.match(/^#q-([a-j]\d+)$/i);
  if (hm) {
    var hq = J.Q.find(function (x) { return x.id === hm[1].toUpperCase(); });
    if (hq && hq.scr) history.replaceState(null, "", qPath(hq.id));
    else history.replaceState(null, "", ROOT);
  }
  J.reset(false);
  route();
  }
})();
