#!/usr/bin/env python3
"""LUPIN TAROT UI 검증 — 4단계 흐름 · AI 배지/폴백 · 레인보우북스 배너 · 스크린샷.

python3 tests/test_ui.py
"""
import json
import socket
import sys
import threading
from pathlib import Path

import os

# 이 환경의 Chromium은 별도 sysroot 라이브러리가 필요하다 (없으면 무시).
_SYSROOT = Path("/workspace/tmp/sysroot/usr/lib/x86_64-linux-gnu")
if _SYSROOT.is_dir():
    os.environ["LD_LIBRARY_PATH"] = f"{_SYSROOT}:{os.environ.get('LD_LIBRARY_PATH', '')}"

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import mock_proxy  # noqa: E402

MOCK_MARKERS = ("MOCK-AI",)

results = []


def check(name, cond, detail=""):
    results.append((bool(cond), name, detail))
    print(("  ✅ " if cond else "  ❌ ") + name + (f" — {detail}" if detail and not cond else ""))


def start_server(mode):
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()
    httpd = mock_proxy.serve(mode, port)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return httpd, f"http://127.0.0.1:{port}"


def collect_errors(page):
    errors = []
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
    page.on("console", lambda m: errors.append(f"console: {m.text}") if m.type == "error" else None)
    return errors


def run_consult(page, base, theme="mind"):
    page.goto(base + "/", wait_until="domcontentloaded")
    page.wait_for_selector("#start-btn")
    page.click("#start-btn")
    page.click(f'.theme-card[data-theme="{theme}"]')
    page.click("#to-step-2")
    page.wait_for_selector("#shuffle-btn")
    page.click("#shuffle-btn")
    page.wait_for_selector("#deck-fan:not([hidden])", timeout=8000)
    for _ in range(3):
        page.locator("#deck-fan .fan-card").first.click()
        page.wait_for_timeout(320)
    page.click("#reveal-btn")
    page.wait_for_selector("#step-3:not([hidden])")
    for _ in range(3):
        page.wait_for_selector("#answer-chips .chip")
        page.locator("#answer-chips .chip").first.click()
        page.wait_for_timeout(700)
    page.wait_for_selector("#to-step-4:not([hidden])")
    page.click("#to-step-4")
    page.wait_for_selector("#step-4:not([hidden])", timeout=15000)
    page.wait_for_selector("#overview p")


def check_banner(page):
    after = page.locator("section.aftercare")
    check("4단계 하단 레인보우북스 배너 표시", after.count() == 1 and after.is_visible())
    book = page.locator("section.aftercare a.aftercare-book")
    store = page.locator("section.aftercare a.aftercare-store")
    check("추천 도서 링크 href", book.get_attribute("href") == "https://ctee.kr/item/store/118666", book.get_attribute("href"))
    check("스토어 링크 href", store.get_attribute("href") == "https://ctee.kr/place/rainbowbooks", store.get_attribute("href"))
    check("도서 제목 표기", "인간 심리와 행동의 비밀" in book.inner_text())
    check("배너 문구 톤", "상담이 끝난 밤" in after.inner_text())
    rels = [book.get_attribute("rel"), store.get_attribute("rel")]
    check("외부 링크 noopener", all(r and "noopener" in r for r in rels), str(rels))


def check_footer(page, base):
    links = page.locator(".site-footer .footer-books a")
    hrefs = [links.nth(i).get_attribute("href") for i in range(links.count())]
    check("푸터 레인보우북스 링크 2개", hrefs == ["https://ctee.kr/place/rainbowbooks", "https://ctee.kr/item/store/118666"], str(hrefs))


def record_of(page):
    return page.evaluate("() => { const raw = localStorage.getItem('lupin-tarot:history:v1'); return raw ? JSON.parse(raw)[0] : null; }")


