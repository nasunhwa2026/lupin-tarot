/* =========================================================
   art.js — 78장 카드의 커스텀 SVG 아트워크
   메이저 22장은 상징 글리프, 마이너 56장은 슈트 엠블럼 + 핍 배열 + 코트 실루엣
   ========================================================= */

const GOLD = '#e6c78d';
const GOLD_DIM = '#a8823f';
const CREAM = '#f7eddd';

const SUITS = {
  wands:     { key:'wands',     ko:'완드', en:'WANDS',     color:'#e2a765', dim:'#8a5a2c', tint:'#3a2018', element:'불' },
  cups:      { key:'cups',      ko:'컵',   en:'CUPS',      color:'#a9c2e2', dim:'#4a6484', tint:'#182438', element:'물' },
  swords:    { key:'swords',    ko:'소드', en:'SWORDS',    color:'#d3dcea', dim:'#5d6b82', tint:'#1c2130', element:'공기' },
  pentacles: { key:'pentacles', ko:'펜타클', en:'PENTACLES', color:'#c3d29a', dim:'#5d6f3c', tint:'#1e2a18', element:'흙' }
};

const r2 = n => Math.round(n * 100) / 100;

/* ---------- primitives ---------- */
function starPath(cx, cy, r, points = 8, inner = 0.42, rot = -Math.PI / 2) {
  let d = '';
  for (let i = 0; i < points * 2; i++) {
    const rad = i % 2 === 0 ? r : r * inner;
    const a = rot + (i * Math.PI) / points;
    d += (i === 0 ? 'M' : 'L') + r2(cx + Math.cos(a) * rad) + ' ' + r2(cy + Math.sin(a) * rad);
  }
  return d + 'Z';
}
function rays(cx, cy, r1, r2_, n = 12, color = GOLD, w = 1, op = 0.75, offset = 0) {
  let s = '';
  for (let i = 0; i < n; i++) {
    const a = offset + (i * Math.PI * 2) / n;
    s += `<line x1="${r2(cx + Math.cos(a) * r1)}" y1="${r2(cy + Math.sin(a) * r1)}" x2="${r2(cx + Math.cos(a) * r2_)}" y2="${r2(cy + Math.sin(a) * r2_)}" stroke="${color}" stroke-width="${w}" opacity="${op}" stroke-linecap="round"/>`;
  }
  return s;
}
function dotfield(seed, w = 240, h = 400, n = 16) {
  let s = '', x = seed * 9301 + 49297;
  const rnd = () => { x = (x * 9301 + 49297) % 233280; return x / 233280; };
  for (let i = 0; i < n; i++) {
    const cx = 16 + rnd() * (w - 32), cy = 16 + rnd() * (h - 32), rad = rnd() * 0.9 + 0.3;
    s += `<circle cx="${r2(cx)}" cy="${r2(cy)}" r="${r2(rad)}" fill="${CREAM}" opacity="${r2(0.06 + rnd() * 0.16)}"/>`;
  }
  return s;
}

/* ---------- suit emblems (centered on 0,0 in local units, height ~90) ---------- */
function emblem(suit, scale = 1, color) {
  const c = color || SUITS[suit].color;
  const g = `<g transform="scale(${scale})" fill="none" stroke="${c}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">`;
  if (suit === 'wands') {
    return g + `
      <line x1="0" y1="46" x2="0" y2="-28"/>
      <path d="M0 -28c-7-8-8-16-2-23 4 6 5 13 2 23z" fill="${c}" fill-opacity=".22"/>
      <path d="M0 -6c-9-3-13-10-11-18 8 2 12 9 11 18zM0 14c9-3 13-10 11-18-8 2-12 9-11 18z" fill="${c}" fill-opacity=".16"/>
      <path d="M-2 46h4"/>
    </g>`;
  }
  if (suit === 'cups') {
    return g + `
      <path d="M-21 -30h42c0 22-8 34-21 40-13-6-21-18-21-40z" fill="${c}" fill-opacity=".12"/>
      <path d="M-21 -30h42c0 22-8 34-21 40-13-6-21-18-21-40z"/>
      <path d="M-25 -30h50"/>
      <line x1="0" y1="10" x2="0" y2="34"/>
      <path d="M-14 42h28c0 4-6 6-14 6s-14-2-14-6z" fill="${c}" fill-opacity=".14"/>
      <path d="M-14 42h28"/>
      <path d="M-12 -22c3-4 8-5 12-5" opacity=".5"/>
    </g>`;
  }
  if (suit === 'swords') {
    return g + `
      <path d="M0 -46l7 12v40l-7 10-7-10v-40z" fill="${c}" fill-opacity=".16"/>
      <path d="M0 -46l7 12v40l-7 10-7-10v-40z"/>
      <line x1="-17" y1="8" x2="17" y2="8"/>
      <line x1="0" y1="18" x2="0" y2="42"/>
      <circle cx="0" cy="45" r="3" fill="${c}" fill-opacity=".5"/>
    </g>`;
  }
  /* pentacles */
  return g + `
    <circle cx="0" cy="0" r="40" fill="${c}" fill-opacity=".08"/>
    <circle cx="0" cy="0" r="40"/>
    <circle cx="0" cy="0" r="33" opacity=".55"/>
    <path d="${starPath(0, 0, 30, 5, 0.382)}" fill="${c}" fill-opacity=".14"/>
    <path d="${starPath(0, 0, 30, 5, 0.382)}"/>
  </g>`;
}

