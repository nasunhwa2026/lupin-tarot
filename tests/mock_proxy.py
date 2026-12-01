#!/usr/bin/env python3
"""LUPIN TAROT 로컬 테스트 서버.

정적 파일은 work/lupin-tarot 를 그대로 서빙하고,
/.netlify/functions/tarot (및 /api/tarot) 만 모드에 따라 흉내 낸다.
실제 Netlify Functions 코드는 tests/test_function.py 에서 브라우저 샌드박스로 직접 실행한다.

사용법: python3 tests/mock_proxy.py --mode ai --port 8781
"""
import argparse
import json
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FUNCTION_PATH = "/.netlify/functions/tarot"
REDIRECT_PATH = "/api/tarot"

MOCK_READING = {
    "overview": [
        "MOCK-AI 문단 하나: 세 장의 카드는 지금 마음이 결론을 서두르고 있다고 말합니다.",
        "MOCK-AI 문단 둘: 핵심 변수는 관계의 온도가 아니라 스스로에게 허락한 휴식의 크기입니다.",
        "MOCK-AI 문단 셋: 이번 주는 답을 정하기보다 질문을 오래 들고 있는 편이 낫습니다.",
    ],
    "pull": "MOCK-AI 한 문장 — 서두르지 않는 것이 이번 주의 용기입니다.",
    "headline": "MOCK-AI 제목: 멈춤에서 다시 읽는 마음",
    "oneLine": "MOCK-AI 요약 — 지금은 답보다 숨 고르기가 먼저입니다.",
    "perspectives": {
        "love": {"headline": "MOCK-AI 연애 머리말", "lead": "MOCK-AI 연애 리드", "takeaway": "MOCK-AI 연애 테이크어웨이"},
        "work": {"headline": "MOCK-AI 직장 머리말", "lead": "MOCK-AI 직장 리드", "takeaway": "MOCK-AI 직장 테이크어웨이"},
        "mind": {"headline": "MOCK-AI 심리 머리말", "lead": "MOCK-AI 심리 리드", "takeaway": "MOCK-AI 심리 테이크어웨이"},
    },
    "actions": [
        {"title": "MOCK-AI 행동 하나", "detail": "MOCK-AI 행동 설명 하나"},
        {"title": "MOCK-AI 행동 둘", "detail": "MOCK-AI 행동 설명 둘"},
        {"title": "MOCK-AI 행동 셋", "detail": "MOCK-AI 행동 설명 셋"},
    ],
}

MODES = ("unconfigured", "ai", "error", "ratelimit")
REQUESTS = []  # 테스트에서 요청 내용을 확인하기 위한 기록


class Handler(SimpleHTTPRequestHandler):
    mode = "unconfigured"

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def log_message(self, fmt, *args):  # 조용히
        if os.environ.get("LUPIN_TEST_VERBOSE"):
            super().log_message(fmt, *args)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def _json(self, status, payload, extra=None):
        body = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Length", str(len(body)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        if self.path.split("?")[0] in (FUNCTION_PATH, REDIRECT_PATH):
            self.send_response(204)
            self.send_header("Access-Control-Allow-Origin", "*")
            self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
            self.send_header("Access-Control-Allow-Headers", "Content-Type")
            self.end_headers()
            return
        self.send_error(404)

    def do_GET(self):
        path = self.path.split("?")[0]
        if path in (FUNCTION_PATH, REDIRECT_PATH):
            configured = self.mode in ("ai", "error", "ratelimit")
            self._json(200, {"ok": True, "service": "lupin-tarot", "configured": configured, "model": "gpt-4o-mini"})
            return
        super().do_GET()

    def do_POST(self):
        path = self.path.split("?")[0]
        if path not in (FUNCTION_PATH, REDIRECT_PATH):
            self.send_error(404)
            return
        length = int(self.headers.get("Content-Length") or 0)
        raw = self.rfile.read(length) if length else b""
        try:
            payload = json.loads(raw.decode("utf-8") or "{}")
        except Exception:
            self._json(400, {"ok": False, "fallback": True, "error": "INVALID_JSON"})
            return

        REQUESTS.append({"mode": self.mode, "path": path, "payload": payload})

        if self.mode == "unconfigured":
            self._json(503, {"ok": False, "fallback": True, "error": "AI_NOT_CONFIGURED"})
            return
        if self.mode == "error":
            self._json(500, {"ok": False, "fallback": True, "error": "AI_UPSTREAM_ERROR"})
            return
        if self.mode == "ratelimit":
            self._json(429, {"ok": False, "fallback": True, "error": "RATE_LIMITED", "retryAfter": 30})
            return

        if not isinstance(payload.get("cards"), list) or not payload["cards"]:
            self._json(400, {"ok": False, "fallback": True, "error": "INVALID_INPUT"})
            return

        text = json.dumps(MOCK_READING, ensure_ascii=False)
        self._json(200, {
            "ok": True,
            "source": "ai",
            "model": "gpt-4o-mini",
            "fallback": False,
            "reading": MOCK_READING,
            "text": text,
            "usage": {"prompt": 900, "completion": 420},
        })


def serve(mode, port):
    # 서버마다 모드가 다른 서브클래스를 써야 여러 모드를 동시에 띄울 수 있다.
    bound = type(f"Handler_{mode}_{port}", (Handler,), {"mode": mode})
    httpd = ThreadingHTTPServer(("127.0.0.1", port), bound)
    return httpd


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--mode", default="unconfigured", choices=MODES)
    ap.add_argument("--port", type=int, default=8781)
    args = ap.parse_args()
    httpd = serve(args.mode, args.port)
    print(f"serving {ROOT} on http://127.0.0.1:{args.port} mode={args.mode}", flush=True)
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
