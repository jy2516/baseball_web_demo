"""KBO 공식 사이트에서 데모에 필요한 데이터를 모아 data/ 폴더에 JSON으로 저장해요.

원칙: KBO 공식 사이트의 값을 그대로 써요. 공식에 없는 값은 calc.py에 모아 둔
'야구 규칙상 식이 정해진 값'만 공식 기록으로 계산해요.

모으는 것
  data/league.json          10개 구단 연도별 최종 순위(최근 10년)  ← 팀 순위(연도별)
                            + 올해 팀간 승패표(h2h)                ← 경기 탭 상대전적
  data/race.json            올해 날짜별 순위 (하루 1번 쌓음)       ← 홈 순위 레이스 그래프
  data/schedule.json        올해 경기 일정·결과·구장 (+ 3월 시범경기) ← 경기 일정
  data/teams/<팀>/team.json  올해 성적, 월별 순위, 10년 순위, 다가오는 기록
  data/teams/<팀>/players.json  1군·2군 선수 명단 + 데뷔 이후 연도별 기록 + 사진 주소
  data/teams/sangmu/players.json 상무 복무 선수 (원소속 구단·전역 예정 달)
  data/detail.json          올해 KBO 공식 세부기록 (XR·GPA·땅볼/뜬공 등, 선수 화면 '추가 기록')
  data/park_games.json      최근 3시즌 정규시즌 경기 결과 (수집용, 사이트에는 안 올림) ← 구장 분석
  data/park_factors.json    구장별 득점 파크팩터 (calc.park_factors)        ← 구장 분석
  data/meta.json            마지막 확인 시각, 마지막 변경 시각

사용법:
    python scraper/kbo.py --team lg
"""
import argparse
import json
import re
import sys
import time
from calendar import monthrange
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import requests
from bs4 import BeautifulSoup

import calc

BASE = "https://www.koreabaseball.com"
HEADERS = {"User-Agent": "Mozilla/5.0 (baseball_web_demo data collector)"}
KST = timezone(timedelta(hours=9))
WAIT = 2.0  # 요청 사이 쉬는 시간(초). 서버에 부담을 주지 않으려고요 (KBO 홈페이지 이용약관: 대량 반복 수집 금지).


def weekly_day(pid):
    """선수마다 정해진 요일(0=월 … 6=일). 주 1번 다시 받는 기록을 한 요일에 몰지 않고 7일에 고르게 나눠요."""
    return sum(map(ord, str(pid))) % 7
P = "ctl00$ctl00$ctl00$cphContents$cphContents$cphContents$"

# 데모의 구단 코드 ↔ KBO 사이트 코드·이름
TEAMS = {
    "lg": ("LG", "LG"), "doosan": ("OB", "두산"), "kia": ("HT", "KIA"), "samsung": ("SS", "삼성"),
    "lotte": ("LT", "롯데"), "hanwha": ("HH", "한화"), "ssg": ("SK", "SSG"), "nc": ("NC", "NC"),
    "kt": ("KT", "KT"), "kiwoom": ("WO", "키움"),
}
NAME_TO_CODE = {name: code for code, (_, name) in TEAMS.items()}
# 같은 구단의 옛 이름 (KBO 공식 기록에는 그 시즌 이름 그대로 나와요): SK → SSG(2021~), 넥센·히어로즈·우리 → 키움(2019~)
NAME_TO_CODE.update({"SK": "ssg", "넥센": "kiwoom", "히어로즈": "kiwoom", "우리": "kiwoom"})
YEARS_OF_RANK = 10   # 비시즌 그래프: 최근 10년 순위


# ---------- 공통 도구 ----------

def num(text):
    """'0.349' → 0.349, '116' → 116, '-'·빈칸 → None, 그 밖의 글자는 그대로."""
    text = (text or "").strip()
    if text in ("", "-"):
        return None
    try:
        return float(text) if "." in text else int(text)
    except ValueError:
        return text


def cells(tr):
    return [c.get_text(" ", strip=True) for c in tr.find_all(["td", "th"])]


def table_rows(table):
    """표의 머리글과 본문 줄을 {머리글: 값} 목록으로."""
    head = [th.get_text(strip=True) for th in table.find("thead").find_all("th")]
    body = table.find("tbody")
    out = []
    for tr in (body.find_all("tr") if body else []):
        row = cells(tr)
        if len(row) == len(head):
            out.append(dict(zip(head, row)))
    return out


def soup(html):
    return BeautifulSoup(html, "html.parser")


class Kbo:
    def __init__(self):
        self.s = requests.Session()
        self.s.headers.update(HEADERS)

    def get(self, path):
        time.sleep(WAIT)
        r = self.s.get(BASE + path, timeout=30)
        r.raise_for_status()
        return r.text

    def postback(self, path, html, fields):
        """ASP.NET 페이지에서 선택 상자·버튼을 누른 것처럼 다시 요청해요."""
        doc = soup(html)
        form = {i["name"]: i.get("value", "") for i in doc.select("form input[type=hidden]") if i.get("name")}
        for sel in doc.select("form select"):
            chosen = sel.find("option", selected=True) or sel.find("option")
            if sel.get("name"):
                form[sel["name"]] = chosen["value"] if chosen else ""
        form.update(fields)
        time.sleep(WAIT)
        r = self.s.post(BASE + path, data=form, timeout=30)
        r.raise_for_status()
        return r.text

    def ws(self, path, data, referer="/Schedule/Schedule.aspx"):
        time.sleep(WAIT)
        r = self.s.post(BASE + path, data=data, timeout=30,
                        headers={"Referer": BASE + referer, "X-Requested-With": "XMLHttpRequest"})
        r.raise_for_status()
        try:
            return r.json()
        except ValueError:
            print(f"  ! JSON이 아닌 응답 ({data.get('gameMonth')}월): {r.text[:120]!r}")
            return {}


# ---------- 순위 ----------

RANK_PAGE = "/Record/TeamRank/TeamRank.aspx"
DAILY_PAGE = "/Record/TeamRank/TeamRankDaily.aspx"


def parse_rank_table(html):
    doc = soup(html)
    table = doc.find("table")
    out = []
    for r in table_rows(table):
        code = NAME_TO_CODE.get(r["팀명"])
        if not code:
            print(f"  ! 모르는 팀 이름: {r['팀명']!r}")
            continue
        out.append({"rank": num(r["순위"]), "team": code, "g": num(r["경기"]), "w": num(r["승"]),
                    "l": num(r["패"]), "d": num(r["무"]), "pct": num(r["승률"]), "gb": num(r["게임차"])})
    return out


TEAM_PITCHER_PAGE = "/Record/Team/Pitcher/Basic1.aspx"


def collect_league_pitching(k):
    """팀 투수 기록 페이지 맨 아래 '합계' 줄 = 올해 리그 전체 투수 기록 (FIP 상수 계산용)."""
    doc = soup(k.get(TEAM_PITCHER_PAGE))
    t = doc.find("table")
    if not t or not t.find("tfoot") or not t.find("thead"):
        return None
    head = [th.get_text(strip=True) for th in t.find("thead").find_all("th")]
    row = cells(t.find("tfoot").find("tr"))
    # 합계 칸이 '순위·팀명' 두 칸을 차지해서 숫자는 세 번째 머리글부터 맞춰요
    return {h: (num(v) if h != "IP" else v) for h, v in zip(head[2:], row[1:])}


def parse_h2h(html, year):
    """순위 페이지 두 번째 표 '팀간 승패표' (정규시즌, KBO 공식 값 그대로).
    order: 표에 나온 구단 순서(공식 순위 순), vs[가로줄 구단][상대] = [승, 패, 무]"""
    tables = soup(html).find_all("table")
    if len(tables) < 2:
        return None
    rows = [cells(tr) for tr in tables[1].find_all("tr")]
    head, body = rows[0], [r for r in rows[1:] if r]
    names = [re.sub(r"\(.*", "", h).strip() for h in head[1:]]
    order, vs = [], {}
    for r in body:
        a = NAME_TO_CODE.get(r[0])
        if not a:
            print(f"  ! 팀간 승패표에 모르는 팀 이름: {r[0]!r}")
            return None
        order.append(a)
        vs[a] = {}
        for name, c in zip(names, r[1:]):
            b = NAME_TO_CODE.get(name)
            m = re.fullmatch(r"(\d+)-(\d+)-(\d+)", c)
            if b and b != a and m:
                vs[a][b] = [int(x) for x in m.groups()]
    if len(order) != 10:
        return None
    return {"season": year, "order": order, "vs": vs}


def collect_standings(k, old):
    """연도별 최종 순위. 끝난 시즌은 한 번 받으면 다시 받지 않아요.
    올해 팀간 승패표도 같은 페이지에 있어서 요청을 늘리지 않고 함께 읽어요."""
    first = k.get(RANK_PAGE)
    doc = soup(first)
    year_box = doc.select_one("select[name$=ddlYear]")
    this_year = int(year_box.find("option", selected=True)["value"]) if year_box.find("option", selected=True) else int(year_box.find("option")["value"])
    standings = dict(old.get("standings", {}))
    standings[str(this_year)] = parse_rank_table(first)
    for y in range(this_year - YEARS_OF_RANK + 1, this_year):
        if str(y) in standings and (y < 2015 or len(standings[str(y)]) >= 10):
            continue  # 10개 구단 체제(2015~)인데 팀이 빠진 해는 다시 받아요
        html = k.postback(RANK_PAGE, first, {P + "ddlYear": str(y), "__EVENTTARGET": P + "ddlYear"})
        standings[str(y)] = parse_rank_table(html)
        print(f"  {y} 순위 완료")
    keep = {str(y) for y in range(this_year - YEARS_OF_RANK + 1, this_year + 1)}
    h2h = parse_h2h(first, this_year)
    if not h2h and (old.get("h2h") or {}).get("season") == this_year:
        h2h = old["h2h"]  # 못 읽으면 전에 저장한 올해 값을 그대로 둬요
    return this_year, {y: v for y, v in sorted(standings.items()) if y in keep}, h2h


def collect_monthly(k, year, today, old):
    """시즌 중 월별 순위·승률: KBO 일자별 순위의 각 월 마지막 날 값(누적, 공식).
    이미 끝난 달은 저장해 둔 값을 그대로 쓰고 다시 받지 않아요."""
    first = None
    months = {}
    for m in range(3, 11):
        last = date(year, m, monthrange(year, m)[1])
        if date(year, m, 1) > today:
            break
        if last < today and f"{m}월" in old:
            months[f"{m}월"] = old[f"{m}월"]
            continue
        if last < today and old.get("_checked_after_end", {}).get(f"{m}월"):
            continue  # 끝난 달인데 경기가 없었던 달
        first = first or k.get(DAILY_PAGE)
        day = min(last, today)
        html = k.postback(DAILY_PAGE, first, {P + "hfSearchDate": day.strftime("%Y%m%d"), P + "btnCalendarSelect": ""})
        shown = soup(html).select_one("[id$=hfSearchDate]")
        if shown and not shown.get("value", "").startswith(f"{year}{m:02d}"):
            if last < today:
                months.setdefault("_checked_after_end", {})[f"{m}월"] = True
            continue  # 그 달에 경기가 없었으면(예: 개막 전) 건너뛰어요
        months[f"{m}월"] = parse_rank_table(html)
    if old.get("_checked_after_end"):
        months.setdefault("_checked_after_end", {}).update(old["_checked_after_end"])
    return months


# ---------- 경기 일정 ----------

SCHEDULE_WS = "/ws/Schedule.asmx/GetScheduleList"


def parse_schedule(year, rows):
    games, day = {}, None
    for r in rows:
        row = r["row"]
        if row and row[0].get("Class") == "day":
            mm, dd = re.match(r"(\d+)\.(\d+)", row[0]["Text"]).groups()
            day = f"{year}-{int(mm):02d}-{int(dd):02d}"
            row = row[1:]
        if day is None or len(row) < 3:
            continue
        play = soup(row[1]["Text"])
        spans = play.find_all("span", recursive=False)
        if len(spans) < 2:
            continue  # '경기 없음' 같은 줄
        away, home = spans[0].get_text(strip=True), spans[-1].get_text(strip=True)
        score_tags = play.select("em span")
        nums = [s.get_text(strip=True) for s in score_tags if s.get_text(strip=True) != "vs"]
        note = soup(row[-1]["Text"]).get_text(strip=True)
        games.setdefault(day, []).append({
            "away": NAME_TO_CODE.get(away, away), "home": NAME_TO_CODE.get(home, home),
            "time": soup(row[0]["Text"]).get_text(strip=True),
            "score": f"{nums[0]} : {nums[1]}" if len(nums) == 2 and all(n.isdigit() for n in nums) else None,
            "stadium": soup(row[-2]["Text"]).get_text(strip=True),
            "note": None if note in ("", "-") else note,
        })
    return games


SR_ALL = "0,9,6,3,4,5,7"   # 경기 종류: 정규시즌(0·9·6) + 포스트시즌(3·4·5·7). 시범경기는 1
SR_REGULAR = "0,9,6"       # 정규시즌만 (파크팩터 계산용)


