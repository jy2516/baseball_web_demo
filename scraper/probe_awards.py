import sys, json; sys.path.insert(0, "scraper")
import kbo
from pathlib import Path
k = kbo.Kbo()
aw = kbo.collect_awards(k)
print("수상", len(aw), aw[:3], aw[-3:])
by = kbo.match_awards(Path("data"), aw)
print("매칭 선수", len(by)); print(json.dumps({i: by[i] for i in list(by)[:8]}, ensure_ascii=False))
for name in ["오지환", "양의지", "김도영", "구자욱", "최정"]:
    ids = [i for i, x in json.load(open("data/index.json"))["players"].items() if x["name"] == name]
    print(name, [by.get(i) for i in ids])
for path in ["/Futures/Top/North.aspx", "/Futures/Top/South.aspx"]:
    d = kbo.soup(k.get(path)); print("=====", path)
    for s in d.select("select"): print("  SELECT", s.get("name"), [o.get("value") for o in s.find_all("option")][:6])
    for i, t in enumerate(d.find_all("table")[:4]):
        for tr in t.select("tr")[:4]: print("   ", i, " | ".join(c.get_text(" ", strip=True) for c in tr.find_all(["td","th"]))[:200])
    for h in d.select("h4, h5, .tit, strong")[:12]: print("  H", h.get_text(" ", strip=True)[:60])
