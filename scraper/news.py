"""[HOME-08] 홈 '주요 뉴스' 카드용 뉴스를 네이버 검색 API(NAVER API HUB)로 받아 data/news.json에 저장해요.

GitHub Actions(.github/workflows/news.yml)가 한국 시간 낮(8시~23시)에 한 시간마다 실행해요.
키는 저장소 Secrets의 NAVER_CLIENT_ID, NAVER_CLIENT_SECRET (코드·채팅에 적지 않기).

고르는 규칙 (정연과 정한 것, 2026-12-10)
  - 검색어: 프로야구, KBO (최신순) + 메이저리그 한국 선수 주요 소식용 2개
  - 네이버 뉴스 제휴 언론사 기사만 (응답의 link가 네이버 뉴스 주소인 것)
  - 제목에 news_exclude.txt의 말이 있으면 뺌 (사진·영상 기사, 도박·광고, 일본 야구, 아마추어 야구, 치어리더, 기부·봉사)
  - KBO 기사만 (2026-12-12): 네이버는 본문까지 찾아서 '일본 프로야구', '미국 프로야구 메이저리그' 기사도 걸리고,
    제목은 잘려 와서('…곧 빅리...') 제목만으로는 못 거름. 그래서 네이버가 같이 주는 본문 요약(description)도 봄
      · 제목에 KBO 표시가 없고 요약에 다른 리그 말(메이저리그·일본 프로야구 등)이 있으면 뺌
      · 제목·요약 어디에도 KBO 표시(KBO, 10개 구단 이름, 퓨처스 등)가 없으면 뺌
      · 구단 이름(KT·LG·삼성 등)은 회사 이름이기도 해서, 야구 말(야구·투수·홈런 등)이나 선수 이름이 없으면 뺌
      · 현재 KBO 선수 이름(data/teams/*/players.json, 세 글자 이상)도 KBO 표시로 봄.
        제목이 메이저리그 이야기여도 KBO 선수에 대한 기사면 남김 (정연, 2026-12-12)
  - 메이저리그 기사: 한국 선수(news_mlb_players.txt) 이름이 있고 부상·이적·복귀 같은 주요 소식일 때만.
    경기 기사(홈런·안타·등판 등)는 뺌
  - 같은 일을 여러 언론사가 쓴 기사는 제목이 비슷하거나 같은 KBO 선수 이야기면 점수 높은 하나만
  - 사건·사고 기사는 빼지 않음
사이트에는 제목·언론사·시간·원문 링크만 보여 줘요(본문·사진은 저장하지 않음).

사용법:
    NAVER_CLIENT_ID=... NAVER_CLIENT_SECRET=... python scraper/news.py
    python scraper/news.py --sample 받은응답.json   # 키 없이 저장해 둔 응답으로 규칙만 확인
"""
import argparse
import html
import json
import os
import re
import sys
from datetime import datetime, timedelta, timezone
from difflib import SequenceMatcher
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlparse

import requests

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'news.json'
HERE = Path(__file__).resolve().parent
KST = timezone(timedelta(hours=9))

API = 'https://naverapihub.apigw.ntruss.com/search/v1/news'
QUERIES = [  # (검색어, 받을 개수, 메이저리그용인지). 한 번 실행에 4번 호출 → 하루 16번 실행이면 64번
    ('프로야구', 50, False),
    ('KBO', 50, False),
    ('코리안 메이저리거', 30, True),  # 메이저리그용 검색 결과는 전부 메이저리그 기사 규칙으로 봄
    ('메이저리그 한국인', 30, True),
]
KEEP = 5       # 파일에 남길 개수 = 홈에 보여 주는 개수. 실행할 때마다 파일을 통째로 새로 써서 지난 뉴스는 남지 않음
MAX_AGE_H = 72  # 이보다 오래된 기사는 뺌

# 메이저리그 기사인지 알아보는 말
MLB_MARK = ['MLB', '메이저리그', '빅리그', '빅리거', '코리안리거', '마이너리그', '다저스', '자이언츠', '파드리스', '브레이브스',
            '양키스', '메츠', '컵스', '레드삭스', '블루제이스', '에인절스', '매리너스', '파이리츠', '타이거스', '애스트로스', '레인저스']