def collect_schedule(k, year, today, old, sr=SR_ALL):
    """끝난 달(모든 경기에 결과나 취소 표시가 있는 달)은 다시 받지 않아요."""
    games, final = {}, set(old.get("final_months", []))
    old_games = old.get("games", {})
    for m in range(3, 12):
        key = f"{year}-{m:02d}"
        month_end = date(year, m, monthrange(year, m)[1])
        if key in final:
            games.update({d: g for d, g in old_games.items() if d.startswith(key)})
            continue
        res = k.ws(SCHEDULE_WS, {"leId": "1", "srIdList": sr, "seasonId": str(year),
                                 "gameMonth": f"{m:02d}", "teamId": ""})
        got = parse_schedule(year, res.get("rows", []))
        games.update(got)
        done = all(g["score"] or g["note"] for day in got.values() for g in day)
        if month_end < today - timedelta(days=1) and done and res.get("rows") is not None:
            final.add(key)
    return dict(sorted(games.items())), sorted(final)


def collect_exhibition(k, year):
    """시범경기 일정·결과 (3월 한 달, 요청 1번). 정규시즌 일정과 섞이지 않게 따로 저장해요."""
    res = k.ws(SCHEDULE_WS, {"leId": "1", "srIdList": "1", "seasonId": str(year),
                             "gameMonth": "03", "teamId": ""})
    if res.get("rows") is None:
        return None
    return dict(sorted(parse_schedule(year, res.get("rows", [])).items()))


# ---------- 선수 ----------

SEARCH_PAGE = "/Player/Search.aspx"
REGISTER_PAGE = "/Player/Register.aspx"
POS = {"투수": "투수", "포수": "포수", "내야수": "내야수", "외야수": "외야수"}


def collect_roster(k, kbo_code):
    """선수 조회(팀 선택) 모든 쪽을 넘기며 명단을 모아요."""
    html = k.postback(SEARCH_PAGE, k.get(SEARCH_PAGE), {P + "ddlTeam": kbo_code, P + "ddlPosition": "",
                                                       "__EVENTTARGET": P + "ddlTeam"})
    players, page = {}, 1
    while True:
        doc = soup(html)
        for tr in doc.select("table tbody tr"):
            a = tr.find("a")
            c = cells(tr)
            if not a or len(c) < 7:
                continue
            href = a["href"]
            pid = re.search(r"playerId=(\d+)", href).group(1)
            if not c[3]:
                continue  # 포지션이 비어 있는 항목(예: 이정준, 1977년생·등번호 없음)은 KBO 쪽 옛 등록 정보라 빼요
            players[pid] = {"id": pid, "no": c[0] or None, "name": c[1], "pos": POS.get(c[3], c[3]),
                            "birthday": c[4], "body": c[5], "school": c[6], "link": href}
        page += 1
        btn = doc.find("a", id=re.compile(rf"ucPager_btnNo{page}$"))
        if not btn:
            break
        html = k.postback(SEARCH_PAGE, html, {"__EVENTTARGET": P + f"ucPager$btnNo{page}"})
    return players


MANAGERS = {}  # KBO 구단 코드 → 감독 이름 (1군 등록 현황 페이지의 감독 표)


def collect_first_squad(k, kbo_code, game_days=()):
    """1군 등록 현황(공식). 페이지는 리그 마지막 경기일을 기본으로 보여주는데,
    그날 경기가 없던 구단은 명단이 비어 나와요. 그러면 그 구단의 마지막 경기일로 다시 찾아요.
    game_days: 그 구단 경기일(YYYYMMDD) 목록, 최근 순."""
    first = k.get(REGISTER_PAGE)

    def read(html):
        doc = soup(html)
        as_of = (doc.select_one("[id$=hfSearchDate]") or {}).get("value")
        ids = set()
        for t in doc.find_all("table"):
            head = t.find("thead").get_text(" ", strip=True) if t.find("thead") else ""
            if "감독" in head and kbo_code not in MANAGERS:  # 감독 표: 이름 칸을 찾아 첫 줄 이름
                rows = table_rows(t)
                print(f"  감독 표 머리글: {head} / 첫 줄: {rows[:1]}")
                for r in rows[:1]:
                    name = next((r[h] for h in ("선수명", "성명", "이름", "감독") if r.get(h)), None) \
                        or next((v for v in r.values() if re.fullmatch(r"[가-힣]{2,4}", v or "")), None)
                    if name:
                        MANAGERS[kbo_code] = name
            if any(p in head for p in POS) and "선수명" not in head:  # 투수/포수/내야수/외야수 표
                for a in t.select("tbody a"):
                    m = re.search(r"playerId=(\d+)", a["href"])
                    if m:
                        ids.add(m.group(1))
        return as_of, ids

    as_of, ids = read(k.postback(REGISTER_PAGE, first, {P + "hfSearchTeam": kbo_code, P + "btnCalendarSelect": ""}))
    for day in [d for d in game_days if not as_of or d <= as_of][:3]:
        if ids:
            break
        as_of, ids = read(k.postback(REGISTER_PAGE, first, {P + "hfSearchTeam": kbo_code, P + "hfSearchDate": day,
                                                            P + "btnCalendarSelect": ""}))
    return as_of, ids


PROFILE = {}  # 선수 id → KBO 선수 프로필의 입단년도·지명순위·연봉 (예: {"입단년도": "16LG", "지명순위": "16 LG 2차 1라운드 3순위", "연봉": "50000만원"})


def profile_of(doc, pid=None):
    """선수 페이지 프로필 상자에서 입단년도·지명순위·연봉 등을 읽어요."""
    info = {}
    for li in doc.find_all("li"):
        m = re.match(r"\s*(입단년도|지명순위|포지션|생년월일|신장/체중|경력|등번호|연봉)\s*[:：]\s*(.+)", li.get_text(" ", strip=True))
        if m:
            info[m.group(1)] = m.group(2).strip()
    if pid:
        PROFILE[pid] = info
    return info


def hand_of(info):
    """프로필 '포지션: 외야수(우투좌타)'의 괄호 안 투타. 없으면 None."""
    m = re.search(r"\(([좌우양]투[좌우양]타)\)", info.get("포지션", ""))
    return m.group(1) if m else None


def photo_of(doc):
    img = doc.select_one("[id$=playerProfile_imgProgile]") or doc.select_one(".photo img")
    if not img or not img.get("src"):
        return None
    src = img["src"]
    return "https:" + src if src.startswith("//") else src


def first_team_seasons(k, pid, is_pitcher):
    """1군 통산기록 페이지: 연도별 기록 + 통산 합계."""
    kind = "PitcherDetail" if is_pitcher else "HitterDetail"
    doc = soup(k.get(f"/Record/Player/{kind}/Total.aspx?playerId={pid}"))
    profile_of(doc, pid)
    table = next((t for t in doc.find_all("table") if (t.get("summary") or "").startswith("통산기록")), None)
    seasons, career = [], None
    if table:
        for r in table_rows(table):
            seasons.append({"y": num(r.get("연도")), "team": r.get("팀명"), "level": "1군",
                            **{h: num(v) if h != "IP" else v for h, v in r.items() if h not in ("연도", "팀명")}})
        foot = table.find("tfoot")
        if foot and foot.find("tr"):
            head = [th.get_text(strip=True) for th in table.find("thead").find_all("th")]
            row = cells(foot.find("tr"))
            career = {h: (num(v) if h != "IP" else v) for h, v in zip(head[2:], row[1:])}
    return photo_of(doc), seasons, career


def basic_this_year(k, pid, is_pitcher=False):
    """1군 기본기록 페이지(올해). 통산기록 페이지에 없는 항목이 있어요.
    타자: 희생번트(SAC)·희생플라이(SF)·고의4구(IBB) → BABIP 계산에 필요
    투수: 투구수(NP)·피안타율(AVG)·퀄리티스타트(QS)·블론세이브(BSV)·고의4구·폭투·보크 (공식 값 그대로)"""
    kind = "PitcherDetail" if is_pitcher else "HitterDetail"
    doc = soup(k.get(f"/Record/Player/{kind}/Basic.aspx?playerId={pid}"))
    merged = {}
    keys = ("NP", "QS", "BSV", "SF") if is_pitcher else ("SF", "IBB")
    for t in doc.find_all("table"):
        if not t.find("thead"):
            continue
        rows = table_rows(t)
        if rows and any(key in rows[0] for key in keys):
            merged.update({h: num(v) if h != "IP" else v for h, v in rows[0].items()})
    return merged


# 투수 올해 1군 기록에 기본기록 페이지에서 더해 넣는 항목
PITCHER_EXTRA = ("NP", "AVG", "QS", "BSV", "IBB", "WP", "BK", "SAC", "SF", "2B", "3B")


def parse_game_rows(doc, futures=False):
    """일자별 기록 표들 → 경기별 기록 목록(날짜순). 1군은 월별 표 여러 개, 퓨처스는 '일자' 표 하나."""
    games = []
    for t in doc.find_all("table"):
        thead = t.find("thead")
        if not thead:
            continue
        head = [th.get_text(strip=True) for th in thead.find_all("th")]
        if not head:
            continue
        if futures and head[0] != "일자":
            continue
        if not futures and not head[0].endswith("월"):
            continue
        for r in table_rows(t):
            first = r[head[0]]
            if not re.match(r"\d+\.\d+", first):
                continue
            games.append({"date": first, **{h: (num(v) if h != "IP" else v) for h, v in r.items() if h != head[0]}})
    return sorted(games, key=lambda g: tuple(int(x) for x in g["date"].split(".")))


def daily_games(k, pid, is_pitcher):
    """1군 일자별 기록(올해). 최근 10경기 계산에 써요."""
    kind = "PitcherDetail" if is_pitcher else "HitterDetail"
    return parse_game_rows(soup(k.get(f"/Record/Player/{kind}/Daily.aspx?playerId={pid}")))


def futures_season(k, pid, is_pitcher):
    """퓨처스 선수 페이지: 올해 퓨처스 기록만 있어요."""
    kind = "PitcherDetail" if is_pitcher else "HitterDetail"
    doc = soup(k.get(f"/Futures/Player/{kind}.aspx?playerId={pid}"))
    profile_of(doc, pid)
    rows = []
    for t in doc.find_all("table"):
        if t.find("thead") and "팀명" in t.find("thead").get_text():
            rows = table_rows(t)
            break
    season = [{"team": r.get("팀명"), "level": "퓨처스",
               **{h: num(v) if h != "IP" else v for h, v in r.items() if h != "팀명"}} for r in rows]
    return photo_of(doc), season, parse_game_rows(doc, futures=True)


