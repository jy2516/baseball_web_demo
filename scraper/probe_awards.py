import sys; sys.path.insert(0, "scraper")
import kbo, re
k = kbo.Kbo()
for path in ["/Player/Awards/PlayerPrize.aspx", "/Player/Awards/GoldenGlove.aspx", "/Player/Awards/DefensePrize.aspx", "/Player/Awards/SeriesPrize.aspx"]:
    html = k.get(path); d = kbo.soup(html)
    print("=====", path, len(html))
    for a in d.select("a[href*='/Player/Awards/']"):
        print("  LINK", a.get_text(" ", strip=True), a["href"])
    for s in d.select("select"):
        print("  SELECT", s.get("name"), [o.get("value") for o in s.find_all("option")][:8], "...", len(s.find_all("option")))
    for i, t in enumerate(d.find_all("table")):
        print("  TABLE", i, t.get("class"), "| head:", t.find("thead").get_text(" | ", strip=True) if t.find("thead") else None)
        for tr in t.select("tr")[:6]:
            print("    ROW", " | ".join(c.get_text(" ", strip=True) for c in tr.find_all(["td", "th"]))[:300], [a["href"] for a in tr.select("a[href]")][:3])
    for div in d.select("[class*=tab] a, ul.tab li, .tab-depth2 a")[:20]:
        print("  TAB", div.get_text(" ", strip=True), div.get("href"))
