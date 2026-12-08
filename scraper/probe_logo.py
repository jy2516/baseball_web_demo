# 임시: KBO 공식 사이트의 구단 로고 파일 종류·크기 확인용 (확인 후 지워요)
import re, os, io, requests
from PIL import Image
H = {"User-Agent": "Mozilla/5.0"}
BASE = "https://www.koreabaseball.com"
CDN = "https://6ptotvmi5753.edge.naverncp.com/KBO_IMAGE/KBOHome/resources/images/emblem/"
os.makedirs("probe", exist_ok=True)
found = set()
for path in ["/", "/Schedule/Schedule.aspx", "/Record/TeamRank/TeamRankDaily.aspx", "/Player/Register.aspx",
             "/Kbo/League/TeamInfo.aspx", "/Kbo/BI/Emblem.aspx", "/Etc/SiteMap.aspx"]:
    try:
        t = requests.get(BASE + path, headers=H, timeout=20).text
        for u in re.findall(r"""(?:src|href|url\()=?["']?([^"' )>]+\.(?:png|svg|gif|jpg))""", t, re.I):
            if re.search(r"emblem|logo|team", u, re.I):
                found.add(u if u.startswith("http") else ("https:" + u if u.startswith("//") else BASE + u))
    except Exception as e:
        print("page fail", path, e)
codes = ["LG", "OB", "HT", "SS", "LT", "HH", "SK", "NC", "KT", "WO"]
for sub in ["regular/2026", "regular/2025", "regular/2024", "regular/2022", "regular/fixed", "big", "large", "svg", ""]:
    for c in codes:
        for ext in ["png", "svg"]:
            found.add(f"{CDN}{sub + '/' if sub else ''}{c}.{ext}")
            found.add(f"{CDN}{sub + '/' if sub else ''}emblem_{c}.{ext}")
for u in sorted(found):
    try:
        r = requests.get(u, headers=H, timeout=20)
        if r.status_code != 200 or len(r.content) < 200:
            continue
        info = ""
        if u.lower().endswith(".svg"):
            info = "svg"
        else:
            im = Image.open(io.BytesIO(r.content)); info = f"{im.size} {im.mode}"
        print("OK", u, len(r.content), info)
        name = re.sub(r"[^A-Za-z0-9._-]", "_", u.split("images/")[-1].split("//")[-1])[-90:]
        open("probe/" + name, "wb").write(r.content)
    except Exception as e:
        pass