def collect_players(k, team_code, kbo_code, this_year, old, season_over, now, refresh_day=1, game_days=(), roster=None,
                    first_ids=None, drop=(), extra=None, played=True):
    """선수 기록은 바뀔 수 있는 선수만 다시 받아요.
    - 처음 보는 선수: 받음
    - 시즌 중: 1군 엔트리 선수는 구단이 지난 수집 뒤에 경기를 했을 때만(played),
      그 밖의 선수는 주 1번(선수마다 요일을 나눠서, weekly_day)
    - 비시즌(남은 경기 없음): 끝난 기록이라 다시 받지 않음
    - 매달 1일: 사진·프로필이 바뀌었을 수 있어 전체를 한 번 새로"""
    if roster is None:
        roster = collect_roster(k, kbo_code)
        as_of, first = collect_first_squad(k, kbo_code, game_days)
        print(f"  명단 {len(roster)}명, 1군 엔트리 {len(first)}명 ({as_of} 기준)")
        for pid in drop:  # FA 미계약·다른 팀과 계약한 선수: KBO 명단에 남아 있어도 이 구단에서는 빼요 (data/fa_market.json)
            roster.pop(pid, None)
        for pid, e in (extra or {}).items():  # 이 구단과 FA 계약했는데 KBO 명단에 아직 없는 선수
            roster.setdefault(pid, e)
    else:  # 구단 명단 밖 선수(FA 미계약 등): 퓨처스 기록은 받지 않고 1군 기록만. 상무 선수는 first_ids=set()으로 퓨처스 기록도
        as_of, first = None, set(roster) if first_ids is None else first_ids
    cached = {p["id"]: p for p in old}
    out, fetched = [], 0
    for i, (pid, p) in enumerate(sorted(roster.items(), key=lambda x: (x[1]["pos"], x[1]["name"]))):
        is_pitcher = p["pos"] == "투수"
        c = cached.get(pid)
        fresh = (c is None or now.day == refresh_day or c.get("pos") != p["pos"]
                 or "recent10" not in c  # 저장 형식이 바뀐 뒤 처음 한 번은 새로 받아요
                 or (is_pitcher and any(s.get("y") == this_year and s.get("level") == "1군" and "QS" not in s
                                        for s in c.get("seasons") or []))  # 투수 추가 항목(QS 등)이 없으면 한 번 새로
                 or (not season_over and ((pid in first and played) or weekly_day(pid) == now.weekday())))
        if not fresh:
            # 입단년도·연봉을 아직 못 받은 선수는 프로필 쪽 한 장만 받아요 (한 번만).
            # 새 연봉은 2~3월에 등록되니, 그때만 구단마다 주 1회(새벽 수집) 연봉을 다시 확인해요. 나머지 때는 매달 전체 새로고침에 맡겨요
            salary_week = now.month in (2, 3) and now.weekday() == refresh_day % 7 and now.hour < 12
            if "joined" not in c or "salary" not in c or "hand" not in c or salary_week:  # hand(투타)는 처음 한 번 채워요
                try:
                    info = profile_of(soup(k.get(p["link"])))
                    c["joined"], c["salary"], c["hand"] = info.get("입단년도"), info.get("연봉"), hand_of(info)
                except Exception as e:
                    print(f"  ! {p['name']}({pid}) 프로필 실패: {e}")
            out.append({**c, "squad": "1군" if pid in first else "2군", "no": p["no"], "name": p["name"],
                        "body": p["body"], "school": p["school"], "source": BASE + p["link"]})
            continue
        fetched += 1
        try:
            if p["link"].startswith("/Record/"):
                photo, seasons, career = first_team_seasons(k, pid, is_pitcher)
                seasons = [s for s in seasons if isinstance(s["y"], int)]  # 데뷔 이후 1군 기록 전부
                cur = [s for s in seasons if s["y"] == this_year]
                if cur and len(cur) == 1:  # 올해 한 팀에서만 뛴 경우 (이적하면 줄이 나뉘어서 합계와 안 맞아요)
                    extra = basic_this_year(k, pid, is_pitcher)
                    for key in (PITCHER_EXTRA if is_pitcher else ("SAC", "SF", "IBB")):
                        if key in extra:
                            cur[0][key] = extra[key]
                recent = daily_games(k, pid, is_pitcher) if cur else []
                recent_level = "1군"
                if pid not in first:  # 2군 선수는 올해 퓨처스 기록도 함께
                    fphoto, fut, fut_games = futures_season(k, pid, is_pitcher)
                    photo = photo or fphoto  # 1군 기록이 없는 선수(상무 등)는 퓨처스 페이지 사진
                    md = lambda g: tuple(int(x) for x in g["date"].split("."))
                    if fut_games and (not recent or md(fut_games[-1]) > md(recent[-1])):  # 더 최근에 뛴 쪽
                        recent, recent_level = fut_games, "퓨처스"
                    for s in fut:
                        s["y"] = this_year
                    seasons += fut
            else:
                photo, seasons, recent = futures_season(k, pid, is_pitcher)
                recent_level = "퓨처스"
                for s in seasons:
                    s["y"] = this_year
                career = None
        except Exception as e:  # 한 선수 페이지가 이상해도 전체는 계속
            print(f"  ! {p['name']}({pid}) 기록 실패: {e}")
            if c:  # 받아 둔 기록이 있으면 빈 기록으로 덮어쓰지 않고 그대로 둬요 (다음 수집 때 다시 받아요)
                out.append({**c, "squad": "1군" if pid in first else "2군", "no": p["no"], "name": p["name"],
                            "body": p["body"], "school": p["school"], "source": BASE + p["link"]})
                continue
            photo, seasons, career, recent, recent_level = None, [], None, [], None
        for s in seasons:
            calc.add_season_values(s, is_pitcher)
        out.append({"id": pid, "team": team_code, "squad": "1군" if pid in first else "2군",
                    "pos": p["pos"], "no": p["no"], "name": p["name"], "birthday": p["birthday"],
                    "body": p["body"], "school": p["school"], "photo": photo,
                    "seasons": seasons, "career": career, "joined": PROFILE.get(pid, {}).get("입단년도"),
                    "salary": PROFILE.get(pid, {}).get("연봉"),
                    "hand": hand_of(PROFILE.get(pid, {})),  # 투타 (예: "우투좌타", KBO 선수 프로필)  # KBO 등록 연봉 (예: "50000만원"). 새 연봉이 나오기 전엔 지난해 값
                    "recent10": calc.recent10(recent[-10:], is_pitcher, recent_level) if recent else None,
                    "source": BASE + p["link"]})
        if fetched % 20 == 0:
            print(f"  선수 기록 {fetched}명 받음")
    print(f"  선수 기록 새로 받은 선수 {fetched}명, 저장해 둔 기록 쓴 선수 {len(roster) - fetched}명")
    return as_of, out


# ---------- 구단 명단 밖 선수 (FA 미계약 등) ----------
FA_CODE = "fa"  # data/teams/fa 에 따로 둬요. 구단 목록·순위표에는 나오지 않고, 검색·기록 순위·선수 화면에만 나와요
FA_EXCLUDE = Path(__file__).with_name("fa_exclude.txt")  # 아예 보여주지 않을 선수 id (은퇴·방출 등, 직접 적어요). 구단 명단·FA 모두에서 빼요
FA_MARKET = "fa_market.json"  # data/ 안에 직접 적는 FA 명단 (홈 FA 카드와 같은 파일). 승인 공시 선수 + 계약 내용


def fa_market(out):
    """data/fa_market.json → (미계약 {id: 명단 줄}, 다른 팀과 계약 {id: {from, to, term, date}}).
    KBO 선수 조회에는 FA를 신청한 뒤에도 원소속 구단 선수로 남아 있거나, 다른 팀과 계약한 뒤에도 한동안 예전 팀에 남아 있어요.
    그래서 이 명단을 기준으로 미계약 선수는 FA로, 이적 계약 선수는 새 팀으로 보여줘요."""
    unsigned, moved = {}, {}
    for p in load(out / FA_MARKET).get("players", []):
        s = p.get("signed")
        if not s:
            unsigned[str(p["id"])] = p
        elif s.get("to") and s["to"] != p.get("from"):
            moved[str(p["id"])] = {"from": p.get("from"), **s}
    return unsigned, moved


def _roster_entry(rec):
    """저장해 둔 선수 기록 → 구단 명단 한 줄 모양 (등번호는 새 팀에서 모르니 비워요)"""
    kind = "PitcherDetail" if rec["pos"] == "투수" else "HitterDetail"
    return {"id": rec["id"], "no": None, "name": rec["name"], "pos": rec["pos"], "birthday": rec.get("birthday"),
            "body": rec.get("body"), "school": rec.get("school"),
            "link": f"/Record/Player/{kind}/Basic.aspx?playerId={rec['id']}"}


def _id_file(path):
    if not path.exists():
        return set()
    return {line.split("#")[0].strip() for line in path.read_text(encoding="utf-8").splitlines()} - {""}


def fa_excluded():
    return _id_file(FA_EXCLUDE)


PREV_DIR = "prev"  # 직전 시즌 순위 보관 (data/prev/leaders.json, top.json, ranks/*.json). 순위 화면 시즌 스위치에 써요


def archive_prev_season(out, this_year):
    """시즌이 바뀌어 처음 수집할 때(leaders.json 시즌 < 올해) 직전 시즌 순위를 data/prev/ 로 옮겨 둬요.
    통산 순위(C_*)는 현역 기준이라 보관하지 않아요. 직전 시즌 하나만 두고, 그보다 오래된 보관본은 지워요."""
    last = load(out / "leaders.json").get("season")
    if not last or last >= this_year:
        return []
    prev = out / PREV_DIR
    if prev.exists():
        for f in sorted(prev.rglob("*.json"), reverse=True):
            f.unlink()
    changed = []
    for name in ("leaders.json", "top.json"):
        if (out / name).exists() and save(prev / name, load(out / name)):
            changed.append(f"{PREV_DIR}/{name}")
    for f in sorted((out / "ranks").glob("*.json")):
        d = load(f)
        if not d.get("career") and save(prev / "ranks" / f.name, d):
            changed.append(f"{PREV_DIR}/ranks/{f.name}")
    print(f"  {last} 시즌 순위를 {PREV_DIR}/ 에 보관 ({len(changed)}개 파일)")
    return changed


RELEASED = "released.json"  # 방출(fa_exclude.txt)로 선수 화면에서 뺀 선수의 올해 1군 기록. 기록별 순위에만 써요


def keep_released(out, team, old_players, this_year):
    """fa_exclude.txt 선수를 구단 명단에서 빼기 전에, 올해 1군 기록을 data/released.json 에 남겨요.
    선수 화면은 없어져도 올해 기록별 순위(ranks)에는 그대로 들어가요 (순위가 실제와 달라지지 않게)."""
    skip = fa_excluded()
    data = load(out / RELEASED) or {}
    keep = {pid: r for pid, r in (data.get("players") or {}).items() if r.get("y") == this_year}
    for p in old_players:
        s = next((x for x in p.get("seasons") or [] if x.get("y") == this_year and x.get("level") == "1군"), None)
        if p["id"] in skip and s:
            keep[p["id"]] = {"team": p.get("club", team) or team, "name": p["name"], "pos": p["pos"], "y": this_year, "season": s}
    if keep == (data.get("players") or {}):
        return False
    return save(out / RELEASED, {"_note": "방출 선수(scraper/fa_exclude.txt)의 올해 1군 기록. 선수 화면은 없고 기록별 순위에만 써요.",
                                 "players": keep})


def _profile_fields(pid):
    """선수 페이지 프로필에서 읽은 값을 구단 명단과 같은 모양으로 바꿔요. 못 읽으면 None."""
    info = PROFILE.get(pid, {})
    pos = re.match(r"(투수|포수|내야수|외야수)", info.get("포지션", ""))
    bd = re.match(r"(\d{4})\D+(\d{1,2})\D+(\d{1,2})", info.get("생년월일", ""))
    body = re.match(r"(\d+)\s*cm\s*/\s*(\d+)\s*kg", info.get("신장/체중", ""))
    return {"pos": pos.group(1) if pos else None,
            "birthday": f"{bd.group(1)}-{int(bd.group(2)):02d}-{int(bd.group(3)):02d}" if bd else None,
            "body": f"{body.group(1)}cm, {body.group(2)}kg" if body else None,
            "school": info.get("경력") or None}


def collect_free_agents(k, out, leaders, this_year, season_over, now, unsigned=None, prev=None):
    """올해 규정 기록 목록(또는 지난번 목록)에 있는데 10개 구단 명단 어디에도 없는 선수.
    비시즌엔 계약 중인 선수도 KBO 선수 조회에서 잠깐 빠져요. 구단 명단에는 넣지 않고 data/teams/fa 에 따로 모아요.
    FA 미계약 선수(data/fa_market.json)는 구단 명단에 남아 있어도 여기로 와요.
    보여줄 소속(club): FA 미계약 선수면 None(FA), 아니면 올해 마지막 1군 소속팀.
    다시 어느 구단 명단에 오르면 여기서 저절로 빠져요."""
    on_roster = set()
    for t in [*TEAMS, SANGMU_CODE]:  # 상무 선수는 명단 밖(FA) 선수가 아니에요
        on_roster |= {p["id"] for p in load(out / "teams" / t / "players.json").get("players", [])}
    old = load(out / "teams" / FA_CODE / "players.json").get("players", [])
    have = {p["id"] for p in old}  # 구단 명단에서 옮겨 온 FA 선수는 예전 팀에서 받아 둔 기록을 그대로 써요
    old += [{**(prev or {})[pid], "team": FA_CODE} for pid in (unsigned or {}) if pid in (prev or {}) and pid not in have]
    cand = {pid: (r.get("name"), kind == "pitcher") for kind in ("hitter", "pitcher")
            for pid, r in (leaders.get(kind) or {}).items()}
    unsigned = unsigned or {}
    on_roster -= set(unsigned)  # 구단 명단 쪽에서 이미 뺐지만, 혹시 남아 있어도 FA 쪽에 보여요
    for pid, m in unsigned.items():
        cand[pid] = (m["name"], m.get("pos") == "투수")
    for p in old:
        cand.setdefault(p["id"], (p["name"], p["pos"] == "투수"))
    cached = {p["id"]: p for p in old}
    roster, skip = {}, fa_excluded()
    for pid, (name, is_p) in cand.items():
        if pid in on_roster or pid in skip or not name:
            continue
        c = cached.get(pid, {})
        kind = "PitcherDetail" if is_p else "HitterDetail"
        roster[pid] = {"id": pid, "no": None, "name": name,
                       "pos": "투수" if is_p else (c.get("pos") or (unsigned.get(pid) or {}).get("pos") or "타자"),
                       "birthday": c.get("birthday"), "body": c.get("body"), "school": c.get("school"),
                       "link": f"/Record/Player/{kind}/Basic.aspx?playerId={pid}"}
    print(f"  구단 명단 밖 선수 {len(roster)}명: {', '.join(p['name'] for p in roster.values()) or '없음'}")
    if not roster:
        return []
    _, players = collect_players(k, FA_CODE, None, this_year, old, season_over, now,
                                 refresh_day=len(TEAMS) + 1, roster=roster)
    fa = set(unsigned)
    for p in players:
        cur = [s for s in p["seasons"] if s.get("y") == this_year and s.get("level") == "1군" and s.get("team")]
        last = cur[-1]["team"] if cur else (leaders.get("pitcher" if p["pos"] == "투수" else "hitter", {}).get(p["id"]) or {}).get("team")
        p["club"] = None if p["id"] in fa else NAME_TO_CODE.get(last)
        p["squad"] = "FA" if p["id"] in fa else "명단 외"
        for key, v in _profile_fields(p["id"]).items():  # 이번에 프로필을 새로 읽은 선수만 값이 있어요
            if v and (key != "pos" or p["pos"] != "투수"):
                p[key] = v
    return players


