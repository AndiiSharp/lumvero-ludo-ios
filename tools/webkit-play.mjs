// Spielt Lumvero Ludo in WebKit (iPhone-15-Emulation) offline durch und prÃ¼ft AblÃ¤ufe.
// Aufruf: node tools/webkit-play.mjs [screenshot-ordner]
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
// Playwright-Ort: Umgebungsvariable PW_PKG (package.json eines Ordners mit playwright) oder dieses Projekt.
const require = createRequire(process.env.PW_PKG || new URL('../package.json', import.meta.url));
const { webkit, devices } = require('playwright');

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', 'www');
const shots = path.resolve(process.argv[2] || path.join(here, '..', 'qa'));
fs.mkdirSync(shots, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p.endsWith('/')) p += 'index.html';
  const f = path.join(root, p);
  if (!f.startsWith(root) || !fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
});
await new Promise(r => server.listen(8767, '127.0.0.1', r));
const BASE = 'http://127.0.0.1:8767/index.html';

const browser = await webkit.launch();
const results = [];
let failed = 0;
function check(name, ok, info = '') { results.push(`${ok ? 'OK  ' : 'FAIL'} ${name}${info ? ' â€“ ' + info : ''}`); if (!ok) failed++; }

async function newPage(query = '?fast=1&seed=7') {
  const ctx = await browser.newContext({ ...devices['iPhone 15'], locale: 'de-DE', reducedMotion: 'reduce' });
  // Offline: alles auÃŸer dem lokalen Server blockieren
  await ctx.route(url => !String(url).startsWith('http://127.0.0.1:8767'), r => r.abort());
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push('JS: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.goto(BASE + query, { waitUntil: 'load' });
  return { ctx, page, errs };
}
const st = page => page.evaluate(() => window.__ludo.ctl.state && JSON.parse(JSON.stringify(window.__ludo.ctl.state)));
const visible = (page, sel) => page.locator(sel).isVisible();

/** Ein Schritt als Mensch: Modal bestÃ¤tigen, wÃ¼rfeln oder erste markierte Figur tippen. */
async function humanStep(page) {
  if (await visible(page, '#modal')) { await page.click('#modal-ok'); return 'modal'; }
  if (await page.locator('#dice.ready').count()) { await page.click('#dice'); await page.waitForTimeout(360); return 'roll'; }
  const legal = page.locator('.piece.legal');
  if (await legal.count()) { await legal.first().dispatchEvent('click'); await page.waitForTimeout(310); return 'move'; }
  await page.waitForTimeout(25);
  return 'wait';
}

// 1) Startansicht + Durchspielen 1 Mensch gegen 1 Bot bis zum Sieg
{
  const { ctx, page, errs } = await newPage();
  await page.screenshot({ path: path.join(shots, '1-start.png') });
  const kinds = await page.$$eval('#seat-list button[aria-pressed="true"]', b => b.map(x => x.dataset.kind));
  check('Standard: 1 Mensch gegen 1 Bot', JSON.stringify(kinds) === '["human","bot"]', kinds.join(','));
  check('Kein â€žFortsetzenâ€œ ohne Spielstand', !(await visible(page, '#btn-resume')));
  await page.click('#btn-start');
  let steps = 0, shotMid = false, humanMoves = 0;
  while (!(await visible(page, '#view-win')) && steps < 6000) {
    const a = await humanStep(page); steps++;
    if (a === 'move') humanMoves++;
    if (!shotMid && humanMoves === 6) { await page.screenshot({ path: path.join(shots, '2-brett.png') }); shotMid = true; }
  }
  const won = await visible(page, '#view-win');
  const title = won ? await page.textContent('#win-title') : '';
  check('Partie 1 Mensch + 1 Bot bis zum Sieg', won, `${title}, ${humanMoves} MenschenzÃ¼ge, ${steps} Schritte`);
  await page.screenshot({ path: path.join(shots, '3-sieg.png') });
  check('Nach Sieg kein Spielstand gespeichert', await page.evaluate(() => !window.__ludo.ctl.hasSaved()));
  await page.click('#btn-again');
  const s = await st(page);
  check('â€žNochmalâ€œ mit gleicher Besetzung', s && s.seq === 0 && s.seats.map(x => x.kind).join() === 'human,bot' && await visible(page, '#view-board'));
  await page.click('#btn-menu');
  check('ZurÃ¼ck zur Auswahl zeigt â€žFortsetzenâ€œ', await visible(page, '#btn-resume'));
  check('Keine JS-Fehler (Durchspielen)', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// 2) Doppeltippen wÃ¼rfelt nur einmal
{
  const { ctx, page, errs } = await newPage('?fast=1&seed=3');
  await page.click('#btn-start');
  const before = (await st(page)).seq;
  await page.dblclick('#dice');
  await page.waitForTimeout(20);
  const after = await st(page);
  check('Doppeltipp = genau ein Wurf', after.seq === before + 1, `seq ${before}â†’${after.seq}`);
  check('Keine JS-Fehler (Doppeltipp)', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// 3) Fortsetzen mit offenem Wurf nach Neuladen
{
  const { ctx, page, errs } = await newPage('?seed=11');
  await page.click('#btn-start');
  let s = await st(page), n = 0;
  while (!(s.phase === 'move' && s.seats[s.current].kind === 'human') && n++ < 400) { await humanStep(page); s = await st(page); }
  const open = s;
  check('Menschlicher Wurf offen', open.phase === 'move', `Augenzahl ${open.dice}`);
  await page.reload({ waitUntil: 'load' });
  check('Nach Neustart â€žFortsetzenâ€œ sichtbar', await visible(page, '#btn-resume'));
  await page.click('#btn-resume');
  const r = await st(page);
  const diceEnabled = await page.locator('#dice').isEnabled();
  const legal = await page.locator('.piece.legal').count();
  check('Offener Wurf nicht neu gewÃ¼rfelt', r.phase === 'move' && r.dice === open.dice && r.seq === open.seq && !diceEnabled && legal > 0, `dice ${r.dice}, markiert ${legal}`);
  await page.screenshot({ path: path.join(shots, '4-fortsetzen.png') });
  // Ãœberschreiben nur nach BestÃ¤tigung
  await page.click('#btn-menu');
  await page.click('#btn-start');
  const modalShown = await visible(page, '#modal');
  await page.screenshot({ path: path.join(shots, '5-ueberschreiben.png') });
  await page.click('#modal-cancel');
  const still = await page.evaluate(() => JSON.parse(localStorage.getItem('lumvero-ludo.save.v1')));
  check('Ãœberschreiben fragt nach, Abbrechen behÃ¤lt Partie', modalShown && still && still.seq === open.seq && still.dice === open.dice);
  check('Keine JS-Fehler (Fortsetzen)', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// 4) Fortsetzen eines Bot-Zugs + alter Bot-Timer nach Neustart
{
  const { ctx, page, errs } = await newPage('?seed=5');
  // Bot beginnt: Platz 1 = Bot, Platz 2 = Mensch
  await page.click('#seat-list button[data-seat="0"][data-kind="bot"]');
  await page.click('#seat-list button[data-seat="1"][data-kind="human"]');
  await page.click('#btn-start');
  const s0 = await st(page);
  check('Bot ist zuerst dran', s0.seats[0].kind === 'bot' && s0.current === 0);
  await page.click('#btn-menu');           // Bot-Timer offen â†’ verlassen
  await page.waitForTimeout(1200);
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('lumvero-ludo.save.v1')));
  check('Verlassen stoppt Bot-Timer', saved.seq === s0.seq, `seq ${saved.seq}`);
  await page.click('#btn-resume');
  await page.waitForTimeout(2500);
  const s1 = await st(page);
  check('Bot-Zug wird nach Fortsetzen ausgefÃ¼hrt', s1.seq > s0.seq, `seq ${s0.seq}â†’${s1.seq}`);
  // Neustart wÃ¤hrend Bot-Timer: neues Spiel darf nicht vom alten Timer bewegt werden
  await page.click('#btn-menu');
  await page.click('#seat-list button[data-seat="0"][data-kind="human"]');
  await page.click('#seat-list button[data-seat="1"][data-kind="bot"]');
  await page.click('#btn-resume'); // Bot-Timer lÃ¤uft wieder
  await page.click('#btn-menu');
  await page.click('#btn-start'); await page.click('#modal-ok');
  await page.waitForTimeout(1500);
  const s2 = await st(page);
  check('Alter Bot-Timer wirkt nicht im neuen Spiel', s2.seq === 0 && s2.current === 0 && s2.phase === 'roll');
  check('Keine JS-Fehler (Bot-Fortsetzen)', errs.length === 0, errs.join(' | '));
  await ctx.close();
}

// 5) Zugrotation mit 3 und 4 PlÃ¤tzen, 2 Menschen am selben GerÃ¤t
for (const cfg of [{ n: 3, kinds: ['human', 'bot', 'bot'] }, { n: 4, kinds: ['human', 'bot', 'human', 'bot'] }, { n: 2, kinds: ['human', 'human'] }]) {
  const { ctx, page, errs } = await newPage('?fast=1&seed=' + (20 + cfg.n));
  await page.click(`#seat-count button[data-n="${cfg.n}"]`);
  for (let i = 0; i < cfg.n; i++) await page.click(`#seat-list button[data-seat="${i}"][data-kind="${cfg.kinds[i]}"]`);
  await page.click('#btn-start');
  await page.evaluate(() => {
    window.__order = []; let last = -1, lastSeq = -1;
    setInterval(() => { const s = window.__ludo.ctl.state; if (!s) return; if (s.seq !== lastSeq) { lastSeq = s.seq; if (s.current !== last) { window.__order.push(s.current); last = s.current; } } }, 1);
  });
  let handoffs = 0, handoffNames = [];
  for (let k = 0; k < 400; k++) {
    if (await visible(page, '#modal')) { handoffs++; handoffNames.push(await page.textContent('#modal-title')); }
    await humanStep(page);
    const ord = await page.evaluate(() => window.__order.length);
    if (ord > cfg.n * 3) break;
  }
  const order = await page.evaluate(() => window.__order);
  const cyclic = order.every((v, i) => i === 0 ? v === 0 : v === (order[i - 1] + 1) % cfg.n);
  check(`Zugrotation ${cfg.n} PlÃ¤tze (${cfg.kinds.join('/')})`, cyclic && order.length > cfg.n, order.join('â†’'));
  const humans = cfg.kinds.filter(k => k === 'human').length;
  if (humans >= 2) {
    check(`Ãœbergabe bei ${humans} Menschen sichtbar`, handoffs >= 2, handoffNames.slice(0, 4).join(' | '));
    await page.screenshot({ path: path.join(shots, `6-rotation-${cfg.n}.png`) });
  } else check(`Kein Ãœbergabe-Dialog bei 1 Mensch (${cfg.n} PlÃ¤tze)`, handoffs === 0);
  if (cfg.n === 2) {
    // Ãœbergabe-Dialog explizit abbilden
    for (let k = 0; k < 200 && !(await visible(page, '#modal')); k++) {
      if (await page.locator('#dice.ready').count()) { await page.click('#dice'); await page.waitForTimeout(360); }
      else if (await page.locator('.piece.legal').count()) { await page.locator('.piece.legal').first().dispatchEvent('click'); await page.waitForTimeout(310); }
      else await page.waitForTimeout(25);
    }
    await page.screenshot({ path: path.join(shots, '7-uebergabe.png') });
  }
  check(`Keine JS-Fehler (${cfg.n} PlÃ¤tze)`, errs.length === 0, errs.join(' | '));
  await ctx.close();
}

await browser.close();
server.close();
console.log(results.join('\n'));
console.log(failed ? `\n${failed} FEHLER` : `\nAlle ${results.length} WebKit-PrÃ¼fungen bestanden.`);
process.exit(failed ? 1 : 0);

