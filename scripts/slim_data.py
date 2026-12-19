"""사이트에 올릴 데이터를 줄여요 (배포 때만. 저장소의 data/는 그대로).

- 화면에서 쓰지 않는 수집용 값(이름이 _로 시작하는 메모, 수집 상태 표시)을 빼요
- 줄바꿈·들여쓰기를 없애 파일 크기를 줄여요 (약 12MB → 7MB)
KBO 홈페이지 이용약관(2026-10-14~)의 재배포 금지에 맞춰, 원본을 그대로 올리지 않고 화면에 필요한 만큼만 올리려는 거예요.

사용: python scripts/slim_data.py data _site/data
"""
import json
import sys
from pathlib import Path

# 사이트에 올리지 않는 파일 (화면에서 읽지 않는 수집용 저장소). [PB-09] park_games.json: 파크팩터 계산용 경기 결과
SKIP = {"park_games.json"}

# 파일별로 빼는 최상위 값 (사이트 js에서 읽지 않음, 다음 수집 때 쓰는 상태 값)
DROP_TOP = {
    "meta.json": {"changed"},
    "schedule.json": {"final_months"},
    "players.json": {"first_squad_as_of"},
}


def clean(o):
    if isinstance(o, dict):
        return {k: clean(v) for k, v in o.items() if not k.startswith("_")}
    if isinstance(o, list):
        return [clean(v) for v in o]
    return o


def main(src, dst):
    src, dst = Path(src), Path(dst)
    before = after = 0
    for f in sorted(src.rglob("*.json")):
        if f.name in SKIP:
            continue
        data = clean(json.loads(f.read_text(encoding="utf-8")))
        if isinstance(data, dict):
            for k in DROP_TOP.get(f.name, ()):
                data.pop(k, None)
        text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
        out = dst / f.relative_to(src)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(text, encoding="utf-8")
        before += f.stat().st_size
        after += len(text.encode("utf-8"))
    print(f"데이터 {before / 1e6:.1f}MB → {after / 1e6:.1f}MB")


if __name__ == "__main__":
    main(*sys.argv[1:3])
