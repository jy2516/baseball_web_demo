"""스토브리그 점검용 기사 모음: 네이버 검색 API로 계약·트레이드·보상선수 기사를 받아 data/stove_news.json에 쌓아요.

사이트 화면에는 쓰지 않아요. Claude의 '스토브리그 오피셜 소식 자동 반영' 정기 작업(한국 8:48부터 3시간마다)이
이 파일을 읽고, '[오피셜]·[공식발표]·계약 완료' 기사만 골라 data/offseason.json·data/fa_market.json에 반영해요 (정연, 2026-12-14).

- 주요 뉴스 수집(.github/workflows/news.yml)과 같이 돌지만, 비시즌(11~2월)에 한국 시간 8·11·14·17·20·23시에만 검색해요.
  그 밖의 시각에는 아무것도 안 함. 한 번에 5번 호출 → 하루 30번 (주요 뉴스 64번과 합쳐 하루 94번, 한 달 약 2,900번.
  네이버 한도: 하루 300, 한 달 5,000)
- 지난 7일치 기사를 쌓아 둬서, 점검이 한 번 건너뛰어도 기사를 놓치지 않아요.
- 고르는 규칙: 제목·요약에 KBO 표시(구단 이름 등)가 있는 기사만. 제목·요약·언론사·시간·링크만 저장(본문·사진 없음).

사용법:
    NAVER_CLIENT_ID=... NAVER_CLIENT_SECRET=... python scraper/stove_news.py          # 시각이 맞을 때만 검색
    NAVER_CLIENT_ID=... NAVER_CLIENT_SECRET=... python scraper/stove_news.py --force  # 시각과 상관없이 검색
"""
import argparse
import json
import os
import sys
from datetime import datetime, timedelta
from email.utils import parsedate_to_datetime

from news import KBO_SIGN, KST, ROOT, clean, fetch, has, press_of, words

OUT = ROOT / 'data' / 'stove_news.json'
QUERIES = [('프로야구 계약', 100), ('프로야구 트레이드', 50), ('보상선수', 50), ('프로야구 공식발표', 100),
           ('FA 등급', 50)]  # FA 승인 공시의 등급(A·B·C), 보상금만 받는 보상 소식
MONTHS = {11, 12, 1, 2}             # 비시즌
HOURS = {8, 11, 14, 17, 20, 23}     # 점검(매 :48)보다 먼저 받아 둠
KEEP_DAYS = 7


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--force', action='store_true', help='달·시각과 상관없이 검색')
    a = ap.parse_args()
    now = datetime.now(KST)
    if not a.force and (now.month not in MONTHS or now.hour not in HOURS):
        print(f'스토브리그 검색 안 하는 시각: {now:%m월 %H시}')
        return 0
    if not (os.environ.get('NAVER_CLIENT_ID') and os.environ.get('NAVER_CLIENT_SECRET')):
        print('NAVER_CLIENT_ID / NAVER_CLIENT_SECRET 없음', file=sys.stderr)
        return 1

    old = []
    if OUT.exists():
        try:
            old = json.loads(OUT.read_text(encoding='utf-8')).get('items', [])
        except Exception as e:
            print(f'이전 파일 읽기 실패: {e}', file=sys.stderr)
    items = {o['url']: o for o in old}
    exclude, got = words('news_exclude.txt'), 0
    for q, n in QUERIES:
        try:
            res = fetch(q, n)
        except Exception as e:  # 하나가 실패해도 나머지로 만듦
            print(f'검색 실패: {q}: {e}', file=sys.stderr)
            continue
        for it in res:
            t, d = clean(it.get('title')), clean(it.get('description'))
            url = it.get('originallink') or it.get('link', '')
            if not url or url in items or has(t, exclude) or not has(t + ' ' + d, KBO_SIGN):
                continue
            try:
                when = parsedate_to_datetime(it.get('pubDate')).astimezone(KST)
            except Exception:
                continue
            items[url] = {'time': when.isoformat(timespec='minutes'), 'press': press_of(url), 'title': t, 'desc': d,
                          'url': url, 'naver': it.get('link', ''), 'query': q}
            got += 1

    cut = (now - timedelta(days=KEEP_DAYS)).isoformat(timespec='minutes')
    out = sorted((o for o in items.values() if o['time'] >= cut), key=lambda o: o['time'], reverse=True)
    OUT.write_text(json.dumps({'_note': '스토브리그 점검용(화면에 안 씀). scraper/stove_news.py가 씀',
                               'updated': now.isoformat(timespec='minutes'), 'items': out}, ensure_ascii=False, indent=1) + '\n',
                   encoding='utf-8')
    print(f'data/stove_news.json: 새 기사 {got}개, 모두 {len(out)}개')
    return 0


if __name__ == '__main__':
    sys.exit(main())