/* ---------- pips ---------- */
const PIP_LAYOUT = {
  1:  [[80, 100, 2.0]],
  2:  [[80, 52, .95], [80, 148, .95]],
  3:  [[80, 44, .9], [80, 100, .9], [80, 156, .9]],
  4:  [[46, 58, .9], [114, 58, .9], [46, 142, .9], [114, 142, .9]],
  5:  [[44, 52, .8], [116, 52, .8], [80, 100, .8], [44, 148, .8], [116, 148, .8]],
  6:  [[44, 48, .8], [116, 48, .8], [44, 100, .8], [116, 100, .8], [44, 152, .8], [116, 152, .8]],
  7:  [[44, 44, .72], [116, 44, .72], [44, 92, .72], [116, 92, .72], [44, 140, .72], [116, 140, .72], [80, 168, .72]],
  8:  [[44, 42, .68], [116, 42, .68], [44, 88, .68], [116, 88, .68], [44, 134, .68], [116, 134, .68], [80, 64, .68], [80, 160, .68]],
  9:  [[42, 46, .62], [80, 46, .62], [118, 46, .62], [42, 100, .62], [80, 100, .62], [118, 100, .62], [42, 154, .62], [80, 154, .62], [118, 154, .62]],
  10: [[42, 40, .58], [80, 40, .58], [118, 40, .58], [42, 92, .58], [118, 92, .58], [42, 144, .58], [80, 144, .58], [118, 144, .58], [80, 66, .58], [80, 118, .58]]
};

/* ---------- court figures ---------- */
function courtFigure(suit, rank) {
  const c = SUITS[suit].color;

  const crown = rank >= 13
    ? `<path d="M-20 -36l4-13 8 8 8-15 8 15 8-8 4 13z" fill="${c}" fill-opacity=".2"/>
       <line x1="-20" y1="-36" x2="20" y2="-36"/><circle cx="0" cy="-52" r="2.2" fill="${c}"/>`
    : '';

  const prop = rank === 11
    ? `<line x1="27" y1="-32" x2="27" y2="40"/><path d="M27 -32h17l-4 7 4 7H27"/>`
    : rank === 12
      ? `<line x1="35" y1="40" x2="21" y2="-46"/><path d="M21 -46l7 4M21 -46l-1 8"/>`
      : rank === 13
        ? `<line x1="-28" y1="-22" x2="-28" y2="40"/><circle cx="-28" cy="-29" r="5.5"/><circle cx="-28" cy="-29" r="1.6" fill="${c}"/>`
        : `<line x1="30" y1="-38" x2="30" y2="40"/><circle cx="30" cy="-45" r="4.6"/><path d="M25 -45h10"/>`;

  const figure = `
    <circle cx="0" cy="-26" r="8.6" fill="${c}" fill-opacity=".12"/>
    <path d="M-16 -18c-9 4-13 13-13 24l-4 34h66l-4-34c0-11-4-20-13-24-5 6-11 9-16 9s-11-3-16-9z" fill="${c}" fill-opacity=".13"/>
    <path d="M-24 10h48" opacity=".45"/><path d="M-29 40h58" opacity=".45"/>
    ${crown}`;

  return `<g fill="none" stroke="${c}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    ${prop}${figure}
    <g transform="translate(0,6) scale(.26)">${emblem(suit, 1)}</g>
  </g>`;
}

