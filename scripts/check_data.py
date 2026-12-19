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

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / "scraper"))
import calc  # noqa: E402  지표 목록(js/metrics.js)과 같은 식을 써요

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



MISMATCH_MAX = 2   # KBO 공식 값과 계산 값이 다른 선수가 이만큼 넘으면 막아요 (그 이하는 알림만)


def xr_formula(s):
    """KBO 기록실 XR(추정득점)과 같은 식 (확인용). 필요한 올해 기록이 없으면 None"""
    need = ("H", "2B", "3B", "HR", "HBP", "BB", "IBB", "SB", "CS", "AB", "SO", "GDP", "SF", "SAC")
    if not all(isinstance(s.get(k), (int, float)) for k in need):
        return None
    single = s["H"] - s["2B"] - s["3B"] - s["HR"]
    return (.50 * single + .72 * s["2B"] + 1.04 * s["3B"] + 1.44 * s["HR"] + .34 * (s["HBP"] + s["BB"] - s["IBB"])
            + .25 * s["IBB"] + .18 * s["SB"] - .32 * s["CS"] - .090 * (s["AB"] - s["H"] - s["SO"]) - .098 * s["SO"]
            - .37 * s["GDP"] + .37 * s["SF"] + .04 * s["SAC"])


def check_metrics(out, rel_out):
    """지표 검사. 이상하면 problems(커밋 막음), 몇 명뿐이면 notes(알림)"""
    js = Path(__file__).resolve().parent.parent / "js"
    try:
        metrics = calc.load_metrics()
    except Exception as e:
        problems.append(f"js/metrics.js: 지표 목록을 읽지 못함 ({e})")
        return
    # 8-1. 용어 설명이 실제로 있는지
    playbook = (js / "data.js").read_text(encoding="utf-8")
    for kind in ("hitter", "pitcher"):
        for key, m in metrics[kind].items():
            tid = (m.get("term") or ":").split(":")[1]
            if tid and f"{{id:'{tid}'" not in playbook:
                problems.append(f"js/metrics.js: {kind}.{key}의 용어 설명({m['term']})이 js/data.js에 없음")
        for tab in metrics["layout"][kind].get("tabs", []):
            for key in tab["keys"]:
                if key not in metrics[kind]:
                    problems.append(f"js/metrics.js: 화면 배치(layout)의 {kind}.{key}가 지표 목록에 없음")
        for key in metrics["layout"][kind].get("cards", []):
            if key not in metrics[kind]:
                problems.append(f"js/metrics.js: 화면 배치(layout)의 {kind}.{key}가 지표 목록에 없음")

    league = new(out, f"{rel_out}/league.json") or {}
    season = league.get("season")
    detail = new(out, f"{rel_out}/detail.json") or {}
    missing, outside, mismatch, shifted, synced = {}, [], [], [], 0
    for d in sorted((out / "teams").iterdir()) if (out / "teams").exists() else []:
        for p in (new(out, f"{rel_out}/teams/{d.name}/players.json") or {}).get("players", []):
            kind = "pitcher" if p.get("pos") == "투수" else "hitter"
            rows = p.get("seasons") or []
            for s in rows:
                for key, m in metrics[kind].items():
                    if m["src"] != "calc":
                        continue
                    if key not in s:  # 계산을 빠뜨림 (calc.py와 목록이 어긋남)
                        missing.setdefault(f"{kind}.{key}", 0)
                        missing[f"{kind}.{key}"] += 1
                        continue
                    v, rg = s[key], m.get("range")
                    if isinstance(v, (int, float)) and rg and not (rg[0] <= v <= rg[1]):
                        outside.append(f"{p['name']}({p['id']}) {s.get('y')} {m['name']} {v}")
            # 8-2. KBO 공식 세부기록과 대조 (같은 시점 기록일 때만: 타자 타율·투수 평균자책점이 같을 때)
            cur = [s for s in rows if s.get("y") == season and s.get("level") == "1군"]
            rec = (detail.get(kind) or {}).get(p["id"]) if detail.get("season") == season else None
            if len(cur) != 1 or not rec or rec.get("dup"):
                continue
            s = cur[0]
            go, ao, goao = rec.get("GO"), rec.get("AO"), rec.get("GO/AO")
            if isinstance(go, int) and isinstance(ao, int) and ao and isinstance(goao, (int, float)) and abs(go / ao - goao) > 0.011:
                shifted.append(f"{p['name']}({p['id']}) 땅볼 {go}·뜬공 {ao}인데 땅볼/뜬공 {goao}")
            if rec.get(calc.SYNC_KEY[kind]) != s.get(calc.SYNC_KEY[kind]):
                continue
            synced += 1
            if kind != "hitter":
                continue
            pairs = [("ISO", s.get("iso"), rec.get("ISOP"), 0.0015), ("BB/K", s.get("bbk"), rec.get("BB/K"), 0.011)]
            if isinstance(s.get("OBP"), (int, float)) and isinstance(s.get("SLG"), (int, float)):
                pairs.append(("GPA", (1.8 * s["OBP"] + s["SLG"]) / 4, rec.get("GPA"), 0.002))
            pairs.append(("XR", xr_formula(s), rec.get("XR"), 0.1))
            for name, mine, kbo, tol in pairs:
                if isinstance(mine, (int, float)) and isinstance(kbo, (int, float)) and abs(mine - kbo) > tol:
                    mismatch.append(f"{p['name']}({p['id']}) {name} 계산 {mine:.3f} · KBO {kbo}")
    for key, n in missing.items():
        problems.append(f"선수 기록: 계산 값 {key}가 {n}개 시즌 줄에 없음 (scraper/calc.py와 js/metrics.js가 어긋남)")
    if outside:
        problems.append(f"선수 기록: 정상 범위를 벗어난 값 {len(outside)}개 (예: {'; '.join(outside[:3])})")
    if shifted:
        problems.append(f"detail.json: 땅볼/뜬공 값이 서로 안 맞음 {len(shifted)}명, 표의 칸이 밀렸을 수 있음 (예: {'; '.join(shifted[:3])})")
    if len(mismatch) > MISMATCH_MAX:
        problems.append(f"KBO 공식 값과 계산 값이 다름 {len(mismatch)}건 (예: {'; '.join(mismatch[:3])})")
    elif mismatch:
        notes.append(f"KBO 공식 값과 계산 값이 다름 {len(mismatch)}건 (기준 {MISMATCH_MAX}건 이하라 통과): {'; '.join(mismatch)}")
    if detail:
        notes.append(f"KBO 세부기록 대조: 같은 시점 기록 {synced}명 확인")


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

    # 6-1. [REC-23] 타자 백분위 비교 명단(타석 = 팀 경기 수 × 2.1 이상): 기준 타석이 경기 수와 맞는지, 지난번보다 급감했는지
    lead = new(out, f"{a.out}/leaders.json") or {}
    wide, wide_old = lead.get("wide") or {}, (old(a.base, f"{a.out}/leaders.json") or {}).get("wide") or {}
    if wide:
        under = [h.get("name") for h in (wide.get("hitter") or {}).values() if (h.get("PA") or 0) < (wide.get("min_pa") or 0)]
        if under:
            problems.append(f"leaders.json: 비교 명단에 기준 타석({wide.get('min_pa')}) 미만 타자 {len(under)}명")
        # [REC-24] 투수 비교 명단: 기준 상대 타자 수 미만이 섞였는지, 역할 이름이 정해진 셋 중 하나인지
        p_under = [r.get("name") for r in (wide.get("pitcher") or {}).values() if (r.get("TBF") or 0) < (wide.get("min_tbf") or 0)]
        p_role = [r.get("name") for r in (wide.get("pitcher") or {}).values() if r.get("role") not in ("선발", "마무리", "중간 계투")]
        if p_under or p_role:
            problems.append(f"leaders.json: 투수 비교 명단 이상 (기준 미만 {len(p_under)}명, 역할 이름 이상 {len(p_role)}명)")
        if wide.get("season") == wide_old.get("season") and dropped(len(wide_old.get("pitcher") or {}), len(wide.get("pitcher") or {})):
            problems.append(f"leaders.json: 투수 비교 명단 급감 {len(wide_old.get('pitcher') or {})} → {len(wide.get('pitcher') or {})}")
        if wide.get("season") == wide_old.get("season") and dropped(len(wide_old.get("hitter") or {}), len(wide.get("hitter") or {})):
            problems.append(f"leaders.json: 타자 비교 명단 급감 {len(wide_old.get('hitter') or {})} → {len(wide.get('hitter') or {})}")
    elif wide_old:
        problems.append("leaders.json: 타자 비교 명단(wide)이 비어 있음")

    # 6-2. 수비 기록(KBO 수비 기록 페이지): 선수 수 급감, 수비 이닝이 음수거나 한 시즌 최대(약 1,300이닝)를 넘는지
    dfn, dfn_old = new(out, f"{a.out}/defense.json") or {}, old(a.base, f"{a.out}/defense.json") or {}
    if dfn.get("season") == dfn_old.get("season") and dropped(len(dfn_old.get("players") or {}), len(dfn.get("players") or {})):
        problems.append(f"defense.json: 수비 기록 급감 {len(dfn_old.get('players') or {})} → {len(dfn.get('players') or {})}")
    bad = sum(1 for t in KBO_TEAMS for p in ((new(out, f"{a.out}/teams/{t}/players.json") or {}).get("players") or [])
              for f in (p.get("fpos") or []) if not (0 <= (f[1] or 0) <= 1400))
    if bad:
        problems.append(f"선수 수비 포지션 이닝 값이 이상함 {bad}건")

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

    # 9. [PB-09] 구장 분석: 끝난 시즌은 정규시즌 720경기(10구단 × 144경기 ÷ 2), 홈구장 9곳, 파크팩터가 정상 범위 안
    pg = new(out, f"{a.out}/park_games.json") or {}
    for y, sd in (pg.get("seasons") or {}).items():
        if len(sd.get("final_months") or []) < 9:
            continue  # 아직 진행 중인 시즌
        n = sum(1 for day in (sd.get("games") or {}).values() for g in day if g[2])
        if n != 720:
            problems.append(f"park_games.json: {y} 정규시즌 경기 수 {n} (720이어야 함)")
    pfj, pfj_old = new(out, f"{a.out}/park_factors.json") or {}, old(a.base, f"{a.out}/park_factors.json") or {}
    if pfj_old.get("parks") and not pfj.get("parks"):
        problems.append("park_factors.json: 구장 파크팩터가 비어 있음")
    if pfj.get("parks"):
        if len(pfj["parks"]) != 9:
            problems.append(f"park_factors.json: 구장 {len(pfj['parks'])}곳 (홈구장 9곳이어야 함)")
        lo, hi = calc.METRICS["park"]["pf_r"]["range"]
        for name, v in pfj["parks"].items():
            vals = [v.get("pf_r")] + list((v.get("per") or {}).values())
            if any(not isinstance(x, (int, float)) or not lo <= x <= hi for x in vals):
                problems.append(f"park_factors.json: {name} 득점 파크팩터가 정상 범위({lo}~{hi}) 밖 {vals}")

    # 8. [MET-01] 지표: 목록(js/metrics.js)·저장된 값·KBO 공식 값이 서로 맞는지
    check_metrics(out, a.out)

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
