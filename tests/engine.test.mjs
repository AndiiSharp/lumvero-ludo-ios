import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newGame, applyRoll, applyMove, legalMoves, chooseBotMove, absIndex, HOUSE, GOAL } from '../www/js/engine.js';
import { createController, SAVE_KEY } from '../www/js/controller.js';

const H = { kind: 'human' }, B = { kind: 'bot' };
function game(seats, pieces, extra = {}) {
  const s = newGame(seats);
  if (pieces) s.pieces = pieces;
  return Object.assign(s, extra);
}
function dice(...values) { let i = 0; return () => { if (i >= values.length) throw new Error('Würfel leer'); return values[i++]; }; }
function memStorage() { const m = new Map(); return { getItem: k => m.has(k) ? m.get(k) : null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), m }; }
function fakeClock() {
  const q = []; let id = 0;
  return {
    schedule: (fn) => { q.push({ id: ++id, fn }); return id; },
    cancel: (t) => { const i = q.findIndex(x => x.id === t); if (i >= 0) q.splice(i, 1); },
    flush(max = 1000) { let n = 0; while (q.length && n++ < max) q.shift().fn(); return n; },
    q,
  };
}

test('Raussetzen: nur mit 6, und mit 6 hat Raussetzen Vorrang', () => {
  let s = game([H, B], [[HOUSE, HOUSE, HOUSE, 10], [HOUSE, HOUSE, HOUSE, HOUSE]]);
  s = applyRoll(s, 6);
  const m = legalMoves(s);
  assert.ok(m.length > 0 && m.every(x => x.from === HOUSE && x.to === 0), 'nur Raussetzen erlaubt');
  assert.throws(() => applyMove(s, 3), /Unerlaubt/);
  s = applyMove(s, 0);
  assert.equal(s.pieces[0][0], 0);
});

test('Raussetzen entfällt, wenn eigenes Startfeld besetzt ist', () => {
  let s = game([H, B], [[0, HOUSE, HOUSE, HOUSE], [HOUSE, HOUSE, HOUSE, HOUSE]]);
  s = applyRoll(s, 6);
  assert.deepEqual(legalMoves(s).map(m => m.piece), [0]);
});

test('Drei Versuche, wenn alle Figuren im Haus', () => {
  let s = game([H, B]);
  s = applyRoll(s, 2); assert.equal(s.current, 0); assert.equal(s.phase, 'roll');
  s = applyRoll(s, 3); assert.equal(s.current, 0);
  s = applyRoll(s, 4); assert.equal(s.current, 1, 'nach 3 Fehlwürfen ist der Nächste dran');
  let t = game([H, B]);
  t = applyRoll(t, 1); t = applyRoll(t, 6);
  assert.equal(t.phase, 'move');
});

test('Zusatzwurf nach 6 (auch nach Raussetzen), sonst Wechsel', () => {
  let s = game([H, B]);
  s = applyRoll(s, 6); s = applyMove(s, 0);
  assert.equal(s.current, 0); assert.equal(s.phase, 'roll');
  s = applyRoll(s, 6); s = applyMove(s, 0); // Startfeld besetzt → Figur 0 zieht 6
  assert.equal(s.pieces[0][0], 6); assert.equal(s.current, 0);
  s = applyRoll(s, 3); s = applyMove(s, 0);
  assert.equal(s.current, 1);
});

test('Schlagen schickt Gegner ins Haus; eigene Figuren nicht stapeln', () => {
  // Rot (Farbe 0) auf 5, Gelb (Farbe 2) steht absolut auf Feld 8 = Rot-Position 8
  const yellowPos = (8 - 26 + 52) % 52;
  assert.equal(absIndex(2, yellowPos), absIndex(0, 8));
  let s = game([H, B], [[5, 7, HOUSE, HOUSE], [yellowPos, HOUSE, HOUSE, HOUSE]]);
  s = applyRoll(s, 3);
  assert.deepEqual(legalMoves(s).map(m => m.piece), [0, 1], 'Figur 1 darf (7+3=10) ziehen');
  const t = applyRoll(game([H, B], [[5, 7, HOUSE, HOUSE], [yellowPos, HOUSE, HOUSE, HOUSE]]), 2);
  assert.deepEqual(legalMoves(t).map(m => m.piece), [1], 'Figur 0 würde auf Figur 1 landen');
  s = applyMove(s, 0);
  assert.equal(s.pieces[0][0], 8);
  assert.equal(s.pieces[1][0], HOUSE, 'Gegner zurück ins Haus');
  assert.ok(s.last.capture);
});

