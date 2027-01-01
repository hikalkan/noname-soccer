// node tools/guides.mjs [outDir] - help on the pitch in a real browser: next man, landing ring, pass ring, key strip, changing men by hand; through pause, half-time, rematch and a second visit, for one and for two. BASE = address of the game
// Only the address and ENTER are used to get into a match, nothing here knows what the title screen looks like. Situations are put on the grass through window.__game, buttons are pressed on keyboard and pads
import { chromium } from 'playwright-core';
const out = process.argv[2], BASE = process.env.BASE ?? 'http://localhost:5180/', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] }); let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); };

/** what the page gets besides the game: pads that exist only here, and a look at what is lying on the grass */
const helpers = () => {
  const P = [null, null, null, null], up = () => ({ pressed: false, touched: false, value: 0 }), frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }); navigator.getGamepads = () => P.map((p) => p && { ...p, axes: [...p.axes], buttons: p.buttons.map((q) => ({ ...q })), timestamp: performance.now() });
  window.__pads = { plug: async (n) => { P[n] = { id: 'Sanal ' + n, index: n, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, up) }; await frames(3); }, tap: async (n, i) => { P[n].buttons[i] = { pressed: true, touched: true, value: 1 }; await frames(4); P[n].buttons[i] = up(); await frames(3); } };
  const at = (m) => (m.mesh.visible ? { a: m.a, x: m.mesh.position.x, z: m.mesh.position.z, r: m.mesh.material.uniforms.uR.value } : null);
  window.__see = () => { const G = window.__game, p = G.pointers, t = G.w.fx.target; return { change: p.change.map(at), spot: at(p.spot), pass: t.visible, arrow: !!G.w.fx.arrow?.visible, edge: !!document.querySelector('.ea.to:not(.off)'), keys: document.querySelector('.ht')?.classList.contains('off') ? '' : document.querySelector('.ht')?.textContent ?? '' }; };
  /** the ball is loose at this place, and nobody gets a foot to it for a while */
  window.__loose = (b) => { const S = window.__game.S; for (const p of S.ps) { p.cool = 9; p.kick = null; if (p.idx && p.state !== 'down') S.setState(p, 'move', ''); } S.set = null; if (S.phase !== 'play') S.setPhase('play'); Object.assign(S.ball, { owner: null, target: null, shot: null, hot: 0, curl: 0, lift: 0, wob: 0, ...b }); };
  /** this man has it in midfield, far from either goal: nobody is to score while something else is being looked at */
  window.__give = (id) => { const G = window.__game, S = G.S; if (G.seq || S.phase === 'goal') return; S.set = null; if (S.phase !== 'play') S.setPhase('play'); const p = S.ps[id]; p.x = (id % 3 - 1) * 6; p.z = (id % 5 - 2) * 3; for (const q of S.ps) { q.cool = 0; q.kick = null; if (q.state !== 'down') S.setState(q, 'move', ''); } Object.assign(S.ball, { x: p.x, z: p.z, y: 0.125, vx: 0, vy: 0, vz: 0, target: null, shot: null }); S.gain(p, true); };
  /** the match holds still for a photograph, the picture goes on */
  let held = null; window.__freeze = (on) => { const S = window.__game.S; if (on && !held) { held = [S, S.step]; S.step = () => {}; } else if (!on && held) { held[0].step = held[1]; held = null; } };
  /** whom the marks lie under, frame after frame, compared with whom the button would give */
  window.__watch = async (ms) => {
    const G = window.__game, r = { n: 0, right: 0, foe: 0, mine: 0, gk: 0, nobody: 0 }, end = performance.now() + ms; while (performance.now() < end) {
      await frames(1); const S = G.S, all = S.people.all; window.__see().change.forEach((m, i) => { if (!m || m.a < 0.4) return; const c = all[i], p = c && S.ps.find((p) => Math.hypot(G.A.a[p.id].x - m.x, G.A.a[p.id].z - m.z) < 0.01); r.n++; if (!p) { r.nobody++; return; } if (p === c.next) r.right++; if (p.team !== c.team) r.foe++; if (!p.idx) r.gk++; if (p !== c.next && all.some((d) => d.man === p)) r.mine++; });
      if (S.phase === 'play' && !S.pk && (S.ball.owner?.team === 0 || Math.abs(S.ball.x) > 25)) window.__give(19);
    } return r;
  };
  /** a high ball from start to grass: every frame of it, and where it really came down */
  window.__flight = async (b) => {
    const S = window.__game.S, tell = S.emit, log = []; let down = null; S.emit = function (e) { if (e.e === 'bounce' && !down) down = { x: S.ball.x, z: S.ball.z }; tell.call(S, e); }; window.__loose(b);
    for (let n = 0; n < 900 && !down; n++) { await frames(1); const s = window.__see().spot; if (!down) log.push(s && { ...s, h: S.ball.y }); } await frames(20); const after = window.__see().spot; S.emit = tell; return { log, down, after };
  };
};
/** a visitor opens the game; `c` = somebody who has been here before */
const open = async (query, c) => {
  c ??= await b.newContext({ viewport: { width: 1600, height: 900 } }); const p = await c.newPage(), err = []; p.on('pageerror', (e) => err.push(String(e))); p.on('console', (m) => m.type() === 'error' && err.push(m.text())); await p.addInitScript(helpers);
  await p.goto(BASE + '?seed=3&intro=0&' + query); /* without the walk-out: it is not about that */ await p.waitForFunction('window.__ready === true', null, { timeout: 90000 });
  const g = {
    p, c, err, get: (f) => p.evaluate(`(()=>{const G=__game,S=G.S;return ${f}})()`), run: (f) => p.evaluate(`(async()=>{const G=__game,S=G.S;${f}})()`), until: (f, ms = 20000) => p.waitForFunction(`(()=>{const G=__game,S=G.S,V=__see();return ${f}})()`, null, { timeout: ms }).then(() => true, () => false),
    see: () => p.evaluate('__see()'), key: (k) => p.keyboard.press(k, { delay: 70 }), pad: (f, ...a) => p.evaluate(([f, a]) => window.__pads[f](...a), [f, a]), saved: () => p.evaluate("localStorage.getItem('sd.guides')"), shot: async (n) => { if (!out) return; await p.evaluate('__freeze(true)'); await p.screenshot({ path: `${out}/guides_${n}.png` }); await p.evaluate('__freeze(false)'); },
    /** ENTER on the title screen, and on until the ball is in play */
    enter: async (first = () => g.key('Enter')) => { await first(); if (!(await g.until("G.started&&!G.busy&&(S.phase==='kickoff'||S.phase==='play')&&G.D.mode==='play'"))) return false; await p.waitForTimeout(400); await g.run('__give(19)'); return g.until("S.phase==='play'"); },
    end: async (keep) => { check('sayfada hata yok', !err.length, err.slice(0, 3).join(' | ')); await (keep ? p.close() : c.close()); },
  }; return g;
};
const ONE = 'mode=single&rakip=1&yagmur=0&time=night&sure=600&zorluk=1', LOB = '{x:-16,z:-6,y:.3,vx:11,vy:12.5,vz:5}';
const now = (g) => g.get('Object.values(G.guides.now).map(Number).join("")'), defend = "!!S.ball.owner&&S.ball.owner.team===1", marked = (n) => `V.change[${n}]&&V.change[${n}].a>.7`;

