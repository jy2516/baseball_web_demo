"""한 번만 쓰는 조사용: 트레이드 공시 모양. 확인 후 지워요."""
import re, sys
sys.path.insert(0, "scraper")
from kbo import Kbo
k = Kbo()
for y in (2025, 2026):
    for sec in ("11", "12", "15"):
        r = k.ws("/ws/Player.asmx/GetTradeList", {"seasonId": y, "monthId": "0", "bdSc": sec, "teamName": "", "searchIf": "",
                 "pageNo": 1, "listCount": 20}, referer="/Player/Trade.aspx")
        for row in (r.get("rows") or [])[:12]:
            print("T", y, sec, " | ".join(re.sub(r"<[^>]+>", "", str(x.get("Text") or "")) for x in row.get("row", [])))
for nm in ("이상혁", "전미르"):
    for y in (2024, 2025, 2026):
        r = k.ws("/ws/Player.asmx/GetTradeList", {"seasonId": y, "monthId": "0", "bdSc": "0", "teamName": "", "searchIf": nm,
                 "pageNo": 1, "listCount": 20}, referer="/Player/Trade.aspx")
        for row in (r.get("rows") or []):
            print("N", nm, y, " | ".join(re.sub(r"<[^>]+>", "", str(x.get("Text") or "")) for x in row.get("row", [])))
