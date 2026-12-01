/* =========================================================
   netlify/functions/tarot.js — LUPIN TAROT OpenAI 프록시
   ---------------------------------------------------------
   · Netlify Functions (Node 18 이상) — CommonJS, 외부 npm 의존성 없음
   · POST /.netlify/functions/tarot  (netlify.toml 에서 /api/tarot 로도 연결)
   · OPENAI_API_KEY 가 없으면 503 + { fallback: true }
     → 프론트엔드는 기존 78장 로컬 엔진으로 조용히 폴백한다.
   · 브라우저가 보낸 messages 를 그대로 중계하지 않는다.
     구조화된 필드만 검증해 받고, 시스템 프롬프트·프롬프트는 이 함수가 만든다.
     (그렇게 해야 이 엔드포인트가 임의 질문용 무료 LLM 릴레이로 쓰이지 않는다.)
   ========================================================= */

'use strict';

const OPENAI_URL = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_MODEL = 'gpt-4o-mini';
const THEMES = ['love', 'work', 'mind'];
const THEME_KO = { love: '연애', work: '직장', mind: '심리' };
const LENSES = ['love', 'work', 'mind'];
const MAX_BODY_BYTES = 12 * 1024;
const UPSTREAM_TIMEOUT_MS = 18000;
const RATE_WINDOW_MS = 60 * 1000;
const DEFAULT_RATE_LIMIT = 12;

/* 인스턴스 메모리 레이트 리밋 — 서버리스라 인스턴스마다 따로 센다.
   정확한 전역 제한은 아니지만, 한 사람이 키를 긁어 쓰는 폭주는 막는다. */
const buckets = new Map();

const SYSTEM_PROMPT = `당신은 30년 경력의 타로 상담사입니다. 상호는 LUPIN TAROT.
원칙:
- 막연한 위로("잘 될 거예요")와 단정적 예언("반드시 헤어집니다")을 하지 않는다.
- 카드가 말하는 것과 상담사의 해석을 구분해서 서술한다.
- 사용자의 고민과 앞선 답변을 반드시 기억하고 구체적으로 언급한다.
- 조언은 이번 주에 실행 가능한 크기로, 세 가지 이내로 제시한다.
- 연애·직장·심리 세 관점을 각각 다른 언어로 쓴다.
- 한국어로, 차분하고 깊이 있는 문체(존댓말)로 쓴다.`;

/* ---------------- helpers ---------------- */
function readEnv(name) {
  return typeof process !== 'undefined' && process.env ? process.env[name] : undefined;
}

function corsHeaders(event) {
  const rawOrigin = (event && event.headers) ? (event.headers.origin || event.headers.Origin) : '';
  const origin = rawOrigin || '';
  const configured = String(readEnv('ALLOWED_ORIGINS') || '')
    .split(',').map(s => s.trim()).filter(Boolean);

  let allow = '*';
  if (configured.length && !configured.includes('*')) {
    allow = configured.includes(origin) ? origin : '';
  }

  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
  if (allow) headers['Access-Control-Allow-Origin'] = allow;
  return headers;
}

function json(statusCode, payload, headers) {
  return {
    statusCode,
    headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers || {}),
    body: JSON.stringify(payload)
  };
}