# ---------- 상무(국군체육부대) 복무 선수 ----------
# 상무는 퓨처스리그에만 있는 팀이에요. 입대한 선수는 KBO '군보류'로 원소속 구단 명단(선수 조회)에서 빠져요.
# 그래서 data/teams/sangmu 에 따로 모으고, 원소속 구단(club)과 전역 예정 달(military.until)을 붙여요.
SANGMU_CODE = "sangmu"
SANGMU_LIST = Path(__file__).with_name("sangmu_list.txt")  # 퓨처스 등록 현황에 아직 안 나온 입대 선수 id (12월 입대 등, 직접 적어요)
SANGMU_DONE = Path(__file__).with_name("sangmu_done.txt")  # 기사로 전역·복귀가 확인된 선수 id (구단 명단에 오르기 전까지 원소속 구단 2군에 보여요)
FUTURES_REGISTER = "/Futures/Player/Register.aspx"  # 퓨처스 등록 현황 (공식). 팀 코드 SM = 상무
TRADE_WS = "/ws/Player.asmx/GetTradeList"  # 선수 이동 현황 (공식). 항목 2 = 군보류
SERVICE_MONTHS = 18  # 상무(육군) 복무 기간. 군보류 공시 달 + 18개월 = 전역 예정 달 (예: 2026-12 입대 → 2028-06)


def _sangmu_list():
    """sangmu_list.txt: 한 줄에 '선수id [구단코드] [전역 달 YYYY-MM]'. 둘 다 군보류 공시에서 못 찾을 때만 적어요.
    → {id: (구단코드 또는 None, 전역 달 또는 None)}"""
    out = {}
    if SANGMU_LIST.exists():
        for line in SANGMU_LIST.read_text(encoding="utf-8").splitlines():
            parts = line.split("#")[0].split()
            if parts:
                club = next((x for x in parts[1:] if x in TEAMS), None)
                until = next((x for x in parts[1:] if re.fullmatch(r"\d{4}-\d{2}", x)), None)
                out[parts[0]] = (club, until)
    return out


def _trade_rows(k, this_year, section):
    """선수 이동 현황 공시 (최근 3년, 항목 하나). [{date, kind, team(구단 코드), name, pos, note}] 최근 순."""
    rows = []
    for y in (this_year, this_year - 1, this_year - 2):
        for page in range(1, 20):
            r = k.ws(TRADE_WS, {"seasonId": y, "monthId": "0", "bdSc": section, "teamName": "", "searchIf": "",
                                "pageNo": page, "listCount": 20}, referer="/Player/Trade.aspx")
            got = r.get("rows") or []
            for row in got:
                c = [re.sub(r"<[^>]+>", "", str(x.get("Text") or "")).strip() for x in row.get("row", [])]
                m = re.match(r"(.+?)\((투수|포수|내야수|외야수)\)$", c[3] if len(c) > 3 else "")
                if m and NAME_TO_CODE.get(c[2]):
                    rows.append({"date": c[0], "kind": c[1], "team": NAME_TO_CODE[c[2]], "name": m.group(1), "pos": m.group(2),
                                 "note": c[4] if len(c) > 4 else ""})
            if len(got) < 20:
                break
    return sorted(rows, key=lambda r: r["date"], reverse=True)


def collect_military(k, this_year):
    """'군보류' 공시. 군보류에는 현역·사회복무 입대도 섞여 있어서, 상무 선수인지는 여기서 정하지 않고 원소속 구단·입대 날짜만 찾아요."""
    return [r for r in _trade_rows(k, this_year, "2") if r["kind"] == "군보류"]


MOVE_SECTIONS = ("11", "12", "15")  # 트레이드, 트레이드(웨이버), 2차 드래프트. 군보류 선수도 구단끼리 옮길 수 있어요


def collect_moves(k, this_year):
    """구단을 옮긴 공시 (팀 = 옮겨 간 구단, 비고 = 'A→B'). 날짜순."""
    rows = []
    for sec in MOVE_SECTIONS:
        rows += _trade_rows(k, this_year, sec)
    return sorted(rows, key=lambda r: r["date"])


def collect_sangmu_register(k):
    """퓨처스 등록 현황에서 상무 선수 (그 날짜에 등록된 선수 + 그날 등록·말소 표). {id: 명단 항목}"""
    html = k.get(FUTURES_REGISTER)
    doc = soup(k.postback(FUTURES_REGISTER, html, {P + "hfSearchTeam": "SM", P + "btnCalendarSelect": ""}))
    if (doc.select_one("[id$=hfSearchTeam]") or {}).get("value") != "SM":
        print("  ! 퓨처스 등록 현황에서 상무를 못 골랐어요")
        return {}, None
    as_of = (doc.select_one("[id$=hfSearchDate]") or {}).get("value")
    out = {}
    for t in doc.find_all("table"):
        head = [th.get_text(strip=True) for th in t.find("thead").find_all("th")] if t.find("thead") else []
        for tr in t.select("tbody tr"):
            a = tr.find("a")
            m = re.search(r"playerId=(\d+)", a.get("href", "")) if a else None
            if not m or "/Retire/" in a["href"]:  # 감독·코치는 은퇴 선수 페이지로 이어져요
                continue
            c = cells(tr)
            if len(head) > 1 and head[1] in POS:  # 투수/포수/내야수/외야수 표: 등번호 | 이름 | 투타 | 생년월일 | 체격
                pos, no, name, bd, body = head[1], c[0], c[1], c[3], c[4] if len(c) > 4 else None
            elif head[:2] == ["포지션", "이름"]:  # 그날 등록·말소 표: 포지션 | 이름 | 등번호 | 투타
                pos, name, no, bd, body = c[0], c[1], c[2], None, None
            else:
                continue
            pid = m.group(1)
            prev = out.get(pid, {})
            out[pid] = {"id": pid, "no": no or prev.get("no"), "name": name, "pos": POS.get(pos, pos),
                        "birthday": bd or prev.get("birthday"), "body": body or prev.get("body"), "school": None,
                        # 1군 기록 페이지로 받아요: 1군 기록이 있으면 통산·연도별 1군 기록까지, 없으면 퓨처스 기록만 남아요
                        "link": f"/Record/Player/{'PitcherDetail' if POS.get(pos) == '투수' else 'HitterDetail'}/Basic.aspx?playerId={pid}"}
    return out, as_of


FUTURES_RECORDS = ("/Futures/Player/Pitcher.aspx", "/Futures/Player/Hitter.aspx")  # 퓨처스 선수 기록 (팀 SM = 상무, 올해)


def collect_sangmu_records(k, known_pos):
    """올해 퓨처스 기록에 상무로 나오는 선수 (부상 등으로 등록 현황의 마지막 날짜에 없던 선수까지). {id: 명단 항목}
    known_pos: 이미 포지션을 아는 선수 id → 포지션. 타자 기록에만 나오고 포지션을 모르는 선수는 프로필에서 읽어요."""
    out = {}
    for path in FUTURES_RECORDS:
        html = k.get(path)
        sel = soup(html).select_one("select[id$=ddlTeam]")
        if not sel:
            print(f"  ! {path} 팀 선택 상자를 못 찾았어요")
            continue
        doc = soup(k.postback(path, html, {sel["name"]: "SM", "__EVENTTARGET": sel["name"]}))
        for tr in doc.select("table tbody tr"):
            a = tr.find("a")
            m = re.search(r"playerId=(\d+)", a.get("href", "")) if a else None
            c = cells(tr)
            if not m or len(c) < 3 or c[2] != "상무" or m.group(1) in out:
                continue
            pid = m.group(1)
            pos = "투수" if "Pitcher" in path else known_pos.get(pid)
            if not pos:  # 타자 기록에만 나온 선수: 프로필의 포지션
                try:
                    profile_of(soup(k.get(f"/Futures/Player/HitterDetail.aspx?playerId={pid}")), pid)
                    pos = _profile_fields(pid)["pos"]
                except Exception as e:
                    print(f"  ! {c[1]}({pid}) 프로필 실패: {e}")
            if not pos:
                continue
            out[pid] = {"id": pid, "no": None, "name": c[1], "pos": pos, "birthday": None, "body": None, "school": None,
                        "link": f"/Record/Player/{'PitcherDetail' if pos == '투수' else 'HitterDetail'}/Basic.aspx?playerId={pid}"}
    return out


def _month_add(ym, n):
    y, m = int(ym[:4]), int(ym[5:7]) + n
    return f"{y + (m - 1) // 12}-{(m - 1) % 12 + 1:02d}"


def collect_sangmu(k, out, this_year, season_over, now):
    """상무 복무 선수 = 퓨처스 등록 현황(상무) + 올해 퓨처스 기록(상무) + sangmu_list.txt + 지난번 목록.
    전역 예정 달이 지나도 '확실한 전역'(KBO 구단 명단에 다시 오름 = 공식, 또는 sangmu_done.txt = 기사)이 뜨기 전까진 그대로 둬요.
    구단 명단에 다시 오르면 여기서 빠지고 구단 선수로 보여요.
    원소속 구단: 군보류 공시(이름·포지션이 같은 가장 최근 줄) → sangmu_list.txt의 구단코드 → 마지막 1군 소속팀."""
    reg, as_of = collect_sangmu_register(k)
    try:
        recs = collect_sangmu_records(k, {pid: r["pos"] for pid, r in reg.items()})
    except Exception as e:
        print(f"  ! 퓨처스 기록(상무) 실패: {e}")
        recs = {}
    for pid, r in recs.items():  # 등록 현황에 없던 선수만 더해요 (등록 현황 쪽에 등번호·생년월일이 있어요)
        reg.setdefault(pid, r)
    listed = _sangmu_list()
    military = collect_military(k, this_year)
    try:
        moves = collect_moves(k, this_year)
    except Exception as e:
        print(f"  ! 트레이드 공시 실패: {e}")
        moves = []
    print(f"  퓨처스 등록 현황(상무, {as_of}) + 올해 퓨처스 기록(상무) {len(reg)}명, 직접 적은 입대 선수 {len(listed)}명, 군보류 공시 {len(military)}줄")
    known = {}  # 다른 묶음에 이미 저장된 선수 정보 (직접 적은 선수의 이름·포지션 찾기)
    for d in sorted((out / "teams").iterdir()) if (out / "teams").exists() else []:
        for p in load(d / "players.json").get("players", []):
            known.setdefault(p["id"], p)
    old = load(out / "teams" / SANGMU_CODE / "players.json").get("players", [])
    for p in old:
        known[p["id"]] = p
    on_team = set()  # 지금 KBO 구단 명단(선수 조회)에 있는 선수
    for t in TEAMS:
        on_team |= {p["id"] for p in load(out / "teams" / t / "players.json").get("players", [])}
    done = _id_file(SANGMU_DONE)
    roster = dict(reg)
    for pid in [*listed, *(p["id"] for p in old)]:  # 지난번 목록의 선수는 확실한 전역 전까지 이어서 둬요
        if pid in roster:
            continue
        p = known.get(pid)
        if not p:
            print(f"  ! sangmu_list.txt의 {pid}: 저장된 선수 정보가 없어 건너뛰어요")
            continue
        kind = "PitcherDetail" if p["pos"] == "투수" else "HitterDetail"
        has_first = any(s.get("level") == "1군" for s in p.get("seasons") or [])
        roster[pid] = {"id": pid, "no": p.get("no"), "name": p["name"], "pos": p["pos"], "birthday": p.get("birthday"),
                       "body": p.get("body"), "school": p.get("school"),
                       "link": f"/Record/Player/{kind}/Basic.aspx?playerId={pid}" if has_first
                               else f"/Futures/Player/{kind}.aspx?playerId={pid}"}
    this_month = now.strftime("%Y-%m")
    info = {}
    for pid, r in roster.items():
        same = [m for m in military if m["name"] == r["name"] and m["pos"] == r["pos"]]
        l_club, l_until = listed.get(pid) or (None, None)
        if l_club:  # 직접 적은 구단코드가 있으면 그 구단 줄만
            same = [m for m in same if m["team"] == l_club] or same
        if len({m["team"] for m in same}) > 1:  # 이름·포지션이 같은 군보류가 여러 구단에 있으면 마지막 1군 소속팀과 같은 줄
            last = [s["team"] for s in (known.get(pid) or {}).get("seasons") or [] if s.get("level") == "1군" and s.get("team")]
            same = [m for m in same if last and m["team"] == NAME_TO_CODE.get(last[-1])] or same[:1]
            print(f"  ? {r['name']}({pid}) 같은 이름 군보류가 여러 줄 → {same[0]['team']} {same[0]['date']}로 골랐어요")
        hit = same[0] if same else None
        until = l_until or (_month_add(hit["date"][:7], SERVICE_MONTHS) if hit else None)
        past = bool(until and until < this_month)
        if past and pid in on_team:  # 공식: 전역 뒤 구단 명단에 다시 올랐어요 → 구단 선수로
            print(f"  {r['name']}({pid}) 전역({until}) 뒤 구단 명단에 올라 구단 선수로 옮겨요")
            continue
        if past:
            print(f"  {r['name']}({pid}) 전역 예정 {until} 지남, 구단 명단 등록 전" + (" (기사로 전역 확인)" if pid in done else ""))
        old_m = (known.get(pid) or {}).get("military") or {}
        club = l_club or (hit["team"] if hit else (known.get(pid) or {}).get("club"))
        since = hit["date"] if hit else old_m.get("since")
        for mv in moves:  # 입대 뒤 트레이드·2차 드래프트로 옮겼으면 옮겨 간 구단 (비고 'A→B'의 A가 지금 구단일 때)
            src = NAME_TO_CODE.get(mv["note"].split("→")[0].strip()) if "→" in mv["note"] else None
            if mv["name"] == r["name"] and mv["pos"] == r["pos"] and src and src == club and (not since or mv["date"] >= since):
                print(f"  {r['name']}({pid}) {mv['date']} {mv['kind']}: {club} → {mv['team']}")
                club = mv["team"]
        if not (until or old_m.get("until")):  # 육성선수로 입대하면 '군보류'가 아니라 '자유계약선수'로 공시돼 못 찾을 수 있어요
            print(f"  ! {r['name']}({pid}) 전역 달 못 찾음: 군보류 공시에 없어요. sangmu_list.txt에 '{pid} 구단코드 YYYY-MM'으로 적기")
        info[pid] = {"since": since, "until": until or old_m.get("until"), "club": club, "done": pid in done}
    roster = {pid: r for pid, r in roster.items() if pid in info}
    if not roster:
        return []
    _, players = collect_players(k, SANGMU_CODE, None, this_year, old, season_over, now,
                                 refresh_day=len(TEAMS) + 2, roster=roster, first_ids=set())
    for p in players:
        i = info[p["id"]]
        club = i["club"]
        if not club:  # 군보류 공시에서 못 찾으면 마지막 1군 소속팀
            last = [s for s in p["seasons"] if s.get("level") == "1군" and s.get("team")]
            club = NAME_TO_CODE.get(last[-1]["team"]) if last else None
        p["club"] = club
        p["squad"] = "상무"
        for key, v in _profile_fields(p["id"]).items():  # 퓨처스 기록에서만 찾은 선수는 생년월일·체격을 프로필에서
            if v and not p.get(key) and key != "pos":
                p[key] = v
        if not p.get("no"):
            no = re.search(r"\d+", PROFILE.get(p["id"], {}).get("등번호") or "")
            p["no"] = no.group(0) if no else None
        p["military"] = {"unit": "상무", "since": i["since"], "until": i["until"],
                         **({"done": True} if i["done"] else {})}  # done: 기사로 전역 확인 (구단 명단 등록 전)
        if not club:
            print(f"  ! {p['name']}({p['id']}) 원소속 구단을 못 찾았어요")
    print(f"  상무 선수 {len(players)}명: " + ", ".join(f"{p['name']}({p['club'] or '?'}·{p['military']['until'] or '?'})" for p in players))
    return players


