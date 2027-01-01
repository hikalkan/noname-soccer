// node tools/bench.mjs out.jpg "clip=fall,fallback@5@180&n=12" [WxH] - clips on the real body with ground contact, one row each (name@speed@direction in degrees)
import { chromium } from 'playwright-core';
const [out, q, size = '1800x1000'] = process.argv.slice(2), [w, h] = size.split('x').map(Number), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } }); p.on('pageerror', (e) => console.log('ERR', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 300)));
await p.goto(`${process.env.BASE ?? 'http://localhost:5180'}/?dev=body&${q}&intro=0`); await p.waitForFunction('window.__ready === true', null, { timeout: 40000 }).catch((e) => console.log(e.message.slice(0, 100))); await p.screenshot({ path: out, type: 'jpeg', quality: 88 }); await b.close(); console.log('ok');