console.log('\n1. TEK KİŞİ  varsayılanlar, işaretler, tuşlar');
{
  const g = await open(ONE), { p } = g; check('hepsi açık, depo boş', (await now(g)) === '11111' && (await g.saved()) === null && (await g.get('S.people.all.every(c=>c.auto===true)'))); check('başlıkta çimde işaret yok', await g.get('__see().spot===null&&__see().change.every(m=>!m)'));
  check('ENTER maçı başlatır', await g.enter()); check('savunmada sıradaki adam işaretli', await g.until(`${defend}&&${marked(0)}&&(__freeze(true),true)`)); await g.shot('siradaki'); await p.evaluate('__freeze(false)');
  const w = await p.evaluate('__watch(6000)'); check('işaret hep tuşun vereceği adamın ayağının altında', w.n > 60 && w.right > w.n * 0.93 && !w.foe && !w.gk && !w.nobody, JSON.stringify(w)); check('ikinci kişiden iz yok', !(await g.see()).change[1]);
  const cost = await p.evaluate('(async()=>{const P=__game.pointers,u=P.update;let ms=0,n=0;P.update=function(...a){const t=performance.now();u.apply(this,a);ms+=performance.now()-t;n++};await new Promise(r=>setTimeout(r,3000));delete P.update;return ms/n})()'); check('kare başına yükü yok denecek kadar', cost < 0.3, `${cost.toFixed(3)} ms`);
  // the button itself: what it would have given a step before, and what it gave
  await p.evaluate("(()=>{const S=__game.S,step=S.step;window.__got=[];S.step=function(dt,I){const c=S.me,q=c.next,hit=(Array.isArray(I)?I[0]:I).change.pressed,owner=S.ball.owner;step.call(S,dt,I);if(hit&&q&&owner&&owner.team===1)__got.push([q.id,c.man.id,q.state])}})()");
  for (let i = 0; i < 24; i++) { if (!(await g.get(`${defend}&&Math.abs(S.ball.x)<25`))) await g.run('__give(19)'); await g.until(`${defend}&&${marked(0)}`, 3000); await g.key('KeyQ'); await p.waitForTimeout(200); } const got = await p.evaluate('__got'), hit = got.filter(([q, m, s]) => q === m || s !== 'move'); check('Q her basışta işaretli adamı verir', got.length >= 10 && hit.length === got.length, `${hit.length}/${got.length}`);
  await g.run('__give(9)'); check('top bizdeyken işaret yok', await g.until("S.ball.owner?.team===0&&!V.change[0]", 5000));
  // a pass that is being loaded
  await g.run('__give(8)'); await p.keyboard.down('KeyS'); const lit = await g.until("S.me.charging==='pass'&&S.me.aimAt&&V.pass&&(__freeze(true),true)", 3000), who = await g.get('(()=>{const t=G.w.fx.target.position,a=G.A.a[S.me.aimAt.id];return Math.hypot(t.x-a.x,t.z-a.z)})()').catch(() => 9); await g.run("G.guides.set('pass',false)"); await p.waitForTimeout(120); const dark = await g.see(); await g.run("G.guides.set('pass',true)"); await p.waitForTimeout(120); const again = (await g.see()).pass; await g.shot('pas');
  check('pas dolarken halka topun gideceği adamda', lit && who < 0.01 && again); check('ayarı kapatınca halka, ok ve kenardaki vurgu birlikte söner', !dark.pass && !dark.arrow && !dark.edge, JSON.stringify([dark.pass, dark.arrow, dark.edge])); await p.evaluate('__freeze(false)'); await p.keyboard.up('KeyS'); await p.waitForTimeout(300);
  // the strip with the keys
  await g.run('__give(19)'); const strip = await g.until("V.keys.length>10", 5000); await g.run("G.guides.set('hints',false)"); const gone = await g.until("V.keys===''", 2000); await g.run('__give(9)'); await p.waitForTimeout(300); const still = (await g.see()).keys; await g.run("G.guides.set('hints',true)"); await g.run('__give(19)'); check('tuş yardımı tek ayarla kapanır, açınca geri gelir', strip && gone && still === '' && (await g.until("V.keys.length>10", 5000)));
  await g.run("G.guides.set('hints',false);__give(19);S.dead('penalty',0,S.dir[0]*39,0,'foul')"); check('penaltı anlatımı kapalıyken de durur', await g.until("S.pk&&S.phase==='setpiece'&&V.keys.length>10", 20000), (await g.see()).keys.slice(0, 40)); check('penaltıda sahada işaret yok', !(await g.see()).change[0] && !(await g.see()).spot); await g.shot('penalti'); await g.end();
}

