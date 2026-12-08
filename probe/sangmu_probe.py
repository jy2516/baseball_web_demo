"""한 번만 쓰는 조사용 스크립트 (4차): 퓨처스 상무 선수 명단·id를 어디서 얻는지. 확인 후 지워요."""
import json, re, sys
sys.path.insert(0, "scraper")
from kbo import Kbo, soup, cells, P
k = Kbo()
sm = k.get("/Etc/SiteMap.aspx")
links = sorted(set(re.findall(r'href="(/Futures/[^"#]+)"', sm)))
print("FUTURES LINKS", links)
for path in [l for l in links if "Record" in l or "Player" in l or "Team" in l][:12]:
    try:
        h = k.get(path); d = soup(h)
    except Exception as e:
        print("ERR", path, e); continue
    print("\n=====", path)
    for s in d.select("select"):
        print("  SELECT", s.get("id") or s.get("name"), [(o.get("value"), o.get_text(strip=True)) for o in s.find_all("option")][:20])
    for m in set(re.findall(r'url\s*:\s*"([^"]+)"', h)): print("  WS", m)
    for tr in d.select("table tbody tr")[:4]: print("  ROW", " | ".join(cells(tr)), [a.get("href") for a in tr.find_all("a")][:2])
    if "상무" in h:
        for m in list(re.finditer("상무", h))[:3]:
            print("  상무…", re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", h[max(0, m.start()-200):m.end()+200])))
# 선수 조회 이름 검색: 오늘 군보류된 정해영이 나오는지
h = k.get("/Player/Search.aspx")
h2 = k.postback("/Player/Search.aspx", h, {P + "hfSearchName": "정해영", P + "txtSearchPlayerName": "정해영", "__EVENTTARGET": P + "btnSearch"})
for tr in soup(h2).select("table tbody tr")[:5]: print("SEARCH 정해영", cells(tr), [a.get("href") for a in tr.find_all("a")])
print("search inputs", [i.get("name") for i in soup(h).select("input") if i.get("name")][:20])
