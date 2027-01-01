// node tools/parade.mjs [outDir] - the walk-out, the salute and the three switches in a real browser: every ending, every way out of a scene, pause and F8 in the middle of one, and what is left when replay or cinematics are off. BASE = address of the game
import { chromium } from 'playwright-core';
const out = process.argv[2], BASE = process.env.BASE ?? 'http://localhost:5180/', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] }); let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); };

/** one pad that exists only for the page, and a witness who writes down in every frame what was on the screen */
const inside = () => {
  let P = null; const up = () => ({ pressed: false, touched: false, value: 0 }), frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }); navigator.getGamepads = () => [P && { ...P, axes: [...P.axes], buttons: P.buttons.map((q) => ({ ...q })), timestamp: performance.now() }, null, null, null];
  window.__pad = { plug: async () => { P = { id: 'Sanal', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, up) }; await frames(3); }, unplug: async () => { P = null; await frames(4); }, tap: async (i) => { P.buttons[i] = { pressed: true, touched: true, value: 1 }; await frames(4); P.buttons[i] = up(); await frames(3); } };
  const seen = (window.__seen = { modes: new Set(), panels: 0, goal: -1, back: -1, first: '' }); let was = '';
  const look = () => { requestAnimationFrame(look); const G = window.__game; if (!G?.S) return; const S = G.S; if (!G.started) { was = ''; return; } seen.modes.add(G.D.mode); if (!document.querySelector('.pn').classList.contains('off')) seen.panels++; if (S.phase !== was) { if (S.phase === 'goal') seen.goal = G.time; if (S.phase === 'kickoff') { if (was === 'goal') seen.back = G.time; seen.first = JSON.stringify([S.cfg, S.set?.team, S.score, S.ps.map((p) => [p.speed, p.skill, p.power, Math.round(p.x), Math.round(p.z)])]); } was = S.phase; } }; look();
};
const open = async (query, { before, size = { width: 1600, height: 900 } } = {}) => {
  const c = await b.newContext({ locale: 'tr-TR', viewport: size }), p = await c.newPage(), err = []; p.on('pageerror', (e) => err.push(e.stack || String(e))); p.on('console', (m) => m.type() === 'error' && err.push(m.text())); await p.addInitScript(inside); if (before) await p.addInitScript(before);
  const ready = () => p.waitForFunction('window.__ready === true', null, { timeout: 60000 }); await p.goto(BASE + '?' + query + '&seed=3&yagmur=0&sure=60'); await ready();      // of two values in an address the first one counts: what the query says goes before what is usual here
  const g = {
    p, get: (f) => p.evaluate(`(()=>{const G=__game,S=G.S;return ${f}})()`), until: (f, ms = 20000) => p.waitForFunction(`(()=>{const G=__game,S=G.S;return ${f}})()`, null, { timeout: ms, polling: 'raf' }).then(() => true, () => false), key: (k) => p.keyboard.press(k, { delay: 60 }), pad: (f, ...a) => p.evaluate(([f, a]) => window.__pad[f](...a), [f, a]), shot: async (n) => { if (out) await p.screenshot({ path: `${out}/toren_${n}.png` }); },
    go: async (url) => { await p.goto(BASE + '?' + url); await ready(); }, off: (q) => p.evaluate(`document.querySelector('${q}').classList.contains('off')`), text: (q) => p.evaluate(`document.querySelector('${q}').innerText.replace(/\\s+/g,' ').trim()`), panel: () => p.evaluate("(()=>{const e=document.querySelector('.pn');return e.classList.contains('off')?'':e.querySelector('h3').textContent})()"),
    /** a clean page for the witness */ watch: () => p.evaluate('(()=>{const s=__seen;s.modes.clear();s.panels=0;s.goal=s.back=-1})()'), saw: (m) => p.evaluate(`__seen.modes.has('${m}')`),
    result: async (ms = 25000) => { await p.waitForFunction("!document.querySelector('.pn').classList.contains('off')", null, { timeout: ms }).catch(() => {}); return g.panel(); }, /** back to the title, which takes no ENTER in its first third of a second */ title: async () => { await g.get('G.home()'); const ok = await g.until('!G.started&&!G.busy'); await p.waitForTimeout(420); return ok; },
    /** until something is so; whoever has a restart takes it */
    play: async (f, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; ) { if (await g.get(f)) return true; const n = await g.get("(S.phase==='setpiece'||S.phase==='kickoff')&&S.set?S.who(S.set.taker)?.seat??-1:-1"); if (n === 1) await g.pad('tap', 0); else if (!n) await g.key('KeyS'); await p.waitForTimeout(120); } console.log('    zaman aşımı:', f, await g.get("[S.phase,S.time.toFixed(1),S.period].join(' ')")); return false; },
    /** the last seconds of the second half with this score. The whistle itself comes from the match */
    late: async (h, a) => { await g.play("S.phase==='play'&&!G.busy"); await g.watch(); await g.get(`(S.score=[${h},${a}],S.period=2,S.addT=0,S.over=0,S.time=S.len+1)`); return g.play("S.phase==='full'"); },
    /** the scene that is on, at this many seconds of its own */ scene: async (t, name) => { const ok = await g.until(`G.scene&&G.scene.t>=${t}`); if (ok && name) await g.shot(name); return ok; },
    /** the striker alone in front of an empty goal: an ordinary goal through the ordinary sequence */
    goal: async () => { for (let i = 0; i < 4; i++) { await g.play("S.phase==='play'&&!G.busy&&!G.seq"); await g.watch(); await g.get("(()=>{const f=S.ps[9],k=S.gk(1),d=S.dir[0];S.set=null;S.ball.owner=null;f.x=d*39;f.z=1;f.face=d*Math.PI/2;Object.assign(S.ball,{x:f.x+d*.5,y:.11,z:f.z,vx:0,vy:0,vz:0});S.gain(f);f.ownT=1;k.lock=1.2;k.state='down';k.clip='stumble';k.t=0;S.ctrl=f;S.me.act(f,'shoot',.7,d*.3,.7)})()"); if (await g.until("S.phase==='goal'", 5000)) return true; } return false; },
    end: async () => { check('sayfada hata yok', !err.length, err.slice(0, 3).join(' | ')); await c.close(); },
  }; return g;
};
const LIVE = "!G.scene&&!G.A.stage&&!G.busy&&(S.phase==='kickoff'||S.phase==='play')", FRESH = `${LIVE}&&S.period===1&&!S.score[0]&&!S.score[1]`;

