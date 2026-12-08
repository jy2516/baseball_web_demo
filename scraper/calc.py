"""공식 사이트에 바로 없는 값 중, 야구 규칙상 식이 하나로 정해진 것만 여기서 계산해요.
모든 계산은 KBO 공식 기록만 써요. 기관마다 식이 다른 값(WAR, wRC+ 등)은 넣지 않아요.
예외: FIP는 정연 결정(2026-12-08)으로 올해 것만 넣어요. 상수는 KBO 팀 투수 기록 '합계'(리그 전체)로 계산해서,
스탯티즈·네이버 값과 조금 다를 수 있어요.

계산하는 값 (정연 확인한 목록 A + B)
  타자  OPS   = 출루율 + 장타율
        ISO   = 장타율 − 타율
        BB/K  = 볼넷 ÷ 삼진
        BABIP = (안타 − 홈런) ÷ (타수 − 삼진 − 홈런 + 희생플라이)
                ※ 희생플라이는 공식 '기본기록'에 올해 것만 있어서 올해만 계산
  투수  K/9   = 탈삼진 × 9 ÷ 이닝     (이닝 '123 2/3' → 123.667)
        BB/9, H/9, HR/9 = 볼넷·피안타·피홈런 × 9 ÷ 이닝
        WHIP  = (볼넷 + 피안타) ÷ 이닝
        K/BB  = 탈삼진 ÷ 볼넷
        FIP   = (13×홈런 + 3×(볼넷+사구) − 2×삼진) ÷ 이닝 + 상수   (올해만, 화면에서 계산)
                상수 = 리그 평균자책점 − (13×리그 홈런 + 3×(리그 볼넷+리그 사구) − 2×리그 삼진) ÷ 리그 이닝
        K%·BB% = 탈삼진·볼넷 ÷ 상대 타자 수 × 100   (화면에서 계산)
  다가오는 기록 남은 수 = 목표 − 공식 통산 기록
"""
import re


def innings(text):
    """공식 이닝 표기 '123 2/3' → 123.667 (계산용). 원래 글자는 그대로 따로 둬요."""
    if text in (None, "", "-"):
        return None
    m = re.match(r"^\s*(\d+)?\s*(?:(\d)/3)?\s*$", str(text))
    if not m or (m.group(1) is None and m.group(2) is None):
        return None
    return int(m.group(1) or 0) + int(m.group(2) or 0) / 3


def _n(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _div(a, b, digits):
    return round(a / b, digits) if _n(a) and _n(b) and b else None


def add_season_values(s, is_pitcher):
    if is_pitcher:
        ip = innings(s.get("IP"))
        s["ip"] = round(ip, 3) if ip is not None else None
        per9 = lambda k: _div(s[k] * 9, ip, 2) if _n(s.get(k)) else None
        s["k9"], s["bb9"], s["h9"], s["hr9"] = per9("SO"), per9("BB"), per9("H"), per9("HR")
        s["whip"] = _div(s["BB"] + s["H"], ip, 2) if _n(s.get("BB")) and _n(s.get("H")) else None
        s["kbb"] = _div(s.get("SO"), s.get("BB"), 2)
    else:
        obp, slg, avg = s.get("OBP"), s.get("SLG"), s.get("AVG")
        s["ops"] = round(obp + slg, 3) if _n(obp) and _n(slg) else None
        s["iso"] = round(slg - avg, 3) if _n(slg) and _n(avg) else None
        s["bbk"] = _div(s.get("BB"), s.get("SO"), 2)
        if all(_n(s.get(k)) for k in ("H", "HR", "AB", "SO", "SF")):
            s["babip"] = _div(s["H"] - s["HR"], s["AB"] - s["SO"] - s["HR"] + s["SF"], 3)
        else:
            s["babip"] = None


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
