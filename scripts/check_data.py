"""수집한 데이터를 커밋하기 전에 검사해요. 이상하면 실패로 끝내서 커밋·배포를 막아요.
(실패하면 바뀐 데이터는 버려지고, 사이트에는 지난번 데이터가 그대로 남아요. GitHub가 실패 메일을 보내요)

비교 대상: 지금 data/ 폴더(방금 수집한 것) ↔ 마지막 커밋(HEAD)의 data/
사용: python scripts/check_data.py [--base HEAD] [--out data]
"""
import argparse
import json
import os
import subprocess
import sys
from pathlib import Path

KBO_TEAMS = ["doosan", "hanwha", "kia", "kiwoom", "kt", "lg", "lotte", "nc", "samsung", "ssg"]
DROP = 0.20          # 이만큼 넘게 줄면 막아요 (선수 수, 올해 경기 수)
BLANK_MAX = 5        # 기록이 있던 선수가 한 구단에서 이만큼 넘게 갑자기 빈 기록이 되면 막아요

problems, notes = [], []


def old(base, rel):
    """마지막 커밋에 있던 파일. 없으면 None"""
    r = subprocess.run(["git", "show", f"{base}:{rel}"], capture_output=True)
    if r.returncode:
        return None
    try:
        return json.loads(r.stdout.decode("utf-8"))
    except ValueError:
        return None


def new(out, rel):
    path = Path(rel)
    if not path.exists():
        return None
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except ValueError as e:
        problems.append(f"{rel}: JSON 형식이 깨짐 ({e})")
        return None


def dropped(before, after):
    return before and after < before * (1 - DROP)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default="HEAD")
    ap.add_argument("--out", default="data")
    a = ap.parse_args()
    out = Path(a.out)

    # 1. 바뀐 JSON이 모두 읽히는지
    changed = subprocess.run(["git", "status", "--porcelain", "--", a.out], capture_output=True, text=True).stdout.split("\n")
    for line in filter(None, changed):
        rel = line[3:].strip().strip('"')
        if rel.endswith(".json"):
            new(out, rel)

    # 2. 구단 10개
    # (처음 받을 때는 한 번에 2개 구단씩 늘어나서, 지난번에 있던 구단이 사라졌는지로 봐요)
    index = new(out, f"{a.out}/index.json") or {}
    old_index = old(a.base, f"{a.out}/index.json") or {}
    missing = [t for t in KBO_TEAMS if t in old_index.get("teams", []) and t not in index.get("teams", [])]
    if missing:
        problems.append(f"index.json: 구단이 빠짐 ({', '.join(missing)})")
    n_old, n_new = len(old_index.get("players", {})), len(index.get("players", {}))
    if dropped(n_old, n_new):
        problems.append(f"index.json: 전체 선수 수 급감 {n_old} → {n_new}")

    # 3. 순위표
    league = new(out, f"{a.out}/league.json") or {}
    season = str(league.get("season"))
    rows = (league.get("standings") or {}).get(season) or []
    if len(rows) != 10:
        problems.append(f"league.json: {season} 순위표 구단 {len(rows)}개 (10개여야 함)")

    # 4. 구단별 선수 수·빈 기록
    for t in KBO_TEAMS:
        rel = f"{a.out}/teams/{t}/players.json"
        before = {p["id"]: p for p in (old(a.base, rel) or {}).get("players", [])}
        after = {p["id"]: p for p in (new(out, rel) or {}).get("players", [])}
        if not before:
            continue  # 처음 받는 구단
        if dropped(len(before), len(after)):
            problems.append(f"{t}: 선수 수 급감 {len(before)} → {len(after)}")
        blank = [pid for pid, p in after.items() if not p.get("seasons") and (before.get(pid) or {}).get("seasons")]
        if len(blank) > BLANK_MAX:
            problems.append(f"{t}: 기록이 있던 선수 {len(blank)}명이 빈 기록이 됨")
        elif blank:
            notes.append(f"{t}: 빈 기록이 된 선수 {len(blank)}명 (기준 {BLANK_MAX}명 이하라 통과)")

    # 5. 일정
    def games(s):
        return sum(len(v) for d, v in ((s or {}).get("games") or {}).items() if d.startswith(season))
    g_old, g_new = games(old(a.base, f"{a.out}/schedule.json")), games(new(out, f"{a.out}/schedule.json"))
    if dropped(g_old, g_new):
        problems.append(f"schedule.json: {season} 경기 수 급감 {g_old} → {g_new}")

    # 6. 기록 순위 (지난번엔 있었는데 비었으면)
    for rel, what in (("leaders.json", "규정 타자·투수 목록"), ("top.json", "홈 순위표")):
        b, n = old(a.base, f"{a.out}/{rel}") or {}, new(out, f"{a.out}/{rel}") or {}
        for key in ("hitter", "pitcher"):
            if b.get(key) and not n.get(key):
                problems.append(f"{rel}: {what}({key})가 비어 있음")

    # 7. FA 시장 (직접 적는 파일): 등급은 A/B/C, 보상(comp)은 다른 구단으로 옮긴 선수에만, 선수나 보상금 중 하나는 있어야 함
    fa = new(out, f"{a.out}/fa_market.json") or {}
    for p in fa.get("players", []):
        g, sg = p.get("grade"), p.get("signed") or {}
        if g is not None and g not in ("A", "B", "C"):
            problems.append(f"fa_market.json: {p.get('id')} 등급 값이 이상함 ({g})")
        c = sg.get("comp")
        if c is None:
            continue
        if sg.get("to") == p.get("from"):
            problems.append(f"fa_market.json: {p.get('id')} 잔류인데 보상(comp)이 있음")
        if not (c.get("name") or c.get("money")) or not c.get("source"):
            problems.append(f"fa_market.json: {p.get('id')} 보상(comp)에 선수·보상금 또는 출처가 없음")
        if g == "C" and c.get("name"):
            problems.append(f"fa_market.json: {p.get('id')} C등급인데 보상선수가 있음")

    report = ["## 데이터 검사", ""]
    report += [f"- ❌ {p}" for p in problems] or ["- ✅ 이상 없음"]
    report += [f"- ℹ️ {n}" for n in notes]
    if problems:
        report += ["", "커밋하지 않았음. 사이트에는 지난번 데이터가 그대로 남음."]
    text = "\n".join(report)
    print(text)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(text + "\n")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
