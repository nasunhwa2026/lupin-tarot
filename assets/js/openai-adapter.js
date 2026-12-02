/* =========================================================
   openai-adapter.js — AI 리딩 어댑터 (Netlify Functions 프록시)
   ---------------------------------------------------------
   · 기본 경로: /.netlify/functions/tarot  (netlify/functions/tarot.js)
     Netlify 환경변수 OPENAI_API_KEY 하나만 넣으면 실제 AI 리딩이 켜진다.
   · 키가 없거나(503) 프록시가 없는 정적 호스팅(GitHub Pages)에서는
     조용히 null 을 돌려주고, 앱은 기존 78장 로컬 엔진 리딩을 그대로 쓴다.
   · 브라우저에 API 키를 직접 넣지 않는다. (apiKey 는 로컬 개발용 비상구)

   ⚠️ 프록시 서버는 messages 를 그대로 중계하지 않고, 아래 buildPayload() 가
      보낸 구조화 필드만 검증해 프롬프트를 직접 만든다. 두 프롬프트 스키마는
      netlify/functions/tarot.js 와 같게 유지할 것.
   ========================================================= */

export const AI_CONFIG = {
  enabled: true,                              // 프록시가 없으면 자동으로 로컬 폴백
  endpoint: '/.netlify/functions/tarot',      // Netlify Functions 프록시
  proxyUrl: '',                               // 다른 프록시를 쓸 때만 (endpoint 보다 우선)
  apiKey: '',                                 // 로컬 개발용. 공개 저장소에 절대 커밋 금지
  model: 'gpt-4o-mini',
  temperature: 0.85,
  timeoutMs: 22000,
  probeTimeoutMs: 4000
};

const THEME_KO = { love: '연애', work: '직장', mind: '심리' };

export function isAIEnabled() {
  return !!(AI_CONFIG.enabled && (AI_CONFIG.proxyUrl || AI_CONFIG.endpoint));
}

function resolveUrl() {
  return AI_CONFIG.proxyUrl || AI_CONFIG.endpoint;
}

function usingProxy() {
  return !!(AI_CONFIG.proxyUrl || AI_CONFIG.endpoint);
}

/* 상담사 시스템 프롬프트 — 서버(tarot.js)와 동일하게 유지 */
export const SYSTEM_PROMPT = `당신은 30년 경력의 타로 상담사입니다. 상호는 LUPIN TAROT.
원칙:
- 막연한 위로("잘 될 거예요")와 단정적 예언("반드시 헤어집니다")을 하지 않는다.
- 카드가 말하는 것과 상담사의 해석을 구분해서 서술한다.
- 사용자의 고민과 앞선 답변을 반드시 기억하고 구체적으로 언급한다.
- 조언은 이번 주에 실행 가능한 크기로, 세 가지 이내로 제시한다.
- 연애·직장·심리 세 관점을 각각 다른 언어로 쓴다.
- 한국어로, 차분하고 깊이 있는 문체(존댓말)로 쓴다.`;

