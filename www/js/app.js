// Lumvero Ludo – Oberfläche (Start, Brett, Sieg).
import { HOUSE, GOAL, LAST_TRACK, absIndex, legalMoves, SEAT_COLORS } from './engine.js';
import { createController } from './controller.js';

const NAMES = ['Rot', 'Grün', 'Gelb', 'Blau'];
const SYM = [
  '<circle cx="0" cy="0" r="1.7"/>',
  '<path d="M0,-2.1 L2,1.5 L-2,1.5Z"/>',
  '<rect x="-1.55" y="-1.55" width="3.1" height="3.1" rx=".3"/>',
  '<path d="M0,-2.3 L2.3,0 L0,2.3 L-2.3,0Z"/>',
];
const SVGNS = 'http://www.w3.org/2000/svg';
const $ = id => document.getElementById(id);

// ---------- Brettgeometrie (15×15 Felder à 10 Einheiten) ----------
const TRACK_RC = (() => {
  const t = [];
  for (let c = 1; c <= 5; c++) t.push([6, c]);
  for (let r = 5; r >= 0; r--) t.push([r, 6]);
  t.push([0, 7], [0, 8]);
  for (let r = 1; r <= 5; r++) t.push([r, 8]);
  for (let c = 9; c <= 14; c++) t.push([6, c]);
  t.push([7, 14], [8, 14]);
  for (let c = 13; c >= 9; c--) t.push([8, c]);
  for (let r = 9; r <= 14; r++) t.push([r, 8]);
  t.push([14, 7], [14, 6]);
  for (let r = 13; r >= 9; r--) t.push([r, 6]);
  for (let c = 5; c >= 0; c--) t.push([8, c]);
  t.push([7, 0], [6, 0]);
  return t;
})();
const LANE_RC = [
  [1, 2, 3, 4, 5].map(c => [7, c]),
  [1, 2, 3, 4, 5].map(r => [r, 7]),
  [13, 12, 11, 10, 9].map(c => [7, c]),
  [13, 12, 11, 10, 9].map(r => [r, 7]),
];
const YARD = [[0, 0], [0, 90], [90, 90], [90, 0]]; // [y,x] Ursprung je Farbe
const GOAL_PTS = [
  [[64, 69], [64, 81], [69.5, 72], [69.5, 78]].map(([x, y]) => [x, y]),
  [[69, 64], [81, 64], [72, 69.5], [78, 69.5]],
  [[86, 69], [86, 81], [80.5, 72], [80.5, 78]],
  [[69, 86], [81, 86], [72, 80.5], [78, 80.5]],
];
const center = ([r, c]) => [c * 10 + 5, r * 10 + 5];
function piecePoint(color, pos, i) {
  if (pos === HOUSE) { const [y, x] = YARD[color]; return [x + (i % 2 ? 40 : 20), y + (i < 2 ? 20 : 40)]; }
  if (pos === GOAL) return GOAL_PTS[color][i];
  if (pos <= LAST_TRACK) return center(TRACK_RC[absIndex(color, pos)]);
  return center(LANE_RC[color][pos - LAST_TRACK - 1]);
}

function el(tag, attrs = {}, html = '') {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (html) e.innerHTML = html;
  return e;
}
function tokenHTML(color, big = false) {
  return `<span class="token bg${color}${big ? ' big' : ''}" aria-hidden="true"><svg viewBox="-3 -3 6 6">${SYM[color]}</svg></span>`;
}

function drawStaticBoard(svg) {
  svg.innerHTML = '';
  const g = el('g');
  for (let c = 0; c < 4; c++) {
    const [y, x] = YARD[c];
    g.append(el('rect', { x, y, width: 60, height: 60, rx: 6, class: 'f' + c }));
    g.append(el('rect', { x: x + 8, y: y + 8, width: 44, height: 44, rx: 8, class: 'yard' }));
    for (let i = 0; i < 4; i++) {
      const [px, py] = piecePoint(c, HOUSE, i);
      g.append(el('circle', { cx: px, cy: py, r: 6, class: 'slot', stroke: `var(--c${c})` }));
    }
  }
  TRACK_RC.forEach(([r, c], idx) => {
    const startOf = idx % 13 === 0 ? idx / 13 : -1;
    g.append(el('rect', { x: c * 10, y: r * 10, width: 10, height: 10, class: startOf >= 0 ? 'cell f' + startOf : 'cell' }));
    if (startOf >= 0) {
      const [cx, cy] = center([r, c]);
      g.append(el('g', { transform: `translate(${cx},${cy}) scale(1.2)`, class: 's-sym' }, SYM[startOf]));
    }
  });
  LANE_RC.forEach((lane, c) => lane.forEach(([r, cc]) => g.append(el('rect', { x: cc * 10, y: r * 10, width: 10, height: 10, class: 'cell l' + c }))));
  const tri = [
    '60,60 75,75 60,90', '60,60 90,60 75,75', '90,60 90,90 75,75', '60,90 90,90 75,75',
  ];
  tri.forEach((p, c) => g.append(el('polygon', { points: p, class: 'f' + c, stroke: '#fff', 'stroke-width': .6 })));
  svg.append(g);
  const marks = el('g', { id: 'marks' });
  const pieces = el('g', { id: 'pieces' });
  svg.append(marks, pieces);
}

