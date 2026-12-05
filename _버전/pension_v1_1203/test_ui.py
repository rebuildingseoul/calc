# 화면 검사(P1~P10) + 검수 스크린샷 4장.
# 실행(저장소 루트): ~/blog-work/pwvenv/bin/python pension/test_ui.py <검수 폴더>
#   서버를 띄우지 않는다 — Playwright가 http://calc.test/ 요청을 저장소 파일로 바로 돌려준다.
# 기준 연월은 브라우저 시계 — P6은 그 달 기준 값을 본다(2026-12면 2.2년, 2026-11이면 2.3년).
import sys, re
from playwright.sync_api import sync_playwright

OUT = sys.argv[1] if len(sys.argv) > 1 else None
import os, mimetypes
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE = "http://calc.test/"
URL = BASE + "pension/"


def serve(route):
    u = route.request.url.split("?")[0][len(BASE):]
    f = os.path.join(ROOT, u + ("index.html" if u.endswith("/") or u == "" else ""))
    if not os.path.isfile(f):
        return route.fulfill(status=404, body="")
    route.fulfill(status=200, body=open(f, "rb").read(), content_type=mimetypes.guess_type(f)[0] or "application/octet-stream")
fails, log = 0, []


def chk(name, cond, got):
    global fails
    if not cond:
        fails += 1
    log.append(f"{'PASS' if cond else 'FAIL'} {name}: {got}")


def reset(pg):
    pg.goto(URL)
    pg.wait_for_function("window.PensionEngine && document.getElementById('waiting')")
    pg.wait_for_timeout(300)


def chip(pg, group, v):
    pg.click(f"#{group} .chip[data-v='{v}']")


def txt(pg, sel):
    return pg.inner_text(sel)


