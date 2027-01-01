// node tools/clips.mjs outDir clip:query clip:query ... - renders animation strips from the dev bench in one browser
import { chromium } from 'playwright-core';
const [dir, ...L] = process.argv.slice(2), b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] });
await Promise.all([0, 1, 2].map(async (k) => { const p = await b.newPage({ viewport: { width: 1200, height: 330 } }); for (let i = k; i < L.length; i += 3) { const [c, q = ''] = L[i].split(':'); await p.goto(`http://localhost:5180/?dev=anim&clip=${c}&n=8&sp=1.5&z=12&${q}`); await p.waitForFunction('window.__ready === true', null, { timeout: 30000 }); await p.screenshot({ path: `${dir}/clip_${c}.png` }); } }));
await b.close();
