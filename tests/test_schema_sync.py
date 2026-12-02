#!/usr/bin/env python3
"""프론트 어댑터 ↔ 프록시 함수 ↔ HTML/CSS/설정의 계약이 어긋나지 않는지 정적 검사.

python3 tests/test_schema_sync.py
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ADAPTER = (ROOT / "assets" / "js" / "openai-adapter.js").read_text(encoding="utf-8")
FUNCTION = (ROOT / "netlify" / "functions" / "tarot.js").read_text(encoding="utf-8")
TOML = (ROOT / "netlify.toml").read_text(encoding="utf-8")
HTML = (ROOT / "index.html").read_text(encoding="utf-8")
CSS = (ROOT / "assets" / "css" / "styles.css").read_text(encoding="utf-8")
APP = (ROOT / "assets" / "js" / "app.js").read_text(encoding="utf-8")

results = []


def check(name, cond, detail=""):
    results.append((bool(cond), name, detail))
    print(("  ✅ " if cond else "  ❌ ") + name + (f" — {detail}" if detail and not cond else ""))


SCHEMA_KEYS = ["overview", "pull", "headline", "oneLine", "perspectives", "actions"]
LENSES = ["love", "work", "mind"]


def schema_block(text):
    matches = re.findall(r'\{\s*\n?\s*"overview"[\s\S]{0,1400}?\n\}', text)
    return matches[0] if matches else ""


block_adapter = schema_block(ADAPTER)
block_proxy = schema_block(FUNCTION)

check("어댑터 프롬프트 스키마 존재", bool(block_adapter))
check("프록시 프롬프트 스키마 존재", bool(block_proxy))
for key in SCHEMA_KEYS:
    check(f"스키마 키 공통: {key}", f'"{key}"' in block_adapter and f'"{key}"' in block_proxy)
for lens in LENSES:
    check(f"관점 키 공통: {lens}", f'"{lens}"' in block_adapter and f'"{lens}"' in block_proxy)


def system_prompt(text):
    m = re.search(r"SYSTEM_PROMPT\s*=\s*`([\s\S]*?)`;", text)
    return re.sub(r"\s+", " ", m.group(1)).strip() if m else ""


sp_adapter, sp_proxy = system_prompt(ADAPTER), system_prompt(FUNCTION)
check("시스템 프롬프트 동일", bool(sp_adapter) and sp_adapter == sp_proxy, sp_adapter[:60])

check("AI_CONFIG.endpoint 가 Netlify 함수", "endpoint: '/.netlify/functions/tarot'" in ADAPTER)
check("AI 기본 활성(자동 폴백)", re.search(r"enabled:\s*true", ADAPTER) is not None)
check("어댑터에 apiKey 하드코딩 없음", not re.search(r"apiKey:\s*'[^']+'", ADAPTER))
check("실패 시 null 폴백", "return null" in ADAPTER and "normalizeReading" in ADAPTER)
check("정적 호스트 가드(github.io)", "github\\.io" in ADAPTER and "onStaticHost" in ADAPTER)

check("netlify 함수 디렉터리", "directory = \"netlify/functions\"" in TOML)
check("/api/tarot 리다이렉트", 'from = "/api/tarot"' in TOML and "status = 200" in TOML)
check("Node 20 지정", 'NODE_VERSION = "20"' in TOML)
check("함수 외부 npm require 없음", "require(" not in FUNCTION)
check("OPENAI_API_KEY 사용", "OPENAI_API_KEY" in FUNCTION)
check("503 fallback 응답", "AI_NOT_CONFIGURED" in FUNCTION and "fallback: true" in FUNCTION)
check("IP 레이트 리밋", "x-forwarded-for" in FUNCTION and "RATE_LIMITED" in FUNCTION)
check("CORS 허용 목록", "ALLOWED_ORIGINS" in FUNCTION)
check("응답 키 노출 없음(고정 문자열)", "sk-" not in FUNCTION.replace("sk-test", ""))

check("AI 배지 요소", 'id="ai-badge"' in HTML)
check("AI 배지 문구", "AI 상담사 실시간 리딩" in APP)
check("배지 스타일", ".ai-badge.is-ai" in CSS and ".ai-badge.is-local" in CSS)
check("4단계 배너 섹션", 'class="aftercare"' in HTML)
check("배너 도서 링크", "https://ctee.kr/item/store/118666" in HTML)
check("배너 스토어 링크", "https://ctee.kr/place/rainbowbooks" in HTML)
check("푸터 링크", "footer-books" in HTML and "ctee.kr/place/rainbowbooks" in HTML)
check("배너 스타일", ".aftercare-book" in CSS and ".footer-books" in CSS)
check("앱이 프록시 프로브 사용", "probeAI" in APP and "generateWithAI" in APP)
check("기록에 aiSource 저장", "final.aiSource" in APP)

passed = sum(1 for r in results if r[0])
print(f"\n=== 정적 계약 검사 {passed}/{len(results)} 통과 ===")
for ok, name, detail in results:
    if not ok:
        print(f"  FAIL: {name} {detail[:120]}")
sys.exit(0 if passed == len(results) else 1)
