"""한 번만 쓰는 조사용 스크립트 (2차): 선수 이동 현황 '군보류'와 상무 선수 페이지. 확인 후 지워요."""
import re, sys
sys.path.insert(0, "scraper")
from kbo import Kbo, soup, cells, BASE
k = Kbo()
def grep(html, pat, w=220, n=25):
    for m in list(re.finditer(pat, html))[:n]:
        s = html[max(0, m.start()-w):m.end()+w].replace("\n", " ")
        print("   …", re.sub(r"\s+", " ", s))
h = k.get("/Player/Trade.aspx")
d = soup(h)
for s in d.select("select"): print("SELECT", s.attrs)
for b in d.select("input, a[id*=btn], button")[:30]: print("INPUT", {x: b.get(x) for x in ("type", "name", "id", "value", "onclick", "href")})
print("SCRIPTS:"); grep(h, r"(ajax|\.asmx|Ws|getJSON|\$\.post|url\s*:)", 300, 20)