console.log('\n2. YÜKSEK TOP');
for (const [name, more] of [['gece', ONE], ['gündüz_kar', 'mode=single&rakip=1&yagmur=2&time=day&sure=600&zorluk=1'], ['yağmur', 'mode=single&rakip=1&yagmur=1&time=evening&sure=600&zorluk=1']]) {
  const g = await open(more), { p } = g; await g.enter();
  await g.run(`__loose(${LOB})`); await g.until('V.spot&&V.spot.a>.8&&S.ball.vy<-3&&(__freeze(true),true)', 8000); await g.shot('dusus_' + name); await p.evaluate('__freeze(false)'); await p.waitForTimeout(1200); const f = await p.evaluate(`__flight(${LOB})`), seen = f.log.filter(Boolean), first = seen[0], last = seen.at(-1), far = Math.max(0, ...seen.map((s) => Math.hypot(s.x - first.x, s.z - first.z))), miss = f.down && last ? Math.hypot(f.down.x - last.x, f.down.z - last.z) : 9;
  if (!first) { check(`${name}: halka göründü`, false); await g.end(); continue; } check(`${name}: halka topun gerçekten değdiği yerde`, miss < 0.02, `${(miss * 100).toFixed(1)} cm, ${seen.length} kare`); check(`${name}: yerinden kıpırdamaz, inerken küçülür, değince kaybolur`, far < 0.02 && last.r < first.r * 0.5 && seen.every((s, i) => !i || s.r <= seen[i - 1].r + 1e-6) && !f.after, `kayma ${(far * 100).toFixed(1)} cm, ${first.r.toFixed(2)} → ${last.r.toFixed(2)} m`);
  if (name === 'gece') {
    await g.run(`__loose(${LOB})`); await g.until('V.spot&&V.spot.a>.4'); const before = (await g.see()).spot; await g.key('Escape'); await p.waitForTimeout(250); const held = await g.see(); await g.shot('duraklat'); check('duraklatınca panelin arkasında işaret kalmaz', (await g.get('G.paused')) && !held.spot && held.change.every((m) => !m)); await g.key('Enter'); check('sürünce aynı yere döner', (await g.until('!G.paused&&V.spot&&V.spot.a>.2', 3000)) && Math.hypot((await g.see()).spot?.x - before.x, (await g.see()).spot?.z - before.z) < 0.02);
    await g.run('G.guides.set("land",false)'); const none = await p.evaluate(`__flight(${LOB})`); check('ayarı kapalıyken hiç görünmez', none.log.slice(12).every((s) => !s) && !!none.down); await g.run('G.guides.set("land",true)');
    const no = { yerden: '{x:-10,z:0,y:.125,vx:14,vy:0,vz:0}', taca: '{x:0,z:20,y:.3,vx:3,vy:11,vz:12}', şut: '{x:-10,z:0,y:.3,vx:10,vy:11,vz:0,shot:{by:S.ps[9],t:0,on:false}}' }, wrong = []; for (const [k, ball] of Object.entries(no)) { await g.run('__loose({x:0,z:0,y:.125,vx:0,vy:0,vz:0})'); await p.waitForTimeout(250); await g.run(`__loose(${ball})`); for (let i = 0; i < 8; i++) { await p.waitForTimeout(60); if ((await g.see()).spot) { wrong.push(k); break; } } } check(`gösterilmez: ${Object.keys(no).join(', ')}`, !wrong.length, wrong.join(', '));
    for (const cam of [0, 1, 2]) { await g.run(`G.D.zoom=${cam};__give(19)`); await p.waitForTimeout(900); await g.until(`${marked(0)}&&(__freeze(true),true)`, 8000); await g.shot('kamera_' + cam); await p.evaluate('__freeze(false)'); }
  }
  await g.end();
}

