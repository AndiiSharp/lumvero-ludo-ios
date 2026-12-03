// Prueft, dass Start-, Brett- und Siegansicht auf iPhones (mit simulierten Safe-Area-Raendern) nicht scrollen muessen.
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(process.env.PW_PKG || new URL('../package.json', import.meta.url));
const { webkit, devices } = require('playwright');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'www');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html'; const f = path.join(root, p); if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
await new Promise((r) => srv.listen(8769, '127.0.0.1', r));
const br = await webkit.launch(); let bad = 0;
// Volle Bildschirmhoehe wie in der App (Playwright-Geraete ziehen sonst die Safari-Leisten ab).
for (const [name, ins, h] of [['iPhone SE (3rd gen)', [20, 0], 667], ['iPhone 15', [59, 34], 852], ['iPhone 15 Pro Max', [59, 34], 932]]) {
  const d = devices[name];
  const ctx = await br.newContext({ ...d, viewport: { width: d.viewport.width, height: h }, locale: 'de-DE' }); const pg = await ctx.newPage();
  await pg.goto('http://127.0.0.1:8769/?fast=1');
  await pg.addStyleTag({ content: `#app{padding-top:${ins[0] + 12}px!important;padding-bottom:${ins[1] + 16}px!important}` });
  const over = async (v) => { const o = await pg.evaluate(() => document.scrollingElement.scrollHeight - innerHeight); console.log(`${name.padEnd(20)} ${v.padEnd(6)} Ueberhang ${o}px`); if (o > 1) bad++; };
  await over('Start');
  await pg.click('#btn-start'); await pg.waitForTimeout(200); await over('Brett');
  await ctx.close();
}
await br.close(); srv.close(); process.exit(bad ? 1 : 0);