# ---------- 리그 기록순위 (규정타석·규정이닝을 채운 선수, 공식) ----------

LEADER_PAGES = {
    "hitter": ["/Record/Player/HitterBasic/Basic1.aspx", "/Record/Player/HitterBasic/Basic2.aspx"],
    "pitcher": ["/Record/Player/PitcherBasic/Basic1.aspx"],
}


def collect_leaders(k):
    """KBO 기록순위 페이지(올해, 규정 충족 선수 전체)를 모든 쪽 넘기며 모아요. 선수 id → 기록."""
    out = {"hitter": {}, "pitcher": {}}
    for kind, pages in LEADER_PAGES.items():
        for path in pages:
            html, page = k.get(path), 1
            while True:
                doc = soup(html)
                for tr in doc.select("table tbody tr"):
                    a = tr.find("a")
                    if not a:
                        continue
                    m = re.search(r"playerId=(\d+)", a.get("href", ""))
                    head = [th.get_text(strip=True) for th in doc.find("table").find("thead").find_all("th")]
                    row = cells(tr)
                    if m and len(row) == len(head):
                        rec = out[kind].setdefault(m.group(1), {})
                        rec.update({h: num(v) for h, v in zip(head, row) if h not in ("순위", "선수명", "팀명")})
                        rec["name"], rec["team"] = row[1], row[2]
                page += 1
                btn = doc.find("a", href=re.compile(rf"ucPager\$btnNo{page}'"))
                if not btn:
                    break
                html = k.postback(path, html, {"__EVENTTARGET": P + f"ucPager$btnNo{page}"})
    print(f"  규정 충족 타자 {len(out['hitter'])}명, 투수 {len(out['pitcher'])}명")
    return out


# ---------- KBO 공식 세부기록 (구단별 전체 선수, 올해) ----------
#   타자: 장타·땅볼/뜬공 아웃·결승타·BB/K·타석당 투구수·ISOP·XR·GPA
#   투수: 선발·선발승·구원승·경기 마무리·세이브 기회·병살 유도·땅볼/뜬공 아웃
#   기록순위 페이지는 구단을 고르면 규정 미달 선수까지 모두 나와요. 구단 10개 × 1~2쪽, 투수·타자 합쳐 하루 30번 안팎 요청.
#   끝난 시즌은 다시 받지 않아요 (data/detail.json 을 그대로 써요).
DETAIL = "detail.json"
DETAIL_PAGES = {"hitter": "/Record/Player/HitterBasic/Detail1.aspx", "pitcher": "/Record/Player/PitcherBasic/Detail1.aspx"}


def parse_detail(html):
    """세부기록 표 한 쪽 → [(선수 id, {머리글: 값})], 다음 쪽 번호가 있으면 그 번호."""
    doc = soup(html)
    table = doc.find("table")
    rows = []
    if table and table.find("thead"):
        head = [th.get_text(strip=True) for th in table.find("thead").find_all("th")]
        for tr in table.select("tbody tr"):
            a = tr.find("a")
            m = re.search(r"playerId=(\d+)", a.get("href", "")) if a else None
            row = cells(tr)
            if m and len(row) == len(head):
                rec = {h: num(v) for h, v in zip(head, row) if h not in ("순위", "선수명", "팀명")}
                rec["name"], rec["team"] = row[1], row[2]
                rows.append((m.group(1), rec))
    cur = doc.select_one("a[id$='ucPager_btnNo1'].on, a.on[id*='ucPager_btnNo']")
    now = int(cur.get_text(strip=True)) if cur and cur.get_text(strip=True).isdigit() else 1
    nxt = doc.find("a", href=re.compile(rf"ucPager\$btnNo{now + 1}'"))
    return rows, (now + 1 if nxt else None)


def collect_detail(k, this_year):
    """구단마다 세부기록 표를 모든 쪽 넘기며 모아요. 같은 선수가 두 구단에 나오면(시즌 중 이적) dup 표시만 하고 쓰지 않아요."""
    out = {"hitter": {}, "pitcher": {}}
    for kind, path in DETAIL_PAGES.items():
        first = k.get(path)
        season = soup(first).select_one("select[name$='ddlSeason'] option[selected]")
        if season and num(season.get("value")) != this_year:
            raise RuntimeError(f"세부기록 시즌이 {season.get('value')}년이에요 (올해 {this_year}년)")
        for code, (kbo_code, _) in TEAMS.items():
            html = k.postback(path, first, {"__EVENTTARGET": P + "ddlTeam$ddlTeam", P + "ddlTeam$ddlTeam": kbo_code})
            while True:
                rows, nxt = parse_detail(html)
                for pid, rec in rows:
                    if pid in out[kind]:
                        out[kind][pid] = {"dup": True, "name": rec["name"]}
                    else:
                        out[kind][pid] = rec
                if not nxt:
                    break
                html = k.postback(path, html, {"__EVENTTARGET": P + f"ucPager$btnNo{nxt}"})
    print(f"  세부기록 타자 {len(out['hitter'])}명, 투수 {len(out['pitcher'])}명")
    return out


# ---------- KBO 공식 수비 기록 (data/defense.json) ----------
#   기록실 수비 기록 표: 선수마다 맡은 포지션별로 한 줄씩 (포지션·경기·선발·수비 이닝·실책 등, 머리글은 KBO 표 그대로 저장)
#   구단 10개 × 1~2쪽. 같은 선수가 여러 포지션을 맡았으면 줄을 모두 모아요.
DEFENSE = "defense.json"
DEFENSE_PAGE = "/Record/Player/Defense/Basic.aspx"


def collect_defense(k, this_year):
    first = k.get(DEFENSE_PAGE)
    doc = soup(first)
    season = doc.select_one("select[name$='ddlSeason'] option[selected]")
    if season and num(season.get("value")) != this_year:
        raise RuntimeError(f"수비 기록 시즌이 {season.get('value')}년이에요 (올해 {this_year}년)")
    selects = [sel.get("name", "").replace(P, "") for sel in doc.select("form select")]
    table = doc.find("table")
    head = [th.get_text(strip=True) for th in table.find("thead").find_all("th")] if table and table.find("thead") else []
    out, seen = {}, set()
    for code, (kbo_code, _) in TEAMS.items():
        html = k.postback(DEFENSE_PAGE, first, {"__EVENTTARGET": P + "ddlTeam$ddlTeam", P + "ddlTeam$ddlTeam": kbo_code})
        pages = 0
        while True:
            rows, nxt = parse_detail(html)
            for pid, rec in rows:
                key = (pid, rec.get("POS"), rec.get("team"))
                if key in seen:
                    continue
                seen.add(key)
                out.setdefault(pid, []).append(rec)
            pages += 1
            if not nxt or pages >= 5:
                break
            html = k.postback(DEFENSE_PAGE, html, {"__EVENTTARGET": P + f"ucPager$btnNo{nxt}"})
    print(f"  수비 기록 {len(out)}명 (머리글: {' '.join(head)})")
    return {"season": this_year, "head": head, "selects": selects, "players": out, "source": BASE + DEFENSE_PAGE}


# 홈 화면 순위표. 누적 기록(승·홈런·도루)은 KBO가 전체 선수로 매긴 순위를 그대로,
# 비율 기록(평균자책·OPS·9이닝당 탈삼진)은 규정 충족 선수만으로 순위를 매겨요 (KBO 방식과 같아요).
TOP_N = 10
TOP_SORTED = [  # (구분, 항목, 페이지, KBO 정렬 열)
    ("pitcher", "W", "/Record/Player/PitcherBasic/Basic1.aspx", "W_CN"),
    ("hitter", "HR", "/Record/Player/HitterBasic/Basic1.aspx", "HR_CN"),
    ("hitter", "SB", "/Record/Player/Runner/Basic.aspx", "SB_CN"),
]


def _entry(rank, pid, name, team, value):
    return {"rank": rank, "id": pid, "name": name, "team": NAME_TO_CODE.get(team, team), "value": value}


def _rank_by(rows, key, reverse, digits):
    """규정 충족 선수 목록 → 공동 순위를 반영한 상위 목록."""
    vals = [(pid, r, round(v, digits)) for pid, r in rows.items() if (v := key(r)) is not None]
    vals.sort(key=lambda x: x[2], reverse=reverse)
    out, rank = [], 0
    for i, (pid, r, v) in enumerate(vals):
        if i == 0 or v != vals[i - 1][2]:
            rank = i + 1
        if rank > TOP_N:
            break
        out.append(_entry(rank, pid, r["name"], r["team"], v))
    return out


def collect_top(k, leaders):
    top = {"pitcher": {}, "hitter": {}}
    for kind, stat, path, col in TOP_SORTED:
        html = k.get(path)
        html = k.postback(path, html, {"__EVENTTARGET": P + "lbtnOrderBy",
                                       P + "hfOrderByCol": col, P + "hfOrderBy": "DESC"})
        doc = soup(html)
        head = [th.get_text(strip=True) for th in doc.find("table").find("thead").find_all("th")]
        rows = []
        for tr in doc.select("table tbody tr"):
            a, row = tr.find("a"), cells(tr)
            m = re.search(r"playerId=(\d+)", a.get("href", "")) if a else None
            if not m or len(row) != len(head):
                continue
            rank = num(row[0])
            if not isinstance(rank, int) or rank > TOP_N:
                break
            rows.append(_entry(rank, m.group(1), row[1], row[2], num(row[head.index(stat)])))
        top[kind][stat] = rows
    pit, hit = leaders.get("pitcher", {}), leaders.get("hitter", {})
    k9 = lambda r: (r["SO"] * 9 / ip) if (ip := calc.innings(r.get("IP"))) else None
    top["pitcher"]["K9"] = _rank_by(pit, k9, True, 2)
    top["pitcher"]["ERA"] = _rank_by(pit, lambda r: r.get("ERA"), False, 2)
    top["hitter"]["OPS"] = _rank_by(hit, lambda r: r.get("OPS"), True, 3)
    print("  순위표: " + ", ".join(f"{s} {len(v)}명" for kind in top.values() for s, v in kind.items()))
    return top


