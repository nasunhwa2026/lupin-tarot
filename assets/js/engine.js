/* =========================================================
   engine.js — 카드 셔플·리딩 생성 엔진
   78장 × 정/역방향 × 3관점 조합으로 상담문을 만든다.
   ※ AI로 전환할 때는 openai-adapter.js 의 generateWithAI()만 연결하면 된다.
   ========================================================= */

import { MAJOR } from './cards-major.js';
import { MINOR } from './cards-minor.js';

export const DECK = [...MAJOR, ...MINOR];
const BY_ID = new Map(DECK.map(c => [c.id, c]));

export function getCard(id) {
  return BY_ID.get(id) || DECK[0];
}

export const POSITIONS = [
  { key: 'now', label: '현재 상황', frame: '지금 당신이 서 있는 자리입니다.' },
  { key: 'key', label: '핵심 변수', frame: '이 상황을 실제로 움직이는 변수입니다.' },
  { key: 'advice', label: '행동 조언', frame: '다음 한 걸음에 대한 카드의 제안입니다.' }
];

export const THEMES = {
  love: {
    ko: '연애', en: 'LOVE',
    desc: '관계의 온도, 상대의 마음, 다가갈 용기',
    opening: '이번 상담은 관계의 온도를 재는 작업이었습니다.',
    prompts: [
      '오래 만난 사람과 대화가 줄었어요. 제가 먼저 다가가야 할까요?',
      '썸을 타는 중인데 상대 마음이 잘 모르겠어요.',
      '연락이 뜸해졌어요. 기다려야 할까요, 물어봐야 할까요?',
      '이 관계를 계속해야 할지 모르겠어요.',
      '고백할 타이밍을 잡고 싶어요.',
      '헤어진 사람이 자꾸 생각나요.'
    ]
  },
  work: {
    ko: '직장', en: 'WORK',
    desc: '일의 방향, 관계의 역학, 다음 선택',
    opening: '이번 상담은 일에서 내 자리를 다시 정하는 작업이었습니다.',
    prompts: [
      '이직을 고민 중인데 지금이 맞는 시점일까요?',
      '상사와의 관계가 계속 불편해요.',
      '하는 일이 맞는지 모르겠어요.',
      '성과를 인정받지 못하는 것 같아요.',
      '팀 안에서 제 역할이 애매해요.',
      '번아웃이 와서 쉬고 싶은데 쉴 수가 없어요.'
    ]
  },
  mind: {
    ko: '심리', en: 'MIND',
    desc: '반복되는 감정, 나의 패턴, 스스로와의 관계',
    opening: '이번 상담은 나를 이해하는 작업이었습니다.',
    prompts: [
      '요즘 이유 없이 불안해요.',
      '같은 실수를 반복하는 제가 싫어요.',
      '남들의 시선이 너무 신경 쓰여요.',
      '쉬어도 쉰 것 같지가 않아요.',
      '내가 진짜 원하는 게 뭔지 모르겠어요.',
      '자존감이 자꾸 흔들려요.'
    ]
  }
};

/* ---------------- shuffle / draw ---------------- */
const rnd = () => {
  if (globalThis.crypto?.getRandomValues) {
    const a = new Uint32Array(1);
    globalThis.crypto.getRandomValues(a);
    return a[0] / 4294967296;
  }
  return Math.random();
};

export function shuffledDeck() {
  const d = [...DECK];
  for (let i = d.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [d[i], d[j]] = [d[j], d[i]];
  }
  return d;
}

export function drawThree() {
  const d = shuffledDeck();
  return d.slice(0, 3).map((card, i) => ({ card, reversed: rnd() < 0.5, position: i }));
}

