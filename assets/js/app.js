/* =========================================================
   app.js — 화면 흐름 제어
   1) 주제·고민  → 2) 셔플·3장  → 3) 리딩·후속 질문  → 4) 종합·저장
   ========================================================= */

import { cardSVG, cardBackSVG } from './art.js';
import {
  THEMES, QUESTIONS, drawThree, getCard, buildCardReadings, buildReflection,
  buildFinal, summaryText, formatDate
} from './engine.js';
import { probeAI, generateWithAI } from './openai-adapter.js';

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STORE_KEY = 'lupin-tarot:history:v1';
const MAX_HISTORY = 30;

const state = {
  step: 1,
  theme: null,
  concern: '',
  cards: [],
  draw: [],
  picked: 0,
  answers: [],
  createdAt: null,
  recordId: null,
  final: null,
  fromHistory: false,
  qIndex: 0
};

/* ---------------- storage ---------------- */
function loadHistory() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch { return []; }
}
function saveHistory(arr) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(arr.slice(0, MAX_HISTORY))); }
  catch (e) { console.warn('저장 실패', e); }
}

/* ---------------- toast ---------------- */
let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('is-on'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('is-on');
    setTimeout(() => { el.hidden = true; }, 300);
  }, 2400);
}

/* ---------------- view / step ---------------- */
function showView(name) {
  const home = $('#view-home');
  const consult = $('#view-consult');
  home.hidden = name !== 'home';
  consult.hidden = name !== 'consult';
  home.classList.toggle('is-active', name === 'home');
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

function goStep(n) {
  state.step = n;
  $$('.panel-step').forEach(p => { p.hidden = Number(p.dataset.step) !== n; });
  $$('#stepper li').forEach(li => {
    const s = Number(li.dataset.step);
    li.classList.toggle('is-active', s === n);
    li.classList.toggle('is-done', s < n);
  });
  const active = $(`.panel-step[data-step="${n}"]`);
  if (active) active.scrollIntoView({ block: 'start', behavior: 'smooth' });
  $('#stepper').setAttribute('aria-label', `상담 진행 ${n}단계`);
}

/* ---------------- home ---------------- */
function paintFloatCards() {
  const map = { star: 'major-17', moon: 'major-18', sun: 'major-19' };
  $$('.float-card').forEach(el => {
    const card = getCard(map[el.dataset.art]);
    el.innerHTML = cardSVG(card);
  });
}

/* ---------------- step 1 ---------------- */
function selectTheme(theme) {
  state.theme = theme;
  $$('.theme-card').forEach(b => b.setAttribute('aria-checked', String(b.dataset.theme === theme)));
  $('#to-step-2').disabled = false;
  $('#s1-hint').textContent = `${THEMES[theme].ko} 상담으로 진행합니다. 고민을 적으면 리딩이 더 구체해집니다.`;
  renderQuickChips(theme);
}

function renderQuickChips(theme) {
  const box = $('#quick-chips');
  box.innerHTML = '';
  THEMES[theme].prompts.forEach(text => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = text;
    b.addEventListener('click', () => {
      const ta = $('#concern');
      ta.value = text;
      ta.dispatchEvent(new Event('input'));
      $$('.chip', box).forEach(c => c.classList.remove('is-picked'));
      b.classList.add('is-picked');
    });
    box.appendChild(b);
  });
}

/* ---------------- step 2 ---------------- */
function resetDeckUI() {
  state.draw = [];
  state.picked = 0;
  state.cards = [];
  $('#deck-stack').hidden = false;
  $('#deck-stack').classList.remove('is-shuffling');
  $('#deck-fan').hidden = true;
  $('#deck-fan').innerHTML = '';
  $('#shuffle-btn').hidden = false;
  $('#shuffle-btn').disabled = false;
  $('#reveal-btn').hidden = true;
  $('#reveal-btn').disabled = true;
  $('#redraw-btn').hidden = true;
  $('#shuffle-status').textContent = '카드가 준비되었습니다. 78장을 섞어 주세요.';
  $('#s2-hint').textContent = '셔플 후 카드가 펼쳐집니다.';
  $$('.slot').forEach((slot, i) => {
    const frame = $('.slot-frame', slot);
    frame.dataset.empty = 'true';
    frame.classList.remove('is-flipping');
    frame.innerHTML = `<span class="slot-hint">${['한 장', '두 번째', '세 번째'][i]}</span>`;
    const name = $('.pc-name', slot);
    if (name) name.textContent = '';
  });
}

