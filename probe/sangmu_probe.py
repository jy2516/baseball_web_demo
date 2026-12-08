"""한 번만 쓰는 조사용 스크립트 (3차): 선수 이동 현황 API의 '군보류' 기록. 확인 후 지워요."""
import json, re, sys
sys.path.insert(0, "scraper")
from kbo import Kbo, soup, cells
k = Kbo()
d = soup(k.get("/Player/Trade.aspx"))
print("SECTIONS", [(o.get("value"), o.get_text(strip=True)) for o in d.select("#selSection option")])
first = None
for y in (2024, 2025, 2026):
    for sec in ("2", "3"):
        rows, page = [], 1
        while page < 15:
            r = k.ws("/ws/Player.asmx/GetTradeList", {"seasonId": y, "monthId": "0", "bdSc": sec, "teamName": "",
                     "searchIf": "", "pageNo": page, "listCount": 20}, referer="/Player/Trade.aspx")
            got = r.get("rows") or []
            if page == 1 and y == 2025 and sec == "2": print("RAW SAMPLE", json.dumps(r, ensure_ascii=False)[:1500])
            rows += got
            if len(got) < 20: break
            page += 1
        print(f"\n== {y} 항목 {sec}: {len(rows)}줄")
        for row in rows:
            vals = [re.sub(r"<[^>]+>", "", str(c.get("Text", c))) for c in row.get("row", [])]
            links = re.findall(r"playerId=(\d+)", json.dumps(row))
            print("  ", " | ".join(vals), links)
            if links and not first and y == 2025: first = links[0]
# 2025년 군보류 선수 한 명의 퓨처스 페이지: 지금 소속이 어떻게 나오는지
if first:
    for kind in ("PitcherDetail", "HitterDetail"):
        try:
            h = k.get(f"/Futures/Player/{kind}.aspx?playerId={first}")
            for m in re.finditer(r"(상무|국군체육부대|팀명)", h):
                print("  FUT", kind, re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", h[max(0, m.start()-150):m.end()+150])))
        except Exception as e:
            print("  ERR", e)
