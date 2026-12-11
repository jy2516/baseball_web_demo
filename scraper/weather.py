"""[GAME-04] 경기 탭 '구장 날씨'용 날씨를 기상청 단기예보 조회서비스(공공데이터포털)로 받아 data/weather.json에 저장해요.

GitHub Actions(.github/workflows/weather.yml)가 실행해요.
  - 시즌 중(3~10월) 한국 시간 10시~23시: 매시간
  - 그 밖의 시간과 비시즌: 3시간마다 (단기예보가 새로 나오는 때)
키는 저장소 Secrets의 KMA_API_KEY (공공데이터포털 '일반 인증키(Decoding)'. 코드·채팅에 적지 않기).

한 번 실행에 구장마다 세 가지를 받아요 (고척은 돔이라 받지 않음).
  - 단기예보: 3일 뒤까지 1시간 단위. 3시간마다 새로 나옴 (02, 05, 08 … 23시, 10분쯤 뒤 공개)
  - 초단기예보: 6시간 뒤까지 1시간 단위. 매시간 30분 발표, 45분쯤 공개 → 겹치는 시간은 이 값으로 덮어써요
  - 초단기실황: 지금 관측값. 매시간 정각 발표, 40분쯤 공개
  구장 11곳 × 3번 = 33번. 하루 많아야 17번 실행이라 600번 안쪽 (한도: 하루 10,000번)

받기에 실패한 구장은 지난번 파일의 값을 그대로 둬요. 모든 구장이 실패하면 파일을 바꾸지 않고 실패로 끝내요.

사용법:
    KMA_API_KEY=... python scraper/weather.py
    python scraper/weather.py --sample 응답폴더/   # 키 없이 저장해 둔 응답으로 확인 (구장이름_종류.json)
"""
import argparse
import json
import math
import os
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import unquote

import requests

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'data' / 'weather.json'
KST = timezone(timedelta(hours=9))
API = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/'

# 구장 이름은 data/schedule.json의 stadium 값과 같게. (위도, 경도)
PARKS = {
    '잠실': (37.5122, 127.0719),
    '문학': (37.4370, 126.6932),   # 인천 SSG랜더스필드
    '고척': None,                  # 돔 구장: 날씨를 받지 않음
    '수원': (37.2997, 127.0097),   # 수원 KT위즈파크
    '대전': (36.3166, 127.4293),   # 대전 한화생명볼파크
    '대구': (35.8411, 128.6815),   # 대구 삼성라이온즈파크
    '광주': (35.1682, 126.8891),   # 광주-기아 챔피언스필드
    '창원': (35.2225, 128.5822),   # 창원NC파크
    '사직': (35.1940, 129.0615),   # 부산 사직야구장
    # 제2구장 (가끔 열리는 경기용, 구장 날씨 카드에는 안 보임)
    '포항': (36.0081, 129.3592),
    '울산': (35.5321, 129.2655),
    '청주': (36.6385, 127.4704),
}
KEEP_HOURS = 72  # 지금부터 3일 뒤까지만 남겨요
# 파일에는 시간마다 이 순서의 배열로 저장 (기온 ℃, 하늘 1맑음·3구름많음·4흐림, 강수형태 0없음·1비·2비/눈·3눈·4소나기, 강수확률 %, 풍속 m/s, 풍향 °)
FIELDS = ('tmp', 'sky', 'pty', 'pop', 'wsd', 'vec')