// ---------- Zustand der Oberfläche ----------
const params = new URLSearchParams(location.search);
const fast = params.has('fast');
let rng;
if (params.has('seed')) {
  let s = Number(params.get('seed')) >>> 0 || 1;
  rng = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return 1 + (s >>> 16) % 6; };
} else {
  rng = () => { const a = new Uint32Array(1); do { crypto.getRandomValues(a); } while (a[0] >= 4294967292); return 1 + (a[0] % 6); };
}

const ui = {
  view: 'start',
  seats: [{ kind: 'human' }, { kind: 'bot' }],
  lastHuman: null,      // für die Übergabe zwischen Menschen
  lockUntil: 0,         // Doppeltipp-Sperre
  winTimer: null,
  handoffOpen: false,
};

const ctl = createController({
  storage: window.localStorage,
  rng,
  schedule: (fn, ms) => setTimeout(fn, ms),
  cancel: t => clearTimeout(t),
  delays: fast ? { roll: 40, move: 40 } : { roll: 750, move: 800 },
  onChange: s => onState(s),
});
window.__ludo = { ctl, ui };

function show(view) {
  ui.view = view;
  for (const v of ['start', 'board', 'win']) $('view-' + v).hidden = v !== view;
}

// ---------- Modal ----------
function modal({ title, text = '', ok = 'OK', cancel = null, token = null }) {
  return new Promise(resolve => {
    $('modal-title').textContent = title;
    $('modal-text').textContent = text;
    $('modal-text').hidden = !text;
    $('modal-token').innerHTML = token === null ? '' : tokenHTML(token, true);
    $('modal-ok').textContent = ok;
    $('modal-cancel').hidden = !cancel;
    if (cancel) $('modal-cancel').textContent = cancel;
    document.querySelector('.modal-actions').classList.toggle('single', !cancel);
    $('modal').hidden = false;
    const done = v => { $('modal').hidden = true; $('modal-ok').onclick = $('modal-cancel').onclick = null; resolve(v); };
    $('modal-ok').onclick = () => done(true);
    $('modal-cancel').onclick = () => done(false);
  });
}

// ---------- Start ----------
function renderStart() {
  const n = ui.seats.length;
  document.querySelectorAll('#seat-count button').forEach(b => b.setAttribute('aria-checked', String(Number(b.dataset.n) === n)));
  const colors = SEAT_COLORS[n];
  $('seat-list').innerHTML = ui.seats.map((s, i) => `
    <li class="seat">${tokenHTML(colors[i])}<span class="name">${NAMES[colors[i]]}</span>
      <span class="kind" role="group" aria-label="${NAMES[colors[i]]}: Mensch oder Bot">
        <button data-seat="${i}" data-kind="human" aria-pressed="${s.kind === 'human'}">Mensch</button>
        <button data-seat="${i}" data-kind="bot" aria-pressed="${s.kind === 'bot'}">Bot</button>
      </span></li>`).join('');
  const ok = ui.seats.some(s => s.kind === 'human');
  $('seat-hint').hidden = ok;
  $('btn-start').disabled = !ok;
  $('btn-resume').hidden = !ctl.hasSaved();
}
$('seat-count').addEventListener('click', e => {
  const n = Number(e.target.closest('button')?.dataset.n);
  if (!n) return;
  const old = ui.seats;
  ui.seats = Array.from({ length: n }, (_, i) => old[i] ? { ...old[i] } : { kind: 'bot' });
  renderStart();
});
$('seat-list').addEventListener('click', e => {
  const b = e.target.closest('button[data-seat]');
  if (!b) return;
  ui.seats[Number(b.dataset.seat)].kind = b.dataset.kind;
  renderStart();
});
$('btn-start').addEventListener('click', async () => {
  if (!ui.seats.some(s => s.kind === 'human')) return;
  if (ctl.hasSaved()) {
    const yes = await modal({ title: 'Laufende Partie überschreiben?', text: 'Die gespeicherte Partie geht dabei verloren.', ok: 'Überschreiben', cancel: 'Abbrechen' });
    if (!yes) return;
  }
  startGame(ui.seats.map(s => ({ kind: s.kind })));
});
$('btn-resume').addEventListener('click', () => {
  ui.lastHuman = null;
  if (ctl.resume()) { show('board'); }
  else renderStart();
});