function startShuffle() {
  const stack = $('#deck-stack');
  const btn = $('#shuffle-btn');
  if (btn.disabled) return;
  btn.disabled = true;
  $('#s2-hint').textContent = '78장을 섞는 중입니다…';
  $('#shuffle-status').textContent = '카드가 섞이고 있습니다…';
  stack.classList.add('is-shuffling');

  setTimeout(() => {
    stack.classList.remove('is-shuffling');
    stack.hidden = true;
    state.draw = drawThree();
    $('#deck-fan').hidden = false;
    buildFan();
    btn.hidden = true;
    $('#redraw-btn').hidden = false;
    $('#shuffle-status').textContent = '펼쳐진 카드 중 세 장을 골라 주세요.';
    $('#s2-hint').textContent = '현재 상황 · 핵심 변수 · 행동 조언 순서로 놓입니다.';
  }, 1500);
}

function buildFan() {
  const fan = $('#deck-fan');
  fan.innerHTML = '';
  const n = 21;
  fan.style.setProperty('--cols', 7);

  for (let i = 0; i < n; i++) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fan-card';
    b.style.setProperty('--i', i);
    b.style.setProperty('--r', `${((i * 37) % 6) - 2.5}deg`);
    b.style.setProperty('--dy', `${((i * 53) % 5) - 2}px`);
    b.style.animationDelay = `${i * 16}ms`;
    b.setAttribute('aria-label', `카드 ${i + 1} 뽑기`);
    b.innerHTML = cardBackSVG();
    b.addEventListener('click', () => pickCard(b));
    fan.appendChild(b);
  }
}

function pickCard(btn) {
  if (state.picked >= 3 || btn.classList.contains('is-picked')) return;
  btn.classList.add('is-picked');
  const ghost = btn;
  setTimeout(() => {
    ghost.remove();
    const left = $('#deck-fan').querySelectorAll('.fan-card').length;
    $('#deck-fan').style.setProperty('--cols', Math.max(4, Math.ceil(left / 3)));
  }, 240);
  const picked = state.draw[state.picked];
  state.cards[state.picked] = picked;
  renderSlot(state.picked, picked);
  state.picked++;
  $('#shuffle-status').textContent = `세 장 중 ${state.picked}장을 놓았습니다.`;

  if (state.picked === 3) {
    $('#reveal-btn').disabled = false;
    $('#reveal-btn').hidden = false;
    $('#shuffle-status').textContent = '세 장이 모두 놓였습니다. 카드를 펼쳐 읽어 보세요.';
    $('#s2-hint').textContent = '카드를 다시 뽑으려면 아래 버튼을 눌러 주세요.';
    $$('.fan-card').forEach(c => { c.style.pointerEvents = 'none'; });
  }
}

function renderSlot(i, picked) {
  const slot = $(`.slot[data-slot="${i}"]`);
  const frame = $('.slot-frame', slot);
  frame.dataset.empty = 'false';
  frame.innerHTML = `<div class="tarot-card${picked.reversed ? ' reversed' : ''}">${cardSVG(picked.card, { reversed: picked.reversed })}</div>`;
  frame.classList.remove('is-flipping');
  void frame.offsetWidth;
  frame.classList.add('is-flipping');

  let name = $('.pc-name', slot);
  if (!name) {
    name = document.createElement('span');
    name.className = 'pc-name';
    slot.appendChild(name);
  }
  name.textContent = `${picked.card.nameKo} · ${picked.reversed ? '역방향' : '정방향'}`;
}