console.log('\n1. SAHAYA ÇIKIŞ'); let first = '';
{
  const g = await open('home=0&rakip=1&mode=single'); await g.key('Enter'); check('ENTER maçı değil çıkışı başlatır', (await g.scene(0.45, 'cikis_1_bas')) && (await g.get("S.phase==='intro'&&G.D.mode==='parade'"))); await g.scene(1.2, 'cikis_2_yuruyus'); const names = await g.text('.vs'); check('kim kime karşı yazılı, skorbord yok', !(await g.off('.vs')) && /ŞİMŞEK.*TORMENTA/.test(names) && (await g.off('.sb')), names); check('nasıl geçileceği yazılı', /ENTER.*Geç/.test(await g.text('.sk')), await g.text('.sk'));
  await g.scene(2.7, 'cikis_3_kaptanlar'); await g.scene(3.8, 'cikis_4_ev_yuzleri'); await g.scene(5.3, 'cikis_5_konuk_yuzleri'); check('dağılırken adlar kalkar', (await g.scene(6.4, 'cikis_6_dagilis')) && (await g.off('.vs'))); await g.scene(7.4, 'cikis_7_havadan'); const t0 = await g.get('G.time-G.scene.t'), ok = await g.until(LIVE, 6000), t = (await g.get('G.time')) - t0; await g.shot('cikis_8_santra'); check('kendiliğinden biter, santra başlar', ok && t < 9, `${t.toFixed(1)} s`); first = await g.p.evaluate('__seen.first');
  await g.p.waitForTimeout(900); check('skorbord gelir, sahneden iz kalmaz', !(await g.off('.sb')) && (await g.off('.vs')) && (await g.off('.sk')) && (await g.get("G.D.mode!=='parade'&&!G.D.eye"))); check('maç oynanır', await g.play("S.phase==='play'&&S.time>1")); await g.shot('cikis_9_mac');
  await g.key('KeyP'); await g.watch(); await g.get('G.rematch()'); check('yeniden başlatınca çıkış tekrarlanmaz', (await g.until(FRESH)) && !(await g.saw('parade'))); await g.end();
  const h = await open('home=0&rakip=1&mode=single&intro=0'); await h.key('Enter'); check('?intro=0: doğrudan santra', (await h.until(LIVE, 8000)) && !(await h.saw('parade'))); check('çıkışlı ve çıkışsız maç aynı maçtır', first && first === (await h.p.evaluate('__seen.first'))); await h.end();
  const a = await open('auto&home=0&rakip=1&mode=single'); check('?auto çıkışı oynatmaz', (await a.until("S.phase==='play'")) && !(await a.saw('parade'))); await a.end();
  const w = await open('home=3&rakip=4&mode=versus', { size: { width: 1024, height: 768 } }); await w.pad('plug'); await w.pad('tap', 0); check('karşılıklı maçta P1 ve P2 adların yanında', (await w.scene(1.3, 'cikis_versus_4x3')) && /P1.*FALKEN.*SIMBA CITY.*P2/.test(await w.text('.vs')), await w.text('.vs')); await w.end();
}

