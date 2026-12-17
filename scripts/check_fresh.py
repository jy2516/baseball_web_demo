"""자동 갱신이 멈췄는지 점검해요. 멈췄으면 실패로 끝내서 GitHub가 실패 메일을 보내요.
(.github/workflows/health.yml이 하루 4번 실행)

왜 필요한가: 뉴스·날씨·KBO 수집은 Cloudflare 예약 실행기가 GitHub 실행 버튼을 눌러서 돌아요.
Cloudflare 쪽이 멈추거나 토큰이 만료되면 GitHub에는 실행 기록 자체가 없어서 실패 메일이 오지 않아요.
그래서 파일에 적힌 마지막 갱신 시각을 보고 너무 오래됐으면 알려요.

사용: python scripts/check_fresh.py [--now 2026-12-17T15:00+09:00]
"""
import argparse
import json
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

KST = timezone(timedelta(hours=9))

# (파일, 시각이 적힌 키, 허용 시간, 무엇이 멈춘 건지)
CHECKS = [
    # 뉴스: 한국 8~23시 매시간. 밤사이(23시→8시) 9시간 비는 것까지 봐줘요
    ("data/news.json", "updated", 12, "주요 뉴스 수집(news.yml)"),
    # 날씨: 시즌 중 매시간, 그 밖엔 3시간마다. 한두 번 건너뛰는 일은 있어서 넉넉히
    ("data/weather.json", "updated", 10, "구장 날씨 수집(weather.yml)"),
    # KBO 기록: 매일 새벽 4시 하루 1번. GitHub 예비 예약이 늦게 도는 것까지 봐줘요
    ("data/meta.json", "checked_at", 30, "KBO 데이터 수집(collect.yml)"),
]

# Cloudflare 예약 실행기에 넣은 GitHub 토큰 만료일 (cloudflare/news-cron/worker.js 참고).
# 새 토큰으로 바꾸면 이 날짜도 같이 바꿔요. 만료 3주 전부터 매번 실패로 끝내서 메일이 와요
TOKEN_EXPIRES = "2027-11-08"
TOKEN_WARN_DAYS = 21


def parse(s):
    t = datetime.fromisoformat(s)
    return t if t.tzinfo else t.replace(tzinfo=KST)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--now", help="점검 기준 시각 (확인용)")
    a = ap.parse_args()
    now = parse(a.now) if a.now else datetime.now(KST)

    problems = []
    for rel, key, hours, what in CHECKS:
        try:
            v = json.loads(Path(rel).read_text(encoding="utf-8")).get(key)
            t = parse(v)
        except Exception as e:  # 파일이 없거나 깨졌거나 시각이 없음
            problems.append(f"{what}: {rel}의 {key}를 읽지 못함 ({e})")
            continue
        age = (now - t).total_seconds() / 3600
        line = f"{what}: 마지막 갱신 {t.astimezone(KST):%m-%d %H:%M} ({age:.1f}시간 전, 허용 {hours}시간)"
        print(line)
        if age > hours:
            problems.append(line + " → 멈춘 것 같음. Cloudflare Worker 로그와 GitHub 토큰을 확인")

    left = (parse(TOKEN_EXPIRES + "T00:00+09:00") - now).days
    print(f"Cloudflare용 GitHub 토큰: {TOKEN_EXPIRES} 만료 ({left}일 남음)")
    if left <= TOKEN_WARN_DAYS:
        problems.append(f"Cloudflare용 GitHub 토큰이 {TOKEN_EXPIRES}에 만료됨 ({left}일 남음) → 새 토큰으로 교체하고 이 파일의 TOKEN_EXPIRES도 바꾸기")

    if problems:
        print("\n문제 발견:")
        for p in problems:
            print(" -", p)
            print(f"::error::{p}")
        sys.exit(1)
    print("\n모두 정상")


if __name__ == "__main__":
    main()