# KBO 구단 이름에도 있는 말은 메이저리그 표시에서 뺄 때 씀 (롯데 자이언츠, KIA 타이거즈와 헷갈리지 않게)
KBO_TEAM = ['롯데', 'KIA', '기아', '한화', '삼성', 'LG', '두산', 'SSG', 'NC', 'KT', '키움']
# 다른 리그(메이저리그 말 + 일본·대만 리그). 요약문에서 찾을 때 씀
OTHER_LEAGUE = MLB_MARK + ['미국 프로야구', '일본 프로야구', '일본프로야구', 'NPB', '대만 프로야구', '대만프로야구', 'CPBL']
# KBO 기사라는 표시. 제목이나 요약에 하나는 있어야 남김
KBO_SIGN = ['KBO', '퓨처스', '2군'] + KBO_TEAM + ['트윈스', '베어스', '랜더스', '다이노스', '위즈', '히어로즈', '라이온즈', '이글스', '타이거즈']
# 야구 기사라는 표시. 'KT·LG·삼성·한화' 같은 구단 이름은 회사 이름이기도 해서(e스포츠·배구·기업 기사)
# 구단 이름만으로는 야구 기사로 보지 않고, 제목·요약에 이 말이나 현재 KBO 선수 이름이 하나는 있어야 남김 (2026-12-18)
BASEBALL = ['야구', 'KBO', '퓨처스', '트윈스', '베어스', '랜더스', '다이노스', '위즈', '히어로즈', '라이온즈', '이글스', '타이거즈',
            '자이언츠', '투수', '타자', '포수', '내야수', '외야수', '유격수', '루수', '홈런', '타율', '타점', '안타', '이닝',
            '마운드', '불펜', '선발', '마무리', '외국인 선수', '외인', '골든글러브', '스토브리그', '스프링캠프', '샐러리캡',
            'FA', '키움', '신인왕', 'ERA', '탈삼진', '경쟁균형세', '2군', '용병', '중견수', '좌완', '우완']
JAPAN = ['NPB', '일본프로야구', '일본 프로야구']
# 메이저리그 기사 중 남길 주요 소식
MLB_MAJOR = ['부상', '수술', '복귀', '이적', '트레이드', '방출', 'FA']  # 정말 중요한 소식만: 부상·복귀·이적 (정연, 2026-12-11)
# 메이저리그 경기 기사로 보는 말 (주요 소식 말이 있어도 이 말이 있으면 경기 기사로 봄)
MLB_GAME = ['홈런', '안타', '무안타', '멀티히트', '타점', '득점', '도루', '볼넷', '삼진', '등판', '선발 출전', '선발출전',
            '호투', '무실점', '세이브', '연속 경기', '경기 연속', '끝내기', '타율', '복귀전', '시즌 첫']