/* ---------------- follow-up questions ---------------- */
export const QUESTIONS = {
  love: [
    {
      id: 'love-1',
      text: '지금 이 관계에서 가장 마음에 걸리는 건 무엇인가요?',
      options: [
        { label: '상대의 마음이 잘 안 보여요', note: '확신이 없을 때는 결론보다 관찰이 먼저입니다. 오늘은 상대가 한 행동 중 기억에 남는 것 하나를 떠올려 보세요. 말보다 행동이 더 많은 것을 말해 줍니다.' },
        { label: '제가 잘못한 게 있을까 봐요', note: '자책은 관계를 고치지 못합니다. 무엇을 잘못했다고 생각하는지 구체적으로 적어 보면, 대화로 꺼낼 수 있는 문장이 됩니다.' },
        { label: '타이밍을 놓칠까 봐요', note: '때를 놓칠까 두려운 마음은 아직 준비가 덜 되었다는 신호이기도 합니다. 오늘 할 수 있는 가장 작은 표현 하나부터 정해 보세요.' },
        { label: '그냥 다 지쳐요', note: '지침은 관계의 문제이기 전에 내 에너지의 문제일 수 있습니다. 회복 없이 결정하면 같은 자리로 돌아오기 쉽습니다.' }
      ]
    },
    {
      id: 'love-2',
      text: '지금 이 관계에서 내 몫은 어디까지라고 느끼나요?',
      options: [
        { label: '거의 다 제가 하는 것 같아요', note: '한쪽이 다 짊어지는 관계는 오래가기 어렵습니다. 부탁할 일 하나를 정해 구체적으로 말해 보세요. 부탁은 관계를 시험하는 일이 아니라 균형을 맞추는 일입니다.' },
        { label: '서로 반반이라고 생각해요', note: '균형이 있다는 감각은 좋은 신호입니다. 다만 무엇을 주고받는지 한 번 말로 확인해 보면 서로의 기대가 더 선명해집니다.' },
        { label: '상대가 더 많이 하는 것 같아요', note: '받는 것이 익숙해지면 고마움이 흐려집니다. 오늘 한 가지를 구체적으로 알아차리고 표현해 보세요. 그것만으로 관계의 온도가 유지됩니다.' },
        { label: '따져본 적이 없어요', note: '세어 본 적이 없다는 건 그만큼 자연스러웠다는 뜻이기도 합니다. 다만 지금 흔들리는 이유가 여기에 있을 수 있으니, 최근의 주고받음을 한번 적어 보세요.' }
      ]
    },
    {
      id: 'love-3',
      text: '이번 주에 실제로 해볼 수 있는 크기는 어느 정도인가요?',
      options: [
        { label: '연락 한 번, 아주 작게', note: '작은 연락이 가장 안전한 시작입니다. 답을 요구하지 않는 문장으로 보내 보세요. 예를 들어 근황을 묻는 한 줄이면 충분합니다.' },
        { label: '만남을 제안해 보기', note: '만남을 제안할 때는 날짜를 두 개 주는 편이 부담이 적습니다. 무엇을 하자는 말보다 언제 만나고 싶은지를 먼저 전하세요.' },
        { label: '관계의 방향을 정식으로 이야기하기', note: '큰 대화는 준비가 필요합니다. 말하고 싶은 것 세 가지를 먼저 적고, 첫 문장은 감정이 아니라 사실로 시작하세요.' },
        { label: '지금은 아무것도 하지 않기', note: '하지 않는 것도 선택입니다. 다만 기다리는 기간을 정해 두세요. 기한 없는 기다림은 상대가 아니라 나를 소모시킵니다.' }
      ]
    }
  ],

  work: [
    {
      id: 'work-1',
      text: '지금 일에서 가장 답답한 지점은 무엇인가요?',
      options: [
        { label: '사람과의 관계', note: '관계의 문제는 대개 역할의 문제와 겹쳐 있습니다. 누가 무엇을 결정하는지 불분명할 때 오해가 반복됩니다. 역할을 한 번 글로 정리해 보세요.' },
        { label: '일의 방향이 안 보여요', note: '방향이 안 보일 때는 목표가 너무 멀리 있을 가능성이 큽니다. 이번 달 끝에 무엇이 되어 있으면 좋은지 한 문장으로 좁혀 보세요.' },
        { label: '성과를 인정받지 못해요', note: '인정은 대개 기록에서 나옵니다. 이번 주에 한 일을 숫자와 결과 중심으로 세 줄 정리해 두면, 보고할 기회가 왔을 때 바로 쓸 수 있습니다.' },
        { label: '지쳐서 아무것도 못 하겠어요', note: '소진 상태에서는 어떤 판단도 왜곡됩니다. 이직이나 사표 같은 큰 결정은 회복 이후로 미루고, 지금은 수면과 일정만 정리하세요.' }
      ]
    },
    {
      id: 'work-2',
      text: '이 상황에서 내가 바꿀 수 있는 것과 바꿀 수 없는 것은 어떻게 느껴지나요?',
      options: [
        { label: '대부분 내가 바꿀 수 있어요', note: '책임감이 강한 사람입니다. 다만 모든 것을 바꿀 수 있다고 믿으면 자신을 너무 몰아붙이게 됩니다. 이번 주에는 바꿀 것 하나만 고르세요.' },
        { label: '일부만 바꿀 수 있을 것 같아요', note: '현실적인 감각입니다. 바꿀 수 있는 일부를 정확히 짚으면 에너지가 새지 않습니다. 지금 당장 손댈 수 있는 한 가지를 적어 보세요.' },
        { label: '거의 없어 보여요', note: '바꿀 수 없다고 느낄 때는 시야가 좁아진 상태일 수 있습니다. 당장은 조건을 바꾸지 못해도, 대응 방식과 기록은 내가 정할 수 있습니다.' },
        { label: '아직 판단이 안 서요', note: '판단이 안 서는 것 자체가 정보입니다. 정보가 부족하거나 감정이 앞서 있다는 뜻입니다. 한 사람에게 조언을 구해 보세요.' }
      ]
    },
    {
      id: 'work-3',
      text: '이번 주에 시도할 수 있는 크기는 어느 정도인가요?',
      options: [
        { label: '정보 하나 더 알아보기', note: '정보를 모으는 것도 실행입니다. 다만 끝없이 모으지 말고, 이번 주 금요일에 결정하는 조건을 미리 정해 두세요.' },
        { label: '한 사람과 솔직한 대화하기', note: '대화는 목적을 한 문장으로 정하고 시작하세요. "이해하고 싶다"로 시작하면 방어가 줄어듭니다.' },
        { label: '지원서나 제안서 내기', note: '완벽하지 않아도 제출하는 것이 다음 기회를 만듭니다. 지금 가진 것으로 초안을 만들고, 한 사람에게만 검토를 부탁하세요.' },
        { label: '이번 주는 정리와 회복', note: '회복도 전략입니다. 이번 주는 결정을 미루고, 책상과 일정을 정리하는 데 집중하세요. 다음 주의 판단이 달라집니다.' }
      ]
    }
  ],

  mind: [
    {
      id: 'mind-1',
      text: '요즘 가장 자주 드는 생각은 무엇인가요?',
      options: [
        { label: '해야 하는데 못 하고 있어요', note: '해야 할 일과 못 하는 나 사이의 간격이 죄책감을 만듭니다. 오늘 할 일을 세 개에서 하나로 줄여 보세요. 작은 완료가 죄책감보다 강합니다.' },
        { label: '나는 왜 이럴까', note: '자기 분석이 아니라 자기 비난으로 흐르고 있습니다. "왜" 대신 "무엇이 필요했을까"로 질문을 바꾸면 답이 달라집니다.' },
        { label: '남들은 잘하는데', note: '비교는 내 속도가 아니라 남의 결과를 기준으로 삼습니다. 오늘은 비교 대상 하나를 끊고, 어제의 나와만 비교해 보세요.' },
        { label: '아무 생각이 안 들어요', note: '무감각은 감정이 없는 것이 아니라 너무 오래 참은 결과일 수 있습니다. 몸의 감각부터 천천히 알아차려 보세요.' }
      ]
    },
    {
      id: 'mind-2',
      text: '그 감정이 언제 시작되었는지 기억이 나나요?',
      options: [
        { label: '최근 몇 주 사이', note: '최근의 사건이 원인일 가능성이 큽니다. 그 주에 달라진 것을 하나 떠올려 보세요. 감정은 대개 변화에 반응합니다.' },
        { label: '몇 달 전부터', note: '몇 달째 이어졌다면 이미 습관이 되었을 수 있습니다. 없애려 하기보다 하루 중 언제 심해지는지 기록해 보세요.' },
        { label: '오래전부터 반복돼요', note: '반복되는 감정에는 오래된 보호 장치가 숨어 있습니다. 그 감정이 나를 무엇으로부터 지켜 왔는지 물어보세요.' },
        { label: '잘 모르겠어요', note: '모르는 것이 자연스럽습니다. 대신 오늘 하루 중 가장 불편했던 순간 하나만 적어 보세요. 기록이 쌓이면 패턴이 보입니다.' }
      ]
    },
    {
      id: 'mind-3',
      text: '이번 주에 나를 위해 할 수 있는 크기는 어느 정도인가요?',
      options: [
        { label: '10분 산책', note: '10분이면 충분합니다. 같은 시간에 걷는 것이 습관이 되면, 걷는 동안 드는 생각도 달라집니다.' },
        { label: '하루 반나절 비우기', note: '비우는 시간에는 목적을 두지 마세요. 아무것도 하지 않는 것을 허락하는 연습이 필요합니다.' },
        { label: '믿는 사람 만나기', note: '사람을 만날 때는 해결을 구하지 않아도 됩니다. 오늘 있었던 일만 나누는 것도 회복이 됩니다.' },
        { label: '전문가와 이야기하기', note: '혼자 감당하기 어렵다면 도움을 받는 것이 가장 빠른 길입니다. 상담 예약을 알아보는 것만으로도 시작입니다.' }
      ]
    }
  ]
};

