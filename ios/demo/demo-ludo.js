// Lumvero-Ludo-Rundgang fuer das Pruefvideo: Besetzung zeigen, 1 Mensch gegen 1 Bot starten,
// wuerfeln und markierte Figuren ziehen, zur Auswahl zurueck, Partie fortsetzen, weiterspielen.
(function () {
  const D = window.DEMO;
  const q = (s) => document.querySelector(s);
  const visible = (s) => { const e = q(s); return e && !e.closest('[hidden]') && e.getBoundingClientRect().width > 0; };
  async function play(ms) {
    const end = Date.now() + ms;
    while (Date.now() < end) {
      if (visible('#modal') && !q('#modal').hidden) { await D.tap('#modal-ok', { after: 900 }); continue; }
      if (visible('#view-win') && !q('#view-win').hidden) return;
      if (q('#dice.ready')) { await D.tap('#dice', { after: 1300 }); continue; }
      if (q('.piece.legal')) { await D.tap('.piece.legal', { after: 1300 }); continue; }
      await D.wait(400);
    }
  }
  D.run([
    () => { try { localStorage.clear(); } catch (e) {} },
    () => D.wait(1200),
    () => D.tap('#seat-count button[data-n="4"]', { after: 1400 }),
    () => D.tap('#seat-list button[data-seat="2"][data-kind="human"]', { after: 1200 }),
    () => D.tap('#seat-count button[data-n="2"]', { after: 1400 }),
    () => D.tap('#btn-start', { after: 1500 }),
    () => play(55000),
    () => D.tap('#btn-menu', { after: 2000 }),
    () => D.tap('#btn-resume', { after: 1500 }),
    () => play(60000),
  ]);
})();
