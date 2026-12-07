"""공식 사이트에 바로 없는 값 중, 야구 규칙상 식이 하나로 정해진 것만 여기서 계산해요.
모든 계산은 KBO 공식 기록만 써요. 기관마다 식이 다른 값(WAR, wRC+, FIP 등)은 넣지 않아요.

계산하는 값 (정연 확인한 목록)
  OPS  = 출루율 + 장타율                       (타자 추세)
  K/9  = 탈삼진 × 9 ÷ 이닝                     (투수 추세)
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


def add_season_values(s, is_pitcher):
    if is_pitcher:
        ip = innings(s.get("IP"))
        s["ip"] = round(ip, 3) if ip is not None else None
        so = s.get("SO")
        s["k9"] = round(so * 9 / ip, 2) if ip and isinstance(so, int) else None
    else:
        obp, slg = s.get("OBP"), s.get("SLG")
        s["ops"] = round(obp + slg, 3) if isinstance(obp, (int, float)) and isinstance(slg, (int, float)) else None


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