test('Raussetzen schlägt Gegner auf dem Startfeld', () => {
  const y = (0 - 26 + 52) % 52;
  let s = game([H, B], [[HOUSE, HOUSE, HOUSE, HOUSE], [y, HOUSE, HOUSE, HOUSE]]);
  s = applyMove(applyRoll(s, 6), 0);
  assert.equal(s.pieces[1][0], HOUSE);
});

test('Kein legaler Zug: automatisch weiter', () => {
  let s = game([H, B], [[54, GOAL, GOAL, GOAL], [HOUSE, HOUSE, HOUSE, HOUSE]]);
  s = applyRoll(s, 5); // 54+5 > 56
  assert.equal(s.current, 1); assert.equal(s.phase, 'roll'); assert.match(s.last.note, /Kein Zug/);
  // mit 6 ohne Zug bleibt der Zusatzwurf offen
  let t = game([H, B], [[54, GOAL, GOAL, GOAL], [HOUSE, HOUSE, HOUSE, HOUSE]]);
  t = applyRoll(t, 6);
  assert.equal(t.current, 0); assert.equal(t.phase, 'roll');
});

test('Exaktes Ziel und kein Überspringen im Zielbereich', () => {
  let s = game([H, B], [[53, 51, HOUSE, GOAL], [HOUSE, HOUSE, HOUSE, HOUSE]]);
  s = applyRoll(s, 4);
  assert.deepEqual(legalMoves(s).map(m => m.piece), [], '53+4 zu weit, 51+4 überspringt 53');
  let t = applyRoll(game([H, B], [[53, 51, HOUSE, GOAL], [HOUSE, HOUSE, HOUSE, HOUSE]]), 3);
  assert.deepEqual(legalMoves(t).map(m => m.piece), [0], 'nur exakt ins Ziel');
  t = applyMove(t, 0); assert.equal(t.pieces[0][0], GOAL);
  let u = applyRoll(game([H, B], [[53, 51, HOUSE, GOAL], [HOUSE, HOUSE, HOUSE, HOUSE]]), 2);
  assert.deepEqual(legalMoves(u).map(m => m.piece), [0], '51+2 würde auf 53 stapeln');
  let w = applyRoll(game([H, B], [[48, 52, HOUSE, GOAL], [HOUSE, HOUSE, HOUSE, HOUSE]]), 5);
  assert.deepEqual(legalMoves(w).map(m => m.piece), [], '48→53 überspringt 52');
});

test('Sieg mit allen vier Figuren im Ziel', () => {
  let s = game([H, B], [[GOAL, GOAL, GOAL, 55], [HOUSE, HOUSE, HOUSE, HOUSE]]);
  s = applyMove(applyRoll(s, 1), 3);
  assert.equal(s.phase, 'over'); assert.equal(s.winner, 0);
  assert.throws(() => applyRoll(s, 6));
});

test('Bot: Zielzug vor Schlagen vor Fortschritt, stabil', () => {
  const y = (absIndex(0, 13) - 26 + 52) % 52;
  let s = applyRoll(game([B, H], [[10, 53, 20, HOUSE], [y, HOUSE, HOUSE, HOUSE]]), 3);
  assert.equal(chooseBotMove(s), 1, 'Zielzug');
  s = applyRoll(game([B, H], [[10, 52, 20, HOUSE], [y, HOUSE, HOUSE, HOUSE]]), 3);
  assert.equal(chooseBotMove(s), 0, 'Schlagen (10→13)');
  s = applyRoll(game([B, H], [[10, 40, 20, HOUSE], [HOUSE, HOUSE, HOUSE, HOUSE]]), 3);
  assert.equal(chooseBotMove(s), 1, 'weitester Fortschritt');
  assert.equal(chooseBotMove(s), 1, 'deterministisch');
});

test('Zugrotation mit 3 und 4 Plätzen', () => {
  for (const n of [3, 4]) {
    let s = newGame(Array.from({ length: n }, (_, i) => (i === 0 ? H : B)));
    const order = [];
    for (let k = 0; k < n * 2; k++) { order.push(s.current); s = applyRoll(applyRoll(applyRoll(s, 1), 1), 1); }
    assert.deepEqual(order, Array.from({ length: n * 2 }, (_, k) => k % n));
  }
  assert.deepEqual(newGame([H, B, B]).seats.map(x => x.color), [0, 1, 2]);
  assert.deepEqual(newGame([H, B]).seats.map(x => x.color), [0, 2]);
});

