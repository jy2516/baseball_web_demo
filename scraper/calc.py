"""공식 사이트에 바로 없는 값 중, 야구 규칙상 식이 하나로 정해진 것만 여기서 계산해요.
모든 계산은 KBO 공식 기록만 써요. 기관마다 식이 다른 값(WAR, wRC+, FIP 등)은 넣지 않아요.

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