def to_grid(lat, lon):
    """위도·경도 → 기상청 격자(nx, ny). 기상청이 공개한 람베르트 정각원추도법 변환식."""
    RE, GRID, SLAT1, SLAT2, OLON, OLAT, XO, YO = 6371.00877, 5.0, 30.0, 60.0, 126.0, 38.0, 43, 136
    D = math.pi / 180.0
    re = RE / GRID
    s1, s2, olon, olat = SLAT1 * D, SLAT2 * D, OLON * D, OLAT * D
    sn = math.log(math.cos(s1) / math.cos(s2)) / math.log(math.tan(math.pi * 0.25 + s2 * 0.5) / math.tan(math.pi * 0.25 + s1 * 0.5))
    sf = math.tan(math.pi * 0.25 + s1 * 0.5) ** sn * math.cos(s1) / sn
    ro = re * sf / math.tan(math.pi * 0.25 + olat * 0.5) ** sn
    ra = re * sf / math.tan(math.pi * 0.25 + lat * D * 0.5) ** sn
    theta = lon * D - olon
    if theta > math.pi:
        theta -= 2 * math.pi
    if theta < -math.pi:
        theta += 2 * math.pi
    theta *= sn
    return int(ra * math.sin(theta) + XO + 0.5), int(ro - ra * math.cos(theta) + YO + 0.5)


def base_times(now):
    """지금 받을 수 있는 가장 최근 발표 시각 (단기예보, 초단기예보, 초단기실황)."""
    v = now - timedelta(minutes=15)  # 단기예보: 02시부터 3시간마다, 10분쯤 뒤 공개
    h = v.hour - (v.hour - 2) % 3
    vil = v.replace(hour=h, minute=0, second=0, microsecond=0) if v.hour >= 2 else (v - timedelta(days=1)).replace(hour=23, minute=0, second=0, microsecond=0)
    fc = now - timedelta(minutes=45)  # 초단기예보: 매시 30분 발표, 45분쯤 공개
    fc = fc.replace(minute=30, second=0, microsecond=0)
    nc = now - timedelta(minutes=40)  # 초단기실황: 매시 정각 발표, 40분쯤 공개
    nc = nc.replace(minute=0, second=0, microsecond=0)
    return vil, fc, nc


def fetch(op, key, base, nx, ny, rows):
    params = {'serviceKey': key, 'pageNo': 1, 'numOfRows': rows, 'dataType': 'JSON',
              'base_date': base.strftime('%Y%m%d'), 'base_time': base.strftime('%H%M'), 'nx': nx, 'ny': ny}
    last = None
    for i in range(3):
        try:
            r = requests.get(API + op, params=params, timeout=20)
            r.raise_for_status()
            try:
                d = r.json()
            except ValueError:  # 키 오류 등은 XML로 와요
                raise RuntimeError(r.text[:200].replace('\n', ' '))
            head = d['response']['header']
            if head['resultCode'] != '00':
                raise RuntimeError(f"{head['resultCode']} {head.get('resultMsg')}")
            return d['response']['body']['items']['item']
        except Exception as e:  # noqa: BLE001
            last = e
            time.sleep(2 * (i + 1))
    raise RuntimeError(f'{op} 실패: {last}')


def num(v):
    try:
        f = float(v)
    except (TypeError, ValueError):
        return v  # '강수없음', '1mm 미만' 같은 글자
    return int(f) if f == int(f) else round(f, 1)


