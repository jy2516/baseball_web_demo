"""KBO 공식 사이트에서 데모에 필요한 데이터를 모아 data/ 폴더에 JSON으로 저장해요.

원칙: KBO 공식 사이트의 값을 그대로 써요. 공식에 없는 값은 calc.py에 모아 둔
'야구 규칙상 식이 정해진 값'만 공식 기록으로 계산해요.

모으는 것
  data/league.json          10개 구단 연도별 최종 순위(최근 10년)  ← 팀 순위(연도별)
  data/schedule.json        올해 경기 일정·결과·구장              ← 경기 일정
  data/teams/<팀>/team.json  올해 성적, 월별 순위, 10년 순위, 다가오는 기록
  data/teams/<팀>/players.json  1군·2군 선수 명단 + 최근 5년 기록 + 사진 주소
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
WAIT = 1.0  # 요청 사이 쉬는 시간(초). 서버에 부담을 주지 않으려고요.
P = "ctl00$ctl00$ctl00$cphContents$cphContents$cphContents$"

# 데모의 구단 코드 ↔ KBO 사이트 코드·이름
TEAMS = {
    "lg": ("LG", "LG"), "doosan": ("OB", "두산"), "kia": ("HT", "KIA"), "samsung": ("SS", "삼성"),
    "lotte": ("LT", "롯데"), "hanwha": ("HH", "한화"), "ssg": ("SK", "SSG"), "nc": ("NC", "NC"),
    "kt": ("KT", "KT"), "kiwoom": ("WO", "키움"),
}
NAME_TO_CODE = {name: code for code, (_, name) in TEAMS.items()}
YEARS_OF_RANK = 10   # 비시즌 그래프: 최근 10년 순위
YEARS_OF_PLAYER = 5  # 선수 추세: 최근 5년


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
            continue
        out.append({"rank": num(r["순위"]), "team": code, "g": num(r["경기"]), "w": num(r["승"]),
                    "l": num(r["패"]), "d": num(r["무"]), "pct": num(r["승률"]), "gb": num(r["게임차"])})
    return out


def collect_standings(k, old):
    """연도별 최종 순위. 끝난 시즌은 한 번 받으면 다시 받지 않아요."""
    first = k.get(RANK_PAGE)
    doc = soup(first)
    year_box = doc.select_one("select[name$=ddlYear]")
    this_year = int(year_box.find("option", selected=True)["value"]) if year_box.find("option", selected=True) else int(year_box.find("option")["value"])
    standings = dict(old.get("standings", {}))
    standings[str(this_year)] = parse_rank_table(first)
    for y in range(this_year - YEARS_OF_RANK + 1, this_year):
        if str(y) in standings:
            continue
        html = k.postback(RANK_PAGE, first, {P + "ddlYear": str(y), "__EVENTTARGET": P + "ddlYear"})
        standings[str(y)] = parse_rank_table(html)
        print(f"  {y} 순위 완료")
    keep = {str(y) for y in range(this_year - YEARS_OF_RANK + 1, this_year + 1)}
    return this_year, {y: v for y, v in sorted(standings.items()) if y in keep}


def collect_monthly(k, year, today):
    """시즌 중 월별 순위·승률: KBO 일자별 순위의 각 월 마지막 날 값(누적, 공식)."""
    first = k.get(DAILY_PAGE)
    months = {}
    for m in range(3, 11):
        last = date(year, m, monthrange(year, m)[1])
        if date(year, m, 1) > today:
            break
        day = min(last, today)
        html = k.postback(DAILY_PAGE, first, {P + "hfSearchDate": day.strftime("%Y%m%d"), P + "btnCalendarSelect": ""})
        shown = soup(html).select_one("[id$=hfSearchDate]")
        if shown and not shown.get("value", "").startswith(f"{year}{m:02d}"):
            continue  # 그 달에 경기가 없었으면(예: 개막 전) 건너뛰어요
        months[f"{m}월"] = parse_rank_table(html)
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


def collect_schedule(k, year):
    games = {}
    for m in range(3, 12):
        res = k.ws(SCHEDULE_WS, {"leId": "1", "srIdList": "0,9,6,3,4,5,7", "seasonId": str(year),
                                 "gameMonth": f"{m:02d}", "teamId": ""})
        games.update(parse_schedule(year, res.get("rows", [])))
    return dict(sorted(games.items()))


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
            players[pid] = {"id": pid, "no": c[0] or None, "name": c[1], "pos": POS.get(c[3], c[3]),
                            "birthday": c[4], "body": c[5], "school": c[6], "link": href}
        page += 1
        btn = doc.find("a", id=re.compile(rf"ucPager_btnNo{page}$"))
        if not btn:
            break
        html = k.postback(SEARCH_PAGE, html, {"__EVENTTARGET": P + f"ucPager$btnNo{page}"})
    return players


def collect_first_squad(k, kbo_code):
    """1군 등록 현황(가장 최근 경기일 기준, 공식). 비시즌엔 시즌 마지막 날 엔트리예요."""
    html = k.postback(REGISTER_PAGE, k.get(REGISTER_PAGE), {P + "hfSearchTeam": kbo_code, P + "btnCalendarSelect": ""})
    doc = soup(html)
    as_of = (doc.select_one("[id$=hfSearchDate]") or {}).get("value")
    ids = set()
    for t in doc.find_all("table"):
        head = t.find("thead").get_text(" ", strip=True) if t.find("thead") else ""
        if any(p in head for p in POS) and "선수명" not in head:  # 투수/포수/내야수/외야수 표
            for a in t.select("tbody a"):
                m = re.search(r"playerId=(\d+)", a["href"])
                if m:
                    ids.add(m.group(1))
    return as_of, ids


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


def hitter_basic_this_year(k, pid):
    """1군 기본기록 페이지(올해): 희생번트(SAC)·희생플라이(SF) 등. BABIP 계산에 필요해요."""
    doc = soup(k.get(f"/Record/Player/HitterDetail/Basic.aspx?playerId={pid}"))
    merged = {}
    for t in doc.find_all("table"):
        if not t.find("thead"):
            continue
        rows = table_rows(t)
        if rows and ("SF" in rows[0] or "IBB" in rows[0]):
            merged.update({h: num(v) for h, v in rows[0].items()})
    return merged


def futures_season(k, pid, is_pitcher):
    """퓨처스 선수 페이지: 올해 퓨처스 기록만 있어요."""
    kind = "PitcherDetail" if is_pitcher else "HitterDetail"
    doc = soup(k.get(f"/Futures/Player/{kind}.aspx?playerId={pid}"))
    rows = []
    for t in doc.find_all("table"):
        if t.find("thead") and "팀명" in t.find("thead").get_text():
            rows = table_rows(t)
            break
    return photo_of(doc), [{"team": r.get("팀명"), "level": "퓨처스",
                            **{h: num(v) if h != "IP" else v for h, v in r.items() if h != "팀명"}} for r in rows]


def collect_players(k, team_code, kbo_code, this_year):
    roster = collect_roster(k, kbo_code)
    as_of, first = collect_first_squad(k, kbo_code)
    print(f"  명단 {len(roster)}명, 1군 엔트리 {len(first)}명 ({as_of} 기준)")
    out = []
    for i, (pid, p) in enumerate(sorted(roster.items(), key=lambda x: (x[1]["pos"], x[1]["name"]))):
        is_pitcher = p["pos"] == "투수"
        try:
            if p["link"].startswith("/Record/"):
                photo, seasons, career = first_team_seasons(k, pid, is_pitcher)
                seasons = [s for s in seasons if isinstance(s["y"], int) and s["y"] > this_year - YEARS_OF_PLAYER]
                now = [s for s in seasons if s["y"] == this_year]
                if now and not is_pitcher:
                    extra = hitter_basic_this_year(k, pid)
                    for key in ("SAC", "SF", "IBB"):
                        if key in extra and len(now) == 1:
                            now[0][key] = extra[key]
                if pid not in first:  # 2군 선수는 올해 퓨처스 기록도 함께
                    _, fut = futures_season(k, pid, is_pitcher)
                    for s in fut:
                        s["y"] = this_year
                    seasons += fut
            else:
                photo, seasons = futures_season(k, pid, is_pitcher)
                for s in seasons:
                    s["y"] = this_year
                career = None
        except Exception as e:  # 한 선수 페이지가 이상해도 전체는 계속
            print(f"  ! {p['name']}({pid}) 기록 실패: {e}")
            photo, seasons, career = None, [], None
        for s in seasons:
            calc.add_season_values(s, is_pitcher)
        out.append({"id": pid, "team": team_code, "squad": "1군" if pid in first else "2군",
                    "pos": p["pos"], "no": p["no"], "name": p["name"], "birthday": p["birthday"],
                    "body": p["body"], "school": p["school"], "photo": photo,
                    "seasons": seasons, "career": career,
                    "source": BASE + p["link"]})
        if (i + 1) % 20 == 0:
            print(f"  선수 {i + 1}/{len(roster)}")
    return as_of, out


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


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--team", action="append", default=[], help="구단 코드 (여러 번 가능). 예: --team lg")
    ap.add_argument("--out", default="data")
    args = ap.parse_args()
    teams = args.team or ["lg"]
    for t in teams:
        if t not in TEAMS:
            sys.exit(f"모르는 구단 코드예요: {t} (가능: {', '.join(TEAMS)})")
    out = Path(args.out)
    now = datetime.now(KST)
    k = Kbo()
    changed = []

    print("순위 수집")
    this_year, standings = collect_standings(k, load(out / "league.json"))
    monthly = collect_monthly(k, this_year, now.date())
    if save(out / "league.json", {"season": this_year, "standings": standings, "monthly": monthly,
                                  "source": BASE + RANK_PAGE}):
        changed.append("league.json")

    print("일정 수집")
    if save(out / "schedule.json", {"season": this_year, "games": collect_schedule(k, this_year),
                                    "source": BASE + "/Schedule/Schedule.aspx"}):
        changed.append("schedule.json")

    for t in teams:
        kbo_code = TEAMS[t][0]
        print(f"{t} 선수 수집")
        as_of, players = collect_players(k, t, kbo_code, this_year)
        if save(out / "teams" / t / "players.json", {"team": t, "first_squad_as_of": as_of, "players": players}):
            changed.append(f"teams/{t}/players.json")
        team = {
            "team": t,
            "season": next((s for s in standings[str(this_year)] if s["team"] == t), None),
            "monthly": [{"m": m, **next(s for s in rows if s["team"] == t)} for m, rows in monthly.items()
                        if any(s["team"] == t for s in rows)],
            "tenYears": [{"y": int(y), **next(s for s in rows if s["team"] == t)} for y, rows in standings.items()
                         if any(s["team"] == t for s in rows)],
            "upcoming": calc.upcoming(players),
        }
        if save(out / "teams" / t / "team.json", team):
            changed.append(f"teams/{t}/team.json")

    # 데이터가 바뀌었거나 월요일이면 시각을 남겨요 (60일 동안 커밋이 없으면 GitHub가 예약 실행을 멈춰서).
    meta = load(out / "meta.json")
    meta["checked_at"] = now.isoformat(timespec="seconds")
    if changed:
        meta["updated_at"] = meta["checked_at"]
        meta["changed"] = changed
    if changed or now.weekday() == 0 or not (out / "meta.json").exists():
        save(out / "meta.json", meta)
    print("바뀐 파일:", ", ".join(changed) if changed else "없음")


if __name__ == "__main__":
    main()