/* ---------------- helpers ---------------- */
/* 한국어 조사 선택 — 받침 유무에 따라 을/를, 이/가, 과/와 */
export function hasBatchim(word = '') {
  const w = String(word).trim();
  if (!w) return false;
  const code = w.charCodeAt(w.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  return false;
}
export function josa(word, withBatchim, withoutBatchim) {
  return hasBatchim(word) ? withBatchim : withoutBatchim;
}
/* '으로/로' — ㄹ 받침은 '로' */
export function josaRo(word = '') {
  const w = String(word).trim();
  if (!w) return '로';
  const code = w.charCodeAt(w.length - 1);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    return jong === 0 || jong === 8 ? '로' : '으로';
  }
  return '로';
}

const orientKo = rev => (rev ? '역방향' : '정방향');
const kwOf = (card, rev, i = 0) => (card.kw[rev ? 'rev' : 'up'][i] || card.kw.up[0]);

function suitStats(cards) {
  const counts = { wands: 0, cups: 0, swords: 0, pentacles: 0 };
  let majors = 0, reversed = 0;
  for (const c of cards) {
    if (c.card.arcana === 'major') majors++; else counts[c.card.suit]++;
    if (c.reversed) reversed++;
  }
  let dominant = null, max = 0;
  for (const [k, v] of Object.entries(counts)) if (v > max) { max = v; dominant = k; }
  return { counts, majors, reversed, dominant, dominantCount: max };
}