/* 엔진이 만든 상태를 프롬프트로 변환 (직접 호출 모드에서만 사용) */
export function buildPrompt(payload) {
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
${JSON.stringify(final?.paragraphs || [], null, 1)}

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

/* 프론트 상태 → 프록시가 허용하는 필드만 추린 요청 본문 */
export function buildPayload(payload) {
  const { theme, concern, cards, answers, final } = payload;
  return {
    theme,
    concern: concern || '',
    cards: (cards || []).map(c => ({
      position: c.positionLabel || c.position,
      nameKo: c.nameKo,
      nameEn: c.nameEn || '',
      reversed: !!c.reversed,
      keywords: c.keywords || [],
      cardId: c.cardId || ''
    })),
    answers: (answers || []).map(a => ({ question: a.question || '', answer: a.answer || '' })),
    final: {
      paragraphs: (final?.paragraphs || []).slice(0, 6),
      pull: final?.pull || '',
      headline: final?.headline || '',
      oneLine: final?.oneLine || '',
      perspectives: Object.fromEntries(['love', 'work', 'mind'].map(k => {
        const p = final?.perspectives?.[k] || {};
        return [k, { headline: p.headline || '', lead: p.lead || '', takeaway: p.takeaway || '' }];
      })),
      actions: (final?.actions || []).slice(0, 3).map(a => ({ title: a.title || '', detail: a.detail || '' }))
    }
  };
}

/* ---------------- 응답 검증 ---------------- */
const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function normalizeReading(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;

  const overview = Array.isArray(raw.overview)
    ? raw.overview.map(v => str(v, 1500)).filter(Boolean).slice(0, 6)
    : [];
  if (!overview.length) return null;

  const perspectives = {};
  for (const lens of ['love', 'work', 'mind']) {
    const p = raw.perspectives?.[lens];
    if (!p || typeof p !== 'object') continue;
    const item = {
      headline: str(p.headline, 120),
      lead: str(p.lead, 600),
      takeaway: str(p.takeaway, 400)
    };
    if (item.headline || item.lead || item.takeaway) perspectives[lens] = item;
  }
  if (!Object.keys(perspectives).length) return null;

  const actions = (Array.isArray(raw.actions) ? raw.actions : [])
    .map(a => {
      if (typeof a === 'string') return { title: '', detail: str(a, 300) };
      if (!a || typeof a !== 'object') return null;
      return { title: str(a.title, 60), detail: str(a.detail, 300) };
    })
    .filter(a => a && (a.title || a.detail))
    .slice(0, 3);
  if (actions.length < 3) return null;

  const reading = { overview, perspectives, actions };
  const pull = str(raw.pull, 300);
  const headline = str(raw.headline, 120);
  const oneLine = str(raw.oneLine, 300);
  if (pull) reading.pull = pull;
  if (headline) reading.headline = headline;
  if (oneLine) reading.oneLine = oneLine;
  return reading;
}

function safeParse(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  try { return JSON.parse(text); } catch { return null; }
}

/* ---------------- 프록시 상태 확인 ---------------- */
let probePromise = null;

/* GitHub Pages 같은 정적 호스팅에서는 상대 경로 함수가 없는 게 뻔하다.
   그때는 프로브도 시도하지 않아 브라우저 콘솔에 404 찌꺼기를 남기지 않는다.
   (Netlify 주소를 절대 URL로 넣으면 이 가드는 자동으로 풀린다.) */
const STATIC_HOST_RE = [/\.github\.io$/i, /\.gitlab\.io$/i, /\.pages\.dev$/i, /\.vercel\.app$/i];

function isRelativeEndpoint() {
  return !/^https?:\/\//i.test(resolveUrl());
}

function onStaticHost() {
  if (typeof location === 'undefined' || !location.hostname) return false;
  return STATIC_HOST_RE.some(re => re.test(location.hostname));
}

/* 프록시가 살아 있고 키가 설정됐는지 한 번만 확인해 캐시한다.
   GitHub Pages 처럼 함수가 없는 곳에서는 요청 없이 바로 unavailable 로 끝난다. */
export function probeAI(force = false) {
  if (!isAIEnabled()) return Promise.resolve({ available: false, configured: false, reason: 'disabled' });
  if (isRelativeEndpoint() && onStaticHost()) {
    return Promise.resolve({ available: false, configured: false, reason: 'static host' });
  }
  if (!force && probePromise) return probePromise;

  probePromise = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AI_CONFIG.probeTimeoutMs);
    try {
      const res = await fetch(resolveUrl(), {
        method: 'GET',
        headers: { Accept: 'application/json' },
        signal: controller.signal,
        cache: 'no-store'
      });
      const type = res.headers.get('content-type') || '';
      if (!res.ok || !type.includes('application/json')) {
        return { available: false, configured: false, reason: `probe ${res.status}` };
      }
      const data = await res.json().catch(() => null);
      if (!data || data.ok !== true) {
        return { available: false, configured: false, reason: 'probe invalid' };
      }
      return { available: true, configured: data.configured === true, model: data.model || AI_CONFIG.model };
    } catch (err) {
      return { available: false, configured: false, reason: err.name === 'AbortError' ? 'probe timeout' : 'probe error' };
    } finally {
      clearTimeout(timer);
    }
  })();

  return probePromise;
}

/* ---------------- 실제 호출 ---------------- */
/* 성공 시 { reading, model, source: 'ai' }, 실패 시 null (앱은 로컬 엔진 사용) */
export async function generateWithAI(payload) {
  if (!isAIEnabled()) return null;

  const url = resolveUrl();
  const proxy = usingProxy();
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json' };

  let body;
  if (proxy) {
    body = buildPayload(payload);
  } else {
    if (!AI_CONFIG.apiKey) return null;
    headers.Authorization = `Bearer ${AI_CONFIG.apiKey}`;
    body = {
      model: AI_CONFIG.model,
      temperature: AI_CONFIG.temperature,
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        { role: 'user', content: buildPrompt(payload) }
      ]
    };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_CONFIG.timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify(body)
    });

    if (!res.ok) {
      const data = await res.json().catch(() => null);
      const reason = data?.error || `HTTP ${res.status}`;
      console.info(`[LUPIN TAROT] AI 프록시 미사용 (${reason}) — 78장 로컬 엔진으로 리딩합니다.`);
      return null;
    }

    const data = await res.json().catch(() => null);
    if (!data) return null;

    let raw;
    if (proxy) {
      raw = data.reading || safeParse(data.text);
    } else {
      raw = safeParse(data.choices?.[0]?.message?.content);
    }

    const reading = normalizeReading(raw);
    if (!reading) {
      console.info('[LUPIN TAROT] AI 응답 형식이 스키마와 달라 로컬 엔진 리딩을 사용합니다.');
      return null;
    }

    return { reading, model: data.model || AI_CONFIG.model, source: 'ai' };
  } catch (err) {
    const timedOut = err.name === 'AbortError';
    console.info(`[LUPIN TAROT] AI ${timedOut ? '시간 초과' : '호출 실패'} — 78장 로컬 엔진으로 리딩합니다.`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
