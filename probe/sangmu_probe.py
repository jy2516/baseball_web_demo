"""한 번만 쓰는 조사용 스크립트 (5차): 퓨처스 등록 현황(상무) 모양. 확인 후 지워요."""
import re, sys
sys.path.insert(0, "scraper")
from kbo import Kbo, soup, cells, P
k = Kbo()
PG = "/Futures/Player/Register.aspx"
h = k.get(PG); d = soup(h)
print("HIDDEN", [(i.get("name"), (i.get("value") or "")[:30]) for i in d.select("input[type=hidden]") if "VIEWSTATE" not in (i.get("name") or "")])
for a in d.select("[id*=Team] a, .teams a, ul.tab a, a[onclick]")[:20]: print("TAB", a.get("href"), a.get("onclick"), a.get_text(strip=True))
for li in d.select("li[data-id]")[:15]: print("LI", li.get("data-id"), li.get_text(strip=True))
h2 = k.postback(PG, h, {P + "hfSearchTeam": "SM", P + "btnCalendarSelect": ""}); d2 = soup(h2)
print("AS_OF", (d2.select_one("[id$=hfSearchDate]") or {}).get("value"), "TEAM", (d2.select_one("[id$=hfSearchTeam]") or {}).get("value"))
for t in d2.find_all("table"):
    head = t.find("thead").get_text(" ", strip=True) if t.find("thead") else ""
    trs = t.select("tbody tr")
    print("TABLE", head, len(trs))
    for tr in trs[:40]:
        print("   ", " | ".join(cells(tr)), [a.get("href") for a in tr.find_all("a")])
