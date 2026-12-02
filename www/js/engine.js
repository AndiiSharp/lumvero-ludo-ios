// Lumvero Ludo – reine Spiellogik (keine DOM-, Zeit- oder Zufallsabhängigkeit).
// Positionen je Figur: -1 = Haus, 0..50 = Laufbahn (relativ zum eigenen Startfeld),
// 51..55 = Zielbereich (eigene Zielspur), 56 = im Ziel.

export const TRACK = 52;
export const LAST_TRACK = 50;
export const LANE_FIRST = 51;
export const GOAL = 56;
export const HOUSE = -1;
export const PIECES = 4;
export const MAX_TRIES = 3;

// Farbbelegung je Spielerzahl (2 Spieler sitzen sich gegenüber).
export const SEAT_COLORS = { 2: [0, 2], 3: [0, 1, 2], 4: [0, 1, 2, 3] };

export function startIndex(color) { return color * 13; }

export function absIndex(color, pos) {
  if (pos < 0 || pos > LAST_TRACK) return null;
  return (startIndex(color) + pos) % TRACK;
}

/** seats: [{kind:'human'|'bot'}], 2–4 Plätze, mindestens ein Mensch. */
export function newGame(seats) {
  if (!Array.isArray(seats) || seats.length < 2 || seats.length > 4) throw new Error('2–4 Plätze nötig');
  if (!seats.some(s => s.kind === 'human')) throw new Error('Mindestens ein Mensch nötig');
  const colors = SEAT_COLORS[seats.length];
  return {
    v: 1,
    seats: seats.map((s, i) => ({ kind: s.kind === 'bot' ? 'bot' : 'human', color: colors[i] })),
    pieces: seats.map(() => [HOUSE, HOUSE, HOUSE, HOUSE]),
    current: 0,
    phase: 'roll',      // 'roll' | 'move' | 'over'
    dice: null,         // offene Augenzahl in Phase 'move'
    tries: 0,           // Würfe dieses Zugs, solange alle Figuren im Haus sind
    winner: null,
    seq: 0,             // zählt jede angewandte Aktion (Schutz gegen doppelte/alte Aktionen)
    last: null,         // letzte Aktion zur Anzeige
  };
}

function clone(s) { return JSON.parse(JSON.stringify(s)); }

export function allInHouse(state, seat) {
  return state.pieces[seat].every(p => p === HOUSE || p === GOAL);
}

function ownAt(state, seat, pos, except = -1) {
  return state.pieces[seat].some((p, i) => i !== except && p === pos);
}

function opponentAtAbs(state, seat, abs) {
  for (let s = 0; s < state.seats.length; s++) {
    if (s === seat) continue;
    const c = state.seats[s].color;
    for (let i = 0; i < PIECES; i++) if (absIndex(c, state.pieces[s][i]) === abs) return { seat: s, piece: i };
  }
  return null;
}

/** Alle regelgerechten Züge für den aktuellen Spieler mit Augenzahl dice. */
export function legalMoves(state, dice = state.dice) {
  if (state.phase === 'over' || !dice) return [];
  const seat = state.current;
  const color = state.seats[seat].color;
  const mine = state.pieces[seat];
  const out = [];
  const startFree = !ownAt(state, seat, 0);
  if (dice === 6 && startFree && mine.includes(HOUSE)) {
    // Raussetzen hat Vorrang
    const cap = opponentAtAbs(state, seat, absIndex(color, 0));
    mine.forEach((p, i) => { if (p === HOUSE) out.push({ piece: i, from: HOUSE, to: 0, capture: cap, goal: false }); });
    return out;
  }
  mine.forEach((p, i) => {
    if (p === HOUSE || p === GOAL) return;
    const to = p + dice;
    if (to > GOAL) return;
    // Im Zielbereich keine Figur überspringen und nicht stapeln
    for (let q = Math.max(p + 1, LANE_FIRST); q < to; q++) if (ownAt(state, seat, q, i)) return;
    if (to !== GOAL && ownAt(state, seat, to, i)) return;
    let capture = null;
    if (to <= LAST_TRACK) capture = opponentAtAbs(state, seat, absIndex(color, to));
    out.push({ piece: i, from: p, to, capture, goal: to === GOAL });
  });
  return out;
}

