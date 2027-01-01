// node tools/shot.mjs <url-query> <out.png> [--wait ms] [--w 1600 --h 900] [--eval "js"] [--eval2 ...]
// Drives the dev server in headless Chrome on the real GPU and stores screenshots.
import { chromium } from 'playwright-core';
const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf('--' + k); return i < 0 ? d : a[i + 1]; };
const W = +opt('w', 1600), H = +opt('h', 900);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=' + (process.env.ANGLE ?? 'd3d11'), '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader=false', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: W, height: H } });
const errs = [];
p.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/X3595/.test(m.text())) errs.push(m.type() + ': ' + m.text().slice(0, 3000)); });
p.on('pageerror', (e) => errs.push('PAGEERR ' + (e.stack || e.message).slice(0, 3000)));
try {
  await p.goto((process.env.BASE ?? 'http://localhost:5180/') + a[0] + (a[0].includes('?') ? '&' : '?') + 'intro=0' /* the first one counts: intro=1 in the query still shows the walk-out */, { waitUntil: 'load' });
  await p.waitForFunction('window.__ready === true', null, { timeout: 45000 });
  const steps = [];
  a.forEach((v, i) => { if (v === '--eval') steps.push(['e', a[i + 1]]); if (v === '--wait') steps.push(['w', +a[i + 1]]); if (v === '--shot') steps.push(['s', a[i + 1]]); });
  for (const [k, v] of steps) {
    if (k === 'w') await p.waitForTimeout(v);
    if (k === 'e') { const r = await p.evaluate(v); if (r !== undefined) console.log(typeof r === 'string' ? r : JSON.stringify(r)); }
    if (k === 's') await p.screenshot({ path: v });
  }
  await p.screenshot({ path: a[1] });
} catch (e) { console.log('FAIL', e.message.slice(0, 600)); }
if (errs.length) console.log([...new Set(errs)].slice(0, 12).join('\n'));
await b.close();