# 언론사 이름: 원문 주소(originallink)의 도메인으로 찾아요. 없으면 도메인을 그대로 써요.
PRESS = {
    'yna.co.kr': '연합뉴스', 'newsis.com': '뉴시스', 'news1.kr': '뉴스1', 'osen.co.kr': 'OSEN', 'osen.mt.co.kr': 'OSEN',
    'sportschosun.com': '스포츠조선', 'sports.chosun.com': '스포츠조선', 'isplus.com': '일간스포츠', 'sportsseoul.com': '스포츠서울',
    'sports.khan.co.kr': '스포츠경향', 'sportsworldi.com': '스포츠월드', 'sports.donga.com': '스포츠동아', 'xportsnews.com': '엑스포츠뉴스',
    'mydaily.co.kr': '마이데일리', 'spotvnews.co.kr': '스포티비뉴스', 'stnsports.co.kr': 'STN스포츠', 'mksports.co.kr': 'MK스포츠',
    'starnewskorea.com': '스타뉴스', 'sportalkorea.com': '스포탈코리아', 'sportsq.co.kr': '스포츠Q', 'joynews24.com': '조이뉴스24',
    'tvreport.co.kr': 'TV리포트', 'heraldcorp.com': '헤럴드경제', 'mk.co.kr': '매일경제', 'hankyung.com': '한국경제',
    'mt.co.kr': '머니투데이', 'edaily.co.kr': '이데일리', 'fnnews.com': '파이낸셜뉴스', 'asiae.co.kr': '아시아경제',
    'chosun.com': '조선일보', 'joongang.co.kr': '중앙일보', 'donga.com': '동아일보', 'hani.co.kr': '한겨레', 'khan.co.kr': '경향신문',
    'hankookilbo.com': '한국일보', 'seoul.co.kr': '서울신문', 'segye.com': '세계일보', 'munhwa.com': '문화일보', 'kmib.co.kr': '국민일보',
    'yonhapnewstv.co.kr': '연합뉴스TV', 'ytn.co.kr': 'YTN', 'kbs.co.kr': 'KBS', 'imbc.com': 'MBC', 'sbs.co.kr': 'SBS',
    'jtbc.co.kr': 'JTBC', 'mbn.co.kr': 'MBN', 'tvchosun.com': 'TV조선', 'ichannela.com': '채널A', 'nocutnews.co.kr': '노컷뉴스',
    'ohmynews.com': '오마이뉴스', 'pressian.com': '프레시안', 'dailian.co.kr': '데일리안', 'inews24.com': '아이뉴스24',
    'mediatoday.co.kr': '미디어오늘', 'newspim.com': '뉴스핌', 'kwangju.co.kr': '광주일보', 'kookbang.dema.mil.kr': '국방일보',
    'busan.com': '부산일보', 'kookje.co.kr': '국제신문', 'imaeil.com': '매일신문', 'kwnews.co.kr': '강원일보', 'kado.net': '강원도민일보',
}
NAVER_HOSTS = ('n.news.naver.com', 'news.naver.com', 'm.sports.naver.com', 'sports.naver.com', 'sports.news.naver.com')


def words(name):
    """news_*.txt를 읽어요. 한 줄에 하나, # 뒤는 메모."""
    p = HERE / name
    if not p.exists():
        return []
    return [l.split('#', 1)[0].strip() for l in p.read_text(encoding='utf-8').splitlines() if l.split('#', 1)[0].strip()]


def clean(t):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', t or ''))).strip()


def press_of(url):
    host = (urlparse(url).hostname or '').lower()
    if host.startswith('www.'):
        host = host[4:]
    if host.startswith('m.') and host[2:] in PRESS:
        host = host[2:]
    while host:
        if host in PRESS:
            return PRESS[host]
        host = host.partition('.')[2]
    return (urlparse(url).hostname or '').removeprefix('www.')


def has(title, ws):
    return any(w in title for w in ws)


def no_kbo_team(text):
    for k in KBO_TEAM:  # '롯데 자이언츠', 'KIA 타이거즈' 같은 KBO 구단 이름은 지우고 봄
        text = re.sub(k + r'\s*(자이언츠|타이거즈|타이거스)', '', text)
    return text


def is_mlb(title, players):
    if has(title, players):
        return True
    return has(no_kbo_team(title), MLB_MARK)


def kbo_players():
    """현재 KBO 구단(상무·FA 포함) 선수 이름. 두 글자 이름은 다른 말과 헷갈려서 뺌."""
    names = set()
    for f in (ROOT / 'data' / 'teams').glob('*/players.json'):
        try:
            names |= {p.get('name', '') for p in json.loads(f.read_text(encoding='utf-8')).get('players', [])}
        except Exception as e:
            print(f'선수 명단 읽기 실패: {f}: {e}', file=sys.stderr)
    return sorted(n for n in names if len(n) >= 3)


EXCLUDE_OK = ['동기부여']  # 제외 키워드('기부')가 안에 들어 있지만 빼면 안 되는 말


def no_exclude_ok(text):
    for w in EXCLUDE_OK:
        text = text.replace(w, '')
    return text