function nextPlayer(s) {
  s.current = (s.current + 1) % s.seats.length;
  s.phase = 'roll';
  s.dice = null;
  s.tries = 0;
}

/** Würfelt mit vorgegebener Augenzahl (1–6). Gibt neuen Zustand zurück. */
export function applyRoll(state, value) {
  if (state.phase !== 'roll') throw new Error('Jetzt nicht würfeln');
  if (!Number.isInteger(value) || value < 1 || value > 6) throw new Error('Ungültige Augenzahl');
  const s = clone(state);
  const seat = s.current;
  s.seq++;
  const houseOnly = allInHouse(s, seat);
  s.tries++;
  s.dice = value;
  const moves = legalMoves(s, value);
  if (moves.length) {
    s.phase = 'move';
    s.last = { type: 'roll', seat, value, note: null };
    return s;
  }
  // Kein legaler Zug
  if (value === 6) {
    s.phase = 'roll'; s.dice = null; s.tries = 0;
    s.last = { type: 'roll', seat, value, note: 'Kein Zug – Zusatzwurf' };
  } else if (houseOnly && s.tries < MAX_TRIES) {
    s.phase = 'roll'; s.dice = null;
    s.last = { type: 'roll', seat, value, note: `Kein Zug – Versuch ${s.tries + 1} von ${MAX_TRIES}` };
  } else {
    s.last = { type: 'roll', seat, value, note: 'Kein Zug möglich' };
    nextPlayer(s);
  }
  return s;
}

/** Zieht Figur piece mit der offenen Augenzahl. Gleiche Validierung für Mensch und Bot. */
export function applyMove(state, piece) {
  if (state.phase !== 'move') throw new Error('Jetzt nicht ziehen');
  const mv = legalMoves(state).find(m => m.piece === piece);
  if (!mv) throw new Error('Unerlaubter Zug');
  const s = clone(state);
  const seat = s.current;
  s.seq++;
  s.pieces[seat][piece] = mv.to;
  if (mv.capture) s.pieces[mv.capture.seat][mv.capture.piece] = HOUSE;
  s.last = { type: 'move', seat, value: s.dice, piece, from: mv.from, to: mv.to, capture: mv.capture, note: null };
  if (s.pieces[seat].every(p => p === GOAL)) {
    s.phase = 'over'; s.winner = seat; s.dice = null;
    return s;
  }
  if (s.dice === 6) { s.phase = 'roll'; s.dice = null; s.tries = 0; }
  else nextPlayer(s);
  return s;
}

/** Bot: Zielzug vor Schlagen vor Fortschritt; bei Gleichstand niedrigste Figurnummer. */
export function chooseBotMove(state) {
  const moves = legalMoves(state);
  if (!moves.length) return null;
  const score = m => (m.goal ? 3e6 : 0) + (m.capture ? 2e6 : 0) + (m.to + 1) * 100 + (m.to - Math.max(m.from, 0));
  let best = moves[0];
  for (const m of moves) if (score(m) > score(best)) best = m; // strikt größer → stabil
  return best.piece;
}

/** Prüft einen geladenen Spielstand grob auf Gültigkeit. */
export function isValidState(s) {
  try {
    if (!s || s.v !== 1 || !Array.isArray(s.seats) || s.seats.length < 2 || s.seats.length > 4) return false;
    if (!s.seats.some(x => x.kind === 'human')) return false;
    if (!['roll', 'move', 'over'].includes(s.phase)) return false;
    if (s.phase === 'move' && !(s.dice >= 1 && s.dice <= 6)) return false;
    if (s.current < 0 || s.current >= s.seats.length) return false;
    return s.pieces.length === s.seats.length && s.pieces.every(a => a.length === 4 && a.every(p => Number.isInteger(p) && p >= -1 && p <= GOAL));
  } catch { return false; }
}
