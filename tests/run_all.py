#!/usr/bin/env python3
"""LUPIN TAROT 전체 검증 러너 — 정적 계약 → 프록시 함수 → UI/스크린샷."""
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SCRIPTS = ["test_schema_sync.py", "test_function.py", "test_ui.py"]

failed = []
for name in SCRIPTS:
    print(f"\n$ python3 tests/{name}")
    code = subprocess.call([sys.executable, str(ROOT / "tests" / name)], cwd=str(ROOT))
    if code != 0:
        failed.append(name)

print("\n" + "=" * 56)
if failed:
    print("실패:", ", ".join(failed))
    sys.exit(1)
print("모든 검증 통과 ✔")