const SUIT_LINE = {
  wands: '불의 기운(완드)이 강합니다. 의욕과 추진력이 앞서는 대신, 끝까지 가려면 지속 조건을 함께 봐야 합니다.',
  cups: '물의 기운(컵)이 강합니다. 감정과 관계가 판단의 중심에 있습니다. 느낌을 무시하면 결정이 오래가지 못합니다.',
  swords: '공기의 기운(소드)이 강합니다. 생각이 많고 말이 앞서기 쉽습니다. 머리로 정리한 것을 몸으로 한 번 확인해 보세요.',
  pentacles: '흙의 기운(펜타클)이 강합니다. 현실의 조건과 결과가 중요합니다. 감정보다 숫자와 일정이 답을 줍니다.'
};

function flowParagraph(cards) {
  const s = suitStats(cards);
  const parts = [];
  if (s.majors >= 2) parts.push(`메이저 카드가 ${s.majors}장 나왔습니다. 이 고민은 하루아침에 정리될 사건이 아니라 삶의 방향이 걸린 전환점에 가깝습니다.`);
  else if (s.majors === 1) parts.push('메이저 카드 1장과 마이너 카드 2장이 나왔습니다. 큰 흐름 하나 위에 일상의 조건들이 함께 움직이고 있습니다.');
  else parts.push('세 장 모두 마이너 카드입니다. 지금은 거대한 운명보다 매일의 선택과 습관이 결과를 만드는 구간입니다.');

  if (s.reversed === 0) parts.push('세 장 모두 정방향이라 흐름이 비교적 곧게 열려 있습니다. 다만 곧게 열린 길일수록 속도를 스스로 조절해야 합니다.');
  else if (s.reversed === 1) parts.push('역방향 1장은 속도를 늦추라는 신호로 읽습니다. 그 카드가 놓인 자리에서 한 번 더 확인할 것이 남아 있습니다.');
  else if (s.reversed === 2) parts.push('역방향이 2장입니다. 겉으로 보이는 상황과 안에서 진행되는 감정이 다른 방향을 향하고 있습니다.');
  else parts.push('세 장 모두 역방향입니다. 지금은 밀어붙이기보다 안을 정리하고 때를 기다릴 구간입니다.');

  if (s.dominant && s.dominantCount >= 2) parts.push(SUIT_LINE[s.dominant]);
  return parts.join(' ');
}