/* ---------- major arcana glyphs (viewBox 160x200) ---------- */
const MAJOR_GLYPHS = {
  0: () => `
    ${rays(122, 42, 15, 24, 12, GOLD, 1, .55)}
    <circle cx="122" cy="42" r="11" fill="${GOLD}" fill-opacity=".18" stroke="${GOLD}" stroke-width="1.4"/>
    <path d="M18 168h58l16 14" stroke="${GOLD}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    <path d="M28 168c0-10 6-18 14-22M44 168c0-6 4-12 9-14" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".7"/>
    <circle cx="103" cy="120" r="7" fill="none" stroke="${GOLD}" stroke-width="1.6"/>
    <path d="M103 127v28l-9 18M103 155l9 18M103 133l-13 8M103 133l13 8" stroke="${GOLD}" stroke-width="1.6" fill="none" stroke-linecap="round"/>
    <circle cx="122" cy="142" r="6" fill="none" stroke="${GOLD_DIM}" stroke-width="1.4"/>
    <path d="M128 138c4-2 7-1 8 2" stroke="${GOLD_DIM}" stroke-width="1.2" fill="none"/>
    <path d="M62 60c8-6 18-8 28-6M56 74c6-5 13-7 20-6" stroke="${GOLD}" stroke-width="1" fill="none" opacity=".45"/>
    <path d="M20 96c10-4 18-2 24 4M20 108c8-2 14-1 19 3" stroke="${GOLD}" stroke-width="1" fill="none" opacity=".3"/>`,

  1: () => `
    <path d="M80 38c-10 0-16 7-16 14 0 10 12 14 16 22 4-8 16-12 16-22 0-7-6-14-16-14z" fill="none" stroke="${GOLD}" stroke-width="1.5"/>
    <path d="M80 52c-6 0-10 4-10 8 0 6 7 8 10 13 3-5 10-7 10-13 0-4-4-8-10-8z" fill="${GOLD}" fill-opacity=".16"/>
    <line x1="80" y1="74" x2="80" y2="104" stroke="${GOLD}" stroke-width="1.2" opacity=".6"/>
    <line x1="112" y1="42" x2="112" y2="120" stroke="${GOLD}" stroke-width="1.6"/>
    <circle cx="112" cy="37" r="4" fill="${GOLD}" fill-opacity=".5" stroke="${GOLD}" stroke-width="1.2"/>
    <line x1="24" y1="146" x2="136" y2="146" stroke="${GOLD}" stroke-width="1.6"/>
    <path d="M30 146v22M54 146v22M106 146v22M130 146v22" stroke="${GOLD_DIM}" stroke-width="1" opacity=".7"/>
    <g transform="translate(52,128) scale(.28)">${emblem('cups', 1)}</g>
    <g transform="translate(80,128) scale(.28)">${emblem('swords', 1)}</g>
    <g transform="translate(108,128) scale(.24)">${emblem('pentacles', 1)}</g>
    <path d="M40 96c6-10 12-14 20-16M100 96c-6-10-12-14-20-16" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".35"/>`,

  2: () => `
    <rect x="26" y="46" width="16" height="132" fill="${GOLD}" fill-opacity=".06" stroke="${GOLD_DIM}" stroke-width="1.2"/>
    <rect x="118" y="46" width="16" height="132" fill="${GOLD}" fill-opacity=".06" stroke="${GOLD_DIM}" stroke-width="1.2"/>
    <rect x="22" y="40" width="24" height="8" fill="none" stroke="${GOLD}" stroke-width="1.2"/>
    <rect x="114" y="40" width="24" height="8" fill="none" stroke="${GOLD}" stroke-width="1.2"/>
    <path d="M80 52a26 26 0 1 0 0 52 20 20 0 1 1 0-52z" fill="${GOLD}" fill-opacity=".18" stroke="${GOLD}" stroke-width="1.3"/>
    <path d="M36 120h88M36 128h88M36 136h88" stroke="${GOLD}" stroke-width=".9" opacity=".4"/>
    <path d="M52 164c8-6 20-6 28 0 8 6 20 6 28 0" stroke="${GOLD}" stroke-width="1.2" fill="none" opacity=".6"/>
    <path d="M62 96c8 4 28 4 36 0" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".5"/>
    <circle cx="80" cy="104" r="2" fill="${GOLD}" opacity=".8"/>`,

  3: () => `
    ${rays(80, 66, 18, 27, 12, GOLD, .9, .45)}
    <path d="M62 52c4-6 10-10 18-10s14 4 18 10" fill="none" stroke="${GOLD}" stroke-width="1.3"/>
    <circle cx="80" cy="40" r="3.4" fill="${GOLD}" fill-opacity=".7"/>
    <circle cx="80" cy="112" r="22" fill="none" stroke="${GOLD}" stroke-width="1.5"/>
    <line x1="80" y1="134" x2="80" y2="176" stroke="${GOLD}" stroke-width="1.5"/>
    <line x1="63" y1="150" x2="97" y2="150" stroke="${GOLD}" stroke-width="1.5"/>
    <circle cx="80" cy="112" r="6" fill="${GOLD}" fill-opacity=".25"/>
    <path d="M34 168c0-22 4-36 8-44M126 168c0-22-4-36-8-44" stroke="${GOLD_DIM}" stroke-width="1.1" fill="none" opacity=".65"/>
    <path d="M34 150l-5-9M34 158l-6-8M126 150l5-9M126 158l6-8" stroke="${GOLD_DIM}" stroke-width="1" opacity=".5"/>`,

  4: () => `
    <path d="M38 78c-10-9-10-22 0-28 8-5 16 1 16 9 0 7-6 9-9 6" fill="none" stroke="${GOLD}" stroke-width="1.4"/>
    <path d="M122 78c10-9 10-22 0-28-8-5-16 1-16 9 0 7 6 9 9 6" fill="none" stroke="${GOLD}" stroke-width="1.4"/>
    <rect x="52" y="94" width="56" height="76" fill="${GOLD}" fill-opacity=".07" stroke="${GOLD}" stroke-width="1.4"/>
    <line x1="52" y1="118" x2="108" y2="118" stroke="${GOLD_DIM}" stroke-width="1"/>
    <line x1="52" y1="146" x2="108" y2="146" stroke="${GOLD_DIM}" stroke-width="1"/>
    <rect x="44" y="86" width="72" height="8" fill="none" stroke="${GOLD}" stroke-width="1.3"/>
    <line x1="124" y1="66" x2="124" y2="176" stroke="${GOLD}" stroke-width="1.5"/>
    <circle cx="124" cy="60" r="6" fill="none" stroke="${GOLD}" stroke-width="1.4"/>
    <path d="M124 54v-6M124 72v4" stroke="${GOLD_DIM}" stroke-width="1"/>
    <path d="M56 170h44" stroke="${GOLD_DIM}" stroke-width="1.2" opacity=".6"/>
    <path d="M70 108h20M80 100v16" stroke="${GOLD}" stroke-width="1" opacity=".45"/>`,

  5: () => `
    <line x1="80" y1="34" x2="80" y2="176" stroke="${GOLD}" stroke-width="1.6"/>
    <line x1="58" y1="62" x2="102" y2="62" stroke="${GOLD}" stroke-width="1.5"/>
    <line x1="52" y1="82" x2="108" y2="82" stroke="${GOLD}" stroke-width="1.5"/>
    <line x1="58" y1="102" x2="102" y2="102" stroke="${GOLD}" stroke-width="1.5"/>
    <path d="M64 34l6-14 10 8 10-8 6 14" fill="${GOLD}" fill-opacity=".14" stroke="${GOLD}" stroke-width="1.2"/>
    <path d="M56 122c0 14 10 22 24 22s24-8 24-22" fill="none" stroke="${GOLD_DIM}" stroke-width="1.1" opacity=".6"/>
    <g stroke="${GOLD}" stroke-width="1.4" fill="none">
      <circle cx="66" cy="156" r="7"/><line x1="73" y1="156" x2="94" y2="156"/><path d="M94 156v10M90 166h8"/>
      <circle cx="94" cy="170" r="7"/><line x1="87" y1="170" x2="66" y2="170"/><path d="M66 170v-10M62 160h8"/>
    </g>
    <path d="M34 132c6-6 6-12 0-18M126 132c-6-6-6-12 0-18" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".5"/>`,

  6: () => `
    ${rays(80, 40, 10, 18, 12, GOLD, .9, .5)}
    <circle cx="80" cy="40" r="8" fill="${GOLD}" fill-opacity=".2" stroke="${GOLD}" stroke-width="1.3"/>
    <circle cx="62" cy="116" r="26" fill="${GOLD}" fill-opacity=".06" stroke="${GOLD}" stroke-width="1.3"/>
    <circle cx="98" cy="116" r="26" fill="${GOLD}" fill-opacity=".06" stroke="${GOLD}" stroke-width="1.3"/>
    <path d="M62 90a26 26 0 0 1 22 13M98 142a26 26 0 0 1-22-13" stroke="${GOLD}" stroke-width="1.1" fill="none" opacity=".7"/>
    <path d="M80 60v20" stroke="${GOLD_DIM}" stroke-width="1" opacity=".6"/>
    <line x1="34" y1="152" x2="128" y2="84" stroke="${GOLD}" stroke-width="1.2" opacity=".85"/>
    <path d="M128 84l-10 1M128 84l-2 9" stroke="${GOLD}" stroke-width="1.2" fill="none" opacity=".85"/>
    <path d="M44 160c8-8 18-10 26-8M116 160c-8-8-18-10-26-8" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".5"/>
    <path d="M52 178c6-4 16-4 24 0M90 178c8-4 18-4 24 0" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".35"/>`,

  7: () => `
    <path d="M40 48h80" stroke="${GOLD}" stroke-width="1.4"/>
    ${[[52,60],[80,56],[108,60]].map(([x,y])=>`<path d="${starPath(x,y,3.2,4,.35)}" fill="${GOLD}" fill-opacity=".55"/>`).join('')}
    <path d="M46 60v38M114 60v38" stroke="${GOLD_DIM}" stroke-width="1.2"/>
    <rect x="46" y="98" width="68" height="40" rx="3" fill="${GOLD}" fill-opacity=".09" stroke="${GOLD}" stroke-width="1.5"/>
    <path d="M60 108h40M60 118h40" stroke="${GOLD_DIM}" stroke-width="1" opacity=".6"/>
    <circle cx="56" cy="158" r="16" fill="none" stroke="${GOLD}" stroke-width="1.5"/>
    <circle cx="104" cy="158" r="16" fill="none" stroke="${GOLD}" stroke-width="1.5"/>
    <path d="${starPath(56,158,7,8,.4)} ${starPath(104,158,7,8,.4)}" fill="none" stroke="${GOLD_DIM}" stroke-width="1"/>
    <path d="M36 138h14M110 138h14" stroke="${GOLD}" stroke-width="1.2" opacity=".5"/>`,

  8: () => `
    <path d="M56 56c-10 0-16 7-16 14 0 10 14 14 20 22 6-8 20-12 20-22 0-7-6-14-16-14 4 0 8-6 6-13-2-6-9-9-14-6" fill="none" stroke="${GOLD}" stroke-width="1.4"/>
    <path d="M104 56c10 0 16 7 16 14 0 10-14 14-20 22-6-8-20-12-20-22 0-7 6-14 16-14" fill="none" stroke="${GOLD}" stroke-width="1.4" opacity=".55"/>
    ${rays(80, 128, 30, 42, 16, GOLD, .9, .45)}
    <circle cx="80" cy="128" r="28" fill="${GOLD}" fill-opacity=".08" stroke="${GOLD}" stroke-width="1.5"/>
    <circle cx="71" cy="122" r="2.6" fill="${GOLD}" fill-opacity=".7"/>
    <circle cx="89" cy="122" r="2.6" fill="${GOLD}" fill-opacity=".7"/>
    <path d="M72 136c5 4 11 4 16 0M80 128v5" stroke="${GOLD}" stroke-width="1.2" fill="none"/>
    <path d="M30 168c10-4 20-4 28 0M102 168c10-4 20-4 28 0" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".4"/>`,

  9: () => `
    <path d="M106 44v120" stroke="${GOLD}" stroke-width="1.5"/>
    <path d="M106 36c-4 3-5 7-3 11" stroke="${GOLD}" stroke-width="1.2" fill="none"/>
    <path d="M62 66l22 8-22 8z" fill="${GOLD}" fill-opacity=".12" stroke="${GOLD}" stroke-width="1.4"/>
    <path d="M40 82l22-8v16z" fill="${GOLD}" fill-opacity=".12" stroke="${GOLD}" stroke-width="1.4"/>
    <circle cx="62" cy="82" r="2" fill="${GOLD}"/>
    <path d="M62 82c6-10 16-14 22-14" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".6"/>
    <path d="M22 168l22-34 18 34zM52 168l20-26 16 26zM86 168l16-30 20 30z" fill="none" stroke="${GOLD_DIM}" stroke-width="1.1" opacity=".7"/>
    <path d="M70 168v-8" stroke="${GOLD}" stroke-width="1.2"/>
    <circle cx="124" cy="70" r="1.6" fill="${GOLD}" opacity=".6"/>`,

  10: () => `
    <circle cx="80" cy="108" r="48" fill="none" stroke="${GOLD}" stroke-width="1.5"/>
    <circle cx="80" cy="108" r="38" fill="none" stroke="${GOLD_DIM}" stroke-width="1" opacity=".7"/>
    ${Array.from({length:8},(_,i)=>{const a=(i*Math.PI)/4;return `<line x1="${r2(80+Math.cos(a)*38)}" y1="${r2(108+Math.sin(a)*38)}" x2="${r2(80+Math.cos(a)*48)}" y2="${r2(108+Math.sin(a)*48)}" stroke="${GOLD}" stroke-width="1.1" opacity=".8"/>`}).join('')}
    <circle cx="80" cy="108" r="7" fill="${GOLD}" fill-opacity=".25" stroke="${GOLD}" stroke-width="1.2"/>
    ${Array.from({length:8},(_,i)=>{const a=(i*Math.PI)/4+Math.PI/8;return `<circle cx="${r2(80+Math.cos(a)*43)}" cy="${r2(108+Math.sin(a)*43)}" r="1.8" fill="${GOLD}" opacity=".5"/>`}).join('')}
    <path d="M120 60c8-2 14 2 16 8-8 2-13-1-16-8z" fill="${GOLD}" fill-opacity=".18" stroke="${GOLD}" stroke-width="1"/>
    <path d="M40 156c-8 2-14-2-16-8 8-2 13 1 16 8z" fill="${GOLD}" fill-opacity=".18" stroke="${GOLD}" stroke-width="1"/>
    <path d="M38 46c6 4 10 10 10 16M122 170c-6-4-10-10-10-16" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".55"/>`,

  11: () => `
    <line x1="80" y1="34" x2="80" y2="96" stroke="${GOLD}" stroke-width="1.6"/>
    <circle cx="80" cy="32" r="3" fill="${GOLD}" fill-opacity=".6"/>
    <line x1="52" y1="66" x2="108" y2="66" stroke="${GOLD}" stroke-width="1.5"/>
    <path d="M52 66l-8 16h16zM52 82a8 8 0 0 0 16 0" fill="none" stroke="${GOLD}" stroke-width="1.2"/>
    <path d="M108 66l-8 16h16zM108 82a8 8 0 0 0 16 0" fill="none" stroke="${GOLD}" stroke-width="1.2"/>
    <path d="M80 96v46M66 142h28" stroke="${GOLD}" stroke-width="1.5"/>
    <path d="M66 150c0 8 6 14 14 14s14-6 14-14" fill="none" stroke="${GOLD_DIM}" stroke-width="1" opacity=".6"/>
    <line x1="40" y1="176" x2="120" y2="176" stroke="${GOLD_DIM}" stroke-width="1.2" opacity=".7"/>
    <path d="M60 108h40" stroke="${GOLD_DIM}" stroke-width="1" opacity=".4"/>`,

  12: () => `
    <path d="M34 44h72M70 44v30" stroke="${GOLD}" stroke-width="1.6"/>
    <path d="M34 44v10M106 44v10" stroke="${GOLD_DIM}" stroke-width="1" opacity=".6"/>
    <path d="M70 74v12" stroke="${GOLD}" stroke-width="1.2"/>
    <circle cx="70" cy="98" r="9" fill="none" stroke="${GOLD}" stroke-width="1.4"/>
    ${rays(70, 98, 13, 18, 8, GOLD, .8, .35)}
    <path d="M70 107v24M70 114l-14 30M70 114l16 6 10 24" stroke="${GOLD}" stroke-width="1.5" fill="none" stroke-linecap="round"/>
    <path d="M56 144l-8 20M92 144l-6 20" stroke="${GOLD_DIM}" stroke-width="1.2"/>
    <path d="M112 84l14 22M118 78l16 26" stroke="${GOLD_DIM}" stroke-width="1" opacity=".5"/>
    <path d="M30 176h64" stroke="${GOLD_DIM}" stroke-width="1" opacity=".4"/>`,

  13: () => `
    <path d="M118 40c-26-4-48 8-58 30-4 8-4 14-2 18 8-14 22-24 38-26 12-2 22 0 30 4-4-12-6-20-8-26z" fill="${GOLD}" fill-opacity=".12" stroke="${GOLD}" stroke-width="1.4"/>
    <line x1="112" y1="52" x2="44" y2="176" stroke="${GOLD}" stroke-width="1.6"/>
    <path d="M44 176c-4 6-2 10 4 10" stroke="${GOLD_DIM}" stroke-width="1.2" fill="none"/>
    <path d="M22 168a34 34 0 0 1 68 0z" fill="${GOLD}" fill-opacity=".06" stroke="${GOLD}" stroke-width="1.2"/>
    ${rays(56, 168, 42, 54, 9, GOLD, .8, .35, 0)}
    <path d="M92 178h32" stroke="${GOLD}" stroke-width="1.2"/>
    <circle cx="120" cy="92" r="5" fill="none" stroke="${GOLD_DIM}" stroke-width="1" opacity=".6"/>
    <path d="M120 92v-4M120 92l3 3" stroke="${GOLD_DIM}" stroke-width=".8" opacity=".6"/>`,

  14: () => `
    <path d="M54 66l22 26H32z" fill="${GOLD}" fill-opacity=".12" stroke="${GOLD}" stroke-width="1.4"/>
    <path d="M106 66l22 26H84z" fill="${GOLD}" fill-opacity=".12" stroke="${GOLD}" stroke-width="1.4"/>
    <path d="M54 66c-6-8-4-16 2-20M106 66c6-8 4-16-2-20" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".6"/>
    <path d="M76 94c-4 14-4 26 4 36 8-10 8-22 4-36" fill="none" stroke="${GOLD}" stroke-width="1.3"/>
    <path d="M80 130v20" stroke="${GOLD}" stroke-width="1.1" opacity=".5"/>
    <circle cx="80" cy="166" r="2" fill="${GOLD}" opacity=".7"/>
    <path d="M44 176c8-4 16-4 24 0 8 4 16 4 24 0 8-4 16-4 24 0" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".45"/>
    <path d="M66 140c-8 6-10 14-8 22M94 140c8 6 10 14 8 22" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".4"/>`,

  15: () => `
    <circle cx="80" cy="100" r="46" fill="none" stroke="${GOLD}" stroke-width="1.4"/>
    <path d="${starPath(80, 100, 38, 5, .382, Math.PI / 2)}" fill="${GOLD}" fill-opacity=".12" stroke="${GOLD}" stroke-width="1.3"/>
    <path d="M48 62c-10-8-10-20-2-26 6 8 6 16 2 26M112 62c10-8 10-20 2-26-6 8-6 16-2 26" fill="none" stroke="${GOLD}" stroke-width="1.3"/>
    <path d="M28 118c-10 2-16 10-16 18 10 0 16-6 18-14M132 118c10 2 16 10 16 18-10 0-16-6-18-14" fill="none" stroke="${GOLD_DIM}" stroke-width="1.1" opacity=".7"/>
    <path d="M62 158c6 6 6 12 0 18M98 158c-6 6-6 12 0 18" stroke="${GOLD_DIM}" stroke-width="1.2" fill="none"/>
    <circle cx="80" cy="100" r="3" fill="${GOLD}" opacity=".8"/>
    <path d="M70 166h20" stroke="${GOLD_DIM}" stroke-width="1" opacity=".5"/>`,

  16: () => `
    <path d="M62 74h36v100H62z" fill="${GOLD}" fill-opacity=".07" stroke="${GOLD}" stroke-width="1.5"/>
    <path d="M56 74v-10h8v6h8v-6h8v6h8v-6h8v10" fill="none" stroke="${GOLD}" stroke-width="1.3"/>
    <path d="M70 100h20M70 116h20" stroke="${GOLD_DIM}" stroke-width="1" opacity=".6"/>
    <path d="M62 132h36M70 140v34M90 140v34" stroke="${GOLD_DIM}" stroke-width="1" opacity=".45"/>
    <path d="M112 26l-14 30 12-2-8 22 20-30-12 2 10-22z" fill="${GOLD}" fill-opacity=".85" stroke="${GOLD}" stroke-width=".8"/>
    <circle cx="122" cy="80" r="2" fill="${GOLD}" opacity=".7"/>
    <circle cx="114" cy="96" r="1.6" fill="${GOLD}" opacity=".5"/>
    <path d="M38 60l6 8M32 76l8 4M44 46l2 10" stroke="${GOLD_DIM}" stroke-width="1" opacity=".6"/>
    <path d="M48 174h64" stroke="${GOLD_DIM}" stroke-width="1.2" opacity=".6"/>`,

  17: () => `
    <path d="${starPath(80, 76, 34, 8, .38)}" fill="${GOLD}" fill-opacity=".14" stroke="${GOLD}" stroke-width="1.5"/>
    <path d="${starPath(80, 76, 14, 8, .38)}" fill="none" stroke="${GOLD_DIM}" stroke-width="1"/>
    ${[[36,44,2.6],[124,48,3],[130,92,2],[30,100,2.2],[48,120,1.8],[112,122,2.4],[80,32,2.2]].map(([x,y,r])=>`<path d="${starPath(x,y,r,4,.3)}" fill="${GOLD}" opacity=".65"/>`).join('')}
    <path d="M26 152c10-4 18-2 24 4M26 162c10-4 18-2 24 4M26 172c10-4 18-2 24 4" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".5"/>
    <path d="M110 152c10-4 18-2 24 4M110 162c10-4 18-2 24 4M110 172c10-4 18-2 24 4" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".5"/>
    <path d="M60 140c6 4 12 10 14 18M100 140c-6 4-12 10-14 18" stroke="${GOLD}" stroke-width="1.1" fill="none" opacity=".6"/>`,

  18: () => `
    <path d="M96 40a34 34 0 1 0 0 62 27 27 0 1 1 0-62z" fill="${GOLD}" fill-opacity=".16" stroke="${GOLD}" stroke-width="1.4"/>
    <path d="M56 46l6 4M66 34l2 8M46 62l8 2" stroke="${GOLD_DIM}" stroke-width="1" opacity=".6"/>
    <path d="M30 156V96h16v60M114 156V96h16v60" fill="${GOLD}" fill-opacity=".06" stroke="${GOLD_DIM}" stroke-width="1.2"/>
    <path d="M30 96l8-14 8 14M114 96l8-14 8 14" fill="none" stroke="${GOLD_DIM}" stroke-width="1.2"/>
    <path d="M56 156c8-18 4-28 12-38 8 10 4 26 12 38 6-16 8-24 16-34" stroke="${GOLD}" stroke-width="1.2" fill="none" opacity=".7"/>
    <circle cx="46" cy="132" r="2.4" fill="${GOLD}" opacity=".7"/>
    <circle cx="118" cy="128" r="2.4" fill="${GOLD}" opacity=".7"/>
    <path d="M34 172h96" stroke="${GOLD_DIM}" stroke-width="1" opacity=".4"/>
    <circle cx="80" cy="172" r="3" fill="none" stroke="${GOLD_DIM}" stroke-width="1" opacity=".6"/>`,

  19: () => `
    ${rays(80, 94, 36, 62, 24, GOLD, 1.1, .55)}
    <circle cx="80" cy="94" r="30" fill="${GOLD}" fill-opacity=".2" stroke="${GOLD}" stroke-width="1.6"/>
    <path d="M55 94c0-8 5-13 10-13s7 4 7 8M105 94c0-8-5-13-10-13s-7 4-7 8" stroke="${GOLD}" stroke-width="1.1" fill="none" opacity=".7"/>
    <path d="M70 102c6 4 14 4 20 0" stroke="${GOLD}" stroke-width="1.2" fill="none"/>
    <path d="M50 168c0-14 10-20 20-16 10-10 30-6 30 8 0 4-2 8-6 10" fill="none" stroke="${GOLD_DIM}" stroke-width="1.1" opacity=".6"/>
    <circle cx="52" cy="170" r="5" fill="none" stroke="${GOLD_DIM}" stroke-width="1"/>
    <circle cx="108" cy="170" r="5" fill="none" stroke="${GOLD_DIM}" stroke-width="1"/>
    <path d="M52 165v-6M108 165v-6M40 176h80" stroke="${GOLD_DIM}" stroke-width="1" opacity=".5"/>`,

  20: () => `
    <path d="M20 86c8-10 22-10 30 0M110 86c8-10 22-10 30 0M64 60c8-8 24-8 32 0" fill="none" stroke="${GOLD_DIM}" stroke-width="1.1" opacity=".6"/>
    <path d="M44 150L108 86l10 10-64 64z" fill="${GOLD}" fill-opacity=".1" stroke="${GOLD}" stroke-width="1.4"/>
    <path d="M108 86l14-20 10 10-14 20z" fill="${GOLD}" fill-opacity=".16" stroke="${GOLD}" stroke-width="1.3"/>
    <path d="M124 64l10-14M128 68l14-6" stroke="${GOLD_DIM}" stroke-width="1" opacity=".6"/>
    <path d="M40 176c0-10 8-16 16-12 4-10 18-8 20 2 8-4 14 2 14 10" fill="none" stroke="${GOLD}" stroke-width="1.2" opacity=".8"/>
    <circle cx="56" cy="156" r="5" fill="none" stroke="${GOLD_DIM}" stroke-width="1"/>
    <circle cx="84" cy="150" r="4" fill="none" stroke="${GOLD_DIM}" stroke-width="1" opacity=".7"/>
    <path d="M104 140c0 4-3 7-6 7" stroke="${GOLD_DIM}" stroke-width="1" fill="none" opacity=".6"/>`,

  21: () => `
    <ellipse cx="80" cy="104" rx="46" ry="60" fill="none" stroke="${GOLD}" stroke-width="1.5"/>
    <ellipse cx="80" cy="104" rx="38" ry="52" fill="none" stroke="${GOLD_DIM}" stroke-width="1" opacity=".55"/>
    ${Array.from({length:12},(_,i)=>{const a=-Math.PI/2+i*Math.PI/6;const x=80+Math.cos(a)*42,y=104+Math.sin(a)*56;return `<ellipse cx="${r2(x)}" cy="${r2(y)}" rx="5" ry="2.6" transform="rotate(${r2(a*180/Math.PI+90)} ${r2(x)} ${r2(y)})" fill="${GOLD}" fill-opacity=".5"/>`}).join('')}
    <circle cx="80" cy="80" r="8" fill="none" stroke="${GOLD}" stroke-width="1.3"/>
    <path d="M80 88v26M80 96l-16 8M80 96l16 8M80 114l-10 18M80 114l10 18" stroke="${GOLD}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <path d="${starPath(28,40,6,4,.3)} ${starPath(132,40,6,4,.3)} ${starPath(28,172,6,4,.3)} ${starPath(132,172,6,4,.3)}" fill="${GOLD}" opacity=".5"/>`
};

