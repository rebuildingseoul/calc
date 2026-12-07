/* 답 블록 — 각 함수는 vm을 받아 {title, big, why, body, post} HTML 조각을 돌려준다.
 * 시제품 v4.2(작동시제품_v3/src/blocks.js) 그대로. 문구·숫자 표기는 확정 명세라 바꾸지 않는다.
 */
var JB2 = (function () {
  "use strict";
  var J = JX, man = J.man, eok = J.eok, esc = J.esc;
  var TMP = '<span class="tag tmp">추정</span>';
  function hold(v) {
    if (!v.missing.length) return "";
    return '<div class="hold"><b>판정 보류</b><span>' + v.missing.join("·") + " 넣으면 확정돼요.</span></div>";
  }
  var B = {
    elig: function (v) {
      var cls = J.LV[v.j.level];
      return { title: "들 수 있나", big: '<span class="lv ' + cls + '"><i></i>' + v.j.level + "</span>",
        why: v.j.bad[0] || v.j.cond[0] || "나이·공시가격·실거주·재건축 단계 모두 통과",
        body: J.judgeHTML(v.j) + hold(v), post: "p1" };
    },
    pay: function (v) {
      if (!v.r) return { title: "매달 얼마", big: "—", why: v.outOfTable, body: "", post: "p1" };
      var why = v.gap ? "나이 많은 분(" + v.gap.age + "세) 기준이었다면 " + man(v.gap.o) + "만 — 어린 쪽 기준이라 " + man(v.gap.diff) + "만 덜 받아요" : "부부 중 어린 쪽 나이로 정해져요";
      var body = '<table class="tb"><tr><td>1억당</td><td class="n">' + man(v.per.v) + "만 원</td></tr>" +
        (v.per.partial ? '<tr><td>천장</td><td>' + v.Y + "세는 " + v.per.base + "억 원 칸부터 금액이 같아요. 시세가 더 높아도 연금은 그대로예요.</td></tr>" : "") +
        "<tr><td>배우자가 먼저 떠나면</td><td>줄지 않고 그대로</td></tr><tr><td>집값이 떨어지면</td><td>줄지 않아요(가입 때 금액 평생 고정)</td></tr></table>";
      return { title: "매달 얼마", big: '<span class="hl">' + man(v.r.v) + "</span><u>만 원</u>", why: why, body: body, post: "p1" };
    },
    dead: function (v) {
      var d = J.deadText(v);
      var rows = "";
      if (v.m && v.m.kind === "ok") rows += "<tr><td>관리처분인가</td><td class=\"n\">" + J.ymDot(J.REF.y ? addM(v.m.years) : "") + "쯤</td></tr>";
      if (v.c && v.c.kind === "ok") rows += "<tr><td>공시 12억 도달</td><td class=\"n\">" + J.ymDot(addM(v.c.years)) + "쯤</td></tr>";
      return { title: "가입 마감", big: esc(d.b), why: d.s, body: rows ? '<table class="tb">' + rows + '</table><p class="src">둘 중 빠른 쪽이 마감이에요. 관리처분 시점은 서울 재건축 평균(사업시행→관리처분 2.6년) — 단지마다 차이가 매우 커요.</p>' : "", post: "p3" };
    },
    heir: function (v) {
      if (!v.heir) return { title: "자녀에게 남는 몫", big: "—", why: "", body: "", post: "p2" };
      var h = v.heir, lo = h.lo, hi = h.hi, same = v.s.hg === 0, g = v.s.hg;
      var big = eok(hi.left) + "<u> 집값 " + (same ? "안 오르면" : "해마다 " + g + "%") + "</u>";
      var why = (v.cross && v.cross.age <= v.s.hz ? (v.s.hg ? "집값이 해마다 " + v.s.hg + "% 오르면 " : "집값이 안 오르면 ") + v.cross.age + "세쯤 대출잔액이 집값을 넘어요. 넘어도 자녀가 갚지 않아요(비소구)" : "이 기간엔 대출잔액이 집값을 넘지 않아요");
      var body = '<table class="tb"><tr><th>어린 쪽 ' + h.age + "세(" + h.n + "년 뒤)</th><th>집값 0%</th>" + (same ? "" : "<th>집값 " + g + "%</th>") + "</tr>" +
        "<tr><td>집값</td><td class=\"n\">" + eok(lo.H) + "</td>" + (same ? "" : '<td class="n">' + eok(hi.H) + "</td>") + "</tr>" +
        "<tr><td>대출잔액</td><td class=\"n\">" + eok(lo.B) + "</td>" + (same ? "" : '<td class="n">' + eok(hi.B) + "</td>") + "</tr>" +
        "<tr><td>남는 몫</td><td class=\"n\">" + eok(lo.left) + "</td>" + (same ? "" : '<td class="n">' + eok(hi.left) + "</td>") + "</tr></table>" +
        '<div class="fl" style="border:0;padding:10px 0 0"><span class="fk">몇 세까지 보나 <small>기대여명 표 확보 전 — 직접 고르기</small></span>' + J.chips("hz", [["85", "85세"], ["90", "90세"], ["95", "95세"]]) + "</div>";
      return { title: "자녀에게 남는 몫" + TMP, big: big, why: why, body: body, post: "p2" };
    },
    cost: function (v) {
      if (!v.cost) return { title: "비용", big: "—", why: "", body: "", post: "p2" };
      var c = v.cost, y = c.y10;
      return { title: "비용" + TMP, big: eok(c.init) + '<u> 가입비</u>', why: "매달 내는 돈은 없어요. 이자·보증료는 대출잔액에 쌓여요",
        body: '<table class="tb"><tr><th>10년 뒤까지</th><th></th></tr><tr><td>받은 연금</td><td class="n">' + eok(y.paid) + "</td></tr><tr><td>쌓인 이자(금리 " + v.s.ir + "% 가정)</td><td class=\"n\">" + eok(y.intr) +
          "</td></tr><tr><td>쌓인 보증료(연 0.95%)</td><td class=\"n\">" + eok(y.fee) + "</td></tr><tr><td>대출잔액</td><td class=\"n\">" + eok(y.B) + "</td></tr></table>" +
          '<p class="src">가입비 = 주택가격 × 1.0%(12억 상한 가정). 이자는 변동금리 — 금리가 오르면 잔액이 더 빨리 늘어요.</p>', post: "p2" };
    },
    delay: function (v) {
      var rows = v.delays.map(function (d) {
        return "<tr><td>" + d.k + "년 뒤(" + d.age + "세)</td>" + (d.ok ? '<td class="n">' + man(d.v) + "만 <span class=\"up\">+" + man(d.plus) + "</span></td><td class=\"n\">" + (d.be ? Math.floor(d.be) + "세" : "—") + "</td>" : '<td colspan="2" class="no">마감 뒤라 가입할 수 없어요</td>') + "</tr>";
      }).join("");
      var d1 = v.delays[0];
      return { title: "늦추면", big: d1 && d1.ok ? '+' + man(d1.plus) + '<u>만 원/월</u>' : "—", why: d1 && d1.ok && d1.be ? "1년 늦추면 매달 더 받지만, 못 받은 1년치를 " + Math.floor(d1.be) + "세쯤에야 따라잡아요" : "",
        body: '<table class="tb"><tr><th>가입 시점</th><th>월액(차이)</th><th>따라잡는 나이</th></tr><tr><td>지금(' + v.Y + "세)</td><td class=\"n\">" + (v.r ? man(v.r.v) + "만" : "—") + "</td><td></td></tr>" + rows + '</table><p class="src">집값 그대로, 이자·물가는 빼고 단순 비교.</p>', post: "s9" };
    },
    quit: function (v) {
      if (!v.quit) return { title: "해지하면", big: "—", why: "", body: "", post: "p2" };
      var q = v.quit;
      return { title: "해지하면" + TMP, big: eok(q.B) + "<u> 상환</u>", why: v.s.quit + "년 뒤 해지하면 대출잔액 전부를 갚아야 집이 온전히 돌아와요",
        body: '<div class="fl" style="border:0;padding:4px 0 8px">' + J.chips("quit", [["3", "3년 뒤"], ["5", "5년 뒤"], ["10", "10년 뒤"]]) + '</div><table class="tb"><tr><td>그때 집값(' + v.s.hg + '% 가정)</td><td class="n">' + eok(q.H) + "</td></tr><tr><td>갚을 돈</td><td class=\"n\">" + eok(q.B) + "</td></tr><tr><td>그동안 받은 연금</td><td class=\"n\">" + eok(q.paid) +
          "</td></tr><tr><td>초기보증료 환급</td><td>5년 안 해지면 쓴 기간만큼 빼고 환급(2026.3 이후 신청자 · 그 전 가입자는 3년)</td></tr><tr><td>재가입</td><td>같은 집은 3년 동안 다시 들기 어려워요(집값이 많이 안 올랐으면 예외)</td></tr></table>", post: "p2" };
    },
    lump: function (v) {
      if (!v.lump || !v.lump.max) return { title: "목돈", big: "—", why: "", body: "", post: "p2" };
      return { title: "목돈 꺼내 쓰기", big: eok(v.lump.max) + "<u>까지</u>", why: "종신혼합방식으로 한 번에 꺼낼 수 있는 최대 금액(대출한도의 50%)",
        body: '<table class="tb"><tr><td>꺼내면 월액</td><td>줄어요 — 얼마나 줄지는 HF 원표 확보 중</td></tr><tr><td>재건축 분담금</td><td>분담금 납부용은 대출한도의 70%까지</td></tr><tr><td>주담대 상환</td><td>대출상환방식(50~90%)으로 갚고 나머지를 연금으로</td></tr></table><p class="src">최대 인출한도: HF 일람표(2026.6.1) 칸 값.</p>', post: "p3" };
    },
    keep: function (v) {
      if (!v.keep) return { title: "버티기 vs 가입", big: "—", why: "", body: "", post: "p3" };
      var k = v.keep, a = k.a;
      return { title: "버티기 vs 가입" + TMP, big: eok(a.paid) + "<u> 받음</u>", why: v.s.cmp + "년 동안 가입하면 받는 돈. 대신 집에 대출 " + eok(a.B) + "이 붙어요",
        body: '<div class="fl" style="border:0;padding:4px 0 8px">' + J.chips("cmp", [["10", "10년"], ["20", "20년"]]) + '</div><table class="tb"><tr><th>' + v.s.cmp + "년 뒤</th><th>가입</th><th>버티기</th></tr><tr><td>그동안 받은 돈</td><td class=\"n\">" + eok(a.paid) + '</td><td class="n">0</td></tr><tr><td>집에서 남는 몫</td><td class="n">' + eok(a.left) + '</td><td class="n">' + eok(k.hold) + "</td></tr></table><p class=\"src\">어느 쪽이 낫다는 판정이 아니에요. 생활비가 필요한지, 집을 남기고 싶은지에 따라 달라요.</p>", post: "p3" };
    },
    trust: function () { return { title: "저당권 vs 신탁", big: "배우자는 그대로", why: "이어받으면 금액은 그대로예요. 신탁은 자녀 동의가 필요 없고, 저당권은 필요해요", body: J.INFO.trust, post: "p2" }; },
    life: function () { return { title: "가입 뒤 생활", big: "1년 이상 비우면 정지", why: "부부 모두 1년 넘게 안 살면 지급이 정지되고 갚아야 할 수 있어요(입원 등 예외)", body: J.INFO.life, post: "p2" }; }
  };
  function addM(years) { var t = J.REF.y * 12 + (J.REF.m - 1) + Math.round(years * 12); return { y: Math.floor(t / 12), m: t % 12 + 1 }; }
  // 질문 하나 → 블록 id
  function qById(id) { for (var i = 0; i < J.Q.length; i++) if (J.Q[i].id === id) return J.Q[i]; return null; }
  function qOf(scr) { return J.Q.filter(function (q) { return q.scr === scr; }); }
  function toast(t) { var d = document.createElement("div"); d.className = "toast"; d.textContent = t; document.body.appendChild(d); setTimeout(function () { d.remove(); }, 1600); }
  function copy(t) { try { navigator.clipboard.writeText(t).then(function () { toast("복사했어요"); }, function () { toast(t); }); } catch (e) { toast(t); } }
  return { B: B, qById: qById, qOf: qOf, toast: toast, copy: copy };
})();
/* 카톡으로 보낼 한 장(공유 카드) — 브랜드 각인.
   cardData = 문구·숫자 한 벌, card = 그 한 벌로 만든 HTML, app.js의 PNG 캔버스도 같은 한 벌을 쓴다. */