function decodeBody(event) {
  const body = event && event.body ? String(event.body) : '';
  if (!body) return '';
  if (!event.isBase64Encoded) return body;
  if (typeof Buffer !== 'undefined') return Buffer.from(body, 'base64').toString('utf8');
  try {
    const bin = atob(body);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function ipOf(event) {
  const h = (event && event.headers) || {};
  const direct = h['x-nf-client-connection-ip'] || h['X-Nf-Client-Connection-Ip'];
  if (direct) return String(direct).trim();
  const fwd = h['x-forwarded-for'] || h['X-Forwarded-For'];
  if (fwd) return String(fwd).split(',')[0].trim();
  return 'unknown';
}

function takeRateSlot(ip) {
  const max = Math.max(1, Number(readEnv('AI_RATE_LIMIT_PER_MIN') || DEFAULT_RATE_LIMIT));
  const now = Date.now();
  const bucket = buckets.get(ip);

  if (!bucket || now - bucket.start >= RATE_WINDOW_MS) {
    buckets.set(ip, { start: now, count: 1 });
    if (buckets.size > 5000) {
      for (const [k, v] of buckets) if (now - v.start >= RATE_WINDOW_MS) buckets.delete(k);
    }
    return { ok: true, remaining: max - 1 };
  }

  if (bucket.count >= max) {
    const retryAfter = Math.max(1, Math.ceil((bucket.start + RATE_WINDOW_MS - now) / 1000));
    return { ok: false, retryAfter, max };
  }

  bucket.count += 1;
  return { ok: true, remaining: max - bucket.count };
}

/* 문자열만, 길이 제한·제어문자 제거 후 통과 */
function clean(value, max) {
  if (typeof value !== 'string') return '';
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim()
    .slice(0, max);
}

function toStrList(value, maxItems, maxLen) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const item of value) {
    const s = clean(item, maxLen);
    if (s) out.push(s);
    if (out.length >= maxItems) break;
  }
  return out;
}

/* 허용 필드만 골라 새 객체로 만든다 — 나머지 필드는 버린다. */
function validatePayload(raw) {
  const errors = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, errors: ['body'] };
  }

  const theme = clean(raw.theme, 8);
  if (!THEMES.includes(theme)) errors.push('theme');

  const concern = clean(raw.concern, 400);

  const cardsIn = Array.isArray(raw.cards) ? raw.cards.slice(0, 3) : [];
  if (!cardsIn.length) errors.push('cards');
  const cards = cardsIn.map((c, i) => {
    if (!c || typeof c !== 'object') { errors.push(`cards[${i}]`); return null; }
    const position = clean(c.position, 20);
    const nameKo = clean(c.nameKo, 40);
    if (!position || !nameKo) { errors.push(`cards[${i}]`); return null; }
    return {
      position,
      nameKo,
      nameEn: clean(c.nameEn, 40),
      reversed: c.reversed === true,
      keywords: toStrList(c.keywords, 6, 30),
      cardId: clean(c.cardId, 24)
    };
  }).filter(Boolean);
  if (cards.length !== cardsIn.length) errors.push('cards');

  const answersIn = Array.isArray(raw.answers) ? raw.answers.slice(0, 3) : [];
  const answers = answersIn.map(a => {
    if (!a || typeof a !== 'object') return null;
    const question = clean(a.question, 300);
    const answer = clean(a.answer, 200);
    if (!question && !answer) return null;
    return { question, answer };
  }).filter(Boolean);

  const finalIn = raw.final && typeof raw.final === 'object' && !Array.isArray(raw.final) ? raw.final : {};
  const perspectivesIn = finalIn.perspectives && typeof finalIn.perspectives === 'object' ? finalIn.perspectives : {};
  const perspectives = {};
  for (const lens of LENSES) {
    const p = perspectivesIn[lens];
    if (!p || typeof p !== 'object') continue;
    perspectives[lens] = {
      headline: clean(p.headline, 120),
      lead: clean(p.lead, 600),
      takeaway: clean(p.takeaway, 400)
    };
  }
  const actionsIn = Array.isArray(finalIn.actions) ? finalIn.actions.slice(0, 3) : [];
  const actions = actionsIn.map(a => {
    if (!a || typeof a !== 'object') return null;
    const title = clean(a.title, 60);
    const detail = clean(a.detail, 400);
    if (!title && !detail) return null;
    return { title, detail };
  }).filter(Boolean);

  const draft = {
    paragraphs: toStrList(finalIn.paragraphs, 6, 1500),
    pull: clean(finalIn.pull, 500),
    headline: clean(finalIn.headline, 200),
    oneLine: clean(finalIn.oneLine, 300)
  };

  if (!draft.paragraphs.length) errors.push('final');

  if (errors.length) return { ok: false, errors };

  return {
    ok: true,
    payload: { theme, concern, cards, answers, final: { paragraphs: draft.paragraphs, pull: draft.pull, headline: draft.headline, oneLine: draft.oneLine, perspectives, actions } }
  };
}