test('Fortsetzen mit offenem Wurf: kein Neuwurf, gleiche Augenzahl', () => {
  const st = memStorage(); const clock = fakeClock();
  const c1 = createController({ storage: st, rng: dice(6), ...clock });
  c1.start([H, B]);
  assert.ok(c1.roll(c1.state.seq));
  assert.equal(c1.state.phase, 'move'); assert.equal(c1.state.dice, 6);
  // "Neustart" der App
  const c2 = createController({ storage: st, rng: () => { throw new Error('darf nicht würfeln'); }, ...fakeClock() });
  assert.ok(c2.hasSaved());
  c2.resume();
  assert.equal(c2.state.phase, 'move'); assert.equal(c2.state.dice, 6);
  assert.equal(c2.roll(c2.state.seq), false, 'Würfeln gesperrt');
  assert.ok(c2.move(c2.state.seq, 0));
});

test('Fortsetzen eines offenen Bot-Zugs', () => {
  const st = memStorage();
  const c1 = createController({ storage: st, rng: dice(6), ...fakeClock() });
  c1.start([B, H]);
  const clock1 = c1; // Bot-Timer absichtlich nicht ausgeführt (App beendet)
  assert.equal(clock1.state.current, 0);
  const s = JSON.parse(st.getItem(SAVE_KEY));
  // Bot hatte schon gewürfelt: offenen Wurf simulieren
  st.setItem(SAVE_KEY, JSON.stringify(applyRoll(s, 6)));
  const clock = fakeClock();
  const c2 = createController({ storage: st, rng: dice(2), ...clock });
  c2.resume();
  assert.equal(c2.state.dice, 6);
  clock.flush(1); // Bot zieht mit der gespeicherten 6
  assert.equal(c2.state.pieces[0][0], 0);
  assert.equal(c2.state.phase, 'roll'); assert.equal(c2.state.current, 0, 'Zusatzwurf');
  clock.flush(1); // Zusatzwurf 2
  assert.equal(c2.state.dice, 2);
});

test('Doppeltippen und alte Bot-Timer lösen keine Extra-Aktion aus', () => {
  const st = memStorage(); const clock = fakeClock();
  const c = createController({ storage: st, rng: dice(3, 3, 3, 3, 3, 3), ...clock });
  c.start([H, B]);
  const seq = c.state.seq;
  assert.ok(c.roll(seq));
  assert.equal(c.roll(seq), false, 'zweiter Tipp mit altem Stand ignoriert');
  // Bot ist jetzt dran? (3 ohne Figur draußen → 2. Versuch des Menschen)
  assert.equal(c.state.current, 0);
  // Bot-Timer nach Neustart
  c.roll(c.state.seq); c.roll(c.state.seq); // 3 Fehlversuche → Bot
  assert.equal(c.state.current, 1); assert.equal(clock.q.length, 1);
  const oldTimer = clock.q[0].fn;
  c.start([H, B]);
  const before = JSON.stringify(c.state);
  oldTimer();
  assert.equal(JSON.stringify(c.state), before, 'alter Timer wirkt nicht im neuen Spiel');
  assert.equal(c.move(c.state.seq, 0), false, 'Ziehen ohne Wurf abgelehnt');
});

test('Nach Spielende keine weiteren Aktionen und kein Spielstand', () => {
  const st = memStorage(); const clock = fakeClock();
  const c = createController({ storage: st, rng: dice(1), ...clock });
  c.start([H, B]);
  st.setItem(SAVE_KEY, JSON.stringify(Object.assign(c.state, { pieces: [[GOAL, GOAL, GOAL, 55], [HOUSE, HOUSE, HOUSE, HOUSE]] })));
  c.resume();
  c.roll(c.state.seq); c.move(c.state.seq, 3);
  assert.equal(c.state.phase, 'over');
  assert.equal(st.getItem(SAVE_KEY), null);
  assert.equal(clock.q.length, 0);
  assert.equal(c.roll(c.state.seq), false);
});

test('Bot-gegen-Bot-Simulation: 300 Partien enden regelgerecht', () => {
  let seed = 12345; const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return 1 + (seed % 6); };
  for (let g = 0; g < 300; g++) {
    const n = 2 + (g % 3);
    let s = newGame(Array.from({ length: n }, (_, i) => (i === 0 ? H : B)));
    let steps = 0;
    while (s.phase !== 'over') {
      if (++steps > 20000) throw new Error('Endlosschleife');
      if (s.phase === 'roll') s = applyRoll(s, rnd());
      else s = applyMove(s, chooseBotMove(s));
      // Invarianten: keine eigenen Figuren gestapelt (außer Ziel), keine Fremdfiguren auf gleichem Feld
      const occ = new Map();
      s.pieces.forEach((arr, seat) => arr.forEach(p => {
        if (p === HOUSE || p === GOAL) return;
        const key = p <= 50 ? 'T' + absIndex(s.seats[seat].color, p) : 'L' + seat + ':' + p;
        assert.ok(!occ.has(key), 'Feld doppelt belegt'); occ.set(key, seat);
      }));
    }
    assert.ok(s.pieces[s.winner].every(p => p === GOAL));
  }
});
