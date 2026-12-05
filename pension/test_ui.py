# 주택연금 계산기 확장판 v2 화면 검사 — 구현 지시서(2026-12-05) 7장 기대값·동작·접근성·측정.
# 실행(저장소 루트): ~/blog-work/pwvenv/bin/python pension/test_ui.py [검수 폴더] [--axe <axe.min.js 경로>]
#   서버를 띄우지 않는다 — Playwright가 http://calc.test/ 요청을 저장소 파일로 바로 돌려준다.
# 기준 연월은 브라우저 시계 — 7-1은 2026-12 기준 값이다(마감 2029년 2월쯤 · 약 2년 2개월).
import sys, os, json, mimetypes
from playwright.sync_api import sync_playwright

AXE = sys.argv[sys.argv.index("--axe") + 1] if "--axe" in sys.argv else None
ARGS = [a for a in sys.argv[1:] if not a.startswith("--") and a != AXE]
OUT = ARGS[0] if ARGS else None
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "http://calc.test/"
URL = BASE + "pension/"
FONT_CDN = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@"


def serve(route):
    u = route.request.url.split("?")[0][len(BASE):]
    f = os.path.join(ROOT, u + ("index.html" if u.endswith("/") or u == "" else ""))
    if not os.path.isfile(f):
        return route.fulfill(status=404, body="")
    route.fulfill(status=200, body=open(f, "rb").read(), content_type=mimetypes.guess_type(f)[0] or "application/octet-stream")


fails, log, measured = 0, [], {}


def chk(name, cond, got):
    global fails
    if not cond:
        fails += 1
    log.append(f"{'PASS' if cond else 'FAIL'} {name}: {got}")


def has(name, hay, *needles):
    miss = [n for n in needles if n not in hay]
    chk(name, not miss, (hay.replace("\n", " | ") + "  ←못 찾음 " + "·".join(miss)) if miss else "·".join(needles))


def txt(pg, sel):
    return pg.inner_text(sel)


def flat(pg, sel):
    return pg.inner_text(sel).replace("\n", " | ")


def card(pg, k):
    return flat(pg, f'[data-ans="{k}"]')


def chip(pg, scope, k, v):
    pg.click(f'{scope} .chp[data-k="{k}"][data-v="{v}"]')
    pg.wait_for_timeout(150)


def ready(pg, url=URL):
    pg.goto(url)
    pg.wait_for_function("window.JX && document.querySelector('#frm .fl')")
    pg.wait_for_timeout(200)


def example(pg):
    """7장 공통 출발점 = '예시 값으로 채우기'(68·73세 · 7억 · 재건축 사업시행인가 2026-07 · 공시 6억 숫자 · 공시 4%)."""
    ready(pg)
    pg.click("#exf")
    pg.wait_for_timeout(150)
    pg.click("#go")
    pg.wait_for_timeout(300)


