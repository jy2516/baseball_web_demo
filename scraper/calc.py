"""공식 사이트에 바로 없는 값 중, 야구 규칙상 식이 하나로 정해진 것만 여기서 계산해요.
모든 계산은 KBO 공식 기록만 써요. 기관마다 식이 다른 값(WAR, wRC+ 등)은 넣지 않아요.
예외: FIP는 정연 결정(2026-12-08)으로 올해 것만 넣어요. 상수는 KBO 팀 투수 기록 '합계'(리그 전체)로 계산해서,
스탯티즈·네이버 값과 조금 다를 수 있어요.

[MET-01] 지표 이름·식·소수점 자리·정상 범위는 js/metrics.js 한 곳에 적어요 (이 파일과 화면이 같이 읽어요).
계산은 이 파일에서만 해요. 화면(js)에서는 계산하지 않고 저장된 값을 보여 주기만 해요.

계산하는 값 (식은 js/metrics.js의 formula)
  타자  OPS·ISO·순출루율(isod)·BB/K·K%·BB%·TTO%·도루 성공률(sbpct)  ← 모든 시즌
        BABIP  ← 희생플라이 공식 기록이 올해 것만 있어서 올해만
  투수  WHIP·K/9·BB/9·H/9·HR/9·K/BB·K%·BB%·K-BB%·LOB%  ← 모든 시즌 (K%·BB%는 상대 타자 수가 있는 1군만)
        FIP·피BABIP(obabip)·이닝당/타자당 투구수(pip·ppb)·QS 비율(qspct)  ← 올해 1군만
  KBO 공식 세부기록 값(XR·GPA·땅볼/뜬공 등, metrics.js의 src "kbo")은 계산하지 않고 그대로 옮겨 와요 (merge_detail)
  다가오는 기록 남은 수 = 목표 − 공식 통산 기록
  [PB-09] 구장 득점 파크팩터(pf_r) = 최근 3시즌 정규시즌 경기 결과로 (park_factors)

데이터를 다시 계산만 하려면 (수집 없이): python scraper/calc.py --recalc data
"""
import json
import math
import re
import sys
from pathlib import Path

METRICS_FILE = Path(__file__).resolve().parent.parent / "js" / "metrics.js"


def load_metrics(path=METRICS_FILE):
    """js/metrics.js 의 window.METRICS = { … } 부분을 JSON으로 읽어요."""
    text = Path(path).read_text(encoding="utf-8")
    start = text.index("window.METRICS")
    body = text[text.index("{", start):text.rindex("}") + 1]
    return json.loads(body)


METRICS = load_metrics()


def innings(text):
    """공식 이닝 표기 '123 2/3' → 123.667 (계산용). 원래 글자는 그대로 따로 둬요."""
    if text in (None, "", "-"):
        return None
    if isinstance(text, (int, float)) and not isinstance(text, bool):
        return float(text)
    m = re.match(r"^\s*(\d+)?\s*(?:(\d)/3)?\s*$", str(text))
    if not m or (m.group(1) is None and m.group(2) is None):
        return None
    return int(m.group(1) or 0) + int(m.group(2) or 0) / 3