/* ---------- card back ---------- */
export function cardBackSVG() {
  let petals = '';
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    petals += `<ellipse cx="120" cy="70" rx="7" ry="22" fill="none" stroke="${GOLD_DIM}" stroke-width=".8" opacity=".55" transform="rotate(${(a * 180) / Math.PI} 120 200)"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 400" role="img" aria-label="카드 뒷면">
    <defs>
      <linearGradient id="bk" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#33204f"/><stop offset=".5" stop-color="#1a1030"/><stop offset="1" stop-color="#261739"/>
      </linearGradient>
      <radialGradient id="bkg" cx=".5" cy=".42" r=".6">
        <stop offset="0" stop-color="#e6c78d" stop-opacity=".22"/><stop offset="1" stop-color="#e6c78d" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="240" height="400" fill="url(#bk)"/>
    <rect width="240" height="400" fill="url(#bkg)"/>
    <rect x="9" y="9" width="222" height="382" rx="7" fill="none" stroke="${GOLD}" stroke-width="1.2" opacity=".7"/>
    <rect x="15" y="15" width="210" height="370" rx="4" fill="none" stroke="${GOLD_DIM}" stroke-width=".7" opacity=".5"/>
    ${petals}
    <circle cx="120" cy="200" r="52" fill="none" stroke="${GOLD}" stroke-width="1" opacity=".7"/>
    <circle cx="120" cy="200" r="44" fill="none" stroke="${GOLD_DIM}" stroke-width=".7" opacity=".55"/>
    <path d="${starPath(120, 200, 34, 8, .38)}" fill="${GOLD}" fill-opacity=".16" stroke="${GOLD}" stroke-width="1.1" opacity=".9"/>
    <path d="${starPath(120, 200, 13, 8, .34)}" fill="${GOLD}" fill-opacity=".5"/>
    <circle cx="120" cy="200" r="4.5" fill="#1a1030" stroke="${GOLD}" stroke-width="1"/>
    ${Array.from({length: 8}, (_, i) => { const a = i * Math.PI / 4; return `<circle cx="${r2(120 + Math.cos(a) * 60)}" cy="${r2(200 + Math.sin(a) * 60)}" r="1.6" fill="${GOLD}" opacity=".55"/>`; }).join('')}
    <path d="M120 60v18M120 322v18" stroke="${GOLD_DIM}" stroke-width=".9" opacity=".55"/>
    <path d="M70 340h100M70 60h100" stroke="${GOLD_DIM}" stroke-width=".7" opacity=".3"/>
  </svg>`;
}