function answerOf(state, i) {
  return state.answers?.[i] || null;
}
const ansLabel = (a, max = 26) => a ? (a.custom ? `“${a.custom.slice(0, max)}${a.custom.length > max ? '…' : ''}”` : a.label) : '';

/* ---------------- step 3 ---------------- */
export function buildCardReadings(state) {
  const theme = state.theme;
  return state.cards.map((c, i) => {
    const card = c.card;
    const lens = card[theme][c.reversed ? 'rev' : 'up'];
    return {
      index: i,
      cardId: card.id,
      nameKo: card.nameKo,
      nameEn: card.nameEn,
      reversed: c.reversed,
      positionLabel: POSITIONS[i].label,
      keywords: card.kw[c.reversed ? 'rev' : 'up'],
      text: `${POSITIONS[i].frame} ${lens}`,
      counsel: card.counsel[c.reversed ? 'rev' : 'up']
    };
  });
}

export function questionFor(state, index) {
  return QUESTIONS[state.theme]?.[index] || null;
}

export function buildReflection(state, index, answer) {
  const q = QUESTIONS[state.theme][index];
  const opt = q.options.find(o => o.label === answer.label);
  const keyCard = state.cards[1].card;
  const keyRev = state.cards[1].reversed;
  const kw = kwOf(keyCard, keyRev, 0);
  const prev = answerOf(state, index - 1);

  let lead = '';
  if (index > 0 && prev) {
    const p = ansLabel(prev, 20);
    lead = `앞서 ${p}${prev.custom ? '' : '라고'} 하셨죠. `;
  }

  const base = opt
    ? opt.note
    : `그 말을 골라 주셔서 고맙습니다. 적어 주신 문장을 기준으로 카드를 다시 읽어 보겠습니다.`;

  const bridge = index === 0
    ? ` ${keyCard.nameKo}의 ‘${kw}’${josa(kw, '이', '가')} 지금 이 답과 같은 자리에 있습니다.`
    : index === 1
      ? ` 핵심 변수인 ${keyCard.nameKo}가 ‘${kw}’${josa(kw, '을', '를')} 말하고 있어, 답하신 내용이 이 변수와 맞물려 있습니다.`
      : ` 마지막 카드가 ‘${kw}’${josa(kw, '을', '를')} 가리키므로, 이번 주는 그 범위 안에서 움직이는 것이 가장 안전합니다.`;

  return lead + base + bridge;
}

/* ---------------- step 4 ---------------- */
const ACTION_BY_SCALE = {
  love: [
    { title: '한 줄 연락', detail: '답을 요구하지 않는 안부 한 줄을 보냅니다. 보낸 뒤에는 답이 오지 않아도 괜찮다는 마음을 미리 정해 둡니다.' },
    { title: '만남 제안', detail: '날짜 두 개를 제시해 만남을 제안합니다. 무엇을 하자는 말보다 언제 만나고 싶은지를 먼저 전합니다.' },
    { title: '방향 대화', detail: '말하고 싶은 것 세 가지를 미리 적고, 첫 문장은 감정이 아니라 사실로 시작합니다.' },
    { title: '기다림의 기한 정하기', detail: '이번 주는 움직이지 않되, 기다릴 기한과 그때 할 일을 종이에 적어 둡니다.' }
  ],
  work: [
    { title: '정보 하나 확인', detail: '결정에 필요한 자료나 조건 하나를 이번 주 안에 확인합니다. 확인할 질문을 미리 세 문장으로 적어 둡니다.' },
    { title: '솔직한 대화', detail: '목적을 한 문장으로 정하고 대화를 청합니다. “이해하고 싶다”로 시작하면 방어가 줄어듭니다.' },
    { title: '지원·제안 실행', detail: '완벽하지 않아도 초안을 만들어 제출합니다. 검토는 한 사람에게만 부탁합니다.' },
    { title: '정리와 회복', detail: '이번 주는 결정을 미루고 일정과 책상을 정리합니다. 다음 주 판단을 위한 준비입니다.' }
  ],
  mind: [
    { title: '10분 산책', detail: '같은 시간에 10분을 걷습니다. 걷는 동안 드는 생각은 판단하지 않고 지나가게 둡니다.' },
    { title: '반나절 비우기', detail: '목적 없는 시간을 반나절 확보합니다. 비어 있는 시간을 견디는 연습이 회복의 시작입니다.' },
    { title: '믿는 사람 만나기', detail: '해결을 구하지 않아도 됩니다. 오늘 있었던 일을 나누는 것만으로 충분합니다.' },
    { title: '도움 요청', detail: '상담이나 진료 예약을 알아봅니다. 예약을 확인하는 것만으로도 이미 시작입니다.' }
  ]
};