console.log('\n2. ÇIKIŞI GEÇMEK');
{
  const g = await open('home=0&rakip=2&mode=single'), ways = [['ENTER', () => g.key('Enter')], ['Boşluk', () => g.key('Space')], ['tıklama', () => g.p.mouse.click(800, 500)]];
  for (const [n, f] of ways) { await g.key('Enter'); await g.scene(0.8); await f(); const ok = await g.until(LIVE, 2500); await g.p.waitForTimeout(400); check(`${n}: hemen santra, bekleyen tuş yok`, ok && (await g.get("!G.paused&&!G.cuts.length&&(S.phase==='kickoff'||S.set?.team!==0)")) && !(await g.panel())); await g.title(); }
  await g.key('Enter'); await g.key('Enter'); await g.watch(); check('perde inerken ikinci ENTER: çıkış hiç başlamaz', (await g.until(LIVE, 4000)) && !(await g.saw('parade'))); await g.title();
  await g.key('Enter'); await g.scene(0.8); for (const k of ['ArrowUp', 'KeyS', 'KeyD', 'ShiftLeft']) await g.key(k); check('oyun tuşları geçmez', await g.get('!!G.scene&&!!G.exit')); await g.key('Escape'); await g.p.waitForTimeout(200); const t = await g.get('G.scene.t'); await g.p.waitForTimeout(500); check('ESC duraklatır, sahne bekler', (await g.panel()) === 'DURAKLATILDI' && (await g.get('G.scene.t')) === t); await g.shot('cikis_duraklatildi'); await g.key('Enter'); check('DEVAM: kaldığı yerden sürer', (await g.until(`!G.paused&&G.scene&&G.scene.t>${t}+0.3`)) && !(await g.panel()));
  await g.key('F8'); check('F8 not alır', await g.until('G.desk.on')); const u = await g.get('G.scene.t'); await g.p.keyboard.type('çıkış'); await g.key('Enter'); check('not kapanınca sahne sürer', (await g.until('!G.desk.on')) && (await g.until(`!G.scene||G.scene.t>${u}+0.2`))); check('sonra maç başlar', await g.until(LIVE)); await g.title();
  await g.pad('plug'); for (const [n, i] of [['A', 0], ['START', 9]]) { await g.pad('tap', 0); check(`kumandayla başlar, ipucu A der (${n})`, (await g.scene(0.8)) && /^A /.test(await g.text('.sk')), await g.text('.sk')); await g.pad('tap', i); const ok = await g.until(LIVE, 2500); await g.p.waitForTimeout(400); check(`${n}: hemen santra, pas da duraklatma da olmaz`, ok && (await g.get("!G.paused&&(S.phase==='kickoff'||S.set?.team!==0)"))); await g.title(); }
  await g.pad('tap', 0); await g.scene(0.8); await g.pad('unplug'); check('kumanda koparsa sahne durur', (await g.until('G.paused')) && /KOPTU/.test(await g.panel()), await g.panel()); await g.end();
}