# ---------- 구장별 기록 ----------
# KBO 선수 '경기별기록' 페이지(Game.aspx)의 구장별·홈/방문별 표 (정규시즌). 연도는 선택 상자를 바꿔 다시 요청해요.
# data/parks/{선수 id}.json 한 파일에 연도별로 모아요. 선수 화면 '구장별 기록' 탭을 열 때만 읽어요.
# - 지난 시즌: 한 번 받으면 끝난 기록이라 다시 받지 않아요 (처음엔 KBO 서버 부담을 나누려고 한 번에 budget 요청까지만)
# - 올해: 시즌 중엔 선수마다 주 1번 (요일을 나눠서, weekly_day). 시즌이 끝나면 마지막으로 한 번 더 받고 고정
PARKS_DIR = "parks"
PARK_FIRST_YEAR = 2001  # KBO 선수 페이지 연도 선택 상자의 첫해
PARK_KEYS = {"h": ("G", "PA", "AB", "R", "H", "2B", "3B", "HR", "RBI", "SB", "CS", "BB", "HBP", "SO", "GDP"),
             "p": ("G", "W", "L", "SV", "HLD", "TBF", "H", "HR", "BB", "HBP", "SO", "R", "ER", "AVG")}  # AVG = 피안타율 (공식 값, 그 해만)


def ip_outs(v):
    """'18 1/3' → 55 (아웃 수). 더하기 쉽게 이닝을 아웃 수로 저장해요."""
    m = re.match(r"\s*(\d+)?\s*(?:(\d)/3)?\s*$", str(v or ""))
    if not m or (m.group(1) is None and m.group(2) is None):
        return 0
    return int(m.group(1) or 0) * 3 + int(m.group(2) or 0)


def parse_parks(html, kind):
    """경기별기록 페이지 → {"park": {구장: 기록}, "ha": {"홈"|"방문": 기록}}. 기록이 없는 해는 None."""
    doc = soup(html)
    out = {}
    for t in doc.find_all("table"):
        if not t.find("thead"):
            continue
        rs = table_rows(t)
        # 투수 페이지는 홈/방문 표의 설명(summary)이 '요일별'로 잘못 적혀 있어서, 홈/방문은 줄 이름으로 찾아요
        if (t.get("summary") or "").startswith("구장별"):
            key = "park"
        elif rs and {r.get("구분") for r in rs} <= {"홈", "방문"}:
            key = "ha"
        else:
            continue
        rows = {}
        for r in rs:
            rec = {h: num(r.get(h)) for h in PARK_KEYS[kind] if h in r}
            if kind == "p":
                rec["OUT"] = ip_outs(r.get("IP"))
            if any(isinstance(v, (int, float)) and v for v in rec.values()):
                rows[r["구분"]] = rec
        out[key] = rows
    return out if out.get("park") else None


def collect_parks(k, out, this_year, season_over, now, budget=1500, minutes=25):
    """구단·상무·FA 선수 파일에 있는 1군 기록 선수마다 구장별 기록을 모아요. 바뀐 파일 수를 돌려줘요.
    요청 수(budget)와 시간(minutes) 중 먼저 닿는 쪽에서 멈춰요. 남은 선수는 다음 실행 때 (Actions 시간 제한에 걸려 저장을 못 하는 일이 없게)"""
    deadline = time.monotonic() + minutes * 60
    players = {}
    for d in sorted((out / "teams").glob("*/players.json")):
        for p in load(d).get("players", []):
            years = sorted({s["y"] for s in p.get("seasons") or []
                            if s.get("level") == "1군" and isinstance(s.get("y"), int) and s["y"] >= PARK_FIRST_YEAR})
            if years:
                players.setdefault(p["id"], (p, years))
    used, changed, waiting = 0, 0, 0
    # 올해 갱신이 필요한 선수 먼저, 그다음 지난 시즌을 아직 못 받은 선수
    todo = []
    for pid, (p, years) in players.items():
        path = out / PARKS_DIR / f"{pid}.json"
        old = load(path)
        have = old.get("years", {}) if old.get("kind") == ("p" if p.get("pos") == "투수" else "h") else {}
        past = [y for y in years if y != this_year and str(y) not in have]
        cur = this_year in years and (
            str(this_year) not in have
            or (not season_over and weekly_day(pid) == now.weekday())  # 시즌 중 올해 기록은 주 1번 (선수마다 요일을 나눠서)
            or (season_over and old.get("final") != this_year))
        if cur or past:
            todo.append((0 if cur else 1, pid, p, years, have, past, cur, old))
    todo.sort(key=lambda x: x[0])
    for _, pid, p, years, have, past, cur, old in todo:
        cost = 1 + len(past)
        if used + cost > budget or time.monotonic() > deadline:
            waiting += 1
            continue
        kind = "p" if p.get("pos") == "투수" else "h"
        page = f"/Record/Player/{'PitcherDetail' if kind == 'p' else 'HitterDetail'}/Game.aspx?playerId={pid}"
        got = dict(have)
        try:
            html = k.get(page)  # 처음 열면 올해 기록
            used += 1
            if cur:
                got[str(this_year)] = parse_parks(html, kind)
            sel = next((s["name"] for s in soup(html).select("form select") if s.get("name", "").endswith("ddlYear")), None)
            for y in past:
                if not sel:
                    break
                used += 1
                got[str(y)] = parse_parks(k.postback(page, html, {sel: str(y), "__EVENTTARGET": sel}), kind)
        except Exception as e:  # 한 선수가 실패해도 계속. 받은 해까지만 저장해요
            print(f"  ! {p.get('name')}({pid}) 구장별 기록 실패: {e}")
        got = {y: v for y, v in sorted(got.items()) if v is not None or y != str(this_year)}
        data = {"id": pid, "kind": kind, "years": got,
                "final": this_year if season_over and str(this_year) in got else old.get("final"),
                "source": BASE + page}
        if save(out / PARKS_DIR / f"{pid}.json", data):
            changed += 1
    print(f"  구장별 기록 요청 {used}번, 바뀐 선수 {changed}명" + (f", 다음 실행으로 미룬 선수 {waiting}명" if waiting else ""))
    return changed


# ---------- [PB-09] 구장 분석: 최근 3시즌 정규시즌 경기 결과 (득점 파크팩터 계산용) ----------
# data/park_games.json  최근 3시즌 정규시즌 경기 결과 (수집용 저장소. 사이트에는 올리지 않음: scripts/slim_data.py)
# data/park_factors.json  구장별 득점 파크팩터 (calc.park_factors). 화면은 이 파일만 읽어요
# 끝난 달은 다시 받지 않아서, 처음 한 번만 3시즌 × 9달 = 요청 27번, 그 뒤로는 시즌 중 하루 1~2번이에요.
PARK_GAMES = "park_games.json"
PARK_FACTORS = "park_factors.json"


def _pack_games(games):
    """{날짜: [{away, home, score, stadium, …}]} → {날짜: [[away, home, score, stadium], …]} (파일 크기를 줄여요)"""
    return {d: [[g["away"], g["home"], g["score"], g["stadium"]] for g in day] for d, day in games.items()}


def _unpack_games(games):
    return {d: [{"away": a, "home": h, "score": sc, "stadium": st, "note": None} for a, h, sc, st in day]
            for d, day in games.items()}


def collect_park_games(k, out, this_year, today):
    old = load(out / PARK_GAMES).get("seasons", {})
    seasons = {}
    for y in range(this_year - calc.PF_YEARS + 1, this_year + 1):
        prev = old.get(str(y), {})
        games, final = collect_schedule(k, y, today, {"games": _unpack_games(prev.get("games", {})),
                                                       "final_months": prev.get("final_months", [])}, sr=SR_REGULAR)
        seasons[str(y)] = {"games": _pack_games(games), "final_months": final}
    return {"seasons": seasons, "source": BASE + "/Schedule/Schedule.aspx"}


# ---------- 저장 ----------

def save(path, data):
    """내용이 바뀌었을 때만 파일을 써요. 바뀌었으면 True."""
    path = Path(path)
    text = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    if path.exists() and path.read_text(encoding="utf-8") == text:
        return False
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8")
    return True


def load(path):
    path = Path(path)
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def build_index(out):
    """처음 접속할 때 읽는 작은 목록: 실제 데이터가 있는 구단, 선수 id → 구단·이름, 다가오는 기록 전체.
    선수 상세 기록(players.json)은 그 구단 화면을 열 때만 불러와요."""
    index = {"teams": [], "players": {}, "upcoming": []}
    for d in sorted((out / "teams").iterdir() if (out / "teams").exists() else []):
        pf, tf = d / "players.json", d / "team.json"
        if not (pf.exists() and tf.exists()):
            continue
        index["teams"].append(d.name)
        for p in load(pf)["players"]:
            last = next((s for s in reversed(p["seasons"]) if s.get("level") == "1군"), None) or (p["seasons"] or [None])[-1]
            index["players"][p["id"]] = {"team": d.name, **({"club": p["club"]} if "club" in p else {}),
                                         **({"until": p["military"]["until"]} if p.get("military") else {}),
                                         **({"done": True} if (p.get("military") or {}).get("done") else {}),
                                         "name": p["name"], "pos": p["pos"], "squad": p["squad"],
                                         "no": p["no"], "photo": p["photo"],
                                         "last": {k: last.get(k) for k in ("y", "ERA", "AVG")} if last else None}
        index["upcoming"] += [{**u, "team": d.name} for u in load(tf).get("upcoming", [])]
    index["upcoming"].sort(key=lambda u: (u["target"] - u["now"], (u["target"] - u["now"]) / u["target"]))  # 남은 수 → 남은 비율
    return index


# ---------- 수상 (KBO 공식 수상 현황) ----------
AWARD_PAGES = [  # (페이지, 표 열 이름 → 상 이름). 열 이름이 포지션이면 그 포지션의 상
    ("/Player/Awards/PlayerPrize.aspx", {"KBO MVP": "MVP", "KBO 신인상": "신인상"}),
    ("/Player/Awards/GoldenGlove.aspx", "골든글러브"),
    ("/Player/Awards/DefensePrize.aspx", "KBO 수비상"),
]
AWARD_POS = {"투수", "포수", "내야수", "외야수", "지명타자"}


def _award_people(td):
    """'구자욱 삼성 레이예스 롯데' / '김도영 KIA 내야수' → [(이름, 구단)]"""
    words = [w for w in td.get_text(" ", strip=True).split() if w not in AWARD_POS and w != "-"]
    return [(words[i], words[i + 1]) for i in range(0, len(words) - 1, 2)]


def collect_awards(k):
    """MVP·신인상·골든글러브·KBO 수비상 역대 수상자. 표에 선수 번호가 없어서 이름·구단·연도로 남겨요."""
    out = []
    for path, label in AWARD_PAGES:
        doc = soup(k.get(path))
        t = doc.select_one("table.tData.award")
        if not t:
            print(f"  ! 수상 표를 못 찾았어요: {path}")
            continue
        rows = t.select("tr")
        head = [c.get_text(" ", strip=True) for c in rows[0].find_all(["th", "td"])][1:]
        for tr in rows[1:]:
            tds = tr.find_all("td")
            if not tds or not tds[0].get_text(strip=True).isdigit():
                continue
            y = int(tds[0].get_text(strip=True))
            for col, td in zip(head, tds[1:]):
                award, pos = (label.get(col), None) if isinstance(label, dict) else (label, col)
                if not award:
                    continue
                for name, team in _award_people(td):
                    out.append({"y": y, "award": award, "pos": pos, "name": name, "team": team})
    return sorted(out, key=lambda a: (a["y"], a["award"]))


def match_awards(out, awards):
    """수상 기록을 우리 선수와 짝지어요. → {선수 번호: [{y, a, pos, team}]}
    KBO 수상표에는 선수 번호가 없고 이름과 수상 당시 구단만 있어요.
    그래서 이름 + 그 해 1군 기록으로 짝짓고, 같은 이름이 여럿일 때만 구단으로 가려요.
    이적 선수도 선수를 따라가고, 구단은 KBO가 적은 수상 당시 구단 그대로 남겨요."""
    people = []
    for d in sorted((out / "teams").iterdir()):
        for p in load(d / "players.json").get("players", []):
            people.append(p)
    by = {}
    for a in awards:
        hit = [p for p in people if p["name"] == a["name"]
               and any(s.get("y") == a["y"] and s.get("level") == "1군" for s in p["seasons"])]
        if len(hit) > 1:  # 같은 해 같은 이름 → 그 해 그 구단 기록으로 가리기
            hit = [p for p in hit if any(s.get("y") == a["y"] and s.get("team") == a["team"] and s.get("level") == "1군"
                                         for s in p["seasons"])]
        if len(hit) == 1:
            by.setdefault(hit[0]["id"], []).append({"y": a["y"], "a": a["award"], "pos": a["pos"], "team": a["team"]})
    return by