def build_park(vil, ultra, ncst):
    """세 응답을 시간별 표로 합쳐요. h: {'YYYYMMDDHH': {tmp, sky, pty, pop, wsd, vec}}"""
    h = {}
    for it in vil or []:
        k = it['fcstDate'] + it['fcstTime'][:2]
        c = it['category'].lower()
        if c in FIELDS:
            h.setdefault(k, {})[c] = num(it['fcstValue'])
    for it in ultra or []:  # 6시간 뒤까지는 더 새로운 초단기예보로 덮어쓰기 (강수확률은 단기예보 값 유지)
        k = it['fcstDate'] + it['fcstTime'][:2]
        c = {'t1h': 'tmp'}.get(it['category'].lower(), it['category'].lower())
        if c in FIELDS:
            h.setdefault(k, {})[c] = num(it['fcstValue'])
    now = None
    if ncst:
        n = {it['category'].lower(): num(it['obsrValue']) for it in ncst}
        now = {'at': ncst[0]['baseDate'] + ncst[0]['baseTime'][:2], 'tmp': n.get('t1h'), 'pty': n.get('pty'),
               'rn1': n.get('rn1'), 'wsd': n.get('wsd'), 'vec': n.get('vec'), 'reh': n.get('reh')}
    return {'h': h, 'now': now}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--sample', help='저장해 둔 응답 폴더 (구장이름_vil.json, _ultra.json, _ncst.json)')
    ap.add_argument('--dump', help='받은 응답을 이 폴더에 저장 (확인용)')
    a = ap.parse_args()

    key = os.environ.get('KMA_API_KEY', '').strip()
    if '%' in key:  # Encoding 키를 넣었어도 되게
        key = unquote(key)
    if not key and not a.sample:
        sys.exit('KMA_API_KEY가 없어요 (저장소 Settings › Secrets and variables › Actions)')

    now = datetime.now(KST)
    vil_t, fc_t, nc_t = base_times(now)
    old = {}
    if OUT.exists():
        try:
            old = json.loads(OUT.read_text(encoding='utf-8')).get('parks', {})
        except ValueError:
            old = {}

    parks, ok, fail = {}, 0, []
    for name, pos in PARKS.items():
        if pos is None:
            parks[name] = {'dome': True}
            continue
        nx, ny = to_grid(*pos)
        try:
            if a.sample:
                rd = lambda kind: json.loads((Path(a.sample) / f'{name}_{kind}.json').read_text(encoding='utf-8'))
                vil, ultra, ncst = rd('vil'), rd('ultra'), rd('ncst')
            else:
                vil = fetch('getVilageFcst', key, vil_t, nx, ny, 1000)
                ultra = fetch('getUltraSrtFcst', key, fc_t, nx, ny, 60)
                ncst = fetch('getUltraSrtNcst', key, nc_t, nx, ny, 10)
                if a.dump:
                    d = Path(a.dump); d.mkdir(parents=True, exist_ok=True)
                    for kind, v in (('vil', vil), ('ultra', ultra), ('ncst', ncst)):
                        (d / f'{name}_{kind}.json').write_text(json.dumps(v, ensure_ascii=False), encoding='utf-8')
            p = build_park(vil, ultra, ncst)
            ok += 1
        except Exception as e:  # noqa: BLE001
            print(f'[{name}] {e}', file=sys.stderr)
            fail.append(name)
            p = old.get(name) or {'h': {}, 'now': None}
        # 지난 시간은 빼고 3일 뒤까지만
        start = (now - timedelta(hours=1)).strftime('%Y%m%d%H')
        end = (now + timedelta(hours=KEEP_HOURS)).strftime('%Y%m%d%H')
        p['h'] = {k: v for k, v in sorted(p.get('h', {}).items()) if start <= k <= end}
        p['h'] = {k: v if isinstance(v, list) else [v.get(f) for f in FIELDS] for k, v in p['h'].items()}
        p['grid'] = [nx, ny]
        parks[name] = p

    if not ok:
        sys.exit(f'모든 구장 받기 실패: {", ".join(fail)}')
    out = {
        'updated': now.strftime('%Y-%m-%dT%H:%M+09:00'),
        'base': {'vilage': vil_t.strftime('%Y-%m-%d %H:%M'), 'ultra': fc_t.strftime('%Y-%m-%d %H:%M')},
        'fields': FIELDS,
        'source': '기상청 단기예보 조회서비스 (공공데이터포털)',
        'parks': parks,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    key = now.strftime('%Y%m%d%H')
    for name, p in parks.items():  # Actions 기록에서 값이 이상하지 않은지 바로 보이게
        if not p.get('dome'):
            print(f"  {name} 격자{p['grid']} 실황 {(p.get('now') or {}).get('tmp')}℃ · 이번 시간 {p['h'].get(key)} · 예보 {len(p['h'])}시간")
    print(f'구장 {ok}곳 저장' + (f', 실패 {len(fail)}곳: {", ".join(fail)}' if fail else ''))


if __name__ == '__main__':
    main()