JB2.cardData = function (v, title) {
  var J = JX, B = JB2.B, e = B.elig(v), p = B.pay(v), d = B.dead(v), h = B.heir(v), c = B.cost(v);
  var strip = function (t) { return String(t).replace(/<[^>]+>/g, ""); };
  return {
    head: "전반장 브리핑 · 주택연금 계산기",
    title: title,
    cond: "어린 쪽 " + v.Y + "세" + (v.s.old ? " · 많은 쪽 " + v.s.old + "세" : "") + " · 시세 " + v.P + "억" + (v.s.reb === "y" ? " · 재건축" : ""),
    rows: [
      ["들 수 있나", strip(e.big)],
      ["매달", strip(p.big)],
      ["가입 마감", d.big],
      ["자녀 몫(" + v.s.hz + "세)", String(h.big).replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")],
      ["가입비", String(c.big).replace(/<[^>]+>/g, " ").replace(" 가입비", "")]
    ],
    note: "자녀 몫이 0원이 돼도 자녀가 대신 갚는 돈은 없어요(비소구)." +
      (v.cross && v.cross.age <= v.s.hz ? (v.s.hg ? " 집값이 해마다 " + v.s.hg + "% 오르면 " : " 집값이 안 오르면 ") + v.cross.age + "세쯤 대출이 집값을 넘어요." : "") + " 자녀 몫·가입비는 추정 계산.",
    foot: "가정: 집값 " + v.s.hg + "% · 금리 " + v.s.ir + "% · HF 표 2026.6.1 · 참고용 추정, 가입 권유 아님",
    addr: "blog.naver.com/rebuildingseoul"
  };
};
JB2.card = function (v, title) {
  var J = JX, D = JB2.cardData(v, title);
  function row(k, val) { return '<div class="cr"><span>' + k + "</span><b>" + val + "</b></div>"; }
  return '<div class="scard"><div class="sch"><img src="' + J.MASCOT + '" alt=""><div><small>' + D.head + '</small><b>' + J.esc(D.title) + '</b></div></div>' +
    '<p class="scn">' + D.cond + "</p>" +
    D.rows.map(function (r) { return row(r[0], r[1]); }).join("") +
    '<p class="scn2">' + D.note + "</p>" +
    '<p class="scf">' + D.foot + "</p>" +
    '<div class="scb">' + D.addr + "<em>전반장</em></div></div>";
};