def keep(item, exclude, players, mlb=False, kbo=()):
    """이 기사를 남길지, 뺀다면 왜 빼는지."""
    t, d = item['title'], item.get('desc', '')
    if not (urlparse(item['link']).hostname or '') in NAVER_HOSTS:
        return '제휴 언론사 아님'
    if has(no_exclude_ok(t), exclude):
        return '제외 키워드'
    if has(t, JAPAN) and not has(t, KBO_SIGN) and not has(t, kbo):  # 'NPB 경험 투수, 삼성 입단' 같은 KBO 기사는 남김
        return '일본 야구'
    if (mlb or is_mlb(t, players)) and 'KBO' not in t:  # 'KBO행 확정…이정후 전 동료' 같은 KBO 영입 기사는 KBO 기사로 봄
        if not has(t, players):
            return '메이저리그(한국 선수 아님)'
        if has(t, MLB_GAME):
            return '메이저리그 경기 기사'
        if not has(t, MLB_MAJOR):
            return '메이저리그(주요 소식 아님)'
        return None
    if not has(t, KBO_SIGN) and not has(t, kbo) and has(no_kbo_team(d), OTHER_LEAGUE):
        return '다른 리그(요약문으로 판단)'
    if not has(t + ' ' + d, BASEBALL) and not has(t + ' ' + d, kbo):
        return '야구 기사 아님'
    if not has(t + ' ' + d, KBO_SIGN) and not has(t + ' ' + d, kbo):
        return 'KBO 표시 없음'
    return None


# 우선순위: 어차피 5개만 보여 주니까, 주요 언론사의 중요한 소식이 먼저 (정연과 정한 것, 2026-12-11)
MAJOR_PRESS = {'연합뉴스', '뉴시스', '뉴스1', 'OSEN', '스포츠조선', '일간스포츠', '스포츠서울', '스포츠경향', '스포츠동아', '스포츠월드',
               '엑스포츠뉴스', '마이데일리', '스포티비뉴스', '스타뉴스', 'MK스포츠', 'KBS', 'MBC', 'SBS', 'YTN', 'JTBC', '연합뉴스TV',
               '조선일보', '중앙일보', '동아일보', '한겨레', '경향신문', '한국일보'}
BIG_NEWS = ['FA', '계약', '영입', '이적', '트레이드', '방출', '은퇴', '부상', '수술', '선임', '감독', '사령탑', '징계', '음주', '폭행',
            '사망', '별세', '구속', '체포', 'MVP', '골든글러브', '신인왕', '시상', '연봉', '포스팅', '외국인', '개막', '우승']
FIRST = ['단독', '공식발표', '오피셜', '[공식]']


MLB_PENALTY = 4  # KBO 뉴스가 먼저: 메이저리그 기사는 점수를 깎아서 KBO 기사가 모자랄 때만 들어옴


def score(title, press, hours, kbo=()):
    s = 3 if press in MAJOR_PRESS else 0
    s += 1 if has(title, KBO_SIGN) or has(title, kbo) else 0  # 제목만 봐도 KBO 기사인 것 먼저 (2026-12-18)
    s += 2 if has(title, BIG_NEWS) else 0
    s += 1 if has(title, FIRST) else 0
    return s - hours * 0.1


def norm(t):
    t = re.sub(r'\[[^\]]*\]|\([^)]*\)|<[^>]*>', ' ', t)
    return re.sub(r'[^0-9A-Za-z가-힣]', '', t)


def same_player(a, b, kbo):
    """같은 선수 이야기인지. 제목이 달라도 같은 소식을 여러 언론사가 쓴 경우가 많아서, 선수 한 명당 한 기사만 (2026-12-18)"""
    return any(n in a and n in b for n in kbo)


def similar(a, b):
    a, b = norm(a), norm(b)
    if not a or not b:
        return False
    return SequenceMatcher(None, a, b).ratio() >= 0.6