console.log('\n3. ELLE SEÇİM VE KALICILIK');
{
  const g = await open(ONE), { p, c } = g; await g.enter(); const autos = 'S.people.all.map(c=>+c.auto).join()'; await g.run("G.guides.set('auto',false)"); check('maç ortasında hemen geçerli', (await g.get(autos)) === '0' && /"auto":false/.test(await g.saved()), await g.saved());
  // the others have the ball, nobody touches the keyboard: nobody but the ball may change the man
  await p.evaluate("(()=>{const S=__game.S,step=S.step;window.__sw={own:0,self:0,n:0};S.step=function(dt,I){const p=S.ctrl,play=S.phase==='play'&&!S.pk;const t=S.ball.target;step.call(S,dt,I);if(!play||S.phase!=='play')return;__sw.n++;if(S.ctrl!==p){if(S.ctrl===S.ball.owner||S.ctrl===S.ball.target||S.ctrl===t||!p.idx||p.off||S.events.some(e=>e.e==='kick'))__sw.own++;else __sw.self++}}})()");
  for (let i = 0; i < 10; i++) { await g.run(`if(S.phase==='play'&&!S.pk&&!G.seq)__give(${[19, 14, 20, 16][i % 4]})`); await p.waitForTimeout(1200); } const m = await p.evaluate('__sw'); check('elle seçimde oyun adamı kendiliğinden değiştirmez', m.self === 0 && m.n > 300, JSON.stringify(m));
  await g.run("G.guides.set('auto',true)"); check('geri açılınca da', (await g.get(autos)) === '1'); await g.run("G.guides.set('auto',false);G.guides.toggle('change')");
  await g.run('G.rematch()'); check('rövanşta sürer', (await g.until("!G.busy&&S.time<3&&(S.phase==='kickoff'||S.phase==='play')")) && (await g.get(autos)) === '0' && (await now(g)) === '01011'); await g.run('__give(19)'); await p.waitForTimeout(600); check('sıradaki adam ayarı kapalı: işaret yok', !(await g.see()).change[0]);
  await g.run("S.people.clear();S.next='second';S.setPhase('half')"); const panel = await g.until("document.querySelector('.pn')&&!document.querySelector('.pn').classList.contains('off')", 15000), under = await g.see(); check('devre arasında işaret yok', panel && !under.spot && under.change.every((x) => !x)); await g.key('Enter'); check('ikinci yarıda sürer', (await g.until('S.period===2&&!G.busy')) && (await g.get(autos)) === '0'); await g.end(true);
  const h = await open(ONE + '&switch=auto&showChange=1&showLand=0', c); check('sonraki ziyarette adres önce gelir, depo durur', (await now(h)) === '11101' && /"auto":false.*"change":false.*"land":true/.test(await h.saved()), await now(h)); await h.run("G.guides.set('land',true)"); check('seçince o ayarda adresin sözü biter', (await now(h)) === '11111' && /"auto":false/.test(await h.saved())); await h.end(true);
  const i = await open(ONE, c); check('adres gidince saklanan geçerli, ilk maçta da', (await now(i)) === '01011' && (await i.get(autos)) === '0'); await i.p.evaluate("localStorage.setItem('sd.guides','{bozuk')"); await i.end(true); const j = await open(ONE, c); check('bozuk kayıtla açılır, varsayılana döner', (await now(j)) === '11111'); await j.end();
}

