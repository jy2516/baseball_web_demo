"""[UX-11] 카톡 등 공유 미리보기용 작은 페이지 만들기 (배포 때 실행).
사이트는 #/... 주소라 카톡이 어느 화면이든 같은 미리보기만 보여 줌.
그래서 선수·구단마다 /s/p/<id>.html, /s/t/<code>.html을 만들어 미리보기 정보(이름·핵심 기록)를 넣고,
사람이 열면 바로 원래 화면(#/records/...)으로 넘김. 데이터에 없는 값은 쓰지 않음 [DATA-00].
사용: python3 scripts/share_pages.py data _site
"""
import json, os, re, sys, html

SITE = 'https://qrunkbo.com'
OG = f'{SITE}/assets/og-qrun.png'  # 큐런 로고(크림 바탕). 구단 미리보기, 사진 없는 선수
data, out = sys.argv[1], sys.argv[2]

# 구단 이름은 js/data.js의 TEAMS에서
src = open(os.path.join(os.path.dirname(__file__), '..', 'js', 'data.js'), encoding='utf-8').read()
FULL = dict(re.findall(r"code:'(\w+)',\s*name:'[^']*',\s*full:'([^']+)'", src))


def page(path, title, desc, image, target):
    e = lambda s: html.escape(s, quote=True)
    img = f'<meta property="og:image" content="{e(image)}">' if image else ''
    body = f'''<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
<title>{e(title)}</title>
<meta property="og:type" content="website"><meta property="og:site_name" content="큐런 Qrun">
<meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:url" content="{SITE}/{path}">{img}
<meta name="description" content="{e(desc)}"><meta name="robots" content="noindex">
<link rel="canonical" href="{SITE}/{target}">
<meta http-equiv="refresh" content="0; url=/{target}">
<script>location.replace('/{target}')</script>
</head><body><a href="/{target}">{e(title)}</a></body></html>'''
    p = os.path.join(out, path)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'w', encoding='utf-8').write(body)


def num(v, f):
    return None if v is None or v == '' else f(v)


def player_desc(p):
    ss = p.get('seasons') or []
    if not ss:
        return ''
    y = ss[-1].get('y')
    same = [s for s in ss if s.get('y') == y]
    s = next((x for x in same if x.get('level') == '1군'), same[-1])
    parts = [f"{y} {s.get('level') or ''}".strip()]
    if p.get('pos') == '투수':
        if s.get('ERA') is not None: parts.append(f"평균자책점 {s['ERA']:.2f}")
        if s.get('W') is not None and s.get('L') is not None: parts.append(f"{s['W']}승 {s['L']}패")
        if (s.get('SV') or 0) >= 10: parts.append(f"{s['SV']}세이브")
        if (s.get('HLD') or 0) >= 10: parts.append(f"{s['HLD']}홀드")
        if s.get('SO') is not None: parts.append(f"{s['SO']}탈삼진")
    else:
        if s.get('AVG') is not None: parts.append(f"타율 {s['AVG']:.3f}")
        if s.get('HR') is not None: parts.append(f"{s['HR']}홈런")
        if s.get('RBI') is not None: parts.append(f"{s['RBI']}타점")
        if s.get('ops') is not None: parts.append(f"OPS {s['ops']:.3f}")
    return ' · '.join(parts) if len(parts) > 1 else ''


try:
    YEAR = json.load(open(os.path.join(data, 'league.json'), encoding='utf-8')).get('season') or ''
except (OSError, ValueError):
    YEAR = ''
n = 0
for code in sorted(os.listdir(os.path.join(data, 'teams'))):
    d = os.path.join(data, 'teams', code)
    full = FULL.get(code, '')
    try:
        t = json.load(open(os.path.join(d, 'team.json'), encoding='utf-8'))
        s = t.get('season') or {}
        if full and s.get('rank') is not None:
            desc = f"{YEAR} 최종 순위 {s['rank']}위 · {s['w']}승 {s['l']}패 {s.get('d', 0)}무 · 승률 {s['pct']:.3f}".strip()
            page(f's/t/{code}.html', full, desc, OG, f'#/records/team/{code}'); n += 1
    except (OSError, KeyError, TypeError, ValueError):
        pass
    try:
        ps = json.load(open(os.path.join(d, 'players.json'), encoding='utf-8')).get('players') or []
    except (OSError, ValueError):
        ps = []
    for p in ps:
        if not p.get('id') or not p.get('name'):
            continue
        tf = FULL.get(code, '') if code not in ('fa',) else ''
        title = f"{p['name']}" + (f" · {tf}" if tf else '')
        page(f"s/p/{p['id']}.html", title, player_desc(p) or '큐런에서 기록 보기', p.get('photo') or OG, f"#/records/player/{p['id']}"); n += 1
print('share pages', n)