def fetch(query, display):
    r = requests.get(API, params={'query': query, 'display': display, 'sort': 'date'}, timeout=15, headers={
        'X-NCP-APIGW-API-KEY-ID': os.environ['NAVER_CLIENT_ID'],
        'X-NCP-APIGW-API-KEY': os.environ['NAVER_CLIENT_SECRET'],
    })
    r.raise_for_status()
    return r.json().get('items', [])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sample', help='네이버 응답을 저장한 JSON 파일(여러 개면 리스트). 키 없이 규칙만 확인')
    ap.add_argument('--dump', help='받은 응답 원본을 이 파일에 저장 (규칙 확인용, 커밋하지 않음)')
    ap.add_argument('--verbose', action='store_true', help='뺀 기사와 이유 출력')
    a = ap.parse_args()

    exclude, players = words('news_exclude.txt'), words('news_mlb_players.txt')
    kbo = [n for n in kbo_players() if n not in players]
    raw = []
    if a.sample:
        s = json.loads(Path(a.sample).read_text(encoding='utf-8'))
        for res in (s if isinstance(s, list) else [s]):
            raw += [dict(i, _mlb=res.get('mlb', False)) for i in res.get('items', [])]
    else:
        if not (os.environ.get('NAVER_CLIENT_ID') and os.environ.get('NAVER_CLIENT_SECRET')):
            print('NAVER_CLIENT_ID / NAVER_CLIENT_SECRET 없음', file=sys.stderr)
            return 1
        dumps = []
        for q, n, mlb in QUERIES:
            try:
                items = fetch(q, n)
            except Exception as e:  # 하나가 실패해도 나머지로 만듦
                print(f'검색 실패: {q}: {e}', file=sys.stderr)
                continue
            raw += [dict(i, _mlb=mlb) for i in items]
            dumps.append({'query': q, 'mlb': mlb, 'items': items})
        if a.dump:
            Path(a.dump).write_text(json.dumps(dumps, ensure_ascii=False, indent=1), encoding='utf-8')
        if not raw:
            print('받은 기사 없음: 이전 news.json을 그대로 둠', file=sys.stderr)
            return 1

    now = datetime.now(KST)
    seen, cand, why = set(), [], {}
    for it in raw:
        item = {'title': clean(it.get('title')), 'desc': clean(it.get('description')), 'link': it.get('link', ''), 'url': it.get('originallink') or it.get('link', '')}
        try:
            when = parsedate_to_datetime(it.get('pubDate')).astimezone(KST)
        except Exception:
            continue
        if item['url'] in seen or now - when > timedelta(hours=MAX_AGE_H):
            continue
        seen.add(item['url'])
        r = keep(item, exclude, players, it.get('_mlb'), kbo)
        if r:
            why.setdefault(r, []).append(item['title'] + ('  <' + (urlparse(item['link']).hostname or '') + '>' if r == '제휴 언론사 아님' else ''))
            continue
        press = press_of(item['url'])
        mlb = bool(it.get('_mlb')) or is_mlb(item['title'], players)
        cand.append({'title': item['title'], 'press': press, 'url': item['url'], 'time': when.isoformat(timespec='minutes'),
                     '_score': score(item['title'], press, (now - when).total_seconds() / 3600, kbo) - (MLB_PENALTY if mlb else 0)})

    # 점수 높은 순으로 고르고, 비슷한 기사는 점수 높은 하나만 (홈에도 이 순서대로 보여 줌)
    cand.sort(key=lambda x: (x['_score'], x['time']), reverse=True)
    out = []
    for c in cand:
        if any(similar(c['title'], o['title']) or same_player(c['title'], o['title'], kbo) for o in out):
            why.setdefault('비슷한 기사 있음', []).append(c['title'])
            continue
        out.append(c)
        if len(out) >= KEEP:
            break
    if a.verbose:
        print('-- 점수 (주요 언론사 +3, 중요한 소식 +2, 단독·공식발표 +1, 제목에 KBO 표시 +1, 1시간 지날 때마다 -0.1, 메이저리그 -4)')
    for o in out:
        if a.verbose:
            print(f"    {o['_score']:.1f} {o['press']} | {o['title']}")
        o.pop('_score')
    if a.verbose:
        for r, ts in why.items():
            print(f'-- 뺌({r}) {len(ts)}개')
            for t in ts[:40]:
                print('   ', t)
        print('-- 남김')
        for o in out:
            print('   ', o['time'], o['press'], '|', o['title'])
    if not out:
        print('남은 기사 없음: 이전 news.json을 그대로 둠', file=sys.stderr)
        return 0
    OUT.write_text(json.dumps({'updated': now.strftime('%Y-%m-%dT%H:%M+09:00'), 'source': '네이버 뉴스 검색', 'items': out}, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'data/news.json: {len(out)}개')
    return 0


if __name__ == '__main__':
    sys.exit(main())