/* ---------------- step 3 ---------------- */
function renderStep3() {
  const readings = buildCardReadings(state);
  $('#card-readings').innerHTML = readings.map(r => `
    <article class="reading-item">
      <div class="mini-card">
        <div class="tarot-card${r.reversed ? ' reversed' : ''}">${cardSVG(getCard(r.cardId), { reversed: r.reversed })}</div>
      </div>
      <div class="reading-body">
        <div class="reading-top">
          <span class="pos-label">${esc(r.positionLabel)}</span>
          <span class="reading-name">${esc(r.nameKo)}</span>
          <span class="orient-badge${r.reversed ? ' is-rev' : ''}">${esc(r.reversed ? '역방향' : '정방향')}</span>
        </div>
        <div class="reading-kw">${r.keywords.map(k => `<span class="kw">${esc(k)}</span>`).join('')}</div>
        <p class="reading-text">${esc(r.text)}</p>
        <p class="reading-counsel">${esc(r.counsel)}</p>
      </div>
    </article>`).join('');

  $('#dialogue').innerHTML = '';
  state.qIndex = 0;
  $('#to-step-4').hidden = true;
  $('#answer-box').hidden = false;
  $('#s3-hint').textContent = '첫 질문에 답하면 다음 질문이 열립니다.';

  addBubble('therapist', '세 장을 읽었습니다. 카드가 말한 것을 바탕으로 세 가지만 여쭤볼게요. 정답은 없으니 편하게 골라 주세요.');
  askQuestion(0);
}

function addBubble(kind, html, isQuestion = false) {
  const wrap = document.createElement('div');
  wrap.className = `dlg ${kind}`;
  wrap.innerHTML = `<div class="dlg-who">${kind === 'therapist' ? 'LUPIN' : '나'}</div>
    <div class="dlg-bubble${isQuestion ? ' dlg-question' : ''}">${html}</div>`;
  $('#dialogue').appendChild(wrap);
  wrap.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  return wrap;
}

function askQuestion(i) {
  const q = QUESTIONS[state.theme][i];
  if (!q) return;
  state.qIndex = i;
  addBubble('therapist', esc(q.text), true);

  const chips = $('#answer-chips');
  chips.innerHTML = '';
  q.options.forEach((opt, idx) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = opt.label;
    b.addEventListener('click', () => answerQuestion(opt.label, idx));
    chips.appendChild(b);
  });

  const box = $('#answer-box');
  box.hidden = false;
  const input = $('#answer-input');
  input.value = '';
  input.placeholder = i === 2 ? '직접 적어도 좋습니다 (선택)' : '직접 적어도 좋습니다 (선택)';
  $('#s3-hint').textContent = `질문 ${i + 1} / 3`;
}

function answerQuestion(label, idx) {
  const i = state.qIndex;
  const q = QUESTIONS[state.theme][i];
  const answer = {
    question: q.text,
    label,
    custom: idx === -1,
    scaleIndex: i === 2 ? (idx >= 0 ? idx : inferScale(label)) : null
  };
  state.answers[i] = answer;

  addBubble('user', esc(label));
  $('#answer-chips').innerHTML = '';
  $('#answer-box').hidden = true;

  const reflection = buildReflection(state, i, answer);
  addBubble('therapist', esc(reflection));

  if (i < 2) {
    setTimeout(() => {
      $('#answer-box').hidden = false;
      askQuestion(i + 1);
    }, 420);
  } else {
    $('#to-step-4').hidden = false;
    $('#s3-hint').textContent = '세 번의 답변이 모두 기록되었습니다. 종합 리딩을 확인하세요.';
    setTimeout(() => $('#to-step-4').scrollIntoView({ block: 'center', behavior: 'smooth' }), 200);
  }
}

