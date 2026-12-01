/* =========================================================
   openai-adapter.js — AI 응답 전환 어댑터
   ---------------------------------------------------------
   지금은 데모용 로컬 엔진(engine.js)이 리딩을 만든다.
   아래 AI_CONFIG.enabled 를 true 로 바꾸고 키(또는 프록시 주소)를 넣으면
   같은 화면·같은 데이터 구조 그대로 AI 상담문으로 전환된다.

   ⚠️ 브라우저에 API 키를 직접 넣으면 누구나 볼 수 있다.
      운영 배포에서는 proxyUrl(서버리스 함수 등)을 사용할 것.
      Netlify 예시는 README.md 의 "AI로 전환하기" 참고.
   ========================================================= */

export const AI_CONFIG = {
  enabled: false,               // true 로 바꾸면 AI 리딩 사용
  proxyUrl: '',                 // 예: '/.netlify/functions/tarot' (권장)
  apiKey: '',                   // 프록시가 없을 때만. 공개 저장소에 절대 커밋 금지
  model: 'gpt-4o-mini',
  endpoint: 'https://api.openai.com/v1/chat/completions',
  temperature: 0.85,
  timeoutMs: 25000
};

export function isAIEnabled() {
  return !!(AI_CONFIG.enabled && (AI_CONFIG.proxyUrl || AI_CONFIG.apiKey));
}

/* 상담사 시스템 프롬프트 — 톤앤매너는 여기서 고정한다 */
export const SYSTEM_PROMPT = `당신은 30년 경력의 타로 상담사입니다. 상호는 LUPIN TAROT.
원칙:
- 막연한 위로("잘 될 거예요")와 단정적 예언("반드시 헤어집니다")을 하지 않는다.
- 카드가 말하는 것과 상담사의 해석을 구분해서 서술한다.
- 사용자의 고민과 앞선 답변을 반드시 기억하고 구체적으로 언급한다.
- 조언은 이번 주에 실행 가능한 크기로, 세 가지 이내로 제시한다.
- 연애·직장·심리 세 관점을 각각 다른 언어로 쓴다.
- 한국어로, 차분하고 깊이 있는 문체(존댓말)로 쓴다.`;

/* 엔진이 만든 상태를 프롬프트로 변환 */
export function buildPrompt(payload) {
  const { theme, concern, cards, answers, final } = payload;
  const cardLines = cards.map((c, i) =>
    `${i + 1}. ${c.position}: ${c.nameKo} (${c.reversed ? '역방향' : '정방향'}) — 키워드: ${c.keywords.join(', ')}`
  ).join('\n');
  const qaLines = (answers || []).map((a, i) => `Q${i + 1}. ${a.question}\nA${i + 1}. ${a.answer}`).join('\n');

  return `[상담 주제] ${theme}
[내담자 고민] ${concern || '(직접 적지 않음)'}

[뽑힌 카드]
${cardLines}

[후속 질문과 답변]
${qaLines || '(없음)'}

[로컬 엔진 초안 — 사실 관계와 카드 배열은 이대로 유지]
${JSON.stringify(final?.paragraphs || [], null, 1)}

위 내용을 바탕으로 아래 JSON만 출력하세요.
{
  "overview": ["문단1", "문단2", "문단3"],
  "pull": "가장 핵심이 되는 한 문장",
  "perspectives": {
    "love": {"headline": "", "lead": "", "takeaway": ""},
    "work": {"headline": "", "lead": "", "takeaway": ""},
    "mind": {"headline": "", "lead": "", "takeaway": ""}
  },
  "actions": [{"title": "", "detail": ""}, {"title": "", "detail": ""}, {"title": "", "detail": ""}]
}`;
}

/* 실제 호출. 실패하면 null 을 돌려주고 앱은 로컬 엔진 결과를 그대로 쓴다. */
export async function generateWithAI(payload) {
  if (!isAIEnabled()) return null;

  const url = AI_CONFIG.proxyUrl || AI_CONFIG.endpoint;
  const headers = { 'Content-Type': 'application/json' };
  if (!AI_CONFIG.proxyUrl && AI_CONFIG.apiKey) {
    headers.Authorization = `Bearer ${AI_CONFIG.apiKey}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_CONFIG.timeoutMs);

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers,
      signal: controller.signal,
      body: JSON.stringify({
        model: AI_CONFIG.model,
        temperature: AI_CONFIG.temperature,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildPrompt(payload) }
        ]
      })
    });
    if (!res.ok) throw new Error(`AI ${res.status}`);
    const data = await res.json();
    const text = AI_CONFIG.proxyUrl
      ? (data.text || data.content || '')
      : data.choices?.[0]?.message?.content;
    return text ? JSON.parse(text) : null;
  } catch (err) {
    console.warn('[LUPIN TAROT] AI 응답 실패, 로컬 엔진으로 대체합니다:', err.message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