def main():
    servers = {}
    for mode in ("unconfigured", "ai", "error"):
        servers[mode] = start_server(mode)

    with sync_playwright() as p:
        browser = p.chromium.launch()

        # ---------- 1) 프록시 미설정 → 로컬 폴백 (PC) ----------
        print("\n[1] 프록시 미설정 · 폴백 + 배너/푸터")
        ctx = browser.new_context(viewport={"width": 1440, "height": 1200})
        page = ctx.new_page()
        errors = collect_errors(page)
        base = servers["unconfigured"][1]
        run_consult(page, base, "love")
        badge = page.locator("#ai-badge")
        check("배지 표시", badge.is_visible())
        check("배지 = 78장 카드 엔진 리딩", badge.inner_text().strip() == "78장 카드 엔진 리딩", badge.inner_text())
        check("배지 로컬 클래스", "is-local" in (badge.get_attribute("class") or ""))
        overview = page.locator("#overview").inner_text()
        check("모킹 문구가 섞이지 않음", not any(m in overview for m in MOCK_MARKERS))
        rec = record_of(page)
        check("기록 저장", rec is not None)
        check("기록 aiSource=local", rec and rec["final"].get("aiSource") == "local", str(rec and rec["final"].get("aiSource")))
        check_banner(page)
        check_footer(page, base)
        check("콘솔/페이지 에러 없음", not errors, "; ".join(errors[:3]))
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(600)
        page.screenshot(path=str(ROOT / "preview_reading.png"), full_page=True)
        ctx.close()

        # ---------- 2) AI 응답 성공 → 금빛 배지 & 렌더링 ----------
        print("\n[2] AI 프록시 정상 응답 · 배지/스키마 렌더링")
        ctx = browser.new_context(viewport={"width": 1440, "height": 1200})
        page = ctx.new_page()
        errors = collect_errors(page)
        base = servers["ai"][1]
        run_consult(page, base, "mind")
        badge = page.locator("#ai-badge")
        check("AI 배지 표시", badge.is_visible())
        check("AI 배지 문구", "✨ AI 상담사 실시간 리딩" == badge.inner_text().strip(), badge.inner_text())
        check("AI 배지 금빛 클래스", "is-ai" in (badge.get_attribute("class") or ""))
        overview = page.locator("#overview").inner_text()
        check("AI overview 반영", "MOCK-AI 문단 하나" in overview)
        check("AI pull 반영", "MOCK-AI 한 문장" in page.locator("#overview .pull").inner_text())
        check("AI headline 반영", "MOCK-AI 제목" in page.locator("#s4-title").inner_text(), page.locator("#s4-title").inner_text())
        titles = page.locator("#action-list li strong").all_inner_texts()
        check("AI 행동 3가지", titles == ["MOCK-AI 행동 하나", "MOCK-AI 행동 둘", "MOCK-AI 행동 셋"], str(titles))
        lens = page.locator("#lens-panel").inner_text()
        check("AI 심리 관점 반영", "MOCK-AI 심리 머리말" in lens and "MOCK-AI 심리 테이크어웨이" in lens)
        page.click('.lens-tabs button[data-lens="work"]')
        check("AI 직장 관점 반영", "MOCK-AI 직장 머리말" in page.locator("#lens-panel").inner_text())
        check("요약 카드 oneLine 반영", "MOCK-AI 요약" in page.locator("#summary-card").inner_text())
        cards = page.locator("#final-cards .final-card-item").count()
        check("카드 3장 유지", cards == 3, str(cards))
        rec = record_of(page)
        check("기록 aiSource=ai", rec and rec["final"].get("aiSource") == "ai", str(rec and rec["final"].get("aiSource")))
        check("기록 aiModel", rec and rec["final"].get("aiModel") == "gpt-4o-mini", str(rec and rec["final"].get("aiModel")))
        check("AI 응답 프록시로 전송됨", len(mock_proxy.REQUESTS) >= 1 and mock_proxy.REQUESTS[-1]["mode"] == "ai")
        sent = mock_proxy.REQUESTS[-1]["payload"] if mock_proxy.REQUESTS else {}
        check("요청에 messages 미포함", "messages" not in sent)
        check("요청 필드 화이트리스트", set(sent.keys()) == {"theme", "concern", "cards", "answers", "final"}, str(sorted(sent.keys())))
        check_banner(page)
        check("콘솔/페이지 에러 없음", not errors, "; ".join(errors[:3]))
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(2800)  # 토스트가 사라진 뒤 캡처
        page.screenshot(path=str(ROOT / "preview_reading.png"), full_page=True)
        page.screenshot(path=str(ROOT / "preview_ai_reading.png"), full_page=True)
        ctx.close()

        # ---------- 3) 업스트림 오류 → 조용한 폴백 ----------
        print("\n[3] 업스트림 오류 · 조용한 폴백")
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        errors = collect_errors(page)
        run_consult(page, servers["error"][1], "work")
        badge = page.locator("#ai-badge")
        check("오류 시 로컬 엔진 배지", badge.is_visible() and "78장" in badge.inner_text(), badge.inner_text())
        check("오류 시 리딩 계속 표시", page.locator("#overview p").count() >= 3)
        check("오류 시 저장", record_of(page) is not None)
        # 이 시나리오는 프록시가 일부러 500을 내므로 '리소스 로드 실패' 콘솔 로그는 정상이다.
        app_errors = [e for e in errors if "Failed to load resource" not in e]
        check("앱 에러 없음(프록시 500 제외)", not app_errors, "; ".join(app_errors[:3]))
        ctx.close()

        # ---------- 4) PC/모바일 스크린샷 & 레이아웃 ----------
        print("\n[4] PC · 모바일 레이아웃/스크린샷")
        base = servers["unconfigured"][1]

        ctx = browser.new_context(viewport={"width": 1440, "height": 1200})
        page = ctx.new_page()
        page.goto(base + "/", wait_until="domcontentloaded")
        page.wait_for_selector("#start-btn")
        check("PC 가로 스크롤 없음", page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"))
        page.click("#start-btn")
        page.click('.theme-card[data-theme="love"]')
        page.click("#to-step-2")
        page.click("#shuffle-btn")
        page.wait_for_selector("#deck-fan:not([hidden])", timeout=8000)
        page.locator("#deck-fan .fan-card").first.click()
        page.wait_for_timeout(400)
        page.screenshot(path=str(ROOT / "preview_pc.png"))
        ctx.close()

        ctx = browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2)
        page = ctx.new_page()
        errors = collect_errors(page)
        run_consult(page, base, "mind")
        check("모바일 가로 스크롤 없음", page.evaluate("document.documentElement.scrollWidth <= window.innerWidth + 1"),
              page.evaluate("`${document.documentElement.scrollWidth} > ${window.innerWidth}`"))
        check("모바일 AI 배지 표시", page.locator("#ai-badge").is_visible())
        check("모바일 배너 표시", page.locator("section.aftercare").is_visible())
        check("모바일 콘솔 에러 없음", not errors, "; ".join(errors[:3]))
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(600)
        page.screenshot(path=str(ROOT / "preview_mobile_reading.png"), full_page=True)
        page.click("#nav-new")
        page.wait_for_selector("#step-1:not([hidden])")
        check("모바일 새 상담 배지 숨김", not page.locator("#ai-badge").is_visible())
        page.click('.theme-card[data-theme="mind"]')
        page.click("#to-step-2")
        page.click("#shuffle-btn")
        page.wait_for_selector("#deck-fan:not([hidden])", timeout=8000)
        page.locator("#deck-fan .fan-card").first.click()
        page.wait_for_timeout(400)
        page.screenshot(path=str(ROOT / "preview_mobile.png"))
        ctx.close()

        browser.close()

        # ---------- 5) GitHub Pages와 같은 정적 호스트 — 함수 요청 자체를 안 한다 ----------
        print("\n[5] github.io 호스트 시뮬레이션 · 프로브 미호출")
        base = servers["ai"][1]  # 프록시가 '설정됨'인 서버를 붙여도 정적 호스트면 시도하지 않아야 한다
        port = base.rsplit(":", 1)[1]
        browser = p.chromium.launch(args=["--host-resolver-rules=MAP lupin-pages.github.io 127.0.0.1"])
        ctx = browser.new_context(viewport={"width": 1280, "height": 900})
        page = ctx.new_page()
        errors = collect_errors(page)
        hits = []
        page.on("request", lambda r: hits.append(r.url) if "netlify/functions" in r.url or "/api/tarot" in r.url else None)
        run_consult(page, f"http://lupin-pages.github.io:{port}", "love")
        check("정적 호스트에서 함수 요청 없음", not hits, str(hits))
        check("정적 호스트 로컬 배지", "78장 카드 엔진 리딩" == page.locator("#ai-badge").inner_text().strip())
        check("정적 호스트 콘솔 에러 없음", not errors, "; ".join(errors[:3]))
        check("정적 호스트 배너", page.locator("section.aftercare").is_visible())
        ctx.close()
        browser.close()

    ok = sum(1 for r in results if r[0])
    print(f"\n=== {ok}/{len(results)} 통과 ===")
    for passed, name, detail in results:
        if not passed:
            print(f"  FAIL: {name} {detail}")
    return 0 if ok == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
