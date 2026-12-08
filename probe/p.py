"""한 번만 쓰는 조사용: 박명근(LG, 2026-04-29 군보류)이 KBO 어디에 어떻게 나오는지. 확인 후 지워요."""
import re, sys
sys.path.insert(0, "scraper")
from kbo import Kbo, soup, cells, P
k = Kbo()
h = k.get("/Player/Search.aspx")
for nm in ["박명근", "정해영"]:
    h2 = k.postback("/Player/Search.aspx", h, {P + "txtSearchPlayerName": nm, "__EVENTTARGET": P + "btnSearch"})
    for tr in soup(h2).select("table tbody tr")[:5]: print("SEARCH", nm, cells(tr), [a.get("href") for a in tr.find_all("a")])
pid = None
r = k.s.post("https://www.koreabaseball.com/ws/Controls.asmx/GetSearchPlayer", data={"name": "박명근"}, timeout=30)
print("GSP", r.status_code, r.text[:600])
m = re.search(r"(\d{5})", r.text)
for p in ([m.group(1)] if m else []) + ["51702", "52109"]:
    for path in [f"/Record/Player/PitcherDetail/Basic.aspx?playerId={p}", f"/Futures/Player/PitcherDetail.aspx?playerId={p}"]:
        try:
            d = soup(k.get(path))
            info = " | ".join(li.get_text(" ", strip=True) for li in d.select(".player_info li, .player_basic li"))[:400]
            print("PAGE", path, info)
            for t in d.find_all("table"):
                if t.find("thead") and "팀명" in t.find("thead").get_text():
                    print("   TEAMS", [c[:3] for c in (cells(tr) for tr in t.select("tbody tr"))][:6])
        except Exception as e:
            print("ERR", path, e)
# 상무 퓨처스 기록 목록 (투수): 팀 SM으로 골라 이름 찾기
for pg in ["/Futures/Player/Pitcher.aspx", "/Futures/Player/Hitter.aspx"]:
    try:
        h = k.get(pg); d = soup(h)
        sel = d.select_one("select[id$=ddlTeam]")
        h2 = k.postback(pg, h, {sel["name"]: "SM", "__EVENTTARGET": sel["name"]})
        d2 = soup(h2); rows = [cells(tr)[:3] for tr in d2.select("table tbody tr")]
        print("REC", pg, len(rows), rows[:40])
        print("  pager", [a.get_text(strip=True) for a in d2.select(".paging a")][:10])
    except Exception as e:
        print("ERR", pg, e)
