"""PR이 머지되면 CHANGELOG.md에 한 줄을 붙여요. (.github/workflows/changelog.yml 에서 실행)

- 날짜(한국 시간) 제목 아래에 "- **PR 번호** · PR 제목"
- 되돌린 PR(제목이 Revert "…")은 "↩ 되돌림:"을 붙여서, 언제 넣고 언제 뺐는지 남겨요
- 이미 적힌 PR 번호면 건너뛰어요
"""
import os
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

path = Path("CHANGELOG.md")
num = os.environ["PR_NUMBER"]
title = os.environ["PR_TITLE"].strip()
merged = datetime.fromisoformat(os.environ["PR_MERGED_AT"].replace("Z", "+00:00"))
day = merged.astimezone(timezone(timedelta(hours=9))).strftime("%Y-%m-%d")

text = path.read_text(encoding="utf-8") if path.exists() else "# 개발 기록\n"
if f"**PR {num}**" in text:
    print(f"PR {num}은 이미 적혀 있어요")
    raise SystemExit(0)

m = re.match(r'^Revert "(.*)"$', title)
line = f"- **PR {num}** · ↩ 되돌림: {m.group(1)}" if m else f"- **PR {num}** · {title}"

text = text.rstrip("\n") + "\n"
if f"## {day}" not in text:
    text += f"\n## {day}\n\n"
text += line + "\n"
path.write_text(text, encoding="utf-8")
print("추가:", line)