function inferScale(text) {
  const t = String(text);
  if (/전문|상담|병원|치료/.test(t)) return 3;
  if (/만나|사람|모임|대화|제안/.test(t)) return 2;
  if (/반나절|하루|쉬|휴식/.test(t)) return 1;
  return 0;
}

/* ---------------- step 4 ---------------- */
/* AI 프록시가 없거나 응답이 실패하면 조용히 로컬 78장 엔진 리딩을 쓴다. */
let finishing = false;

async function finishReading() {
  if (finishing) return;
  finishing = true;

  const btn = $('#to-step-4');
  const btnLabel = btn.textContent;
  const hint = $('#s3-hint');

  try {
    state.createdAt = state.createdAt || Date.now();
    const final = buildFinal(state);
    let aiInfo = { source: 'local', model: null };

    const probe = await probeAI();
    if (probe.available && probe.configured) {
      btn.disabled = true;
      btn.textContent = 'AI 리딩 받는 중…';
      hint.textContent = 'AI 상담사의 문장을 정리하고 있습니다…';

      const ai = await generateWithAI({
        theme: state.theme,
        concern: state.concern,
        cards: buildCardReadings(state),
        answers: state.answers.map(a => ({ question: a.question, answer: a.label })),
        final
      });

      if (ai) {
        mergeAI(final, ai.reading);
        aiInfo = { source: 'ai', model: ai.model };
      } else {
        hint.textContent = 'AI 응답이 지연되어 78장 카드 엔진 리딩으로 보여드립니다.';
      }
    }

    final.aiSource = aiInfo.source;
    final.aiModel = aiInfo.model;
    state.final = final;
    state.fromHistory = false;
    goStep(4);
    renderFinal(final);
    saveRecord();
    if (aiInfo.source === 'ai') toast('AI 상담사의 리딩이 도착했습니다');
  } finally {
    finishing = false;
    btn.disabled = false;
    btn.textContent = btnLabel;
  }
}

function mergeAI(final, ai) {
  if (Array.isArray(ai.overview) && ai.overview.length) final.paragraphs = ai.overview;
  if (typeof ai.pull === 'string' && ai.pull.trim()) final.pull = ai.pull.trim();
  if (typeof ai.headline === 'string' && ai.headline.trim()) final.headline = ai.headline.trim();
  if (typeof ai.oneLine === 'string' && ai.oneLine.trim()) final.oneLine = ai.oneLine.trim();
  if (ai.perspectives) {
    for (const k of ['love', 'work', 'mind']) {
      const p = ai.perspectives[k];
      if (!p) continue;
      if (p.headline) final.perspectives[k].headline = p.headline;
      if (p.lead) final.perspectives[k].lead = p.lead;
      if (p.takeaway) final.perspectives[k].takeaway = p.takeaway;
    }
  }
  if (Array.isArray(ai.actions) && ai.actions.length >= 3) {
    final.actions = ai.actions.slice(0, 3).map(a => ({ title: a.title || '행동', detail: a.detail || '' }));
  }
}

function renderAIStatus(final) {
  const el = $('#ai-badge');
  if (!el) return;
  const isAI = final.aiSource === 'ai';
  el.hidden = false;
  el.classList.toggle('is-ai', isAI);
  el.classList.toggle('is-local', !isAI);
  el.textContent = isAI ? '✨ AI 상담사 실시간 리딩' : '78장 카드 엔진 리딩';
  el.title = isAI
    ? `OpenAI ${final.aiModel || 'AI'} 응답으로 생성한 리딩입니다.`
    : 'AI 프록시가 연결되지 않아 로컬 78장 엔진으로 읽었습니다.';
}

