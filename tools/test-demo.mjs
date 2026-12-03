// Prueft den Video-Rundgang (ios/demo/demo-ludo.js) lokal in WebKit: laeuft er, ohne haengen zu bleiben?
import { createRequire } from 'node:module';
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const require = createRequire(process.env.PW_PKG || new URL('../package.json', import.meta.url));
const { webkit, devices } = require('playwright');
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', 'www'), demo = path.resolve(here, '..', 'ios', 'demo');
const T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (p === '/') p = '/index.html';
  let f = path.join(root, p); if (/^\/demo-/.test(p)) f = path.join(demo, p);
  if (!fs.existsSync(f)) { r.writeHead(404); r.end(); return; }
  let body = fs.readFileSync(f);
  if (p === '/index.html') body = Buffer.from(body.toString().replace('</body>', '<script src="/demo-core.js"></script><script src="/demo-ludo.js"></script></body>'));
  r.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream' }); r.end(body);
});
await new Promise((r) => srv.listen(8768, '127.0.0.1', r));
const br = await webkit.launch(); const ctx = await br.newContext({ ...devices['iPhone 15'], locale: 'de-DE' }); const pg = await ctx.newPage();
const errs = []; pg.on('pageerror', (e) => errs.push(e.message));
await pg.goto('http://127.0.0.1:8768/');
await pg.waitForTimeout(40000);
const s = await pg.evaluate(() => ({ seq: window.__ludo.ctl.state && window.__ludo.ctl.state.seq, log: window.DEMO.log.filter((x) => /NICHT|FEHLER/.test(x)) }));
await pg.screenshot({ path: path.join(here, '..', 'qa', 'demo-40s.png') });
console.log('seq nach 40 s:', s.seq, 'Probleme:', JSON.stringify(s.log), 'JS-Fehler:', errs.length);
await br.close(); srv.close();
process.exit(s.seq > 10 && !s.log.length && !errs.length ? 0 : 1);