# ---------- 기록별 순위 (검색 탭) ----------
# [키, 투수/타자, 시즌 기록 키, 규정 목록(leaders) 키, 높을수록 좋음, 비율 기록(규정 충족/전체 전환)]
RANK_STATS = [
    ("AVG", "h", "AVG", "AVG", True, True), ("OBP", "h", "OBP", "OBP", True, True), ("OPS", "h", "ops", "OPS", True, True),
    ("HR", "h", "HR", "HR", True, False), ("H", "h", "H", "H", True, False), ("RBI", "h", "RBI", "RBI", True, False), ("SB", "h", "SB", None, True, False),
    ("ERA", "p", "ERA", "ERA", False, True), ("WHIP", "p", "whip", "WHIP", False, True),
    ("W", "p", "W", "W", True, False), ("SO", "p", "SO", "SO", True, False),
    ("SV", "p", "SV", "SV", True, False), ("HLD", "p", "HLD", "HLD", True, False),
]
MIN_PA, MIN_IP = 100, 30  # '전체' 순위에 넣는 최소 타석·이닝 (1타석 1안타 타율 1.000 같은 경우를 빼려고요)


def _ranked(rows, high):
    rows = sorted((r for r in rows if r["v"] is not None), key=lambda r: -r["v"] if high else r["v"])
    rank, prev = 0, object()
    for i, r in enumerate(rows):
        if r["v"] != prev:
            rank, prev = i + 1, r["v"]
        r["r"] = rank
    return rows


# 홈 타자 순위의 안타·타점 탭: 위에서 만든 기록별 순위(ranks/H.json·RBI.json)의 상위 TOP_N명을 그대로 써요.
# 끝난 시즌에도 매번 새로 만들어서, 탭을 늘려도 다음 수집 때 바로 채워져요
TOP_FROM_RANKS = [("hitter", "H"), ("hitter", "RBI")]


def top_with_ranks(out, this_year, leaders):
    top = {"season": this_year, "final": leaders["final"], **{k: dict(v) for k, v in leaders["top"].items()}}
    for kind, key in TOP_FROM_RANKS:
        rows = load(out / "ranks" / f"{key}.json").get("all") or []
        top[kind][key] = [{"rank": r["r"], "id": r["id"], "name": r["name"], "team": r["team"], "value": r["v"]}
                          for r in rows if r["r"] <= TOP_N]
    return top


def build_ranks(out, leaders, this_year):
    """기록별 리그 순위를 미리 계산해 data/ranks/<기록>.json 으로 둬요. 매 수집 때 새로 만들어요.
    규정 충족 = KBO 공식 규정타석·규정이닝 충족 목록, 전체 = 지금 등록 선수 중 최소 타석·이닝 이상."""
    season = {}  # id -> (팀 코드, 이름, 투수 여부, 올해 1군 기록)
    for d in sorted((out / "teams").iterdir()):
        for p in load(d / "players.json").get("players", []):
            s = next((x for x in p["seasons"] if x.get("y") == this_year and x.get("level") == "1군"), None)
            if s:
                season[p["id"]] = (p.get("club", d.name) or d.name, p["name"], p["pos"] == "투수", s)
    for pid, r in (load(out / RELEASED).get("players") or {}).items():  # 방출 선수도 올해 순위에는 그대로 (선수 화면 링크는 없음)
        if r.get("y") == this_year and pid not in season:
            season[pid] = (r["team"], r["name"], r["pos"] == "투수", r["season"])
    changed = []
    for key, kind, skey, lkey, high, rate in RANK_STATS:
        qual = leaders.get("hitter" if kind == "h" else "pitcher", {})
        q_rows = []
        for pid, r in qual.items():
            if pid in season:
                t, name, _, s = season[pid]
                v = s.get(skey) if s.get(skey) is not None else (r.get(lkey) if lkey else None)
            else:
                t, name, v = NAME_TO_CODE.get(r.get("team"), r.get("team")), r.get("name"), r.get(lkey) if lkey else None
            q_rows.append({"id": pid, "name": name, "team": t, "v": v})
        a_rows = []
        for pid, (t, name, is_p, s) in season.items():
            if is_p != (kind == "p"):
                continue
            if rate and not (s.get("ip", 0) >= MIN_IP if kind == "p" else (s.get("PA") or 0) >= MIN_PA):
                continue
            if not rate and not s.get(skey):
                continue
            a_rows.append({"id": pid, "name": name, "team": t, "v": s.get(skey)})
        if not rate:  # 누적 기록은 규정과 상관없이 모두 줄 세워요 (KBO 기록실과 같은 방식). 규정 목록에만 있는 선수도 합쳐요
            seen = {r["id"] for r in a_rows}
            a_rows += [r for r in q_rows if r["id"] not in seen and r["v"]]
        data = {"season": this_year, "key": key, "kind": kind, "high": high, "rate": rate,
                "min": (MIN_IP if kind == "p" else MIN_PA) if rate else None,
                "qualified": [{k: r[k] for k in ("r", "id", "name", "team", "v")} for r in _ranked(q_rows, high)] if rate else None,
                "all": [{k: r[k] for k in ("r", "id", "name", "team", "v")} for r in _ranked(a_rows, high)]}
        if save(out / "ranks" / f"{key}.json", data):
            changed.append(f"ranks/{key}.json")
    return changed + build_career_ranks(out, this_year)


# 통산 순위: 지금 등록된 선수(1군·2군 모두 = 현역)의 KBO 1군 통산 누적 기록. 은퇴 선수는 빠져요
CAREER_STATS = [("C_W", "p", "W"), ("C_HLD", "p", "HLD"), ("C_SV", "p", "SV"), ("C_HR", "h", "HR"), ("C_SB", "h", "SB")]


def build_career_ranks(out, this_year):
    players = []
    for d in sorted((out / "teams").iterdir()):
        for p in load(d / "players.json").get("players", []):
            if p.get("career"):
                players.append((p.get("club", d.name) or d.name, p))
    changed = []
    for key, kind, ckey in CAREER_STATS:
        rows = [{"id": p["id"], "name": p["name"], "team": t, "v": p["career"].get(ckey)}
                for t, p in players if (p["pos"] == "투수") == (kind == "p") and p["career"].get(ckey)]
        data = {"season": this_year, "key": key, "kind": kind, "high": True, "rate": False, "career": True, "min": None,
                "qualified": None, "all": [{k: r[k] for k in ("r", "id", "name", "team", "v")} for r in _ranked(rows, True)]}
        if save(out / "ranks" / f"{key}.json", data):
            changed.append(f"ranks/{key}.json")
    return changed


# ---------- 순위 레이스 (홈 그래프) ----------