function buildUserPrompt(payload) {
  const { theme, concern, cards, answers, final } = payload;
  const cardLines = cards.map((c, i) =>
    `${i + 1}. ${c.position}: ${c.nameKo} (${c.reversed ? '역방향' : '정방향'}) — 키워드: ${c.keywords.join(', ')}`
  ).join('\n');
  const qaLines = (answers || []).map((a, i) => `Q${i + 1}. ${a.question}\nA${i + 1}. ${a.answer}`).join('\n');

  return `[상담 주제] ${THEME_KO[theme] || theme}
[내담자 고민] ${concern || '(직접 적지 않음)'}

[뽑힌 카드]
${cardLines}

[후속 질문과 답변]
${qaLines || '(없음)'}

[로컬 엔진 초안 — 사실 관계와 카드 배열은 이대로 유지]
${JSON.stringify(final.paragraphs || [], null, 1)}

위 내용을 바탕으로 아래 JSON만 출력하세요. 다른 텍스트는 붙이지 마세요.
{
  "overview": ["문단1", "문단2", "문단3"],
  "pull": "가장 핵심이 되는 한 문장",
  "headline": "카드 흐름을 한 줄로 압축한 제목",
  "oneLine": "요약 카드에 들어갈 한 줄",
  "perspectives": {
    "love": {"headline": "", "lead": "", "takeaway": ""},
    "work": {"headline": "", "lead": "", "takeaway": ""},
    "mind": {"headline": "", "lead": "", "takeaway": ""}
  },
  "actions": [{"title": "", "detail": ""}, {"title": "", "detail": ""}, {"title": "", "detail": ""}]
}`;
}

/* OpenAI 응답 JSON을 화면이 쓰는 스키마로 정규화. 어긋나면 null → 로컬 폴백 */
function normalizeReading(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;

  const overview = toStrList(obj.overview, 6, 1500);
  if (!overview.length) return null;

  const perspectives = {};
  const pIn = obj.perspectives && typeof obj.perspectives === 'object' ? obj.perspectives : {};
  for (const lens of LENSES) {
    const p = pIn[lens];
    if (!p || typeof p !== 'object') continue;
    const item = {
      headline: clean(p.headline, 120),
      lead: clean(p.lead, 600),
      takeaway: clean(p.takeaway, 400)
    };
    if (item.headline || item.lead || item.takeaway) perspectives[lens] = item;
  }
  if (!Object.keys(perspectives).length) return null;

  const aIn = Array.isArray(obj.actions) ? obj.actions : [];
  const actions = aIn.map(a => {
    if (typeof a === 'string') return { title: '', detail: clean(a, 300) };
    if (!a || typeof a !== 'object') return null;
    return { title: clean(a.title, 60), detail: clean(a.detail, 300) };
  }).filter(a => a && (a.title || a.detail)).slice(0, 3);
  if (actions.length < 3) return null;

  const reading = { overview, perspectives, actions };
  const pull = clean(obj.pull, 300);
  const headline = clean(obj.headline, 120);
  const oneLine = clean(obj.oneLine, 300);
  if (pull) reading.pull = pull;
  if (headline) reading.headline = headline;
  if (oneLine) reading.oneLine = oneLine;
  return reading;
}

