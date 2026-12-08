"""한 번만 쓰는 조사용: 상무 엠블럼 주소. 확인 후 지워요."""
import re, sys, requests
sys.path.insert(0, "scraper")
from kbo import Kbo, soup, P
k = Kbo()
B = "https://6ptotvmi5753.edge.naverncp.com/KBO_IMAGE/"
h = k.get("/Futures/Player/Register.aspx")
print("IMGS", sorted(set(re.findall(r'(?:src|data-src)="([^"]*emblem[^"]*)"', h)))[:40])
h2 = k.postback("/Futures/Player/Register.aspx", h, {P + "hfSearchTeam": "SM", P + "btnCalendarSelect": ""})
print("IMGS2", sorted(set(re.findall(r'(?:src|data-src)="([^"]*emblem[^"]*)"', h2)))[:40])
for u in ["KBOHome/resources/images/emblem/regular/%d/SM.png" % y for y in range(2019, 2027)] + \
         ["emblem/regular/%d/emblem_SM.png" % y for y in (2025, 2026)] + ["emblem/regular/%d/emblemF_SM.png" % y for y in (2024, 2025, 2026)] + \
         ["KBOHome/resources/images/emblem/futures/SM.png", "emblem/futures/SM.png"]:
    r = requests.get(B + u, timeout=20)
    print("TRY", u, r.status_code, r.headers.get("content-type"), len(r.content))