const LENS_META = {
  love: { ko: '연애', lead: '관계의 언어로 다시 읽으면, 지금 필요한 것은 확신보다 표현의 구체성입니다.' },
  work: { ko: '직장', lead: '일의 언어로 읽으면, 이 고민은 감정의 문제이기 전에 역할과 조건의 문제로 드러납니다.' },
  mind: { ko: '심리', lead: '마음의 언어로 읽으면, 반복되는 감정이 무엇을 지키려 하는지가 보입니다.' }
};

function lensTakeaway(state, lens) {
  const adv = state.cards[2].card;
  const kw = kwOf(adv, state.cards[2].reversed, 0);
  const map = {
    love: `연애 관점의 한 줄: ‘${kw}’${josa(kw, '을', '를')} 기준으로 관계의 속도를 정하세요. 상대를 바꾸는 것보다 내 표현을 바꾸는 편이 빠릅니다.`,
    work: `직장 관점의 한 줄: ‘${kw}’${josa(kw, '을', '를')} 기준으로 이번 주에 바꿀 수 있는 조건 하나를 정하세요. 나머지는 다음 주에 다룹니다.`,
    mind: `심리 관점의 한 줄: ‘${kw}’${josa(kw, '을', '를')} 기준으로 나를 몰아붙이지 않는 규칙 하나를 만드세요.`
  };
  return map[lens];
}

function buildActions(state) {
  const advice = state.cards[2].card;
  const rev = state.cards[2].reversed;
  const scaleIdx = state.answers?.[2]?.scaleIndex ?? 0;
  const scale = ACTION_BY_SCALE[state.theme][Math.min(scaleIdx, 3)];
  const kw = kwOf(advice, rev, 0);

  const second = {
    title: `${kw} — 카드가 권한 한 가지`,
    detail: advice.counsel[rev ? 'rev' : 'up']
  };

  const thirdByTheme = {
    love: { title: '나의 몫 확인', detail: '이번 주에 관계에서 내가 감당할 몫과 상대에게 부탁할 몫을 각각 한 가지씩 적어 봅니다.' },
    work: { title: '기록 남기기', detail: '이번 주 한 일을 숫자와 결과 중심으로 세 줄 정리합니다. 인정은 기록에서 시작됩니다.' },
    mind: { title: '감정 일기 세 줄', detail: '하루 세 줄, 오늘 느낀 감정과 그때의 상황만 적습니다. 해석은 나중에 붙여도 됩니다.' }
  };

  return [
    { title: '이번 주 실행', detail: `${scale.title} — ${scale.detail}` },
    second,
    thirdByTheme[state.theme]
  ];
}

