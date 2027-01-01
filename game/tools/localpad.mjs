// node tools/localpad.mjs [outDir] - two people in a real browser: keyboard and pads that exist only for the page, through menu, match, pause, lost pad, result and rematch. BASE = address of the game
import { chromium } from 'playwright-core';
const out = process.argv[2], BASE = process.env.BASE ?? 'http://localhost:5180/', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] }); let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); };

/** what the page gets instead of the real pads: `__pads.plug(n)`, `pull(n)`, `stick(n, x, z)`, `tap(n, button)`; every rumble is written down in `buzz` */
const virtual = () => {
  const P = [null, null, null, null], buzz = [], up = () => ({ pressed: false, touched: false, value: 0 }), frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }); navigator.getGamepads = () => P.map((p) => p && { ...p, axes: [...p.axes], buttons: p.buttons.map((q) => ({ ...q })), timestamp: performance.now() });
  window.__pads = {
    buzz, plug: async (n) => { P[n] = { id: 'Sanal ' + n, index: n, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, up), vibrationActuator: { playEffect: async (kind, o) => { buzz.push([n, o.strongMagnitude, o.duration]); return 'complete'; }, reset: async () => 'complete' } }; await frames(3); },
    pull: async (n) => { P[n] = null; await frames(3); }, stick: (n, x, z) => { P[n].axes[0] = x; P[n].axes[1] = z; },
    tap: async (n, i) => { P[n].buttons[i] = { pressed: true, touched: true, value: 1 }; await frames(4); P[n].buttons[i] = up(); await frames(3); },
  };
};
/** a fresh visitor opens the game */
const open = async (query) => {
  const c = await b.newContext({ locale: 'tr-TR', viewport: { width: 1600, height: 900 } }), p = await c.newPage(), err = []; p.on('pageerror', (e) => err.push(String(e))); p.on('console', (m) => m.type() === 'error' && err.push(m.text())); await p.addInitScript(virtual);
  await p.goto(BASE + '?seed=3&yagmur=0&intro=0&' + query); await p.waitForFunction('window.__ready === true', null, { timeout: 60000 });
  const g = {
    p, err, get: (f) => p.evaluate(`(()=>{const G=__game,S=G.S;return ${f}})()`), until: (f, ms = 20000) => p.waitForFunction(`(()=>{const G=__game,S=G.S;return ${f}})()`, null, { timeout: ms }).then(() => true, () => false),
    pad: (f, ...a) => p.evaluate(([f, a]) => window.__pads[f](...a), [f, a]), key: (k) => p.keyboard.press(k, { delay: 80 }), shot: async (n) => { if (out) await p.screenshot({ path: `${out}/pad_${n}.png` }); },
    panel: () => p.evaluate("(()=>{const e=document.querySelector('.pn');return e.classList.contains('off')?'':e.querySelector('h3').textContent+' ['+[...e.querySelectorAll('button')].map(b=>(b===document.activeElement?'>':'')+b.textContent).join(' | ')+']'})()"),
    seats: () => p.evaluate("[...document.querySelectorAll('.tt .seat:not([hidden])')].map(e=>e.textContent).join(' · ')"), /** what the title screen has chosen: cup, quick (one person), duo and how the two play */ on: () => p.evaluate("[...document.querySelectorAll('.tt .lb-tab.on, .tt .lb-pair.on:not([hidden])')].map(e=>e.dataset.k).join()"),
    /** Until something is so. The person whose turn it is takes the restart with his own device, `first` / `second` = number of the pad or -1 for the keyboard */
    play: async (f, ms, first, second) => { for (const t = Date.now(); Date.now() - t < ms; ) { if (await g.get(f)) return true; const n = await g.get("S.phase==='goal'?9:(S.phase==='setpiece'||S.phase==='kickoff')&&S.set?S.who(S.set.taker)?.seat??-1:-1"); if (n === 9) await g.key('Enter'); else if (n >= 0) { const d = n ? second : first; if (d < 0) await g.key('KeyS'); else await g.pad('tap', d, 0); } await p.waitForTimeout(120); } console.log('    zaman aşımı:', f, await g.get("[S.phase,S.time.toFixed(1),S.period].join(' ')")); return false; },
    end: async () => { check('sayfada hata yok', !err.length, err.slice(0, 3).join(' | ')); await c.close(); },
  }; return g;
};
const LIVE = "S.phase==='kickoff'||S.phase==='play'", men = 'S.people.all.map(c=>c.man)';