def _n(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _div(a, b, digits):
    return round(a / b, digits) if _n(a) and _n(b) and b else None


def _all(s, *keys):
    return all(_n(s.get(k)) for k in keys)


def _put(s, kind, key, value):
    """값을 metrics.js 의 소수점 자리로 맞춰 저장해요. 목록에 없는 키면 바로 멈춰요 (이름이 꼬이지 않게)."""
    m = METRICS[kind].get(key)
    if m is None or m["src"] != "calc":
        raise KeyError(f"js/metrics.js에 없는 계산 지표: {kind}.{key}")
    s[key] = None if value is None else round(value, m["digits"])


def _ratio(a, b, pct=False):
    if not (_n(a) and _n(b)) or not b:
        return None
    return a / b * (100 if pct else 1)


def add_season_values(s, is_pitcher):
    """한 시즌 기록(공식 값)에 계산 값을 더해요. 몇 번 불러도 결과가 같아요."""
    if is_pitcher:
        k = "pitcher"
        ip = innings(s.get("IP"))
        s["ip"] = round(ip, 3) if ip is not None else None
        per9 = lambda key: s[key] * 9 / ip if _n(s.get(key)) and ip else None
        _put(s, k, "k9", per9("SO"))
        _put(s, k, "bb9", per9("BB"))
        _put(s, k, "h9", per9("H"))
        _put(s, k, "hr9", per9("HR"))
        _put(s, k, "whip", (s["BB"] + s["H"]) / ip if _all(s, "BB", "H") and ip else None)
        _put(s, k, "kbb", _ratio(s.get("SO"), s.get("BB")))
        tbf = s.get("TBF")
        kp, bp = _ratio(s.get("SO"), tbf, True), _ratio(s.get("BB"), tbf, True)
        _put(s, k, "kpct", kp)
        _put(s, k, "bbpct", bp)
        _put(s, k, "kbbpct", kp - bp if kp is not None and bp is not None else None)
        lob = None
        if _all(s, "H", "BB", "HBP", "R", "HR"):
            on = s["H"] + s["BB"] + s["HBP"]
            den = on - 1.4 * s["HR"]
            lob = (on - s["R"]) / den * 100 if den > 0 else None
        _put(s, k, "lob", lob)
        # 올해 기본기록에서 더해 넣은 항목(희생번트·투구수·QS)과 세부기록(GS)이 있을 때만
        bip = s["TBF"] - s["BB"] - s["HBP"] - s["SO"] - s["HR"] - s["SAC"] if _all(s, "TBF", "BB", "HBP", "SO", "HR", "SAC") else None
        _put(s, k, "obabip", (s["H"] - s["HR"]) / bip if bip and _all(s, "H", "HR") else None)
        _put(s, k, "pip", _ratio(s.get("NP"), ip))
        _put(s, k, "ppb", _ratio(s.get("NP"), tbf))
        _put(s, k, "qspct", _ratio(s.get("QS"), s.get("GS"), True))
        s.setdefault("fip", None)  # FIP는 리그 상수가 필요해서 add_fip에서 (올해 1군만)
    else:
        k = "hitter"
        obp, slg, avg, pa = s.get("OBP"), s.get("SLG"), s.get("AVG"), s.get("PA")
        _put(s, k, "ops", obp + slg if _n(obp) and _n(slg) else None)
        _put(s, k, "iso", slg - avg if _n(slg) and _n(avg) else None)
        _put(s, k, "isod", obp - avg if _n(obp) and _n(avg) else None)
        _put(s, k, "bbk", _ratio(s.get("BB"), s.get("SO")))
        _put(s, k, "kpct", _ratio(s.get("SO"), pa, True))
        _put(s, k, "bbpct", _ratio(s.get("BB"), pa, True))
        _put(s, k, "tto", (s["HR"] + s["BB"] + s["SO"]) / pa * 100 if _all(s, "HR", "BB", "SO") and _n(pa) and pa else None)
        _put(s, k, "sbpct", _ratio(s.get("SB"), (s.get("SB") or 0) + (s.get("CS") or 0), True) if _all(s, "SB", "CS") else None)
        babip = None
        if _all(s, "H", "HR", "AB", "SO", "SF"):
            den = s["AB"] - s["SO"] - s["HR"] + s["SF"]
            babip = (s["H"] - s["HR"]) / den if den else None
        _put(s, k, "babip", babip)


def add_fip(s, fip):
    """올해 1군 투수 기록에 FIP를 더해요. fip = league.json 의 fip (상수·시즌)."""
    ok = fip and fip.get("season") == s.get("y") and s.get("level") == "1군" and _all(s, "HR", "BB", "HBP", "SO")
    ip = s.get("ip")
    _put(s, "pitcher", "fip", (13 * s["HR"] + 3 * (s["BB"] + s["HBP"]) - 2 * s["SO"]) / ip + fip["const"] if ok and ip else None)


# ---------- KBO 공식 세부기록 (data/detail.json) ----------
#   세부기록 표의 '같은 시즌' 줄을 선수 올해 1군 기록에 옮겨 와요. 옮기는 항목은 metrics.js 에서 src "kbo" 인 것.
#   기본 기록과 수집 시점이 어긋나 섞이지 않게, 타자는 타율·투수는 평균자책점이 같을 때만 옮겨요.
SYNC_KEY = {"hitter": "AVG", "pitcher": "ERA"}


def kbo_keys(kind):
    return [key for key, m in METRICS[kind].items() if m["src"] == "kbo"]


def merge_detail(s, rec, kind):
    """rec = detail.json 의 한 선수 줄. 맞춰 넣었으면 True."""
    if not rec or rec.get("dup"):
        return False
    sync = SYNC_KEY[kind]
    if rec.get(sync) != s.get(sync):
        return False
    for key in kbo_keys(kind):
        s[key] = rec.get(key)
    return True


def finish_players(players, season, fip, detail):
    """선수 목록 전체의 계산 값을 다시 맞춰요 (수집 때마다, 받아 둔 선수 기록까지 모두)."""
    for p in players:
        kind = "pitcher" if p.get("pos") == "투수" else "hitter"
        rows = p.get("seasons") or []
        cur = [s for s in rows if s.get("y") == season and s.get("level") == "1군"]
        for s in rows:
            if len(cur) == 1 and s is cur[0] and detail and detail.get("season") == season:
                merge_detail(s, (detail.get(kind) or {}).get(p["id"]), kind)
            add_season_values(s, kind == "pitcher")
            if kind == "pitcher":
                add_fip(s, fip)


# ---------- KBO 공식 수비 기록 (data/defense.json) → 선수 수비 포지션 ----------
#   p["fpos"] = 올해 수비한 포지션 목록 [[포지션, 수비 이닝, 경기]] 이닝 많은 순. 화면은 맨 앞(주 포지션)을 이름 옆에 보여 줘요.
#   지명타자로만 나온 선수는 수비 기록이 없어서 fpos가 없어요.
def attach_defense(players, defense, season):
    if not defense or defense.get("season") != season:
        return
    table = defense.get("players") or {}
    for p in players:
        rows = [r for r in table.get(p["id"], []) if r.get("POS")]
        if not rows:
            p.pop("fpos", None)
            continue
        rows.sort(key=lambda r: -(innings(r.get("IP")) or 0))
        p["fpos"] = [[r["POS"], round(innings(r.get("IP")) or 0, 1), r.get("G")] for r in rows]


# ---------- 넓은 비교군 (leaders.json 의 "wide") ----------
#   규정타석(경기 수 × 3.1)을 못 채워도 Baseball Savant 기준(경기 수 × 2.1타석)을 넘으면 리그 백분위 막대에 넣어요.
#   leaders.json["wide"]["hitter"] = {선수 id: 올해 1군 기록 줄}. 규정 목록과 같은 값(타율·출루율·장타율·OPS·홈런·K%·BB%)
WIDE_PA = 2.1
WIDE_KEYS = ("PA", "AVG", "OBP", "SLG", "ops", "HR", "SB", "H", "RBI", "kpct", "bbpct")


def build_wide(team_players, season, games):
    need = math.ceil(WIDE_PA * games - 1e-9)
    rows = {}
    for t, players in team_players.items():
        for p in players:
            if p.get("pos") == "투수":
                continue
            cur = [s for s in p.get("seasons") or [] if s.get("y") == season and s.get("level") == "1군"]
            if len(cur) != 1 or (cur[0].get("PA") or 0) < need:
                continue
            rows[p["id"]] = {"name": p["name"], "team": t, **{k: cur[0].get(k) for k in WIDE_KEYS}}
    return {"season": season, "games": games, "min_pa": need, "hitter": rows}


# ---------- 투수 역할·비교군 [REC-24] ----------
#   역할(올해 1군, 선발 경기 수 GS가 있을 때만): 선발 경기가 출전 경기의 절반 이상 → 선발,
#   아니면 세이브 10개 이상이고 홀드보다 많거나 같음 → 마무리, 나머지 → 중간 계투.
#   KBO 공식 기록의 역할 구분이 아니라 큐런이 선발 경기·세이브·홀드로 나눈 값. 선수 줄의 p["role"]에 저장
#   비교군: Baseball Savant 기준(팀 경기 수 × 1.25 상대 타자) 이상, 선발 / 불펜(마무리·중간 계투) 따로
WIDE_TBF = 1.25
WIDE_P_KEYS = ("TBF", "IP", "ip", "ERA", "whip", "k9", "bb9", "hr9", "G", "GS", "W", "SV", "HLD", "SO")


def pitcher_role(s):
    G, GS = s.get("G") or 0, s.get("GS")
    if GS is None or not G:
        return None
    if GS * 2 >= G:
        return "선발"
    sv, hld = s.get("SV") or 0, s.get("HLD") or 0
    return "마무리" if sv >= 10 and sv >= hld else "중간 계투"


def attach_role(players, season):
    for p in players:
        p.pop("role", None)
        if p.get("pos") != "투수":
            continue
        cur = [s for s in p.get("seasons") or [] if s.get("y") == season and s.get("level") == "1군"]
        role = pitcher_role(cur[0]) if len(cur) == 1 else None
        if role:
            p["role"] = role


def build_wide_pitcher(team_players, season, games):
    need = math.ceil(WIDE_TBF * games - 1e-9)
    rows = {}
    for t, players in team_players.items():
        for p in players:
            if not p.get("role"):
                continue
            cur = [s for s in p.get("seasons") or [] if s.get("y") == season and s.get("level") == "1군"]
            if len(cur) != 1 or (cur[0].get("TBF") or 0) < need:
                continue
            rows[p["id"]] = {"name": p["name"], "team": t, "role": p["role"], **{k: cur[0].get(k) for k in WIDE_P_KEYS}}
    return need, rows


def finish_leaders(leaders):
    """규정 충족 목록(leaders.json) 줄에도 같은 계산 값을 더해요 (리그 백분위 막대가 이 값을 써요)."""
    for kind in ("hitter", "pitcher"):
        for rec in (leaders.get(kind) or {}).values():
            add_season_values(rec, kind == "pitcher")


def _load(path):
    path = Path(path)
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def _save(path, data):
    text = json.dumps(data, ensure_ascii=False, indent=1) + "\n"
    if path.exists() and path.read_text(encoding="utf-8") == text:
        return False
    path.write_text(text, encoding="utf-8")
    return True


def recalc(out):
    """data/ 폴더의 선수·규정 목록 파일에 계산 값을 다시 맞춰요 (수집 없이). 바뀐 파일 목록."""
    out = Path(out)
    league, detail, defense = _load(out / "league.json"), _load(out / "detail.json"), _load(out / "defense.json")
    season, fip = league.get("season"), league.get("fip")
    changed, team_players = [], {}
    for d in sorted((out / "teams").iterdir()):
        path = d / "players.json"
        data = _load(path)
        if not data.get("players"):
            continue
        finish_players(data["players"], season, fip, detail)
        attach_defense(data["players"], defense, season)
        attach_role(data["players"], season)
        team_players[d.name] = data["players"]
        if _save(path, data):
            changed.append(f"teams/{d.name}/players.json")
    leaders = _load(out / "leaders.json")
    if leaders:
        finish_leaders(leaders)
        games = max((r.get("g") or 0 for r in (league.get("standings") or {}).get(str(season), [])), default=0)
        if games:
            leaders["wide"] = build_wide(team_players, season, games)
            leaders["wide"]["min_tbf"], leaders["wide"]["pitcher"] = build_wide_pitcher(team_players, season, games)
        if _save(out / "leaders.json", leaders):
            changed.append("leaders.json")
    return changed


# 목표 기록: (공식 항목, 이름, 단위, 목표 목록, 얼마나 남았을 때 보여줄지)
#   바꾸면 js/app.js의 UP_GOALS(선수 페이지 기준 안내)도 같이 바꿔요
HITTER_GOALS = [
    ("H", "안타", "개", [500, 1000, 1500, 2000, 2500, 3000], 50),
    ("HR", "홈런", "개", [100, 150, 200, 250, 300, 350, 400, 450, 500], 10),
    ("RBI", "타점", "개", [500, 1000, 1500], 30),
    ("SB", "도루", "개", [100, 200, 300, 400, 500], 10),
    ("G", "경기 출장", "경기", [500, 1000, 1500, 2000, 2500], 30),
]
PITCHER_GOALS = [
    ("W", "승", "승", [50, 100, 150, 200], 5),
    ("SO", "탈삼진", "개", [500, 1000, 1500, 2000], 50),
    ("SV", "세이브", "세이브", [100, 200, 300, 400], 10),
    ("HLD", "홀드", "홀드", [100, 150, 200, 250, 300], 10),
    ("G", "경기 등판", "경기", [300, 400, 500, 600, 700, 800, 900, 1000], 20),
]


def upcoming(players):
    out = []
    for p in players:
        career = p.get("career") or {}
        goals = PITCHER_GOALS if p["pos"] == "투수" else HITTER_GOALS
        for key, name, unit, targets, near in goals:
            now = career.get(key)
            if not isinstance(now, int):
                continue
            target = next((t for t in targets if t > now), None)
            if target and target - now <= near:
                out.append({"player": p["id"], "title": f"통산 {target}{name}",
                            "key": key, "now": now, "target": target, "left": f"{target - now}{unit}"})
    return sorted(out, key=lambda u: (u["target"] - u["now"]) / u["target"])


# ---------- 선수 특징 (공식 기록으로 자동 작성) ----------
#   리그 상위 기록: KBO 기록순위(규정 충족 선수) 안에서 10위 안. 아니면 팀 내 5위 안. 둘 다 아니면 비움
#   최근 10경기: 공식 일자별 기록 마지막 10경기 합계로 타율(안타÷타수)·평균자책점(자책×9÷이닝)
#   특이사항: 다가오는 기록 > 올 시즌 커리어 하이 > 이적 > 1군 첫 시즌

def recent10(games, is_pitcher, level):
    if not games:
        return None
    total = lambda k: sum(g.get(k) for g in games if _n(g.get(k)))
    out = {"games": len(games), "level": level, "from": games[0]["date"], "to": games[-1]["date"]}
    if is_pitcher:
        ip = sum(innings(g.get("IP")) or 0 for g in games)
        out.update(ip=round(ip, 3), er=total("ER"), so=total("SO"), era=_div(total("ER") * 9, ip, 2))
    else:
        out.update(ab=total("AB"), h=total("H"), hr=total("HR"), rbi=total("RBI"), avg=_div(total("H"), total("AB"), 3))
    return out


# 순위를 매길 항목: (기록순위 표의 항목, 이름, 큰 값이 좋은지, 표시 형식)
HITTER_RANK = [("AVG", "타율", True, "{:.3f}"), ("HR", "홈런", True, "{}"), ("RBI", "타점", True, "{}"),
               ("H", "안타", True, "{}"), ("OPS", "OPS", True, "{:.3f}"), ("OBP", "출루율", True, "{:.3f}")]
PITCHER_RANK = [("ERA", "평균자책점", False, "{:.2f}"), ("W", "승", True, "{}"), ("SO", "탈삼진", True, "{}"),
                ("WHIP", "WHIP", False, "{:.2f}"), ("SV", "세이브", True, "{}"), ("HLD", "홀드", True, "{}")]


def _rank(value, values, high_good):
    better = [v for v in values if _n(v) and (v > value if high_good else v < value)]
    return len(better) + 1


def _league_top(p, leaders):
    is_p = p["pos"] == "투수"
    table = leaders.get("pitcher" if is_p else "hitter", {})
    me = table.get(p["id"])
    if not me:
        return None
    best = None
    for key, name, high, fmt in (PITCHER_RANK if is_p else HITTER_RANK):
        v = me.get(key)
        if not _n(v) or (key in ("SV", "HLD", "HR", "W") and v == 0):
            continue
        r = _rank(v, [x.get(key) for x in table.values()], high)
        if best is None or r < best[0]:
            best = (r, f"{name} 리그 {r}위", fmt.format(v))
    return {"text": best[1], "value": best[2], "scope": "리그"} if best and best[0] <= 10 else None


def _team_top(p, team_players, year):
    is_p = p["pos"] == "투수"
    season = lambda x: next((s for s in x["seasons"] if s.get("y") == year and s.get("level") == "1군"), None)
    me = season(p)
    if not me:
        return None
    mates = [season(x) for x in team_players if (x["pos"] == "투수") == is_p]
    mates = [m for m in mates if m]
    keys = [("W", "승"), ("SO", "탈삼진"), ("SV", "세이브"), ("HLD", "홀드")] if is_p else \
           [("H", "안타"), ("HR", "홈런"), ("RBI", "타점"), ("SB", "도루")]
    best = None
    for key, name in keys:
        v = me.get(key)
        if not _n(v) or v == 0:
            continue
        r = _rank(v, [m.get(key) for m in mates], True)
        if best is None or r < best[0]:
            best = (r, f"팀 내 {name} {r}위", f"{v}")
    return {"text": best[1], "value": best[2], "scope": "팀"} if best and best[0] <= 5 else None


def _note(p, up, year):
    mine = [u for u in up if u["player"] == p["id"]]
    if mine:
        u = mine[0]
        return f"{u['title']}까지 {u['left']}"
    first = [s for s in p["seasons"] if s.get("level") == "1군" and _n(s.get("y"))]
    is_p = p["pos"] == "투수"
    cur = [s for s in first if s["y"] == year]
    if cur and len({s["y"] for s in first}) >= 3:
        for key, name, unit in ([("W", "승", "승"), ("SO", "탈삼진", "개"), ("SV", "세이브", "개"), ("HLD", "홀드", "개")] if is_p
                                else [("HR", "홈런", "개"), ("H", "안타", "개"), ("RBI", "타점", "개"), ("SB", "도루", "개")]):
            v = cur[0].get(key)
            past = [s.get(key) for s in first if s["y"] != year and _n(s.get(key))]
            if _n(v) and v >= 5 and past and v > max(past):
                return f"{year} {name} 커리어 하이 ({v}{unit})"
    if len(first) >= 2 and first[-1].get("team") and first[-2].get("team") and first[-1]["team"] != first[-2]["team"]:
        return f"{first[-1]['y']}년 {first[-2]['team']} → {first[-1]['team']} 이적"
    if len({s["y"] for s in first}) == 1 and first[0]["y"] == year:
        return f"{year} 1군 첫 시즌"
    return None


def add_features(players, leaders, year, up):
    for p in players:
        top = _league_top(p, leaders) or _team_top(p, players, year)
        p["features"] = {"top": top, "recent": p.get("recent10"), "note": _note(p, up, year)}


def fip_constant(lg, season):
    """리그 합계(팀 투수 기록 '합계' 줄)로 FIP 상수를 구해요. 평균자책점은 자책점으로 다시 계산해서 반올림 오차를 줄여요."""
    if not lg:
        return None
    ip = innings(lg.get("IP"))
    if not ip or not all(_n(lg.get(k)) for k in ("ER", "HR", "BB", "HBP", "SO")):
        return None
    era = lg["ER"] * 9 / ip
    core = (13 * lg["HR"] + 3 * (lg["BB"] + lg["HBP"]) - 2 * lg["SO"]) / ip
    return {"season": season, "const": round(era - core, 3), "lgERA": round(era, 2)}


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "--recalc":
        print("바뀐 파일:", ", ".join(recalc(sys.argv[2])) or "없음")
    else:
        sys.exit("사용: python scraper/calc.py --recalc data")


# ---------- [PB-09] 구장 득점 파크팩터 ----------
# 식(js/metrics.js park.pf_r): (이 구장 경기의 경기당 양 팀 득점) ÷ (이 구장 홈팀의 원정경기 경기당 양 팀 득점) × 100
# 참고: 이영재·박성희(2022, 한국체육과학회지 31(4)) 논문의 ESPN식 파크팩터. 기준값은 100 (MLB 사이트들과 같게, 정연 결정 2026-12-19)
# 논문의 '다섯 지표 평균'과 3루타 파크팩터는 쓰지 않아요 (표본이 적어 크게 튀어요).
PF_YEARS = 3
# 구장이 새로 지어졌거나 크기가 바뀐 해. 그 전 시즌은 섞지 않아요 (대전: 한화생명볼파크 개장, 사직: 담장 높이·거리 변경)
PARK_SINCE = {"대전": 2025, "사직": 2022}
TEAM_CODES = {"lg", "doosan", "kia", "samsung", "lotte", "hanwha", "ssg", "nc", "kt", "kiwoom"}


def _runs(score):
    a, b = score.split(":")
    return int(a) + int(b)


def park_factors(seasons, this_year):
    """seasons: {"2024": {"games": {날짜: [[away, home, score, stadium], …]}}, …} (kbo.collect_park_games)
    구단마다 그 시즌 홈경기를 가장 많이 한 구장을 홈구장으로 봐요 (청주·울산·포항 같은 제2구장 경기는 빼요).
    올해 홈구장인 구장만 내보내요 (옛 대전 '한밭' 같은 구장은 빼요)."""
    per_year = {}
    for y, sd in seasons.items():
        games = [g for day in sd.get("games", {}).values() for g in day
                 if g[2] and g[0] in TEAM_CODES and g[1] in TEAM_CODES]
        cnt = {}
        for a, h, sc, st in games:
            cnt.setdefault(h, {}).setdefault(st, 0)
            cnt[h][st] += 1
        main = {t: max(c, key=c.get) for t, c in cnt.items()}
        parks = {}
        for t, p in main.items():
            parks.setdefault(p, set()).add(t)
        rows = {}
        for p, teams in parks.items():
            home = [g for g in games if g[3] == p and g[1] in teams]
            road = [g for g in games if g[0] in teams and g[3] != p]
            rows[p] = {"teams": sorted(teams), "hg": len(home), "hr": sum(_runs(g[2]) for g in home),
                       "rg": len(road), "rr": sum(_runs(g[2]) for g in road)}
        per_year[int(y)] = {"games": len(games), "parks": rows}
    latest = max((y for y in per_year if per_year[y]["parks"]), default=None)
    out = {"season": this_year, "years": sorted(per_year), "games": {str(y): v["games"] for y, v in sorted(per_year.items())},
           "parks": {}}
    if latest is None:
        return out
    for p, cur in per_year[latest]["parks"].items():
        ys = [y for y in sorted(per_year) if p in per_year[y]["parks"] and y >= PARK_SINCE.get(p, 0)
              and per_year[y]["parks"][p]["hg"] and per_year[y]["parks"][p]["rg"]]
        if not ys:
            continue
        t = {k: sum(per_year[y]["parks"][p][k] for y in ys) for k in ("hg", "hr", "rg", "rr")}
        pf = lambda r: round(r["hr"] / r["hg"] / (r["rr"] / r["rg"]) * 100)
        out["parks"][p] = {"teams": cur["teams"], "years": ys, "pf_r": pf(t),
                           "per": {str(y): pf(per_year[y]["parks"][p]) for y in ys},
                           "home_rpg": round(t["hr"] / t["hg"], 2), "road_rpg": round(t["rr"] / t["rg"], 2),
                           "home_g": t["hg"], "road_g": t["rg"]}
    return out