console.log('\n3. MAÇ SONU');
{
  /** one ending from the whistle to the panel: t = seconds of the scene that are photographed */
  const ending = async (title, query, h, a, name, mode, want, more) => {
    const g = await open('intro=0&' + query); if (/versus/.test(query)) { await g.pad('plug'); await g.pad('tap', 0); } else await g.key('Enter'); check(`${title}: maç biter`, await g.late(h, a)); for (const [i, t] of [0.6, 1.6, 2.6, 3.8, 5.6].entries()) { const ok = await g.scene(t, `${name}_${i + 1}`); if (!i) check('tören başlar', ok && (await g.get(`G.D.mode==='${mode}'`)), await g.get('G.D.mode')); } if (more) await more(g);
    const t = await g.result(); check(`panel: ${want}`, t === want, t); await g.shot(`${name}_panel`); await g.key('Enter'); check('rövanş ya da sonraki maç düdükle başlar', (await g.until(FRESH)) && (await g.get("G.D.mode!=='parade'")) && !(await g.panel())); await g.end();
  };
  const right = (t) => async (g) => check('kazanan tribünün önünde, tribün yüksekte', await g.get(`S.ps.filter(p=>!p.off&&p.team===${t}).every(p=>Math.hypot(p.x-G.scene.at.x,p.z-G.scene.at.z)<9)`)), snow = async (g) => check('saha karla kaplı, kar yağar', await g.get('G.w.pitch.u.uSnow.value===1&&G.w.fx.snow.visible&&!G.w.fx.rain.visible'));
  await ending('ŞİMŞEK kazanır', 'home=0&rakip=1&mode=single', 2, 0, 'galibiyet', 'parade', 'KAZANDIN!', right(0)); await ending('ŞİMŞEK kaybeder', 'home=0&rakip=3&mode=single', 0, 1, 'yenilgi', 'parade', 'KAYBETTİN', right(1)); await ending('başka ev sahibi kazanır, karda', 'home=3&rakip=0&mode=single&yagmur=2', 1, 0, 'falken', 'parade', 'KAZANDIN!', async (g) => { await snow(g); await right(0)(g); });
  await ending('karşılıklı, P2 kazanır', 'home=2&rakip=4&mode=versus', 1, 3, 'versus_p2', 'parade', 'P2 KAZANDI!', right(1)); await ending('beraberlik', 'home=1&rakip=2&mode=single&draw=draw', 1, 1, 'beraberlik', 'row', 'BERABERE', async (g) => check('sonra tribüne dönerler', await g.get("G.D.mode==='parade'&&G.scene.shot===1&&S.ps.every(p=>p.off||Math.cos(p.face)>.7)")));

  const c = await open('intro=0&mode=cup', { before: () => { if (!localStorage.getItem('sd.cup')) localStorage.setItem('sd.cup', '{"r":3,"lives":3,"pts":5000}'); } }); await c.key('Enter'); check('kupa finali biter', await c.late(2, 1)); check('şampiyonun kendi töreni: kupa kalkar', (await c.until("G.D.mode==='hero'&&G.trophy.visible")) && (await c.get('!G.scene'))); await c.p.waitForTimeout(1200); await c.shot('sampiyon_1'); await c.p.waitForTimeout(3500); await c.shot('sampiyon_2'); await c.key('Enter'); check('ENTER sonuca götürür', (await c.result(1500)) === 'KUPA SENİN!', await c.panel()); await c.shot('sampiyon_panel'); await c.end();
}

console.log('\n4. MAÇ SONUNU GEÇMEK');
{
  const g = await open('intro=0&home=0&rakip=1&mode=single'); await g.key('Enter');
  for (const [n, f] of [['ENTER', () => g.key('Enter')], ['ESC', () => g.key('Escape')], ['tıklama', () => g.p.mouse.click(800, 700)]]) { await g.late(2, 0); await g.scene(1); await f(); check(`${n}: sonuç hemen gelir, oyun duraklamaz`, (await g.result(1200)) === 'KAZANDIN!' && (await g.get('!G.paused')), await g.panel()); await g.key('Enter'); await g.until(FRESH); }
  await g.watch(); await g.p.waitForTimeout(8500); check('geçilen törenin paneli sonraki maçta çıkmaz', (await g.p.evaluate('__seen.panels')) === 0 && !(await g.saw('parade'))); await g.end();
}