console.log('\n1. MENÜ  kumandayla seçim, kumanda yokken başlamaz');
{
  const g = await open('sure=60'); check('sayfa eski tek oyuncuyla açılır', (await g.get('S.people.all.length')) === 1 && (await g.on()) === 'cup' && !(await g.get("document.querySelector('#hud').dataset.p")), await g.on());
  await g.pad('plug', 0); await g.pad('tap', 0, 15); check('yön tuşu Hızlı Maç’a geçer', (await g.on()) === 'quick' && (await g.get('G.match.now.people')) === 'single', await g.on()); await g.pad('tap', 0, 3); check('Y: karşılıklı, P1 klavye, P2 kumanda', (await g.on()) === 'duo,versus' && /P1Klavye.*P2Kumanda 1/.test(await g.seats()), await g.seats()); await g.shot('menu');
  await g.pad('pull', 0); await g.key('Enter'); await g.p.waitForTimeout(700); check('kumanda çekilince ENTER başlatmaz, menü ne beklediğini söyler', !(await g.get('G.started')) && /bağla/.test(await g.seats()), await g.seats()); await g.shot('menu_bekliyor');
  await g.key('KeyO'); check('O: aynı takım', (await g.on()) === 'duo,coop' && (await g.get('S.people.all.every(c=>c.team===0)'))); await g.key('KeyO'); await g.key('ArrowLeft'); await g.key('Enter'); check('tek kişilik kupa kumandasız başlar', await g.until(`G.started&&(${LIVE})&&S.people.all.length===1&&S.cfg.extra`)); await g.end();
}

console.log('\n2. KARŞILIKLI  ?mode=versus, P1 klavye, P2 kumanda');
{
  const g = await open('mode=versus&rakip=1&sure=60'), { p } = g; await g.pad('plug', 0); check('menüde mod seçili', (await g.on()) === 'duo,versus', await g.seats()); await g.pad('tap', 0, 0); check('P2 A ile başlatır', await g.until(`G.started&&(${LIVE})`)); await p.waitForTimeout(700); await g.shot('versus_santra');
  check('santra kullanılır', await g.play("S.phase==='play'", 15000, -1, 0)); await p.keyboard.down('ArrowLeft'); await g.pad('stick', 0, 1, 0); check('ikisi aynı anda kendi adamını koşturur', await g.play(`S.phase==='play'&&${men}[0].vx<-2&&${men}[1].vx>2`, 15000, -1, 0)); await g.shot('versus_oyun'); check('ikisinin de adı sahada', (await p.evaluate("[...document.querySelectorAll('.tag:not(.off) .who')].map(e=>e.textContent).join()")) === 'P1,P2'); await p.keyboard.up('ArrowLeft'); await g.pad('stick', 0, 0, 0);
  await g.play("S.phase==='play'", 15000, -1, 0); await g.pad('tap', 0, 9); check('START duraklatır', /^DURAKLATILDI/.test(await g.panel()) && !/ZORLUK/.test(await g.panel()), await g.panel()); const t = await g.get('S.time'); await p.waitForTimeout(400); check('zaman durur', t === (await g.get('S.time'))); await g.shot('duraklat');
  const buzz = () => p.evaluate('__pads.buzz.length'), rumble = async () => { await g.pad('tap', 0, 15); await g.pad('tap', 0, 15); await g.pad('tap', 0, 0); }, n0 = await buzz(); await rumble(); check('titreşim kumandadan kapanır ve hatırlanır', /TİTREŞİM: KAPALI/.test(await g.panel()) && (await buzz()) === n0 && (await p.evaluate("localStorage.getItem('sd.rumble')")) === '0', await g.panel()); await rumble(); check('açılınca bir kez titrer', (await buzz()) === n0 + 1 && /TİTREŞİM: AÇIK/.test(await g.panel()));
  await g.pad('tap', 0, 0); check('A devam ettirir', !(await g.panel()) && (await g.until('!G.paused')));
  await g.play("S.phase==='play'", 15000, -1, 0); await g.pad('stick', 0, 1, 0); await g.pad('pull', 0); check('kumanda kopunca maç durur ve kimin koptuğunu söyler', /^P2 KUMANDASI KOPTU/.test(await g.panel()), await g.panel()); await g.shot('koptu'); await g.key('Enter'); await g.key('Escape'); check('ENTER ve ESC maçı ne bitirir ne sürdürür', (await g.get('G.started&&G.paused')) && /^P2/.test(await g.panel()));
  await g.pad('plug', 0); check('dönünce yerini alır, devam için onay ister', /^DURAKLATILDI/.test(await g.panel()) && (await g.get('G.ctl.ready')), await g.panel()); await g.pad('tap', 0, 0); check('maç sürer', await g.until('!G.paused'));
  await p.evaluate('__game.S.cfg.half=5'); check('devre arası', await g.play("S.phase==='half'", 60000, -1, 0)); await p.waitForTimeout(2400); await g.pad('tap', 0, 0); check('2. yarıyı P2 başlatır', await g.until(`S.period===2&&(${LIVE})`)); await p.evaluate('__game.S.score=[0,3]');
  check('maç biter', await g.play("S.phase==='full'", 60000, -1, 0)); await p.waitForFunction("!document.querySelector('.pn').classList.contains('off')", null, { timeout: 20000 }).catch(() => {}); check('kazanan yazılır', /^P2 KAZANDI!/.test(await g.panel()), await g.panel()); await g.shot('versus_sonuc');
  await g.pad('tap', 0, 0); check('rövanş: aynı mod, sıfırdan', await g.until(`(${LIVE})&&S.period===1&&!S.score[0]&&!S.score[1]&&S.people.all.length===2&&S.people.all[1].team===1`)); await g.end();
}

