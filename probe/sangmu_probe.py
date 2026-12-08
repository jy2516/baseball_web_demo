"""한 번만 쓰는 조사용 스크립트: 상무 선수의 원소속팀을 KBO 공식 사이트 어디서 알 수 있는지 확인해요. 확인 후 지워요."""
import re, sys, time, pathlib
sys.path.insert(0, "scraper")
from kbo import Kbo, soup, cells, P, BASE
k = Kbo()
OUT = pathlib.Path("probe_out"); OUT.mkdir(exist_ok=True)
def save(name, html): (OUT / name).write_text(html, encoding="utf-8")
def opts(doc):
    for s in doc.select("select"):
        print("  SELECT", s.get("name"), [(o.get("value"), o.get_text(strip=True)) for o in s.find_all("option")][:40])
def rows(doc, n=60, pat=None):
    for tr in doc.select("table tr")[:400]:
        c = cells(tr); a = tr.find("a")
        t = " | ".join(c)
        if pat and not re.search(pat, t): continue
        print("  ROW", t, a.get("href") if a else "")
        n -= 1
        if n <= 0: break
def page(path, name, **kw):
    print(f"\n===== {path}")
    try:
        html = k.get(path); save(name, html); d = soup(html); opts(d); rows(d, **kw); return html
    except Exception as e:
        print("  ERR", e)

# 1) 선수 조회: 팀 목록에 상무가 있는지
page("/Player/Search.aspx", "search.html", n=5)
# 2) 선수 이동 현황: 구분(군보류·군제대 등)과 최근 줄
h = page("/Player/Trade.aspx", "trade.html", n=80)
if h:
    d = soup(h)
    for s in d.select("select"):
        for o in s.find_all("option"):
            if re.search("군", o.get_text()):
                print(f"\n--- Trade 필터 {s.get('name')}={o.get('value')} ({o.get_text(strip=True)})")
                try:
                    h2 = k.postback("/Player/Trade.aspx", h, {s["name"]: o["value"], "__EVENTTARGET": s["name"]})
                    save(f"trade_{o.get('value')}.html", h2); rows(soup(h2), n=80)
                except Exception as e: print("  ERR", e)
# 3) 퓨처스 팀 순위·기록 페이지: 상무 팀 코드
page("/Futures/TeamRank/Edu.aspx", "futures_rank.html", n=20, pat="상무")
page("/Futures/Main.aspx", "futures_main.html", n=10, pat="상무")
page("/Futures/Record/Hitter.aspx", "futures_hitter.html", n=10)
# 4) 이번에 입대한 정해영(KIA, 50662): 선수 조회·퓨처스 페이지에 소속이 어떻게 나오는지
for path, nm in [("/Record/Player/PitcherDetail/Basic.aspx?playerId=50662", "jhy_basic.html"),
                 ("/Futures/Player/PitcherDetail.aspx?playerId=50662", "jhy_fut.html")]:
    print(f"\n===== {path}")
    try:
        html = k.get(path); save(nm, html); d = soup(html)
        for sel in ["[id$=lblName]", "[id$=lblTeam]", ".player_basic", ".player_info"]:
            for x in d.select(sel)[:3]: print("  ", sel, x.get_text(" ", strip=True)[:400])
        for img in d.select("img")[:15]:
            if "emblem" in (img.get("src") or "").lower() or "logo" in (img.get("src") or "").lower(): print("  IMG", img.get("src"))
    except Exception as e: print("  ERR", e)