def update_race(out, this_year, rows, games, today, old_league):
    """홈 '순위 레이스' 그래프용 날짜별 순위. 요청을 늘리지 않고, 하루 1번 받는 공식 순위표를 그날 날짜로 쌓아요.
    날짜는 일정에서 결과가 나온 마지막 경기일(새벽에 모으면 전날). 경기 수가 그대로면(쉬는 날·시즌 뒤) 더하지 않아요.
    한 줄 = [구단, 순위, 승, 패, 무, 게임차] (KBO 공식 값 그대로).
    시즌이 바뀌면 지난 시즌 월말 순위(league.json monthly)를 prev에 옮겨 두어, 새 시즌 시범경기 전까지 그래프에 써요."""
    path = out / "race.json"
    old = load(path)
    if old.get("season") == this_year:
        daily, prev = dict(old.get("daily", {})), old.get("prev")
    else:
        daily = {}
        prev = old.get("prev")
        ls = old_league.get("season")
        if ls and ls != this_year and old_league.get("monthly"):
            prev = {"season": ls, "monthly": {m: v for m, v in old_league["monthly"].items() if not m.startswith("_")}}
    played = [d for d, day in games.items()
              if d.startswith(str(this_year)) and d <= today and any(g.get("score") for g in day)]
    total = sum(r["g"] or 0 for r in rows or [])
    # 이미 끝난 시즌(팀당 144경기 모두 끝남)은 새로 쌓기 시작하지 않아요 (끝난 뒤 순위표는 포스트시즌 결과 반영이라 순서가 달라요)
    if played and len(rows or []) == 10 and total and (daily or total < 1440):
        day = max(played)
        last = daily[max(daily)] if daily else None
        if (last is None or sum(r[2] + r[3] + r[4] for r in last) != total) and (not daily or day >= max(daily)):
            daily[day] = [[r["team"], r["rank"], r["w"], r["l"], r["d"], r["gb"]] for r in rows]
    race = {"season": this_year, "daily": dict(sorted(daily.items()))}
    if prev:
        race["prev"] = prev
    return save(path, race)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--team", action="append", default=[], help="구단 코드 (여러 번 가능). 예: --team lg")
    ap.add_argument("--out", default="data")
    ap.add_argument("--max-new", type=int, default=2, help="한 번에 처음 받을 구단 수")
    ap.add_argument("--park-budget", type=int, default=1500, help="구장별 기록: 한 번 실행에 보낼 최대 요청 수")
    ap.add_argument("--park-minutes", type=int, default=25, help="구장별 기록: 한 번 실행에 쓸 최대 시간(분)")
    ap.add_argument("--parks-only", action="store_true", help="구장별 기록만 모아요 (저장해 둔 선수·일정 파일 기준)")
    ap.add_argument("--extra-only", action="store_true",
                    help="세부기록(XR·GPA·선발 등)과 수비 기록만 받아 저장해 둔 선수 파일에 붙여요 (선수 기록은 다시 받지 않아요)")
    args = ap.parse_args()
    teams = args.team or ["lg"]
    for t in teams:
        if t not in TEAMS:
            sys.exit(f"모르는 구단 코드예요: {t} (가능: {', '.join(TEAMS)})")
    out = Path(args.out)
    now = datetime.now(KST)
    last_check = (load(out / "meta.json").get("checked_at") or "")[:10].replace("-", "")  # 지난 수집 날짜 (YYYYMMDD)
    k = Kbo()
    changed = []
    if args.parks_only:
        this_year = load(out / "league.json").get("season") or now.year
        today = now.date().isoformat()
        games = load(out / "schedule.json").get("games", {})
        season_over = not any(d >= today and any(g["score"] is None and g["note"] is None for g in day)
                              for d, day in games.items() if d.startswith(str(this_year)))
        print("구장별 기록 수집", "(비시즌)" if season_over else "(시즌 중)")
        collect_parks(k, out, this_year, season_over, now, args.park_budget, args.park_minutes)
        return

    if args.extra_only:  # 요청 30~40번 안팎: 세부기록 표 2종 + 수비 기록 표, 구단별로
        this_year = load(out / "league.json").get("season") or now.year
        today = now.date().isoformat()
        games = load(out / "schedule.json").get("games", {})
        season_over = not any(d >= today and any(g["score"] is None and g["note"] is None for g in day)
                              for d, day in games.items() if d.startswith(str(this_year)))
        print("세부기록 수집 (세부기록·수비만)")
        got = collect_detail(k, this_year)
        if got["hitter"] or got["pitcher"]:
            save(out / DETAIL, {"season": this_year, "final": season_over, **got,
                                "source": {kind: BASE + path for kind, path in DETAIL_PAGES.items()}})
        print("수비 기록 수집")
        try:
            d = collect_defense(k, this_year)
            if d["players"]:
                save(out / DEFENSE, {**d, "final": season_over})
        except Exception as e:  # 수비 기록이 실패해도 세부기록은 저장
            print(f"  ! 수비 기록 수집 실패: {e}")
        print("선수 파일에 세부기록 붙이기:", ", ".join(calc.recalc(out)) or "바뀐 것 없음")
        return

    print("순위 수집")
    old_league = load(out / "league.json")
    this_year, standings, h2h = collect_standings(k, old_league)
    monthly = collect_monthly(k, this_year, now.date(),
                             old_league.get("monthly", {}) if old_league.get("season") == this_year else {})
    league = {"season": this_year, "standings": standings, "monthly": monthly, "source": BASE + RANK_PAGE}
    if h2h:
        league["h2h"] = h2h
    # FIP 상수: 올해 리그 합계로 계산해요. 못 받으면 전에 저장한 값을 그대로 둬요
    try:
        fip = calc.fip_constant(collect_league_pitching(k), this_year)
    except Exception as e:
        print(f"  ! 리그 투수 합계 실패: {e}")
        fip = None
    if not fip and (old_league.get("fip") or {}).get("season") == this_year:
        fip = old_league["fip"]
    if fip:
        league["fip"] = {**fip, "source": BASE + TEAM_PITCHER_PAGE}
    if save(out / "league.json", league):
        changed.append("league.json")

    print("일정 수집")
    old_sched = load(out / "schedule.json")
    games, final = collect_schedule(k, this_year, now.date(),
                                    old_sched if old_sched.get("season") == this_year else {})
    if now.month >= 11 or now.month <= 3:  # 비시즌엔 다음 해 일정이 발표됐는지도 확인해요
        next_games, _ = collect_schedule(k, this_year + 1, now.date(), {})
        games.update(next_games)
        games = dict(sorted(games.items()))
    # 시범경기: 3월에만 그해 시범경기를 받아요(하루 1번 수집에 요청 1번 더). 홈 순위·관심 구단 카드·경기 탭에서
    # 시범경기 첫날부터 정규시즌 개막 전날까지만 써서 그 전에 받아 둘 필요가 없어요. 4월부터는 받아 둔 값을 그대로 둬요
    exhibition = old_sched.get("exhibition")
    if now.month == 3:
        try:
            ex_games = collect_exhibition(k, now.year)
            if ex_games is not None and (ex_games or (exhibition or {}).get("season") != now.year):
                exhibition = {"season": now.year, "games": ex_games}
        except Exception as e:
            print(f"  ! 시범경기 일정 실패: {e}")
    sched = {"season": this_year, "games": games, "final_months": final,
             "source": BASE + "/Schedule/Schedule.aspx"}
    if exhibition:
        sched["exhibition"] = exhibition
    if save(out / "schedule.json", sched):
        changed.append("schedule.json")
    today = now.date().isoformat()
    season_over = not any(d >= today and any(g["score"] is None and g["note"] is None for g in day)
                          for d, day in games.items() if d.startswith(str(this_year)))
    print("  비시즌(남은 경기 없음)" if season_over else "  시즌 중")
    if update_race(out, this_year, standings.get(str(this_year)), games, today, old_league):
        changed.append("race.json")

    print("구장 분석: 최근 3시즌 정규시즌 경기 결과")  # [PB-09] 실패하면 지난번 파일을 그대로 둬요
    try:
        pg = collect_park_games(k, out, this_year, now.date())
        if save(out / PARK_GAMES, pg):
            changed.append(PARK_GAMES)
        pf = calc.park_factors(pg["seasons"], this_year)
        if pf["parks"] and save(out / PARK_FACTORS, {**pf, "source": pg["source"]}):
            changed.append(PARK_FACTORS)
    except Exception as e:
        print(f"  ! 구장 분석 수집 실패: {e}")

    print("기록순위 수집")
    changed += archive_prev_season(out, this_year)  # 새 시즌 첫 수집이면 직전 시즌 순위를 먼저 보관해요
    old_leaders = load(out / "leaders.json")
    if season_over and old_leaders.get("season") == this_year and old_leaders.get("final") and "top" in old_leaders:
        leaders = old_leaders  # 끝난 시즌 순위는 다시 받지 않아요
    else:
        if season_over and old_leaders.get("season") == this_year and old_leaders.get("final"):
            base = {key: old_leaders[key] for key in ("hitter", "pitcher")}  # 규정 충족 목록은 그대로 쓰고
        else:
            base = collect_leaders(k)
        leaders = {"season": this_year, "final": season_over, **base}
        leaders["top"] = collect_top(k, leaders)
    calc.finish_leaders(leaders)
    if save(out / "leaders.json", leaders):
        changed.append("leaders.json")
    # 홈 화면 순위표(top.json)는 선수 기록을 모은 뒤 기록별 순위와 함께 만들어요 (아래 top_with_ranks)

    print("세부기록 수집")
    old_detail = load(out / DETAIL)
    detail = old_detail if old_detail.get("season") == this_year else {}
    if not (season_over and detail.get("final")):  # 끝난 시즌 세부기록은 다시 받지 않아요
        try:
            got = collect_detail(k, this_year)
            if got["hitter"] or got["pitcher"]:
                detail = {"season": this_year, "final": season_over, **got,
                          "source": {kind: BASE + path for kind, path in DETAIL_PAGES.items()}}
        except Exception as e:  # 실패하면 지난번 값을 그대로 둬요 (선수 화면에는 맞는 시즌 값만 나와요)
            print(f"  ! 세부기록 수집 실패: {e}")
    if detail and save(out / DETAIL, detail):
        changed.append(DETAIL)
    old_def = load(out / DEFENSE)
    if not (season_over and old_def.get("season") == this_year and old_def.get("final")):  # 끝난 시즌 수비 기록은 다시 받지 않아요
        print("수비 기록 수집")
        try:
            d = collect_defense(k, this_year)
            if d["players"] and save(out / DEFENSE, {**d, "final": season_over}):
                changed.append(DEFENSE)
        except Exception as e:  # 실패하면 지난번 값을 그대로 둬요
            print(f"  ! 수비 기록 수집 실패: {e}")

    # 처음 받는 구단은 한 번에 max_new개까지만 (KBO 서버 부담을 나누려고요). 나머지는 다음 실행 때.
    new = [t for t in teams if not (out / "teams" / t / "players.json").exists()]
    skip = new[args.max_new:]
    if skip:
        print("다음 실행으로 미루는 구단:", ", ".join(skip))
    fa_unsigned, fa_moved = fa_market(out)
    prev = {}  # 지난번 저장한 선수 기록 (다른 팀과 계약한 선수를 새 팀 명단에 넣을 때 써요)
    for t in [*TEAMS, FA_CODE]:
        for p in load(out / "teams" / t / "players.json").get("players", []):
            prev.setdefault(p["id"], p)
    for t in [t for t in teams if t not in skip]:
        kbo_code = TEAMS[t][0]
        drop = set(fa_unsigned) | {pid for pid, s in fa_moved.items() if s["to"] != t}
        drop |= fa_excluded()  # 은퇴했는데 KBO 구단 명단에 아직 남아 있는 선수 등 (fa_exclude.txt)
        extra = {pid: _roster_entry(prev[pid]) for pid, s in fa_moved.items() if s["to"] == t and pid in prev}
        print(f"{t} 선수 수집")
        old_players = load(out / "teams" / t / "players.json").get("players", [])
        if keep_released(out, t, old_players, this_year):
            changed.append(RELEASED)
        # 매달 전체 새로고침 날짜를 구단마다 다르게 (1일 LG, 2일 두산 …) 해서 하루에 몰리지 않게 해요
        refresh_day = list(TEAMS).index(t) + 1
        # 그 구단이 경기를 치른 날(취소 제외), 최근 순. 1군 명단이 비어 나올 때 이 날짜로 다시 찾아요
        game_days = [d.replace("-", "") for d, day in sorted(games.items(), reverse=True)
                     if d <= today and any(t in (g["away"], g["home"]) and g["score"] for g in day)]
        played = not last_check or any(d >= last_check for d in game_days)  # 지난 수집 뒤에 경기를 했는지 (그날 경기 포함)
        have = {p["id"] for p in old_players}  # 예전 팀에서 받아 둔 기록을 그대로 써서 다시 받지 않아요
        old_players = old_players + [{**prev[pid], "team": t} for pid in extra if pid not in have]
        as_of, players = collect_players(k, t, kbo_code, this_year, old_players, season_over, now, refresh_day, game_days,
                                         drop=drop, extra=extra, played=played)
        for p in players:  # FA로 이 팀에 온 선수: 계약 내용을 붙이고, KBO 명단에 오르기 전엔 예전 1군/2군 구분을 그대로
            s = fa_moved.get(p["id"])
            if s and s["to"] == t:
                p["fa"] = {"from": s["from"], "term": s.get("term"), "date": s.get("date")}
                if p["no"] is None and p["id"] in prev:
                    p["squad"] = prev[p["id"]].get("squad", p["squad"])
        calc.finish_players(players, this_year, league.get("fip"), detail)
        calc.add_features(players, leaders, this_year, calc.upcoming(players))
        if save(out / "teams" / t / "players.json", {"team": t, "first_squad_as_of": as_of, "players": players}):
            changed.append(f"teams/{t}/players.json")
        team = {
            "team": t,
            "season": next((s for s in standings[str(this_year)] if s["team"] == t), None),
            "monthly": [{"m": m, **next(s for s in rows if s["team"] == t)} for m, rows in monthly.items()
                        if not m.startswith("_") and any(s["team"] == t for s in rows)],
            "tenYears": [{"y": int(y), **next(s for s in rows if s["team"] == t)} for y, rows in standings.items()
                         if any(s["team"] == t for s in rows)],
            "upcoming": calc.upcoming(players),
        }
        # 감독: 1군 등록 현황에서 읽은 이름. 못 읽으면 전에 저장한 이름을 그대로 둬요
        mgr = MANAGERS.get(kbo_code) or load(out / "teams" / t / "team.json").get("manager")
        if mgr:
            team["manager"] = mgr
        if save(out / "teams" / t / "team.json", team):
            changed.append(f"teams/{t}/team.json")

    print("상무 복무 선수 수집")
    try:
        sangmu = collect_sangmu(k, out, this_year, season_over, now)
    except Exception as e:  # 상무 쪽이 실패해도 나머지는 계속. 지난번 목록을 그대로 둬요
        print(f"  ! 상무 수집 실패: {e}")
        sangmu = load(out / "teams" / SANGMU_CODE / "players.json").get("players", [])
    sangmu_ids = {p["id"] for p in sangmu}
    calc.finish_players(sangmu, this_year, league.get("fip"), detail)
    calc.add_features(sangmu, leaders, this_year, calc.upcoming(sangmu))
    for p in sangmu:  # '상무 묶음' 안 팀 내 순위는 뜻이 없어요
        if (p["features"].get("top") or {}).get("scope") == "팀":
            p["features"]["top"] = None
    for t in TEAMS:  # 입대 직후엔 KBO 구단 명단에 며칠 더 남아 있을 수 있어요. 상무 쪽에만 보이게 구단 명단에서 빼요
        path = out / "teams" / t / "players.json"
        data = load(path)
        if data and any(p["id"] in sangmu_ids for p in data.get("players", [])):
            data["players"] = [p for p in data["players"] if p["id"] not in sangmu_ids]
            if save(path, data):
                changed.append(f"teams/{t}/players.json")
    if save(out / "teams" / SANGMU_CODE / "players.json", {"team": SANGMU_CODE, "first_squad_as_of": None, "players": sangmu}):
        changed.append(f"teams/{SANGMU_CODE}/players.json")
    if save(out / "teams" / SANGMU_CODE / "team.json", {"team": SANGMU_CODE, "season": None, "monthly": [], "tenYears": [],
                                                       "upcoming": calc.upcoming(sangmu)}):
        changed.append(f"teams/{SANGMU_CODE}/team.json")

    print("구단 명단 밖 선수 수집")
    fa_players = collect_free_agents(k, out, leaders, this_year, season_over, now, fa_unsigned, prev)
    calc.finish_players(fa_players, this_year, league.get("fip"), detail)
    calc.add_features(fa_players, leaders, this_year, calc.upcoming(fa_players))
    for p in fa_players:  # 'FA 선수끼리' 순위는 뜻이 없어서 팀 내 순위는 빼요 (리그 순위만)
        if (p["features"].get("top") or {}).get("scope") == "팀":  # 'FA 묶음' 안 순위라 뜻이 없어요
            p["features"]["top"] = None
    if save(out / "teams" / FA_CODE / "players.json", {"team": FA_CODE, "first_squad_as_of": None, "players": fa_players}):
        changed.append(f"teams/{FA_CODE}/players.json")
    if save(out / "teams" / FA_CODE / "team.json", {"team": FA_CODE, "season": None, "monthly": [], "tenYears": [],
                                                   "upcoming": calc.upcoming(fa_players)}):
        changed.append(f"teams/{FA_CODE}/team.json")

    print("구장별 기록 수집")
    try:
        if collect_parks(k, out, this_year, season_over, now, args.park_budget, args.park_minutes):
            changed.append(f"{PARKS_DIR}/")
    except Exception as e:  # 구장별 기록이 실패해도 나머지 저장은 계속
        print(f"  ! 구장별 기록 수집 실패: {e}")

    # [MET-01] 이번에 받지 않은 구단 파일까지 계산 값을 같은 식(calc.py)·같은 자리수(js/metrics.js)로 맞춰요 (보통은 바뀌는 것 없음)
    changed += [c for c in calc.recalc(out) if c not in changed]
    changed += build_ranks(out, leaders, this_year)
    if save(out / "top.json", top_with_ranks(out, this_year, leaders)):
        changed.append("top.json")
    # 수상: 시상식이 있는 11~12월엔 매번, 나머지는 매달 1일에만 확인해요
    old_aw = load(out / "awards.json")
    if not old_aw or now.month in (11, 12) or now.day == 1:
        print("수상 수집")
        awards = collect_awards(k) or old_aw.get("awards", [])
    else:
        awards = old_aw.get("awards", [])
    if awards and save(out / "awards.json", {"awards": awards, "byPlayer": match_awards(out, awards),
                                             "source": BASE + "/Player/Awards/PlayerPrize.aspx"}):
        changed.append("awards.json")
    if save(out / "index.json", build_index(out)):
        changed.append("index.json")

    # 수집이 돌 때마다 확인 시각을 남겨요. 사이트 오른쪽 위 날짜가 이 값이에요 (데이터가 그대로여도 그날 확인했다는 뜻).
    # 매번 커밋이 생겨서, 60일 동안 커밋이 없으면 예약 실행을 멈추는 GitHub 규칙에도 걸리지 않아요.
    meta = load(out / "meta.json")
    meta["checked_at"] = now.isoformat(timespec="seconds")
    if changed:
        meta["updated_at"] = meta["checked_at"]
        meta["changed"] = changed
    save(out / "meta.json", meta)
    print("바뀐 파일:", ", ".join(changed) if changed else "없음")


if __name__ == "__main__":
    main()