console.log('\n3. AYNI TAKIM  ?mode=coop, iki kumanda');
{
  const g = await open('mode=coop&rakip=2&sure=60'), { p } = g; await g.pad('plug', 1); await g.pad('plug', 2); check('iki kumanda iki kişiye', /P1Kumanda \d.*P2Kumanda \d/.test(await g.seats()), await g.seats()); const [one, two] = await g.get('G.ctl.seats.map(s=>s.pad)'); check('ikisi de ayrı', one !== two && [one, two].every((n) => n === 1 || n === 2)); await g.shot('coop_menu'); await g.pad('tap', one, 0); check('başlar', await g.until(`G.started&&(${LIVE})`));
  check('oyun başlar', await g.play("S.phase==='play'", 30000, one, two)); await g.pad('stick', one, 0, -1); await g.pad('stick', two, 0, 1); check('ikisi iki ayrı adamı ayrı yöne koşturur', await g.play(`S.phase==='play'&&${men}[0]!==${men}[1]&&${men}[0].team===0&&${men}[1].team===0&&${men}[0].vz<-2&&${men}[1].vz>2`, 20000, one, two)); await g.shot('coop_oyun'); await g.pad('stick', one, 0, 0); await g.pad('stick', two, 0, 0);
  await g.play("S.phase==='play'", 30000, one, two); await g.pad('pull', one); check('P1 kopunca klavye önerilir', /^P1 KUMANDASI KOPTU \[>P1 KLAVYEYLE DEVAM/.test(await g.panel()), await g.panel()); await g.key('Enter'); check('klavyeyle sürer, P2 kendi kumandasında', (await g.until('!G.paused')) && (await g.get(`G.ctl.seats[0].kb&&G.ctl.seats[1].pad===${two}`)));
  await g.play("S.phase==='play'", 30000, -1, two); await p.keyboard.down('ArrowRight'); check('klavye P1’in adamını koşturur', await g.play(`S.phase==='play'&&${men}[0].vx>2`, 20000, -1, two)); await p.keyboard.up('ArrowRight'); await g.key('Escape'); for (let i = 0; i < 6 && !/>ANA MENÜ/.test(await g.panel()); i++) await g.key('ArrowRight'); await g.key('Enter'); check('ana menüye dönünce mod durur', (await g.until('!G.started&&!G.busy')) && (await g.on()) === 'duo,coop', await g.on()); await g.end();
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); await b.close(); process.exitCode = bad ? 1 : 0;