with sync_playwright() as p:
    b = p.chromium.launch()
    pg = b.new_page(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="ko-KR")
    errs, reqs = [], []
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    pg.on("request", lambda r: reqs.append(r.url))
    pg.route(BASE + "**", serve)

    # P1 + D1 스크린샷
    reset(pg); pg.fill("#ayY", "65"); pg.fill("#S", "6"); chip(pg, "pubMode", "le")
    chk("P1 65세 6억", "151.7" in txt(pg, "#heroV") and "약" not in txt(pg, "#heroV"), txt(pg, "#heroV"))
    chk("D1 가능", txt(pg, "#d1v").strip() == "가능", txt(pg, "#d1v"))
    if OUT:
        pg.locator("#d1").screenshot(path=f"{OUT}/01_D1판정_65세6억.png")

    # P2
    pg.fill("#S", "3"); a = txt(pg, "#heroV"); pg.fill("#ayY", "75"); bb = txt(pg, "#heroV")
    chk("P2 65세3억/75세3억", "75.8" in a and "114.3" in bb, [a, bb])

    # P3
    pg.fill("#ayY", "70"); pg.fill("#S", "11"); a = txt(pg, "#heroV"); pg.fill("#S", "12"); bb = txt(pg, "#heroV")
    chk("P3 70세 11억/12억", "338.6" in a and "341.4" in bb, [a, bb])

    # P4 + 천장 스크린샷
    pg.fill("#ayY", "75"); pg.fill("#S", "15")
    d2 = txt(pg, "#d2l")
    chk("P4 금액", "366.6" in txt(pg, "#heroV"), txt(pg, "#heroV"))
    chk("수정① 천장 1억당 = 반영 10억 기준 36.7", "반영된 10억 원 기준 1억당 약 36.7만 원" in txt(pg, "#heroN"), txt(pg, "#heroN"))
    chk("P4 D2 12억 초과 3억", "12억 원 초과분 3억 원" in d2, d2)
    chk("P4 D2 10억부터·5억 미반영", "10억 원 칸부터" in d2 and "사실상 5억 원어치" in d2, d2)
    if OUT:
        box = pg.evaluate("(() => { const a = document.getElementById('hero').getBoundingClientRect(), b = document.getElementById('d2').getBoundingClientRect(); return {y: a.top + scrollY - 8, h: b.bottom - a.top + 16}; })()")
        pg.screenshot(path=f"{OUT}/02_P4천장_75세15억.png", full_page=True, clip={"x": 0, "y": box["y"], "width": 390, "height": box["h"]})

    # P5
    pg.fill("#ayY", "80"); pg.fill("#S", "9"); a = txt(pg, "#heroV"); pg.fill("#S", "12"); bb = txt(pg, "#heroV")
    chk("P5 80세 9억/12억", "406.0" in a and "406.0" in bb, [a, bb])

    # P6 (생년월 1957-06)
    reset(pg); pg.fill("#byY", "1957-06"); pg.fill("#S", "6"); chip(pg, "pubMode", "le")
    chip(pg, "reb", "y"); chip(pg, "stage", "permit"); pg.fill("#passYM", "2026-07")
    d = txt(pg, "#dl1b") + " | " + txt(pg, "#dl1s")
    chk("P6 관리처분까지(이번 달 기준)", re.search(r"약 2\.[23]년 뒤 — 2029년 [1-3]월쯤", d) is not None and re.search(r"그때 7[12]세", d) is not None, d)
    chk("D4·D5 안내 표시", pg.is_visible("#d45"), pg.is_visible("#d45"))
    chk("수정⑤ D1 재건축 줄", "재건축 단계: 관리처분인가 전 — 가능(마감선 아래 확인)" in txt(pg, "#d1why") and txt(pg, "#d1v").strip() == "가능", txt(pg, "#d1v") + " / " + txt(pg, "#d1why").replace("\n", " · "))
    if OUT:
        pg.locator("#d1").screenshot(path=f"{OUT}/05_D1재건축_사업시행인가.png")

    # P7
    reset(pg); pg.fill("#ayY", "65"); pg.fill("#S", "6"); chip(pg, "pubMode", "gt")
    chk("P7 공시 초과", txt(pg, "#d1v").strip() == "어려움" and "부부 합산 공시가격 12억 원 초과" in txt(pg, "#d1why"), txt(pg, "#d1v") + " / " + txt(pg, "#d1why"))

    # P8 + 마감선 2개 스크린샷(5%)
    reset(pg); pg.fill("#ayY", "65"); pg.fill("#S", "6"); chip(pg, "pubMode", "num"); pg.fill("#pub", "10")
    res = []
    for v in ["0", "3", "5", "7"]:
        chip(pg, "rate", v); res.append(txt(pg, "#dl2b"))
    chk("P8 0/3/5/7%", "넘지 않음" in res[0] and "약 6.2년" in res[1] and "약 3.7년" in res[2] and "약 2.7년" in res[3], res)
    chip(pg, "reb", "y"); chip(pg, "stage", "permit"); pg.fill("#passYM", "2026-07"); chip(pg, "rate", "5")
    chk("P8+ 진짜 마감 강조", "더 빠른 쪽" in txt(pg, "#d3real"), txt(pg, "#d3real"))
    if OUT:
        pg.locator("#d3").screenshot(path=f"{OUT}/03_P8마감선2개_5퍼센트.png")

    # P9 + 나이 차 스크린샷
    reset(pg); pg.fill("#ayY", "65"); pg.fill("#ayO", "75"); pg.fill("#S", "3"); chip(pg, "pubMode", "le")
    d6 = txt(pg, "#d6t")
    chk("P9 나이 차", "114.3만 원" in d6 and "75.8만 원" in d6 and "차이 38.5만 원" in d6, d6)
    if OUT:
        pg.locator("#d6").screenshot(path=f"{OUT}/04_P9나이차_65세75세3억.png")

    # P10: 65세·3억, 마감선 약 10년(공시 10억 + 상승률 직접 1.84%)
    reset(pg); pg.fill("#ayY", "65"); pg.fill("#S", "3"); chip(pg, "pubMode", "num"); pg.fill("#pub", "10"); pg.fill("#rateIn", "1.84")
    rows = pg.eval_on_selector_all("#yr tbody tr", "rs => rs.map(r => r.innerText.replace(/\\s+/g, ' '))")
    chk("수정② 표 설명 가정 한 줄", "공시가격 칩은 마감선 계산에만 쓰고, 이 표의 시세에는 반영하지 않습니다" in txt(pg, "#yrNote"), txt(pg, "#yrNote"))
    chk("수정③ 오차 방향 한 줄", "HF 예상연금조회보다 최대 1천 원 적게 나올 수 있습니다" in pg.text_content("details .f"), "접힌 계산 방법(text_content)")
    chk("수정④ 체크 3줄 문구", all(k in txt(pg, ".check") for k in ["공동상속인 동의 없이", "250만 원까지 압류가 금지", "건강보험료 소득에 잡히지 않아요", "은퇴 뒤 지역가입자라면, 집(재산)에 매겨지는 보험료는 주택연금과 상관없이 그대로 냅니다"]), txt(pg, ".check")[:80])
    chk("P10 표 65세 75.8 … 75세 114.3", len(rows) >= 11 and "65세 75.8만 원" in rows[0] and any("75세 114.3만 원" in r for r in rows), [txt(pg, "#dl2b"), rows[:1], rows[-1:], len(rows)])

    # 공통: 콘솔 오류·외부 요청·URL 파라미터·저장
    chk("콘솔 오류 0", not errs, errs)
    font = "https://cdn.jsdelivr.net/gh/orioncactus/pretendard@"
    ext = [u for u in reqs if not u.startswith(BASE) and not u.startswith(font)]
    chk("외부 요청 0(글꼴 CDN 제외)", not ext, ext)
    nf = len({u for u in reqs if u.startswith(font)})
    log.append(f"NOTE 공용 tokens.css의 Pretendard 글꼴 CDN(jsDelivr) 요청 {nf}종 — bundam과 같음, 추적 아님")
    chk("URL 파라미터 0", "?" not in pg.url, pg.url)
    st = pg.evaluate("[localStorage.length, sessionStorage.length, document.cookie]")
    chk("저장 0", st == [0, 0, ""], st)
    b.close()

print("\n".join(log))
print("FAIL %d" % fails if fails else "ALL PASS")
sys.exit(1 if fails else 0)