function startGame(seats) {
  clearTimeout(ui.winTimer);
  ui.lastHuman = null;
  ui.lockUntil = 0;
  ctl.start(seats);
  show('board');
}

// ---------- Brett ----------
let builtFor = null;
function buildPieces(s) {
  drawStaticBoard($('board'));
  const layer = $('pieces');
  s.seats.forEach((seat, si) => {
    for (let i = 0; i < 4; i++) {
      const g = el('g', { class: 'piece', id: `p${si}-${i}`, 'data-seat': si, 'data-piece': i });
      g.innerHTML = `<circle class="shadow" cx=".5" cy="1" r="4"/><circle class="body f${seat.color}" r="4"/>` +
        `<g class="sym" transform="scale(.95)">${SYM[seat.color]}</g><circle class="ring" r="5.6"/><circle class="hit" r="6.5"/>`;
      layer.append(g);
    }
  });
  builtFor = s.seats;
}

function seatLabel(s, si) {
  const humans = s.seats.filter(x => x.kind === 'human').length;
  const seat = s.seats[si];
  if (seat.kind === 'bot') return `Bot ${NAMES[seat.color]}`;
  return humans === 1 ? `Du (${NAMES[seat.color]})` : NAMES[seat.color];
}

function describeLast(s) {
  const L = s.last;
  if (!L) return 'Wer eine 6 würfelt, setzt eine Figur raus.';
  const who = `<b>${seatLabel(s, L.seat)}</b>`;
  if (L.type === 'roll') return `${who} würfelt <b>${L.value}</b>${L.note ? ' – ' + L.note : ''}.`;
  const victim = L.capture ? ` und schlägt <b>${NAMES[s.seats[L.capture.seat].color]}</b>!` : '';
  if (L.from === HOUSE) return `${who} setzt eine Figur raus${victim || '.'}`;
  if (L.to === GOAL) return `${who} bringt eine Figur ins Ziel.`;
  return `${who} zieht ${L.value} Felder${victim || '.'}`;
}

function renderDice(s, canRoll) {
  const d = $('dice'), pips = d.querySelector('.pips');
  const value = s.phase === 'move' ? s.dice : (s.last && s.last.type === 'roll' ? s.last.value : (s.last ? s.last.value : null));
  const on = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[value] || [];
  pips.innerHTML = Array.from({ length: 9 }, (_, i) => `<i class="${on.includes(i) ? 'on' : ''}"></i>`).join('');
  pips.classList.toggle('empty', !value);
  d.classList.toggle('ready', canRoll);
  d.disabled = !canRoll;
  d.setAttribute('aria-label', canRoll ? 'Würfeln' : value ? `Gewürfelt: ${value}` : 'Würfel');
  d.dataset.seq = s.seq;
}

function renderBoard(s) {
  if (builtFor !== s.seats) buildPieces(s);
  const seat = s.seats[s.current];
  const human = seat.kind === 'human';
  const legal = s.phase === 'move' ? legalMoves(s) : [];
  const legalSet = new Set(human ? legal.map(m => m.piece) : []);
  // Figuren
  s.pieces.forEach((arr, si) => arr.forEach((pos, i) => {
    const g = $(`p${si}-${i}`);
    const [x, y] = piecePoint(s.seats[si].color, pos, i);
    g.style.transform = `translate(${x}px, ${y}px)`;
    g.setAttribute('transform', `translate(${x},${y})`);
    const isLegal = si === s.current && legalSet.has(i);
    g.classList.toggle('legal', isLegal);
    g.classList.toggle('dim', s.phase === 'move' && human && si === s.current && !isLegal && pos !== GOAL);
    g.setAttribute('role', isLegal ? 'button' : 'img');
    g.setAttribute('aria-label', `${NAMES[s.seats[si].color]} Figur ${i + 1}${isLegal ? ' – ziehen' : ''}`);
  }));
  // markierte Figuren nach oben
  const layer = $('pieces');
  layer.querySelectorAll('.piece.legal').forEach(g => layer.append(g));
  // Zielmarkierung für erlaubte Züge
  const marks = $('marks'); marks.innerHTML = '';
  if (human) legal.forEach(m => {
    const [x, y] = piecePoint(seat.color, m.to, m.piece);
    marks.append(el('circle', { cx: x, cy: y, r: 3.2, class: 'last-from' }));
  });
  // Banner
  const turn = $('turn');
  turn.className = `turn t${seat.color}`;
  let what;
  if (s.phase === 'over') what = 'Spiel beendet';
  else if (!human) what = s.phase === 'roll' ? 'Bot würfelt …' : `Bot zieht mit ${s.dice} …`;
  else if (s.phase === 'roll') what = s.tries > 0 && s.last && s.last.seat === s.current && s.last.note && s.last.note.includes('Versuch') ? `Noch ein Versuch – tippe auf den Würfel` : 'Tippe auf den Würfel';
  else what = legal.length === 1 ? `Tippe die markierte Figur (${s.dice})` : `Wähle eine markierte Figur (${s.dice})`;
  turn.innerHTML = `${tokenHTML(seat.color)}<div><div class="who">${seatLabel(s, s.current)} ist dran</div><div class="what">${what}</div></div>`;
  renderDice(s, human && s.phase === 'roll' && !ui.handoffOpen);
  $('status').innerHTML = describeLast(s);
}