console.log('\n5. TEKRAR VE SİNEMATİK');
{
  const told = async (query, name) => { const g = await open('intro=0&home=0&rakip=1&mode=single&' + query); await g.key('Enter'); const ok = await g.goal(); check(`${name}: gol olur`, ok); await g.p.waitForTimeout(2000); await g.shot(`gol_${name}`); await g.until("S.phase==='kickoff'||S.phase==='play'", 25000); const s = await g.p.evaluate('({m:[...__seen.modes],t:__seen.back-__seen.goal})'); check(`${name}: skor 1-0, gol anlatımı bitti`, await g.get('S.score[0]===1&&!S.score[1]&&!G.seq&&!G.rp'), await g.get('S.score.join("-")')); return { g, ...s }; };
  const a = await told('', 'hepsi_acik'); check('hepsi açık: tekrar gösterilir', a.m.includes('replay') && a.m.includes('hero'), `${a.t.toFixed(1)} s`); await a.g.end(); const r = await told('replay=0', 'tekrarsiz'); check('tekrar kapalı: sevinçten sonra doğrudan santra', !r.m.includes('replay') && r.m.includes('hero') && r.t < a.t - 1.5, `${r.t.toFixed(1)} s`); await r.g.end();
  const c = await told('cinema=0', 'sinematiksiz'), G = c.g; check('sinematik kapalı: tekrar kalır, başka yüz yok', c.m.includes('replay') && !c.m.includes('react'), `${c.t.toFixed(1)} s`); await G.play("S.phase==='play'"); await G.watch(); await G.get("S.events.push({e:'wind',p:S.ps[9]})"); await G.p.waitForTimeout(400); check('fırtına vuruşu oyunu kesmez', (await G.get('!G.face')) && !(await G.saw('face')));
  await G.get("S.events.push({e:'card',p:S.ps[16],card:1})"); await G.p.waitForTimeout(500); check('kart yine söylenir, kamera kesmez', /SARI KART/.test(await G.text('.bn')) && !(await G.saw('ref')) && (await G.get('!G.cuts.length')), await G.text('.bn')); await G.shot('kart_sinematiksiz'); await G.late(1, 0); const t0 = Date.now(), t = await G.result(6000); check('maç sonu: tören yok, sonuç kısa sürede', t === 'KAZANDIN!' && Date.now() - t0 < 4500 && !(await G.saw('parade')), `${t} ${((Date.now() - t0) / 1000).toFixed(1)} s`); await G.end();
  const n = await told('cinema=0&replay=0', 'ikisi_kapali'); check('ikisi kapalı: en kısası', !n.m.includes('replay') && !n.m.includes('react') && n.t < r.t, `${n.t.toFixed(1)} s`); await n.g.end();
}

console.log('\n6. ÜÇ SEÇENEK');
{
  const g = await open(''), kept = () => g.p.evaluate("['intro','replay','cinema'].map(k=>localStorage.getItem('sd.'+k)).join()"), now = () => g.get("['intro','replay','cinema'].map(k=>+G.presentation.now[k]).join('')"); check('varsayılan: üçü açık, hiçbiri yazılmamış', (await now()) === '111' && (await kept()) === ',,', await kept()); await g.get("G.presentation.set('replay',false)"); check('biri kapanır, ötekiler kalır', (await now()) === '101' && (await kept()) === ',0,', await kept()); await g.go('seed=3'); check('yenilemeden sonra da', (await now()) === '101'); await g.go('seed=3&replay=1&intro=0'); check('adres baskın ama geçici', (await now()) === '011' && (await kept()) === ',0,', await now());
  await g.get("G.presentation.set('intro',true)"); await g.key('Enter'); check('seçilen, adresin önüne geçer', await g.scene(0.6)); await g.end(); const e = await open('lang=en'); await e.key('Enter'); await e.scene(0.8, 'cikis_en'); check('İngilizce', /Skip/.test(await e.text('.sk')), await e.text('.sk')); await e.end();
  const s = await open('', { before: () => { Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new DOMException('kapalı', 'SecurityError'); }; } }); await s.key('Enter'); check('depolama kapalıyken de çıkarlar', await s.scene(0.6)); await s.end();
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); await b.close(); process.exitCode = bad ? 1 : 0;