function renderFinal(final) {
  renderAIStatus(final);
  $('#final-meta').innerHTML = `${esc(final.themeKo)} 상담 · ${esc(formatDate(final.createdAt))}` +
    (final.concern ? `<br /><span class="final-q">“${esc(final.concern)}”</span>` : '');
  $('#s4-title').textContent = final.headline;

  $('#final-cards').innerHTML = final.cards.map(c => {
    const card = getCard(c.cardId);
    return `<div class="final-card-item">
      <span class="fc-pos">${esc(c.position)}</span>
      <div class="tarot-card${c.reversed ? ' reversed' : ''}">${cardSVG(card, { reversed: c.reversed })}</div>
      <span class="fc-name">${esc(c.nameKo)}<span>${esc(c.reversed ? '역방향' : '정방향')}<em class="fc-en"> · ${esc(c.nameEn)}</em></span></span>
    </div>`;
  }).join('');

  $('#overview').innerHTML = `<h3>종합 리딩</h3>` +
    final.paragraphs.map(p => `<p>${esc(p)}</p>`).join('') +
    `<div class="pull">${esc(final.pull)}</div>`;

  renderLens(final, state.theme);
  $$('.lens-tabs button').forEach(b => {
    const on = b.dataset.lens === state.theme;
    b.setAttribute('aria-selected', String(on));
    b.tabIndex = on ? 0 : -1;
  });
  $('#lens-panel').setAttribute('aria-labelledby', `tab-${state.theme}`);

  $('#action-list').innerHTML = final.actions.map(a =>
    `<li><strong>${esc(a.title)}</strong><span>${esc(a.detail)}</span></li>`).join('');

  renderSummaryCard(final);
  $('#save-state').textContent = state.fromHistory ? '저장된 상담을 다시 열었습니다' : '상담 기록에 저장되었습니다';
}

function renderLens(final, lens) {
  const p = final.perspectives[lens];
  const panel = $('#lens-panel');
  panel.innerHTML = `
    <h4>${esc(p.headline)}</h4>
    <p class="lens-lead">${esc(p.lead)}</p>
    <dl>
      ${p.items.map(it => `<div class="lens-item"><dt>${esc(it.position)} · ${esc(it.card)} <span>${esc(it.orient)}</span></dt><dd>${esc(it.text)}</dd></div>`).join('')}
    </dl>
    <p class="lens-takeaway">${esc(p.takeaway)}</p>`;
  panel.setAttribute('aria-labelledby', `tab-${lens}`);
}

function renderSummaryCard(final) {
  const d = new Date(final.createdAt);
  const date = `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`;
  $('#summary-card').innerHTML = `
    <p class="sc-brand">LUPIN TAROT · READING SUMMARY</p>
    <p class="sc-title">${esc(final.themeKo)} 리딩</p>
    <p class="sc-line">${esc(final.oneLine)}</p>
    <div class="sc-cards">${final.cards.map(c => `<span>${esc(c.position)} · ${esc(c.nameKo)} ${c.reversed ? '역' : '정'}</span>`).join('')}</div>
    <ul class="sc-actions">${final.actions.map(a => `<li>${esc(a.title)} — ${esc(a.detail)}</li>`).join('')}</ul>
    <p class="sc-meta">${esc(date)} · ${esc(final.concern || '질문을 적지 않은 상담')} · 기록은 이 브라우저에만 저장됩니다.</p>`;
}

