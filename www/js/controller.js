// Ablaufsteuerung: Speichern, Bot-Takt, Schutz gegen Doppeltippen und alte Timer.
// Ohne DOM – Zeitgeber, Speicher und Zufall werden hereingereicht (testbar in Node).
import { newGame, applyRoll, applyMove, chooseBotMove, isValidState } from './engine.js';

export const SAVE_KEY = 'lumvero-ludo.save.v1';

export function createController({ storage, rng, schedule, cancel, delays = { roll: 650, move: 750 }, onChange = () => {} }) {
  let state = null;
  let gameId = 0;
  let timer = null;

  function save() {
    try {
      if (state && state.phase !== 'over') storage.setItem(SAVE_KEY, JSON.stringify(state));
      else storage.removeItem(SAVE_KEY);
    } catch { /* Speicher voll/gesperrt: Spiel läuft weiter */ }
  }

  function loadSaved() {
    try {
      const raw = storage.getItem(SAVE_KEY);
      if (!raw) return null;
      const s = JSON.parse(raw);
      return isValidState(s) && s.phase !== 'over' ? s : null;
    } catch { return null; }
  }

  function clearTimer() { if (timer !== null) { cancel(timer); timer = null; } }

  function commit(next) {
    state = next;
    save();
    onChange(state);
    planBot();
  }

  function planBot() {
    clearTimer();
    if (!state || state.phase === 'over') return;
    if (state.seats[state.current].kind !== 'bot') return;
    const myGame = gameId, mySeq = state.seq;
    const wait = state.phase === 'roll' ? delays.roll : delays.move;
    timer = schedule(() => {
      timer = null;
      // Alter Timer? (neues Spiel, Neustart oder bereits gezogen) → nichts tun
      if (myGame !== gameId || !state || state.seq !== mySeq || state.phase === 'over') return;
      if (state.seats[state.current].kind !== 'bot') return;
      if (state.phase === 'roll') commit(applyRoll(state, rng()));
      else if (state.phase === 'move') {
        const piece = chooseBotMove(state);
        if (piece !== null) commit(applyMove(state, piece));
      }
    }, wait);
  }

  return {
    get state() { return state; },
    hasSaved() { return loadSaved() !== null; },
    start(seats) {
      clearTimer(); gameId++;
      commit(newGame(seats));
      return state;
    },
    resume() {
      const s = loadSaved();
      if (!s) return null;
      clearTimer(); gameId++;
      state = s;            // offener Wurf (Phase 'move' + dice) bleibt erhalten
      onChange(state);
      planBot();
      return state;
    },
    /** Menschlicher Wurf. seq muss zum angezeigten Stand passen (Doppeltipp-Schutz). */
    roll(seq) {
      if (!state || state.phase !== 'roll' || state.seq !== seq) return false;
      if (state.seats[state.current].kind !== 'human') return false;
      commit(applyRoll(state, rng()));
      return true;
    },
    move(seq, piece) {
      if (!state || state.phase !== 'move' || state.seq !== seq) return false;
      if (state.seats[state.current].kind !== 'human') return false;
      try { commit(applyMove(state, piece)); return true; } catch { return false; }
    },
    /** Partie verlassen (ohne zu löschen) – stoppt Bot-Timer. */
    leave() { clearTimer(); gameId++; state = null; },
    discardSaved() { try { storage.removeItem(SAVE_KEY); } catch {} },
  };
}