/* ---------- public: render one card ---------- */
export function cardSVG(card, opts = {}) {
  const { mini = false, reversed = false } = opts;
  const uid = 'c' + card.id.replace(/[^a-z0-9]/gi, '');
  const isMajor = card.arcana === 'major';
  const suit = isMajor ? null : SUITS[card.suit];
  const accent = isMajor ? GOLD : suit.color;
  const tint = isMajor ? '#2a1848' : suit.tint;

  let art = '';
  if (isMajor) {
    const g = MAJOR_GLYPHS[card.num];
    art = `<g transform="translate(40,66)">${g ? g() : ''}</g>`;
  } else if (card.rank <= 10) {
    const layout = PIP_LAYOUT[card.rank];
    art = `<g transform="translate(40,66)">` + layout.map(([x, y, s]) =>
      `<g transform="translate(${x},${y}) scale(${s})">${emblem(card.suit, 1)}</g>`).join('') + `</g>`;
  } else {
    art = `<g transform="translate(80,172) scale(1.45)">${courtFigure(card.suit, card.rank)}</g>`;
  }

  const numeral = isMajor ? card.roman : String(card.rank).padStart(2, '0');
  const rankLabel = isMajor ? '' : suit.en;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 400" role="img" aria-label="${card.nameKo} ${reversed ? '역방향' : '정방향'} 카드">
    <defs>
      <linearGradient id="${uid}g" x1="0" y1="0" x2=".8" y2="1">
        <stop offset="0" stop-color="${tint}"/><stop offset=".55" stop-color="#150c26"/><stop offset="1" stop-color="${tint}"/>
      </linearGradient>
      <radialGradient id="${uid}r" cx=".5" cy=".46" r=".55">
        <stop offset="0" stop-color="${accent}" stop-opacity=".18"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="240" height="400" fill="url(#${uid}g)"/>
    <rect width="240" height="400" fill="url(#${uid}r)"/>
    ${dotfield((card.num ?? card.rank ?? 1) + (card.rank || 0) + 3)}
    <rect x="8" y="8" width="224" height="384" rx="6" fill="none" stroke="${accent}" stroke-width="1.1" opacity=".62"/>
    <rect x="14" y="14" width="212" height="372" rx="3" fill="none" stroke="${accent}" stroke-width=".5" opacity=".3"/>

    <g font-family="Cormorant Garamond, Georgia, serif" text-anchor="middle" fill="${accent}">
      <text x="120" y="40" font-size="11" letter-spacing="3" opacity=".95">${numeral}</text>
      ${rankLabel ? `<text x="120" y="52" font-size="6.5" letter-spacing="2.4" opacity=".5">${rankLabel}</text>` : `<line x1="104" y1="47" x2="136" y2="47" stroke="${accent}" stroke-width=".6" opacity=".45"/>`}
    </g>

    <g${reversed ? ' transform="rotate(180 120 166)"' : ''}>${art}</g>

    <g font-family="Cormorant Garamond, Georgia, serif" text-anchor="middle">
      <line x1="70" y1="330" x2="170" y2="330" stroke="${accent}" stroke-width=".6" opacity=".4"/>
      <path d="${starPath(120, 330, 2.4, 4, .3)}" fill="${accent}" opacity=".55"/>
      <text x="120" y="356" font-family="Noto Serif KR, serif" font-size="15.5" fill="${CREAM}" letter-spacing="1.2">${card.nameKo}</text>
      <text x="120" y="374" font-size="7.6" fill="${accent}" letter-spacing="2.2" opacity=".8">${card.nameEn.toUpperCase()}</text>
    </g>
    <g opacity=".45" stroke="${accent}" stroke-width=".7" fill="none">
      <path d="M20 20h8M20 20v8M220 20h-8M220 20v8M20 380h8M20 380v-8M220 380h-8M220 380v-8"/>
    </g>
  </svg>`;
}