/* ---------------- history ---------------- */
function saveRecord() {
  const final = state.final;
  if (!final) return;
  const rec = {
    id: state.recordId || `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    createdAt: state.createdAt,
    theme: state.theme,
    themeKo: final.themeKo,
    concern: state.concern,
    answers: state.answers.map(a => ({ question: a.question, label: a.label, custom: !!a.custom })),
    final
  };
  state.recordId = rec.id;
  const list = loadHistory().filter(r => r.id !== rec.id);
  list.unshift(rec);
  saveHistory(list);
  updateHistoryCount();
  renderHistoryList();
}

function updateHistoryCount() {
  const n = loadHistory().length;
  const badge = $('#history-count');
  badge.textContent = n;
  badge.hidden = n === 0;
  $('#resume-btn').hidden = n === 0;
}

function renderHistoryList() {
  const list = loadHistory();
  const box = $('#history-list');
  if (!list.length) {
    box.innerHTML = '<p class="empty-state">아직 저장된 상담이 없습니다.<br />첫 상담을 마치면 이곳에 기록이 남습니다.</p>';
    return;
  }
  box.innerHTML = '';
  list.forEach(rec => {
    const item = document.createElement('div');
    item.className = 'hist-item';
    const cards = (rec.final?.cards || []).map(c => `${c.nameKo}${c.reversed ? '역' : '정'}`).join(' · ');
    item.innerHTML = `
      <button class="hist-open" type="button">
        <div class="hist-top"><span class="hist-theme">${esc(rec.themeKo)}</span><span class="hist-date">${esc(formatDate(rec.createdAt))}</span></div>
        <p class="hist-q">${esc(rec.concern || '질문을 적지 않은 상담')}</p>
        <p class="hist-cards">${esc(cards)}</p>
      </button>
      <button class="hist-del" type="button" aria-label="이 상담 기록 삭제" title="삭제">
        <svg viewBox="0 0 24 24" width="15" height="15"><path d="M5 7h14M9 7V5h6v2M7 7l1 12h8l1-12M10 11v5M14 11v5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>
      </button>`;
    $('.hist-open', item).addEventListener('click', () => openRecord(rec));
    $('.hist-del', item).addEventListener('click', () => deleteRecord(rec.id));
    box.appendChild(item);
  });
}

function openRecord(rec) {
  state.theme = rec.theme;
  state.concern = rec.concern || '';
  state.createdAt = rec.createdAt;
  state.answers = rec.answers || [];
  state.cards = (rec.final?.cards || []).map((c, i) => ({ card: getCard(c.cardId), reversed: c.reversed, position: i }));
  state.final = rec.final;
  state.recordId = rec.id;
  state.fromHistory = true;
  closeHistory();
  showView('consult');
  goStep(4);
  renderFinal(rec.final);
  $('#save-state').textContent = '저장된 상담을 다시 열었습니다';
}

function deleteRecord(id) {
  if (!window.confirm('이 상담 기록을 삭제할까요? 삭제하면 되돌릴 수 없습니다.')) return;
  saveHistory(loadHistory().filter(r => r.id !== id));
  updateHistoryCount();
  renderHistoryList();
  toast('상담 기록을 삭제했습니다');
}

function openHistory() {
  const panel = $('#history-panel');
  panel.hidden = false;
  panel.setAttribute('aria-hidden', 'false');
  $('#drawer-backdrop').hidden = false;
  document.body.classList.add('no-scroll');
  $('#nav-history').setAttribute('aria-expanded', 'true');
  renderHistoryList();
  requestAnimationFrame(() => $('#close-history').focus());
}

function closeHistory() {
  const panel = $('#history-panel');
  panel.hidden = true;
  panel.setAttribute('aria-hidden', 'true');
  $('#drawer-backdrop').hidden = true;
  document.body.classList.remove('no-scroll');
  $('#nav-history').setAttribute('aria-expanded', 'false');
}

/* ---------------- new consult ---------------- */
function startNewConsult() {
  state.theme = null;
  state.concern = '';
  state.cards = [];
  state.draw = [];
  state.picked = 0;
  state.answers = [];
  state.createdAt = null;
  state.recordId = null;
  state.final = null;
  state.fromHistory = false;

  $$('.theme-card').forEach(b => b.setAttribute('aria-checked', 'false'));
  $('#concern').value = '';
  $('#concern-count').textContent = '0 / 400';
  $('#quick-chips').innerHTML = '';
  $('#to-step-2').disabled = true;
  $('#s1-hint').textContent = '주제를 고르면 다음으로 넘어갈 수 있습니다.';
  resetDeckUI();
  $('#dialogue').innerHTML = '';
  $('#answer-chips').innerHTML = '';
  $('#answer-box').hidden = false;

  closeHistory();
  showView('consult');
  goStep(1);
}

/* ---------------- copy ---------------- */
async function copySummary() {
  if (!state.final) return;
  const text = summaryText(state.final);
  try {
    await navigator.clipboard.writeText(text);
    toast('상담 요약을 복사했습니다');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast('상담 요약을 복사했습니다'); }
    catch { toast('복사할 수 없습니다. 직접 선택해 주세요.'); }
    ta.remove();
  }
}

/* ---------------- bind ---------------- */
function bind() {
  $('#start-btn').addEventListener('click', () => { showView('consult'); goStep(1); });
  $('#nav-new').addEventListener('click', startNewConsult);
  $('#new-consult').addEventListener('click', startNewConsult);
  $('#nav-history').addEventListener('click', () => {
    if ($('#history-panel').hidden) openHistory(); else closeHistory();
  });
  $('#open-history').addEventListener('click', openHistory);
  $('#close-history').addEventListener('click', closeHistory);
  $('#drawer-backdrop').addEventListener('click', closeHistory);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !$('#history-panel').hidden) closeHistory();
  });

  $$('.theme-card').forEach(b => b.addEventListener('click', () => selectTheme(b.dataset.theme)));

  $('#concern').addEventListener('input', e => {
    state.concern = e.target.value.trim();
    $('#concern-count').textContent = `${e.target.value.length} / 400`;
  });

  $('#to-step-2').addEventListener('click', () => {
    if (!state.theme) return;
    goStep(2);
    resetDeckUI();
    const snippet = state.concern ? ` · “${state.concern.slice(0, 28)}${state.concern.length > 28 ? '…' : ''}”` : '';
    $('#s2-sub').textContent = `${THEMES[state.theme].ko} 상담${snippet} — 현재 상황 · 핵심 변수 · 행동 조언 순서로 세 장을 놓습니다.`;
  });

  $('#shuffle-btn').addEventListener('click', startShuffle);
  $('#redraw-btn').addEventListener('click', () => {
    resetDeckUI();
    startShuffle();
  });
  $('#reveal-btn').addEventListener('click', () => {
    if (state.picked < 3) return;
    goStep(3);
    renderStep3();
  });
  $('#to-step-4').addEventListener('click', finishReading);

  $('#answer-form').addEventListener('submit', e => {
    e.preventDefault();
    const v = $('#answer-input').value.trim();
    if (!v) return;
    answerQuestion(v, -1);
  });

  $('#copy-summary').addEventListener('click', copySummary);

  $('#clear-history').addEventListener('click', () => {
    if (!loadHistory().length) { toast('삭제할 기록이 없습니다'); return; }
    if (!window.confirm('저장된 상담 기록을 모두 삭제할까요? 되돌릴 수 없습니다.')) return;
    saveHistory([]);
    updateHistoryCount();
    renderHistoryList();
    toast('모든 상담 기록을 삭제했습니다');
  });

  $$('.lens-tabs button').forEach(b => {
    b.addEventListener('click', () => {
      if (!state.final) return;
      $$('.lens-tabs button').forEach(x => {
        const on = x === b;
        x.setAttribute('aria-selected', String(on));
        x.tabIndex = on ? 0 : -1;
      });
      renderLens(state.final, b.dataset.lens);
    });
    b.addEventListener('keydown', e => {
      const tabs = $$('.lens-tabs button');
      const i = tabs.indexOf(b);
      let next = null;
      if (e.key === 'ArrowRight') next = tabs[(i + 1) % tabs.length];
      if (e.key === 'ArrowLeft') next = tabs[(i - 1 + tabs.length) % tabs.length];
      if (next) { e.preventDefault(); next.focus(); next.click(); }
    });
  });

  $('#resume-btn').addEventListener('click', () => {
    const list = loadHistory();
    if (list.length) openRecord(list[0]);
  });

  window.addEventListener('resize', () => {
    if (!$('#deck-fan').hidden && state.picked < 3) buildFan();
  });
}

/* ---------------- init ---------------- */
paintFloatCards();
bind();
updateHistoryCount();
renderHistoryList();