console.log('\n4. İKİ KİŞİ');
for (const mode of ['versus', 'coop']) {
  const g = await open(`mode=${mode}&rakip=1&yagmur=0&time=night&sure=600&zorluk=1&switch=manual`), { p } = g; await g.pad('plug', 0); check(`${mode}: başlar, ayar iki kişide de geçerli`, (await g.enter()) && (await g.get('S.people.all.length===2&&S.people.all.every(c=>c.auto===false)')) && (await g.saved()) === null);
  await g.run('__give(19)');
  if (mode === 'versus') { check('top P2’de: yalnız P1 işareti görür', await g.until(`${marked(0)}&&!V.change[1]&&(__freeze(true),true)`, 5000)); await g.shot('versus'); await p.evaluate('__freeze(false)'); await g.run('__give(8)'); check('top P1’de: yalnız P2’nin mavi işareti', await g.until(`${marked(1)}&&!V.change[0]&&(__freeze(true),true)`, 5000)); await g.shot('versus_p2'); await p.evaluate('__freeze(false)'); }
  else { check('ikisinin de işareti var', await g.until(`${marked(0)}&&${marked(1)}&&(__freeze(true),true)`, 15000)); await g.shot('coop'); await p.evaluate('__freeze(false)'); const w = await p.evaluate('__watch(6000)'); check('hiçbiri ötekinin adamında değil', w.n > 60 && w.right > w.n * 0.93 && !w.mine && !w.foe && !w.gk && !w.nobody, JSON.stringify(w)); }
  // both press for a while, each on his own device
  await p.evaluate("(()=>{const S=__game.S,step=S.step;window.__two={same:0,n:[0,0],ok:[0,0]};S.step=function(dt,I){const all=S.people.all,q=all.map(c=>c.next),o=S.ball.owner,men=all.map(c=>c.man);step.call(S,dt,I);if(all[0].man===all[1].man)__two.same++;all.forEach((c,i)=>{if(!I[i]?.change.pressed||!q[i]||!o||S.phase!=='play'||(c.mate&&c.mate.man!==men[1-i]))return;__two.n[i]++;if(c.man===q[i]||q[i].state!=='move')__two.ok[i]++})}})()");
  for (let k = 0; k < 14; k++) { await g.run(`if(S.phase==='play'&&!S.pk&&!G.seq)__give(${mode === 'versus' && k & 1 ? 8 : 19})`); await p.waitForTimeout(260); if (mode === 'versus' && k & 1) await g.pad('tap', 0, 4); else { await g.key('KeyQ'); if (mode === 'coop') await g.pad('tap', 0, 4); } await p.waitForTimeout(200); }
  const t = await p.evaluate('__two'); check('klavyede Q, kumandada LB: herkes kendi işaretli adamını alır, kimse aynı adamda değil', t.same === 0 && t.n[0] >= 4 && t.n[1] >= 4 && t.ok[0] === t.n[0] && t.ok[1] === t.n[1], JSON.stringify(t)); await g.end();
}

console.log('\n5. KENDİ KENDİNE İZLEME  ?auto');
{ const g = await open(ONE + '&auto'), { p } = g; await g.until("G.started&&S.phase==='play'", 40000); let seen = 0; for (let i = 0; i < 40; i++) { const s = await g.see(); if (s.spot || s.change.some(Boolean) || s.pass) seen++; await p.waitForTimeout(100); } check('hiç işaret yok, ayar da değişmez', seen === 0 && (await now(g)) === '11111' && (await g.saved()) === null); await g.end(); }

console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); await b.close(); process.exitCode = bad ? 1 : 0;