export function buildFinal(state) {
  const [now, key, adv] = state.cards;
  const theme = state.theme;
  const a0 = answerOf(state, 0), a1 = answerOf(state, 1), a2 = answerOf(state, 2);
  const kwNow = kwOf(now.card, now.reversed, 0);
  const kwKey = kwOf(key.card, key.reversed, 0);
  const kwAdv = kwOf(adv.card, adv.reversed, 0);

  const paragraphs = [];
  paragraphs.push(flowParagraph(state.cards));

  paragraphs.push(
    `현재 상황에는 ${now.card.nameKo}(${orientKo(now.reversed)})가 놓였습니다. ${now.card[theme][now.reversed ? 'rev' : 'up']} ` +
    (a0 ? `‘${ansLabel(a0, 30)}’라고 하신 말은 이 카드의 ‘${kwNow}’${josa(kwNow, '과', '와')} 정확히 같은 자리에 있습니다. 지금 느끼는 답답함은 예감이 아니라, 이미 카드에 드러난 상태입니다.` : `이 카드의 ‘${kwNow}’${josa(kwNow, '이', '가')} 지금의 출발점입니다.`)
  );

  paragraphs.push(
    `핵심 변수는 ${key.card.nameKo}(${orientKo(key.reversed)})입니다. ${key.card[theme][key.reversed ? 'rev' : 'up']} ` +
    (a1 ? `‘${ansLabel(a1, 30)}’라는 답을 함께 놓고 보면, 이 변수는 당신이 이미 알고 있는 지점에 있습니다. 다만 아직 이름을 붙이지 않았을 뿐입니다.` : `이 카드가 ‘${kwKey}’${josa(kwKey, '을', '를')} 말하고 있습니다. 이 변수를 인정하는 순간 판이 달라집니다.`)
  );

  paragraphs.push(
    `행동 조언은 ${adv.card.nameKo}(${orientKo(adv.reversed)})입니다. ${adv.card[theme][adv.reversed ? 'rev' : 'up']} ` +
    (a2 ? `‘${ansLabel(a2, 26)}’라는 크기를 택하셨으니, 이번 주는 그 범위를 넘지 않는 것이 좋습니다. 작게 시작한 사람이 오래 갑니다.` : '지금 할 수 있는 가장 작은 크기부터 시작하세요.')
  );

  const pull = `“${kwAdv}” — ${adv.card.counsel[adv.reversed ? 'rev' : 'up']}`;

  const perspectives = {};
  for (const lens of ['love', 'work', 'mind']) {
    const items = state.cards.map((c, i) => ({
      position: POSITIONS[i].label,
      card: c.card.nameKo,
      orient: orientKo(c.reversed),
      text: c.card[lens][c.reversed ? 'rev' : 'up']
    }));
    const kws = state.cards.map(c => kwOf(c.card, c.reversed, 0));
    perspectives[lens] = {
      ko: LENS_META[lens].ko,
      headline: `‘${kws[0]}’에서 ‘${kws[2]}’${josaRo(kws[2])}`,
      lead: LENS_META[lens].lead,
      items,
      takeaway: lensTakeaway(state, lens)
    };
  }

  const actions = buildActions(state);
  const oneLine = `지금 필요한 것은 ‘${kwAdv}’입니다. ${adv.card.counsel[adv.reversed ? 'rev' : 'up']}`;

  return {
    theme,
    themeKo: THEMES[theme].ko,
    concern: state.concern || '',
    createdAt: state.createdAt,
    cards: state.cards.map((c, i) => ({
      cardId: c.card.id,
      nameKo: c.card.nameKo,
      nameEn: c.card.nameEn,
      reversed: c.reversed,
      position: POSITIONS[i].label
    })),
    answers: state.answers || [],
    paragraphs,
    pull,
    oneLine,
    perspectives,
    actions,
    headline: `‘${kwNow}’에서 ‘${kwKey}’${josa(kwKey, '을', '를')} 거쳐 ‘${kwAdv}’${josaRo(kwAdv)}`
  };
}

/* ---------------- summary text ---------------- */
export function summaryText(final) {
  const d = new Date(final.createdAt);
  const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  const cards = final.cards.map(c => `${c.nameKo}(${c.reversed ? '역' : '정'})`).join(' · ');
  return [
    'LUPIN TAROT · 상담 요약',
    `${date} · ${final.themeKo}`,
    final.concern ? `질문: ${final.concern}` : '',
    `카드: ${cards}`,
    `한 줄: ${final.oneLine}`,
    '행동:',
    ...final.actions.map((a, i) => `${i + 1}. ${a.title} — ${a.detail}`)
  ].filter(Boolean).join('\n');
}

export function formatDate(ts) {
  const d = new Date(ts);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${p(d.getMonth() + 1)}.${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export { kwOf, orientKo, suitStats };
