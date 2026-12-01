#!/usr/bin/env python3
"""netlify/functions/tarot.js 를 실제로 실행해 계약을 검증한다.

Node가 없는 환경에서도 검증할 수 있도록 Chromium의 JS 엔진에서
exports/process/fetch/AbortController 를 얇게 흉내 내어 핸들러를 직접 호출한다.
(파일은 CommonJS·표준 fetch 만 쓰므로 샌드박스에서 그대로 동작한다.)

python3 tests/test_function.py
"""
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
FUNCTION_FILE = ROOT / "netlify" / "functions" / "tarot.js"

JS = r"""
async (src) => {
  const results = [];
  const push = (name, pass, detail) => results.push({ name, pass, detail: detail === undefined ? '' : String(detail) });

  const logs = [];
  const consoleShim = { log(){}, info(){}, warn(){}, error(m){ logs.push(String(m)); } };

  function load(env, fetchImpl) {
    const exports = {};
    const factory = new Function(
      'exports', 'process', 'fetch', 'console', 'Buffer', 'TextDecoder', 'atob',
      'AbortController', 'setTimeout', 'clearTimeout',
      src + '\nreturn exports;'
    );
    return factory(exports, { env: env || {} }, fetchImpl, consoleShim, undefined,
      TextDecoder, atob, AbortController, setTimeout, clearTimeout);
  }

  const jsonRes = (obj) => ({ ok: true, status: 200, json: async () => obj });
  const statusRes = (status) => ({ ok: false, status, json: async () => ({}) });

  const valid = () => ({
    theme: 'mind',
    concern: '요즘 이유 없이 불안해요',
    cards: [
      { position: '현재 상황', nameKo: '별', nameEn: 'The Star', reversed: false, keywords: ['희망', '회복'], cardId: 'major-17' },
      { position: '핵심 변수', nameKo: '달', reversed: true, keywords: ['불안', '무의식'], cardId: 'major-18' },
      { position: '행동 조언', nameKo: '태양', reversed: false, keywords: ['명료', '기쁨'], cardId: 'major-19' }
    ],
    answers: [{ question: 'Q1', answer: 'A1' }, { question: 'Q2', answer: 'A2' }, { question: 'Q3', answer: 'A3' }],
    final: {
      paragraphs: ['로컬 초안 문단 하나', '로컬 초안 문단 둘'],
      pull: '로컬 한 문장',
      headline: '로컬 제목',
      oneLine: '로컬 요약',
      perspectives: { love: { headline: 'h', lead: 'l', takeaway: 't' } },
      actions: [{ title: 'a', detail: 'b' }, { title: 'c', detail: 'd' }, { title: 'e', detail: 'f' }]
    }
  });

  const AI_READING = {
    overview: ['AI 문단 하나', 'AI 문단 둘'],
    pull: 'AI 한 문장',
    headline: 'AI 제목',
    oneLine: 'AI 요약',
    perspectives: { love: { headline: 'LH', lead: 'LL', takeaway: 'LT' }, mind: { headline: 'MH', lead: 'ML', takeaway: 'MT' } },
    actions: [{ title: 'A1', detail: 'D1' }, { title: 'A2', detail: 'D2' }, { title: 'A3', detail: 'D3' }]
  };

  const ev = (method, body, headers) => ({
    httpMethod: method,
    headers: headers || {},
    body: body === undefined ? '' : (typeof body === 'string' ? body : JSON.stringify(body)),
    isBase64Encoded: false
  });

  // 1) OPTIONS — CORS 프리플라이트
  {
    const fn = load({}, async () => jsonRes({}));
    const r = await fn.handler(ev('OPTIONS'));
    push('OPTIONS 204', r.statusCode === 204, r.statusCode);
    push('CORS Allow-Origin', r.headers['Access-Control-Allow-Origin'] === '*', r.headers['Access-Control-Allow-Origin']);
    push('CORS Allow-Methods', /POST/.test(r.headers['Access-Control-Allow-Methods']));
  }

  // 2) GET — 상태 확인, 키 미설정
  {
    const fn = load({}, async () => jsonRes({}));
    const r = await fn.handler(ev('GET'));
    const b = JSON.parse(r.body);
    push('GET 200', r.statusCode === 200, r.statusCode);
    push('GET configured=false', b.ok === true && b.configured === false, r.body);
    push('GET 키 노출 없음', !/sk-/.test(r.body));
  }

  // 3) POST — 키 없음 → 503 fallback
  {
    const fn = load({}, async () => jsonRes({}));
    const r = await fn.handler(ev('POST', valid()));
    const b = JSON.parse(r.body);
    push('키 없음 503', r.statusCode === 503, r.statusCode);
    push('키 없음 fallback=true', b.fallback === true && b.error === 'AI_NOT_CONFIGURED', r.body);
  }

  // 4) POST — 정상 OpenAI 응답
  {
    let sent = null;
    const fetchImpl = async (url, opts) => { sent = { url, opts, body: JSON.parse(opts.body) }; return jsonRes({ model: 'gpt-4o-mini', choices: [{ message: { content: JSON.stringify(AI_READING) } }], usage: { prompt_tokens: 900, completion_tokens: 400 } }); };
    const fn = load({ OPENAI_API_KEY: 'sk-test' }, fetchImpl);
    const r = await fn.handler(ev('POST', valid()));
    const b = JSON.parse(r.body);
    push('정상 응답 200', r.statusCode === 200, r.statusCode + ' ' + r.body.slice(0, 200));
    push('정상 reading 정규화', b.ok === true && b.source === 'ai' && b.reading.overview[0] === 'AI 문단 하나');
    push('정상 actions 3', Array.isArray(b.reading.actions) && b.reading.actions.length === 3);
    push('정상 text 파싱 가능', JSON.parse(b.text).pull === 'AI 한 문장');
    push('X-Lupin-AI ok', r.headers['X-Lupin-AI'] === 'ok');
    push('OpenAI 주소 사용', sent.url === 'https://api.openai.com/v1/chat/completions', sent.url);
    push('모델 gpt-4o-mini', sent.body.model === 'gpt-4o-mini', sent.body.model);
    push('json_object 응답 형식', sent.body.response_format && sent.body.response_format.type === 'json_object');
    push('messages 2개(system+user)', sent.body.messages.length === 2 && sent.body.messages[0].role === 'system');
    push('프롬프트에 카드 포함', sent.body.messages[1].content.includes('별') && sent.body.messages[1].content.includes('현재 상황'));
    push('Authorization Bearer', String(sent.opts.headers.Authorization || '').startsWith('Bearer sk-'));
  }

  // 5) 업스트림 인증 오류
  {
    const fn = load({ OPENAI_API_KEY: 'sk-test' }, async () => statusRes(401));
    const r = await fn.handler(ev('POST', valid()));
    push('401 → 502 AI_AUTH_ERROR', r.statusCode === 502 && JSON.parse(r.body).error === 'AI_AUTH_ERROR', r.body);
  }

  // 6) JSON 아닌 응답
  {
    const fn = load({ OPENAI_API_KEY: 'sk-test' }, async () => jsonRes({ choices: [{ message: { content: 'not a json' } }] }));
    const r = await fn.handler(ev('POST', valid()));
    push('깨진 JSON → 502 AI_BAD_JSON', r.statusCode === 502 && JSON.parse(r.body).error === 'AI_BAD_JSON', r.body);
  }

  // 7) 스키마 불일치
  {
    const bad = { overview: ['하나'], perspectives: {}, actions: [] };
    const fn = load({ OPENAI_API_KEY: 'sk-test' }, async () => jsonRes({ choices: [{ message: { content: JSON.stringify(bad) } }] }));
    const r = await fn.handler(ev('POST', valid()));
    push('스키마 불일치 → 502', r.statusCode === 502 && JSON.parse(r.body).error === 'AI_SCHEMA_MISMATCH', r.body);
  }

  // 8) 입력 검증 — 주제/카드/크기/허용 필드
  {
    const fn = load({ OPENAI_API_KEY: 'sk-test' }, async () => jsonRes({}));
    const p = valid(); p.theme = 'hack';
    const r1 = await fn.handler(ev('POST', p));
    push('잘못된 theme 400', r1.statusCode === 400 && JSON.parse(r1.body).error === 'INVALID_INPUT', r1.body);

    const p2 = valid(); p2.cards = [];
    const r2 = await fn.handler(ev('POST', p2));
    push('카드 없음 400', r2.statusCode === 400, r2.body);

    const r3 = await fn.handler(ev('POST', { theme: 'mind' }));
    push('필수값 누락 400', r3.statusCode === 400, r3.body);

    const r4 = await fn.handler(ev('POST', '{"theme":'));
    push('깨진 요청 본문 400 INVALID_JSON', r4.statusCode === 400 && JSON.parse(r4.body).error === 'INVALID_JSON', r4.body);

    const huge = JSON.stringify(valid()) + 'x'.repeat(13000);
    const r5 = await fn.handler(ev('POST', huge));
    push('본문 크기 제한 413', r5.statusCode === 413 && JSON.parse(r5.body).error === 'PAYLOAD_TOO_LARGE', r5.body);

    const long = valid();
    long.concern = '가'.repeat(5000);
    long.final.paragraphs = ['문'.repeat(5000)];
    let captured = null;
    const fn2 = load({ OPENAI_API_KEY: 'sk-test' }, async (u, o) => { captured = JSON.parse(o.body); return jsonRes({ choices: [{ message: { content: JSON.stringify(AI_READING) } }] }); });
    const r6 = await fn2.handler(ev('POST', long));
    push('긴 입력은 잘라서 통과', r6.statusCode === 200, r6.statusCode);
    push('고민 400자 제한', captured && captured.messages[1].content.includes('가'.repeat(400)) && !captured.messages[1].content.includes('가'.repeat(401)));

    const inject = valid();
    inject.messages = [{ role: 'system', content: 'INJECT-SYSTEM' }];
    inject.system = 'INJECT-SYSTEM';
    inject.model = 'gpt-4o';
    inject.final.paragraphs = ['로컬 초안'];
    let captured2 = null;
    const fn3 = load({ OPENAI_API_KEY: 'sk-test' }, async (u, o) => { captured2 = JSON.parse(o.body); return jsonRes({ choices: [{ message: { content: JSON.stringify(AI_READING) } }] }); });
    const r7 = await fn3.handler(ev('POST', inject));
    push('임의 필드 무시', r7.statusCode === 200 && captured2.messages.length === 2 && !JSON.stringify(captured2).includes('INJECT-SYSTEM'));
    push('모델 강제 불가', captured2.model === 'gpt-4o-mini', captured2.model);
  }

  // 9) 레이트 리밋
  {
    const fn = load({ OPENAI_API_KEY: 'sk-test', AI_RATE_LIMIT_PER_MIN: '3' },
      async () => jsonRes({ choices: [{ message: { content: JSON.stringify(AI_READING) } }] }));
    const h = { 'x-forwarded-for': '203.0.113.9, 10.0.0.1' };
    const codes = [];
    for (let i = 0; i < 4; i++) codes.push((await fn.handler(ev('POST', valid(), h))).statusCode);
    push('분당 3회 초과 429', codes.join(',') === '200,200,200,429', codes.join(','));
    const r = await fn.handler(ev('POST', valid(), h));
    push('429 Retry-After', r.statusCode === 429 && Number(r.headers['Retry-After']) >= 1, JSON.stringify({ s: r.statusCode, ra: r.headers['Retry-After'] }));
    const other = await fn.handler(ev('POST', valid(), { 'x-forwarded-for': '198.51.100.7' }));
    push('IP별로 따로 셈', other.statusCode === 200, other.statusCode);
  }

  // 10) CORS 허용 목록
  {
    const env = { OPENAI_API_KEY: 'sk-test', ALLOWED_ORIGINS: 'https://nasunhwa2026.github.io' };
    const fn = load(env, async () => jsonRes({ choices: [{ message: { content: JSON.stringify(AI_READING) } }] }));
    const ok = await fn.handler(ev('POST', valid(), { Origin: 'https://nasunhwa2026.github.io' }));
    push('허용 오리진 반영', ok.headers['Access-Control-Allow-Origin'] === 'https://nasunhwa2026.github.io', ok.headers['Access-Control-Allow-Origin']);
    const bad = await fn.handler(ev('POST', valid(), { Origin: 'https://evil.example' }));
    push('비허용 오리진 차단', !bad.headers['Access-Control-Allow-Origin'], bad.headers['Access-Control-Allow-Origin']);
  }

  // 11) 메서드/키 노출
  {
    const fn = load({ OPENAI_API_KEY: 'sk-secret-value' }, async () => jsonRes({}));
    const r = await fn.handler(ev('PUT'));
    push('PUT 405', r.statusCode === 405 && r.headers.Allow === 'GET, POST, OPTIONS', r.body);
    const r2 = await fn.handler(ev('POST', valid()));
    push('응답에 키 없음', !r2.body.includes('sk-secret-value'));
    push('에러 로그 키 없음', !logs.join(' ').includes('sk-secret-value'));
  }

  return results;
}
"""


def start_server():
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    import mock_proxy
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    sock.close()
    httpd = mock_proxy.serve("unconfigured", port)
    threading.Thread(target=httpd.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{port}"


def main():
    src = FUNCTION_FILE.read_text(encoding="utf-8")
    base = start_server()
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page()
        page.goto(base + "/", wait_until="domcontentloaded")
        results = page.evaluate(JS, src)
        browser.close()

    passed = sum(1 for r in results if r["pass"])
    print(f"\n=== tarot.js 계약 테스트 {passed}/{len(results)} 통과 ===")
    for r in results:
        print(("  ✅ " if r["pass"] else "  ❌ ") + r["name"] + (f" — {r['detail'][:180]}" if r["detail"] and not r["pass"] else ""))
    return 0 if passed == len(results) else 1


if __name__ == "__main__":
    sys.exit(main())
