"""질문 페이지(/calc/pension/q/<id>/) + sitemap.xml 만들기 — 구현 지시서 4장.

실행(저장소 루트): python3 pension/build_q.py
  - 계산 질문(답 창이 있는 질문)마다 정적 페이지를 만든다. 글 질문은 블로그 글이 그 역할이라 만들지 않는다.
  - 각 페이지는 pension/index.html을 그대로 쓰고 <title>·description·canonical·og와 머리말만 바꾼다.
    (본문이 계산기 본체 그대로라 조건을 넣으면 그 질문의 답 창이 바로 열린다 — app.js의 window.JB_Q)
  - 페이지 설명은 새로 쓰지 않는다. 답 블록·칸 설명에 이미 있는 문장을 그대로 쓴다(아래 STATIC).
  - sitemap.xml에 질문 주소를 전부 넣는다. 색인 요청은 공개 뒤(사람이 한다).
"""
import os, re, json, datetime

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(HERE)
SITE = "https://rebuildingseoul.github.io/calc/"
PAGE = SITE + "pension/"

# 질문 지도는 model.js 하나가 원본이다(여기서 다시 적지 않는다).
def questions():
    src = open(os.path.join(HERE, "model.js"), encoding="utf-8").read()
    body = src[src.index("var Q = ["):src.index('].map(function (a)')]
    rows = re.findall(r'\["([A-J]\d+)","([A-J])","(.*?)","(P\d)",(null|"[a-z]+"),"(\w+)"\]', body)
    return [dict(id=r[0], g=r[1], q=r[2], p=r[3], scr=None if r[4] == "null" else r[4].strip('"'), post=r[5]) for r in rows]

# 답 화면별 한 문장 — 전부 시제품 v4.2에 이미 있는 문장이다(blocks.js의 why · app.js의 칸 설명 · MEMO).
# 새 문장을 쓰지 않는다. 예시 값 숫자가 들어간 부분은 넣지 않는다.
STATIC = {
    "elig": "기준은 시세 말고 공시가격이에요.",
    "pay": "부부 중 어린 쪽 나이로 정해져요.",
    "dead": "마감 전 가입만 가능해요.",
    "heir": "대출이 집값을 넘어도 자녀가 갚지 않아요(비소구 · 밀린 세금 등 일부 예외).",
    "cost": "매달 내는 돈은 없어요. 이자·보증료는 대출잔액에 쌓여요.",
    "delay": "늦추면 매달 더 받지만, 못 받은 돈을 따라잡는 데 오래 걸려요.",
    "quit": "그만두면 대출잔액을 갚아야 해요. 같은 집은 3년간 다시 들기 어려워요(집값이 많이 오르지 않았으면 예외).",
    "lump": "한 번에 꺼낼 수 있는 최대 금액이 정해져 있어요. 꺼내면 월액이 줄어요.",
    "keep": "어느 쪽이 낫다는 판정이 아니에요. 생활비가 필요한지, 집을 남기고 싶은지에 따라 달라요.",
    "trust": "신탁방식은 자녀 동의 없이 배우자가 그대로 이어받아요. 저당권방식은 자녀 등 동의를 받아 집을 배우자 명의로 옮겨야 해요.",
    "life": "부부 모두 1년 넘게 비우면 지급이 정지되고 갚아야 할 수 있어요(입원 등 예외). 이사는 집을 바꿔 계속 받아요.",
}
TAIL = "우리 집 조건을 넣으면 바로 그 답으로 가요."

# 질문 페이지에서 바꿀 상대 경로(/calc/pension/ → /calc/pension/q/<id>/, 두 칸 더 깊다)
REPATH = [
    ('href="../tokens.css"', 'href="../../../tokens.css"'),
    ('href="../assets/', 'href="../../../assets/'),
    ('src="../assets/', 'src="../../../assets/'),
    ('url(../assets/', 'url(../../../assets/'),
    ('src="engine.js"', 'src="../../engine.js"'),
    ('src="model.js"', 'src="../../model.js"'),
    ('src="blocks.js"', 'src="../../blocks.js"'),
    ('src="app.js"', 'src="../../app.js"'),
]


def esc(t):
    return (t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
             .replace('"', "&quot;").replace("'", "&#39;"))


def build():
    base = open(os.path.join(HERE, "index.html"), encoding="utf-8").read()
    qs = [q for q in questions() if q["scr"]]
    made = []
    for q in qs:
        desc = STATIC[q["scr"]] + " " + TAIL
        title = q["q"] + " — 주택연금 계산기 2026"
        url = PAGE + "q/" + q["id"].lower() + "/"
        s = base
        for a, b in REPATH:
            s = s.replace(a, b)
        s = s.replace("<title>주택연금 계산기 2026 — 월 수령액·가입 마감·자녀 몫</title>", "<title>%s</title>" % esc(title))
        s = re.sub(r'<meta name="description" content="[^"]*">', '<meta name="description" content="%s">' % esc(desc), s, count=1)
        s = re.sub(r'<link rel="canonical" href="[^"]*">', '<link rel="canonical" href="%s">' % url, s, count=1)
        s = s.replace('<meta property="og:title" content="주택연금 계산기 2026 — 월 수령액·가입 마감·자녀 몫">',
                      '<meta property="og:title" content="%s">' % esc(title))
        s = re.sub(r'<meta property="og:description" content="[^"]*">', '<meta property="og:description" content="%s">' % esc(desc), s, count=1)
        s = s.replace('<meta property="og:url" content="%s">' % PAGE, '<meta property="og:url" content="%s">' % url)
        # 머리말: 질문 제목(h1) + 한 문장 설명. 그 아래는 계산기 본체 그대로.
        s = s.replace('<h1 class="ih">우리 집 조건부터 알려 주세요</h1>\n    <p class="l">나이와 시세 2칸만 넣으면 바로 볼 수 있어요. 나머지는 모르면 그대로 두세요.</p>',
                      '<h1 class="ih">%s</h1>\n    <p class="qlead">%s</p>\n    <p class="l">나이와 시세 2칸만 넣으면 바로 볼 수 있어요. 나머지는 모르면 그대로 두세요.</p>'
                      % (esc(q["q"]), esc(desc)))
        s = s.replace('<script src="../../engine.js"></script>',
                      '<script>window.JB_Q="%s";</script>\n<script src="../../engine.js"></script>' % q["id"])
        d = os.path.join(HERE, "q", q["id"].lower())
        os.makedirs(d, exist_ok=True)
        open(os.path.join(d, "index.html"), "w", encoding="utf-8").write(s)
        made.append(url)
    return qs, made


def sitemap(urls):
    today = datetime.date.today().isoformat()
    lines = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for u, d in [(SITE, "2026-12-03"), (SITE + "bundam/", "2026-12-03"), (PAGE, today)]:
        lines.append("  <url><loc>%s</loc><lastmod>%s</lastmod></url>" % (u, d))
    for u in urls:
        lines.append("  <url><loc>%s</loc><lastmod>%s</lastmod></url>" % (u, today))
    lines.append("</urlset>")
    open(os.path.join(REPO, "sitemap.xml"), "w", encoding="utf-8").write("\n".join(lines) + "\n")


if __name__ == "__main__":
    qs, urls = build()
    sitemap(urls)
    print("질문 페이지 %d개 (계산 질문만, 전체 질문 %d개 중)" % (len(urls), len(questions())))
    print("sitemap.xml %d개 주소" % (len(urls) + 3))
    for u in urls:
        print("  ", u)