function onState(s) {
  if (!s) return;
  if (ui.view !== 'board' && ui.view !== 'win') show('board');
  renderBoard(s);
  if (s.phase === 'over') {
    clearTimeout(ui.winTimer);
    const winnerSeats = s.seats;
    ui.winTimer = setTimeout(() => { if (ctl.state && ctl.state.seats === winnerSeats && ctl.state.phase === 'over') showWin(ctl.state); }, fast ? 50 : 900);
    return;
  }
  maybeHandoff(s);
}

async function maybeHandoff(s) {
  const seat = s.seats[s.current];
  if (seat.kind !== 'human' || ui.handoffOpen) return;
  const humans = s.seats.filter(x => x.kind === 'human').length;
  if (humans < 2) { ui.lastHuman = s.current; return; }
  if (ui.lastHuman === s.current) return;
  ui.handoffOpen = true;
  renderBoard(s);
  const seq = s.seq;
  await modal({ title: `${NAMES[seat.color]} ist dran`, text: `Gerät an ${NAMES[seat.color]} weitergeben.`, ok: `Ich bin ${NAMES[seat.color]} – los`, token: seat.color });
  ui.handoffOpen = false;
  ui.lastHuman = s.current;
  ui.lockUntil = Date.now() + 250;
  if (ctl.state && ctl.state.seq === seq) renderBoard(ctl.state);
}

function locked() { return ui.handoffOpen || Date.now() < ui.lockUntil; }

$('dice').addEventListener('click', () => {
  const s = ctl.state;
  if (!s || locked()) return;
  if (ctl.roll(Number($('dice').dataset.seq))) {
    ui.lockUntil = Date.now() + 350;
    const d = $('dice'); d.classList.remove('rolling'); void d.offsetWidth; d.classList.add('rolling');
  }
});
$('board').addEventListener('click', e => {
  const g = e.target.closest('.piece.legal');
  const s = ctl.state;
  if (!g || !s || locked()) return;
  if (ctl.move(Number($('dice').dataset.seq), Number(g.dataset.piece))) ui.lockUntil = Date.now() + 300;
});
$('btn-menu').addEventListener('click', () => {
  clearTimeout(ui.winTimer);
  ctl.leave();          // Bot-Timer stoppen; Spielstand bleibt gespeichert
  builtFor = null;
  show('start'); renderStart();
});

// ---------- Sieg ----------
function showWin(s) {
  const seat = s.seats[s.winner];
  $('win-token').innerHTML = tokenHTML(seat.color, true);
  const humans = s.seats.filter(x => x.kind === 'human').length;
  $('win-title').textContent = seat.kind === 'bot' ? `Bot ${NAMES[seat.color]} gewinnt` : humans === 1 ? 'Du hast gewonnen!' : `${NAMES[seat.color]} gewinnt!`;
  $('win-sub').textContent = 'Alle vier Figuren sind im Ziel.';
  ui.lastSeats = s.seats.map(x => ({ kind: x.kind }));
  show('win');
}
$('btn-again').addEventListener('click', async () => {
  const seats = ui.lastSeats;
  if (!seats) return;
  if (ctl.hasSaved()) {
    const yes = await modal({ title: 'Laufende Partie überschreiben?', text: 'Die gespeicherte Partie geht dabei verloren.', ok: 'Überschreiben', cancel: 'Abbrechen' });
    if (!yes) return;
  }
  startGame(seats);
});
$('btn-back').addEventListener('click', () => {
  ctl.leave(); builtFor = null;
  ui.seats = (ui.lastSeats || ui.seats).map(x => ({ ...x }));
  show('start'); renderStart();
});

// ---------- Start der App ----------
show('start');
renderStart();