/* ---------------- handler ---------------- */
exports.handler = async function handler(event) {
  const headers = corsHeaders(event);
  const method = String((event && event.httpMethod) || 'GET').toUpperCase();
  const model = readEnv('OPENAI_MODEL') || DEFAULT_MODEL;

  try {
    if (method === 'OPTIONS') {
      return { statusCode: 204, headers, body: '' };
    }

    /* 상태 확인용 — 키는 노출하지 않고 설정 여부만 알린다. */
    if (method === 'GET' || method === 'HEAD') {
      const body = method === 'HEAD' ? '' : JSON.stringify({
        ok: true,
        service: 'lupin-tarot',
        configured: !!readEnv('OPENAI_API_KEY'),
        model
      });
      return {
        statusCode: 200,
        headers: Object.assign({ 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }, headers),
        body
      };
    }

    if (method !== 'POST') {
      return json(405, { ok: false, fallback: true, error: 'METHOD_NOT_ALLOWED' }, Object.assign({ Allow: 'GET, POST, OPTIONS' }, headers));
    }

    const bodyText = decodeBody(event);
    if (!bodyText) {
      return json(400, { ok: false, fallback: true, error: 'INVALID_INPUT', fields: ['body'] }, headers);
    }
    if (bodyText.length > MAX_BODY_BYTES) {
      return json(413, { ok: false, fallback: true, error: 'PAYLOAD_TOO_LARGE', limit: MAX_BODY_BYTES }, headers);
    }

    let raw;
    try {
      raw = JSON.parse(bodyText);
    } catch {
      return json(400, { ok: false, fallback: true, error: 'INVALID_JSON' }, headers);
    }

    const checked = validatePayload(raw);
    if (!checked.ok) {
      return json(400, { ok: false, fallback: true, error: 'INVALID_INPUT', fields: checked.errors.slice(0, 6) }, headers);
    }

    const ip = ipOf(event);
    const slot = takeRateSlot(ip);
    if (!slot.ok) {
      return json(429, {
        ok: false,
        fallback: true,
        error: 'RATE_LIMITED',
        retryAfter: slot.retryAfter,
        limit: slot.max
      }, Object.assign({ 'Retry-After': String(slot.retryAfter) }, headers));
    }

    const apiKey = readEnv('OPENAI_API_KEY');
    if (!apiKey) {
      return json(503, {
        ok: false,
        fallback: true,
        error: 'AI_NOT_CONFIGURED',
        message: 'OPENAI_API_KEY가 설정되지 않았습니다. 프론트엔드는 로컬 78장 엔진으로 폴백합니다.'
      }, Object.assign({ 'X-Lupin-AI': 'unconfigured' }, headers));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

    let upstream;
    try {
      upstream = await fetch(OPENAI_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.85,
          max_tokens: 1400,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: buildUserPrompt(checked.payload) }
          ]
        })
      });
    } catch (err) {
      const aborted = err && (err.name === 'AbortError' || err.code === 'ABORT_ERR');
      return json(aborted ? 504 : 502, {
        ok: false,
        fallback: true,
        error: aborted ? 'AI_TIMEOUT' : 'AI_UPSTREAM_ERROR'
      }, headers);
    } finally {
      clearTimeout(timer);
    }

    if (!upstream.ok) {
      const status = upstream.status;
      const error = status === 401 || status === 403 ? 'AI_AUTH_ERROR'
        : status === 429 ? 'AI_UPSTREAM_RATE_LIMIT'
          : 'AI_UPSTREAM_ERROR';
      return json(status === 429 ? 503 : 502, { ok: false, fallback: true, error, upstream: status }, headers);
    }

    let data;
    try {
      data = await upstream.json();
    } catch {
      return json(502, { ok: false, fallback: true, error: 'AI_BAD_RESPONSE' }, headers);
    }

    const content = data && data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : '';
    let parsed;
    try {
      parsed = JSON.parse(typeof content === 'string' ? content : '');
    } catch {
      return json(502, { ok: false, fallback: true, error: 'AI_BAD_JSON' }, headers);
    }

    const reading = normalizeReading(parsed);
    if (!reading) {
      return json(502, { ok: false, fallback: true, error: 'AI_SCHEMA_MISMATCH' }, headers);
    }

    return json(200, {
      ok: true,
      source: 'ai',
      model: data.model || model,
      fallback: false,
      reading,
      text: JSON.stringify(reading),
      usage: data.usage ? { prompt: data.usage.prompt_tokens, completion: data.usage.completion_tokens } : null
    }, Object.assign({ 'X-Lupin-AI': 'ok' }, headers));
  } catch (err) {
    console.error('[lupin-tarot] proxy error', err && err.message ? err.message : err);
    return json(500, { ok: false, fallback: true, error: 'AI_PROXY_ERROR' }, headers);
  }
};

/* 테스트에서 재사용할 수 있도록 내부 함수도 노출 (Netlify 런타임에는 영향 없음) */
exports._internals = { validatePayload, normalizeReading, buildUserPrompt, SYSTEM_PROMPT, takeRateSlot, buckets, RATE_WINDOW_MS };