with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR")
    errs, reqs = [], []
    pg.on("pageerror", lambda e: errs.append("pageerror: " + str(e)))
    pg.on("console", lambda m: errs.append("console: " + m.text) if m.type == "error" else None)
    pg.on("request", lambda r: reqs.append(r.url))
    pg.route(BASE + "**", serve)

    # ───────── 입력 화면(7-4) ─────────
    ready(pg)
    chk("입력 먼저(결과는 숨김)", pg.is_visible("#inp") and pg.is_hidden("#main"), [pg.is_visible("#inp"), pg.is_hidden("#main")])
    chk("필수 2칸 비면 '결과 보기' 비활성", pg.get_attribute("#go", "disabled") is not None, pg.get_attribute("#go", "disabled"))
    has("선택 칸 위 안내 띠", txt(pg, ".opt"), "아래는 몰라도 돼요 — 기본값으로 계산해요")
    pg.fill('input[data-k="young"]', "68")
    pg.fill('input[data-k="price"]', "7")
    pg.wait_for_timeout(150)
    chk("나이·시세만 넣고 결과 보기 가능", pg.get_attribute("#go", "disabled") is None, "활성")
    gob = pg.eval_on_selector("#go", "e=>{const r=e.getBoundingClientRect();return [Math.round(r.top),Math.round(r.bottom)]}")
    chk("'결과 보기'가 첫 화면 안(아래 고정)", gob[1] <= 844, f"버튼 {gob} / 화면 844")
    measured["입력 결과보기 아래 끝(px)"] = gob[1]

    # ───────── 7-1. 시나리오 A = 예시 값 ─────────
    example(pg)
    has("A 판정 띠", flat(pg, ".band"), "가능", "68세·73세", "7억", "재건축", "마감 2029년 2월쯤")
    has("A 카드 들 수 있나", card(pg, "elig"), "우리 집도 들 수 있나요", "가능")
    has("A 카드 매달", card(pg, "pay"), "199만 원", "많은 쪽 나이 기준이면 +45.5만")
    has("A 카드 자녀 몫", card(pg, "heir"), "0원", "기준: 90세 ·", "집값상승률 연 0%",
        "86세부터 대출이 집값을 넘어요. 넘은 빚은 자녀가 갚지 않아요.")
    has("A 카드 언제까지", card(pg, "dead"), "2029년 2월", "관리처분 평균", "마감까지 약 2년 2개월 남았어요")
    has("A 카드 비용", card(pg, "cost"), "700만 가입비", "10년 뒤 이자·보증료 8,377만 · 추정")
    has("A 카드 그만두면", card(pg, "quit"), "3.3억 상환", "10년 뒤 갚을 돈 · 추정")
    has("A 비교표(2년 뒤)", flat(pg, "#vs"), "199만", "215.5만", "90세까지 받는 돈", "5.3억", "5.2억", "90세 남는 몫", "0원")
    tabs = pg.eval_on_selector_all(".tabs button", "els=>els.map(e=>e.innerText.replace(/\\n/g,' | '))")
    has("A 더 궁금한 것 늦추면", tabs[0], "+8.1만", "93세쯤 따라잡아요")
    has("A 더 궁금한 것 해지", tabs[1], "3.3억 상환")
    has("A 더 궁금한 것 목돈", tabs[2], "1.8억까지")
    has("A 더 궁금한 것 버티기", tabs[3], "4.8억 받음", "대출 8.8억")
    has("A 더 궁금한 것 신탁", tabs[4], "배우자 승계")
    has("A 더 궁금한 것 생활", tabs[5], "거주·이사")
    measured["카드 6장 아래 끝(px)"] = pg.eval_on_selector(".cards", "e=>Math.round(e.getBoundingClientRect().bottom+scrollY)")
    measured["결과 화면 높이(px)"] = pg.evaluate("document.querySelector('.pg').scrollHeight")

    chip(pg, "#main", "hg", "2")
    has("A 집값 2%", card(pg, "heir"), "4,689만", "집값상승률 연 2%", "10억 8,219만", "10억 3,529만")
    chk("A 집값 2%는 넘는 문장 없음", "대출이 집값을 넘어요" not in card(pg, "heir"), card(pg, "heir"))
    chip(pg, "#main", "hg", "4")
    has("A 집값 4%", card(pg, "heir"), "6.2억", "16억 5,894만", "10억 3,529만")
    chip(pg, "#main", "hg", "6")
    has("A 집값 6%", card(pg, "heir"), "14.9억", "25억 2,248만", "10억 3,529만")
    chip(pg, "#main", "hg", "0")
    pg.click('[data-ans="heir"]')
    pg.wait_for_timeout(300)
    chip(pg, "#asb", "hz", "85")
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(300)
    has("A 몇 세까지 85세", card(pg, "heir"), "1,497만", "기준: 85세", "집값 | 7억", "대출 | 6억 8,503만")

    # ───────── 7-2. 시나리오 B ─────────
    example(pg)
    pg.click("[data-edit]")
    pg.wait_for_timeout(200)
    pg.fill('#shb input[data-k="young"]', "70")
    pg.fill('#shb input[data-k="old"]', "")
    pg.fill('#shb input[data-k="price"]', "9")
    chip(pg, "#shb", "reb", "n")
    pg.click("#shx")
    pg.wait_for_timeout(300)
    has("B 판정 띠", flat(pg, ".band"), "70세", "9억", "마감 2044년 8월쯤", "보류: 나이 많은 분 나이")
    has("B 매달", card(pg, "pay"), "277만 원", "평생 · 정액형")
    has("B 자녀 몫", card(pg, "heir"), "0원", "87세부터 대출이 집값을 넘어요")
    has("B 언제까지", card(pg, "dead"), "2044년 8월", "공시 12억", "마감까지 약 17년 8개월 남았어요")
    has("B 비용", card(pg, "cost"), "900만 가입비", "10년 뒤 이자·보증료 1.2억")
    has("B 그만두면", card(pg, "quit"), "4.6억 상환")

    # ───────── 7-3. 시나리오 C = 관리처분인가 이후 ─────────
    ready(pg)
    pg.click("#exf")
    pg.wait_for_timeout(150)
    chip(pg, "#frm", "stage", "mgmt")
    pg.click("#go")
    pg.wait_for_timeout(300)
    has("C 언제까지", card(pg, "dead"), "새로 가입할 수 없어요", "마감 지남", "관리처분계획인가 이후 단계예요.")

    # ───────── 7-4. 동작 — 답 창 ─────────
    example(pg)
    pg.evaluate("window.scrollTo(0,300)")
    pg.click('[data-ans="pay"]')
    pg.wait_for_timeout(300)
    y0 = pg.evaluate("-parseInt(document.body.style.top||0)")   # 잠글 때 기억한 뒤 화면 위치
    chk("카드 → 답 창 열림", not pg.is_hidden("#as"), txt(pg, "#asq"))
    chk("답 창 주소 = 실제 경로 /q/b1/", pg.url.endswith("/pension/q/b1/"), pg.url)
    chk("답 창 role·aria-modal·aria-labelledby",
        pg.get_attribute("#as", "role") == "dialog" and pg.get_attribute("#as", "aria-modal") == "true" and pg.get_attribute("#as", "aria-labelledby") == "asq",
        [pg.get_attribute("#as", "role"), pg.get_attribute("#as", "aria-modal"), pg.get_attribute("#as", "aria-labelledby")])
    chk("열면 초점이 질문 제목", pg.evaluate("document.activeElement.id") == "asq", pg.evaluate("document.activeElement.id"))
    chk("뒤 화면 inert", pg.evaluate("document.querySelector('.pg').inert") is True, pg.evaluate("document.querySelector('.pg').inert"))
    chk("뒤 화면 스크롤 잠금(position:fixed)", pg.evaluate("getComputedStyle(document.body).position") == "fixed",
        pg.evaluate("getComputedStyle(document.body).position"))
    for _ in range(25):
        pg.keyboard.press("Tab")
    inside = pg.evaluate("document.getElementById('as').contains(document.activeElement)")
    chk("Tab 25번 창 밖으로 안 나감", inside, "창 안" if inside else "창 밖: " + str(pg.evaluate("document.activeElement.className")))
    pg.keyboard.press("Escape")
    pg.wait_for_timeout(300)
    chk("Esc로 닫힘", pg.is_hidden("#as"), pg.is_hidden("#as"))
    chk("닫으면 주소 복귀", pg.url.endswith("/pension/"), pg.url)
    chk("닫으면 뒤 화면 스크롤 위치 유지", abs(pg.evaluate("scrollY") - y0) <= 2, [pg.evaluate("scrollY"), y0])
    chk("닫으면 초점이 누른 카드로", pg.evaluate("document.activeElement.dataset.ans") == "pay", pg.evaluate("document.activeElement.dataset.ans"))

    pg.click('[data-ans="cost"]'); pg.wait_for_timeout(250)
    pg.click("#as [data-close]"); pg.wait_for_timeout(300)
    chk("닫기 버튼으로 닫힘", pg.is_hidden("#as"), pg.is_hidden("#as"))
    pg.click('[data-ans="cost"]'); pg.wait_for_timeout(250)
    pg.mouse.click(195, 40)
    pg.wait_for_timeout(300)
    chk("바깥 눌러 닫힘", pg.is_hidden("#as"), pg.is_hidden("#as"))
    pg.click('[data-ans="quit"]'); pg.wait_for_timeout(250)
    pg.go_back(); pg.wait_for_timeout(350)
    chk("뒤로 가기로 창만 닫힘", pg.is_hidden("#as") and pg.url.endswith("/pension/"), [pg.is_hidden("#as"), pg.url])

    # 끌기: 실제 손가락처럼 그 요소에서 터치가 시작되게 한다(손잡이·머리 줄에서만 닫힘)
    DRAG = """(([sel,y1,y2])=>{const t=document.querySelector(sel);
      const T=(n,cy)=>t.dispatchEvent(new TouchEvent(n,{bubbles:true,touches:[new Touch({identifier:1,target:t,clientX:195,clientY:cy})]}));
      T('touchstart',y1); T('touchmove',y2); t.dispatchEvent(new TouchEvent('touchend',{bubbles:true,touches:[]}));})"""
    pg.click('[data-ans="heir"]'); pg.wait_for_timeout(300)
    pg.evaluate(DRAG, ["#asb", 400, 600])
    pg.wait_for_timeout(300)
    chk("본문 끌기로는 안 닫힘", not pg.is_hidden("#as"), pg.is_hidden("#as"))
    pg.evaluate(DRAG, ["#agrab", 300, 440])
    pg.wait_for_timeout(350)
    chk("손잡이 90px 넘게 끌면 닫힘", pg.is_hidden("#as"), pg.is_hidden("#as"))

    # 창 안 '기준 보기' = 창 안에서 펼침(겹친 창 0) · 창 안 칩 즉시 반영 · 불확실성 문구
    pg.click('[data-ans="heir"]'); pg.wait_for_timeout(300)
    before = txt(pg, "#asb .big")
    pg.click("#asb [data-asmh]"); pg.wait_for_timeout(300)
    opened = pg.eval_on_selector_all(".sheet", "els=>els.filter(e=>!e.hidden).length")
    chk("창 안 기준 보기 = 겹친 창 0", opened == 1 and pg.is_visible("#asb .asm2"), f"열린 창 {opened}개")
    has("기준 보기 맨 아래 불확실성 문구 3줄", flat(pg, "#asb .asm2 .unc"),
        "연 4.47%", "COFIX 신규취급액 2026년 10월분 3.62% + 0.85%p",
        "금리가 1%p 다르면 20년 뒤 잔액이 약 11~13% 달라집니다",
        "실제 은행 잔액과 0.5% 안팎 차이가 날 수 있습니다")
    chip(pg, "#asb", "hg", "2")
    chk("창 안 칩 바꾸면 숫자 즉시 갱신", txt(pg, "#asb .big").split("\n")[0] != before.split("\n")[0],
        [before.replace("\n", " "), txt(pg, "#asb .big").replace("\n", " ")])
    pg.keyboard.press("Escape"); pg.wait_for_timeout(250)

    # E4를 쓰는 답 창에는 (접힌 상태에서도) 불확실성 문구가 붙는다
    example(pg)
    for k, want in [("heir", True), ("cost", True), ("quit", True), ("pay", False)]:
        pg.click(f'[data-ans="{k}"]'); pg.wait_for_timeout(250)
        got = pg.query_selector("#asb .unc") is not None
        chk(f"답 창 {k} 불확실성 문구 {'있음' if want else '없음'}", got == want, got)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)

    # 더 궁금한 것 6칸
    for i, key in enumerate(["d1", "g2", "e1", "i1", "h6", "f1"]):
        pg.click(f".tabs button:nth-child({i + 1})")
        pg.wait_for_timeout(250)
        chk(f"더 궁금한 것 {i + 1}번 → 답 창 /q/{key}/", (not pg.is_hidden("#as")) and pg.url.endswith(f"/q/{key}/"), pg.url)
        pg.keyboard.press("Escape"); pg.wait_for_timeout(200)

    # 전체 질문 목록
    chk("전체 질문 기본 접힘", pg.is_visible("#ql .qhint") and not pg.query_selector("#ql .grp"), txt(pg, "#ql")[:40])
    pg.fill("#srch", "상속"); pg.wait_for_timeout(250)
    n = len(pg.query_selector_all("#ql .qi"))
    chk("접힌 채로 '상속' 검색 1개", n == 1, f"{n}개 / {flat(pg, '#ql .qi')}")
    pg.fill("#srch", ""); pg.wait_for_timeout(200)
    pg.click("[data-qtog]"); pg.wait_for_timeout(300)
    g, qn = len(pg.query_selector_all("#ql .grp")), len(pg.query_selector_all("#ql .qi"))
    chk("펼치면 묶음 10개·질문 58개", g == 10 and qn == 58, f"묶음 {g} · 질문 {qn}")
    pg.click('#ql [data-q="H2"]'); pg.wait_for_timeout(300)
    chk("질문 목록에서 답 창 열림", (not pg.is_hidden("#as")) and pg.url.endswith("/q/h2/"), pg.url)
    pg.keyboard.press("Escape"); pg.wait_for_timeout(250)
    # 접을 때 검색창이 화면에서 같은 자리에 남는지 — 검색창을 화면 중간에 두고 접기 단추를 누른다
    pg.evaluate("(()=>{const e=document.getElementById('srch');window.scrollTo(0, e.getBoundingClientRect().top+scrollY-400);})()")
    pg.wait_for_timeout(200)
    srchY = pg.eval_on_selector("#srch", "e=>Math.round(e.getBoundingClientRect().top)")
    pg.evaluate("document.querySelector('[data-qtog]').click()"); pg.wait_for_timeout(300)
    srchY2 = pg.eval_on_selector("#srch", "e=>Math.round(e.getBoundingClientRect().top)")
    chk("다시 접힘 + 접을 때 검색창 위치 유지", (not pg.query_selector("#ql .grp")) and abs(srchY2 - srchY) <= 3,
        [bool(pg.query_selector("#ql .grp")), srchY, srchY2])

    # 그래프 탭·비교 칩
    for m, want in [("bal", "대출잔액"), ("paid", "받은 연금 누계"), ("left", "남는 몫(집값 0%)")]:
        pg.click(f'[data-mt="{m}"]'); pg.wait_for_timeout(250)
        has(f"그래프 탭 {m}", flat(pg, "#lgd"), want)
    pg.click('[data-mt="bal"]'); pg.wait_for_timeout(200)
    chk("그래프 가입 마감 세로선", pg.query_selector("#ch .c-dead") is not None, "있음")
    chk("그래프 넘는 점(빨간 점)", pg.query_selector("#ch .c-cross") is not None, "있음")
    axfs = pg.eval_on_selector_all("#ch .c-ax", "els=>[...new Set(els.map(e=>getComputedStyle(e).fontSize))]")
    chk("그래프 축 글씨 12px", axfs == ["12px"], axfs)
    for v in ["1", "3", "2"]:
        chip(pg, "#main", "_cmp", v)
        has(f"비교 칩 {v}년 뒤", flat(pg, "#vs"), f"{v}년 뒤 가입")

    # 카톡으로 보낼 한 장
    pg.click(".band [data-card]")
    pg.wait_for_timeout(350)
    has("공유 한 장", flat(pg, ".scard"), "전반장 브리핑 · 주택연금 계산기",
        "어린 쪽 68세 · 많은 쪽 73세 · 시세 7억 · 재건축", "들 수 있나", "매달", "가입 마감", "자녀 몫(90세)", "가입비",
        "자녀가 대신 갚는 돈은 없어요(비소구)", "blog.naver.com/rebuildingseoul")
    chk("공유 한 장에 PNG 공유·저장 버튼", pg.is_visible("#shareimg") and pg.is_visible("#saveimg"), "있음")
    png = pg.evaluate("""(()=>{const cv=document.createElement('canvas');return typeof HTMLCanvasElement.prototype.toBlob==='function'})()""")
    chk("PNG 만들기(canvas.toBlob) 가능", png, png)
    pg.click("#shx"); pg.wait_for_timeout(250)

    # 질문 주소 진입 · 옛 해시 주소
    ready(pg, BASE + "pension/q/h2/")
    chk("/q/h2/ 진입 = 입력 먼저 + 안내 띠", pg.is_visible("#inp") and "둘 다 떠나면 자녀에게 얼마 남나" in txt(pg, "#inMsg"), flat(pg, "#inMsg"))
    chk("/q/h2/ 제목·canonical", pg.title() == "둘 다 떠나면 자녀에게 얼마 남나 — 주택연금 계산기 2026"
        and pg.get_attribute("link[rel=canonical]", "href").endswith("/pension/q/h2/"),
        [pg.title(), pg.get_attribute("link[rel=canonical]", "href")])
    pg.click("#exf"); pg.click("#go"); pg.wait_for_timeout(450)
    chk("/q/h2/ → 결과 보기 → 자녀 몫 답 창", (not pg.is_hidden("#as")) and "자녀에게 얼마 남나" in txt(pg, "#asq"), txt(pg, "#asq"))
    ready(pg, BASE + "pension/#q-h2")
    pg.wait_for_timeout(300)
    chk("옛 해시 #q-h2 → /q/h2/", pg.url.endswith("/pension/q/h2/"), pg.url)

    # ───────── 7-5. 측정 ─────────
    example(pg)
    sizes = pg.evaluate("""(()=>{const m={};
      const walk=n=>{for(const c of n.childNodes){
        if(c.nodeType===3){const t=c.textContent.trim(); if(t){const s=Math.round(parseFloat(getComputedStyle(c.parentElement).fontSize)*10)/10; m[s]=(m[s]||0)+t.length;}}
        else if(c.nodeType===1 && c.offsetParent!==null) walk(c);} };
      walk(document.querySelector('.pg')); return m;})()""")
    tot = sum(sizes.values())
    small = {k: v for k, v in sizes.items() if float(k) < 13}
    measured["글자 크기 분포(글자 수)"] = sizes
    measured["13px 미만 비율(%)"] = round(sum(small.values()) / tot * 100, 1)
    measured["13px 미만 내역"] = small
    tapsmall = pg.evaluate("""(()=>{const bad=[];document.querySelectorAll('.pg button,.pg a,.pg input').forEach(e=>{
      if(e.offsetParent===null)return; const r=e.getBoundingClientRect();
      if(r.height<44||r.width<44) bad.push((e.className||e.tagName)+' '+Math.round(r.width)+'x'+Math.round(r.height));});return bad;})()""")
    measured["44px 미만 누르는 곳"] = tapsmall
    chk("결과 화면 13px 미만 글자는 그래프 축(12px)만", set(small.keys()) <= {"12"}, small)
    chk("44px 미만 누르는 곳 0개", not tapsmall, tapsmall)
    lm = pg.evaluate("[[...document.querySelectorAll('h1')].filter(e=>e.offsetParent!==null).length, document.querySelectorAll('main').length]")
    chk("랜드마크: 보이는 h1 1개·main 1개", lm == [1, 1], lm)

    # 콘솔·외부 요청·저장
    chk("콘솔·페이지 오류 0", not errs, errs)
    ext = [u for u in reqs if not u.startswith(BASE) and not u.startswith(FONT_CDN)]
    chk("외부 요청 0(글꼴 CDN 제외)", not ext, sorted(set(ext)))
    log.append(f"NOTE 공용 tokens.css의 Pretendard 글꼴 CDN(jsDelivr) 요청 {len({u for u in reqs if u.startswith(FONT_CDN)})}종 — bundam·v1과 같음, 추적 아님")
    st = pg.evaluate("[localStorage.length, sessionStorage.length, document.cookie]")
    chk("저장 0(localStorage·세션·쿠키)", st == [0, 0, ""], st)

    # ───────── axe-core (WCAG 2.2 AA) ─────────
    axe_res = None
    if AXE and os.path.exists(AXE):
        def run_axe(label, prep=None):
            example(pg)
            if prep:
                prep()
            pg.add_script_tag(path=AXE)
            r = pg.evaluate("""async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}});
              return r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,help:v.help,
                nodes:v.nodes.slice(0,3).map(n=>({t:n.target.join(' '),m:(n.failureSummary||'').split('\\n').slice(0,3).join(' / ')}))}));}""")
            chk(f"axe 위반 0 ({label})", not r, json.dumps(r, ensure_ascii=False))
            return r
        axe_res = {
            "결과 화면": run_axe("결과 화면"),
            "입력 화면": run_axe("입력 화면", prep=lambda: (pg.goto(URL), pg.wait_for_timeout(500))),
            "답 창(자녀 몫)": run_axe("답 창(자녀 몫)", prep=lambda: (pg.click('[data-ans="heir"]'), pg.wait_for_timeout(400))),
            "공유 한 장 창": run_axe("공유 한 장 창", prep=lambda: (pg.click(".band [data-card]"), pg.wait_for_timeout(400))),
            "질문 페이지 /q/h2/": run_axe("질문 페이지", prep=lambda: (pg.goto(BASE + "pension/q/h2/"), pg.wait_for_timeout(500))),
        }
        # 다크 모드도 같은 기준으로 본다(명도 대비 4.5:1 — 구현 지시서 6장)
        dkp = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR", color_scheme="dark")
        dkp.route(BASE + "**", serve)
        dkp.goto(URL); dkp.wait_for_timeout(600); dkp.click("#exf"); dkp.wait_for_timeout(200); dkp.click("#go"); dkp.wait_for_timeout(400)
        dkp.add_script_tag(path=AXE)
        rd = dkp.evaluate("""async()=>{const r=await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice']}});
          return r.violations.map(v=>({id:v.id,impact:v.impact,n:v.nodes.length,help:v.help,
            nodes:v.nodes.slice(0,3).map(n=>({t:n.target.join(' '),m:(n.failureSummary||'').split('\\n').slice(0,3).join(' / ')}))}));}""")
        chk("axe 위반 0 (다크 모드 결과 화면)", not rd, json.dumps(rd, ensure_ascii=False))
        axe_res["다크 모드 결과 화면"] = rd
        dkp.close()
        measured["axe 위반 수"] = {k: len(v) for k, v in axe_res.items()}
    else:
        log.append("NOTE axe-core 건너뜀 — --axe <axe.min.js 경로>를 줘야 WCAG 검사가 돈다")

    # ───────── 검수 스크린샷 ─────────
    if OUT:
        os.makedirs(OUT, exist_ok=True)
        ready(pg)
        pg.screenshot(path=f"{OUT}/01_입력화면.png", full_page=True)
        example(pg)
        pg.screenshot(path=f"{OUT}/02_결과_첫화면.png")
        pg.screenshot(path=f"{OUT}/03_결과_전체.png", full_page=True)
        pg.locator(".cards").screenshot(path=f"{OUT}/04_자녀몫_집값0퍼센트.png")
        chip(pg, "#main", "hg", "2")
        pg.locator(".cards").screenshot(path=f"{OUT}/05_자녀몫_집값2퍼센트.png")
        chip(pg, "#main", "hg", "0")
        pg.click('[data-ans="heir"]'); pg.wait_for_timeout(350)
        pg.screenshot(path=f"{OUT}/06_답창_자녀몫.png")
        pg.click("#asb [data-asmh]"); pg.wait_for_timeout(350)
        pg.locator("#asb .asm2").screenshot(path=f"{OUT}/07_답창_기준보기_펼침.png")
        pg.keyboard.press("Escape"); pg.wait_for_timeout(300)
        pg.click(".band [data-card]"); pg.wait_for_timeout(400)
        pg.locator(".scard").screenshot(path=f"{OUT}/08_공유_한장.png")
        pg.click("#shx"); pg.wait_for_timeout(250)
        ready(pg, BASE + "pension/q/h2/")
        pg.screenshot(path=f"{OUT}/09_질문페이지_q_h2.png")
        dk = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR", color_scheme="dark")
        dk.route(BASE + "**", serve)
        dk.goto(URL); dk.wait_for_timeout(600); dk.click("#exf"); dk.wait_for_timeout(200); dk.click("#go"); dk.wait_for_timeout(500)
        dk.screenshot(path=f"{OUT}/10_다크_결과_첫화면.png")
        dk.screenshot(path=f"{OUT}/11_다크_결과_전체.png", full_page=True)
        dk.close()
        json.dump(measured, open(f"{OUT}/화면값.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        if axe_res is not None:
            json.dump(axe_res, open(f"{OUT}/axe.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        log.append(f"NOTE 스크린샷·화면값 → {OUT}")
    b.close()

print("\n".join(log))
print("\n[측정] " + json.dumps(measured, ensure_ascii=False))
print("FAIL %d" % fails if fails else "ALL PASS")
sys.exit(1 if fails else 0)
