// node tools/options.mjs [outDir] - the quick match in a real browser: both clubs, three ways a level score can end, the cup beside it, difficulty before the whistle, shirts in the snow, what stays on the GPU, and a browser that keeps nothing. BASE = address of the game
import { registerHooks } from 'node:module';
import { chromium } from 'playwright-core';
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) }); const { TEAMS } = await import('../src/player/kit.ts');
const out = process.argv[2], BASE = process.env.BASE ?? 'http://localhost:5180/', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] }); let bad = 0;
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, N = TEAMS.length, SHORT = TEAMS.map((t) => t.short), FIRST = TEAMS.map((t) => t.kit.shirt), /** the names of all clubs but one, as the title screen offers them */ others = (home) => TEAMS.filter((_, i) => i !== home).map((t) => t.name).join();
/** every line about how a match stands or has ended. One that ends level may be level while it goes on, then comes the whistle and that it is a draw: nobody has won, and nothing goes on after it */
const RESULT = /^(level|goalless|full_time|draw|won|lost|cup|champions|you_|p[12]_|team_(lead|win|champions))/, drawn = (kinds) => /^((level|goalless),)*full_time,draw$/.test(kinds.filter((k) => RESULT.test(k)).join());
/** and the words for it */
const DRAW = { tr: /^Maç berabere bitti!$/, en: /^(It's a draw!|The match ends level!)$/ };

/** one pad that exists only for the page */
const virtual = () => {
  let P = null; const up = () => ({ pressed: false, touched: false, value: 0 }), frames = (n) => new Promise((r) => { const f = () => (n-- > 0 ? requestAnimationFrame(f) : r()); f(); }); navigator.getGamepads = () => [P && { ...P, axes: [...P.axes], buttons: P.buttons.map((q) => ({ ...q })), timestamp: performance.now() }, null, null, null];
  window.__pad = { plug: async () => { P = { id: 'Sanal', index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, up) }; await frames(3); }, tap: async (i) => { P.buttons[i] = { pressed: true, touched: true, value: 1 }; await frames(4); P.buttons[i] = up(); await frames(3); } };
};
/** a fresh visitor opens the game; `before` runs in the page ahead of it */
const open = async (query, before) => {
  const c = await b.newContext({ locale: 'tr-TR', viewport: { width: 1600, height: 900 } }), p = await c.newPage(), err = []; p.on('pageerror', (e) => err.push(String(e))); p.on('console', (m) => m.type() === 'error' && err.push(m.text())); await p.addInitScript(virtual); if (before) await p.addInitScript(before);
  const ready = async () => { await p.waitForFunction('window.__ready === true', null, { timeout: 60000 }); await p.evaluate("(()=>{const s=__game.snd,f=s.say.bind(s),w=(n)=>typeof n==='string'?[n]:[...n.lines,...(n.then??[]).flatMap(w)];window.__said=[];s.say=(...n)=>{__said.push(...n.flatMap(w));f(...n)};window.__heard=[];s.onPlay=(k,i)=>{if(k.startsWith('v_'))__heard.push([k.slice(2),s.tape.index[k.slice(2)][i].t])}})()"); }; await p.goto(BASE + '?seed=3&intro=0&' + query); await ready();
  const g = {
    p, get: (f) => p.evaluate(`(()=>{const G=__game,S=G.S,M=G.match;return ${f}})()`), until: (f, ms = 20000) => p.waitForFunction(`(()=>{const G=__game,S=G.S,M=G.match;return ${f}})()`, null, { timeout: ms }).then(() => true, () => false), key: (k) => p.keyboard.press(k, { delay: 80 }), pad: (f, ...a) => p.evaluate(([f, a]) => window.__pad[f](...a), [f, a]), shot: async (n) => { if (out) await p.screenshot({ path: `${out}/mac_${n}.png` }); },
    reload: async () => { await p.reload(); await ready(); }, board: () => p.evaluate("[...document.querySelectorAll('.sb .tm .an')].map(e=>e.textContent).join('-')"), /** the clubs the title screen offers as a rival */ rivals: () => p.evaluate("[...document.querySelectorAll('.tt .lb-side.rival .lb-mini')].filter(e=>e.offsetWidth).map(e=>e.ariaLabel.split(': ')[1]).join()"), /** the kind of match it has chosen: cup, quick (one person), duo and how the two play */ on: () => p.evaluate("[...document.querySelectorAll('.tt .lb-tab.on, .tt .lb-pair.on:not([hidden])')].map(e=>e.dataset.k).join()"),
    /** with the keys to one of the buttons above the yellow one, press it, and back */ press: async (k) => { const at = () => p.evaluate('document.activeElement?.dataset.k'); await g.key('ArrowUp'); for (let i = 0; i < 6 && (await at()) !== k; i++) await g.key('ArrowLeft'); const ok = (await at()) === k; if (ok) await g.key('Enter'); await g.key('Escape'); return ok && (await at()) === 'start'; }, shirts: () => g.get('[5,16].map(i=>G.A.a[i].view.kit.shirt).join()'),
    panel: () => p.evaluate("(()=>{const e=document.querySelector('.pn');return e.classList.contains('off')?'':e.querySelector('h3').textContent+' ['+[...e.querySelectorAll('button')].map(b=>(b===document.activeElement?'>':'')+b.textContent).join(' | ')+']'})()"), text: () => p.evaluate("document.querySelector('.pn').innerText.replace(/\\s+/g,' ')"), result: async () => { await p.waitForFunction("!document.querySelector('.pn').classList.contains('off')", null, { timeout: 25000 }).catch(() => {}); return g.panel(); },
    /** until something is so; whoever has a restart takes it, a goal is not watched to the end */
    play: async (f, ms = 30000) => { for (const t = Date.now(); Date.now() - t < ms; ) { if (await g.get(f)) return true; const n = await g.get("S.phase==='goal'?9:(S.phase==='setpiece'||S.phase==='kickoff')&&S.set?S.who(S.set.taker)?.seat??-1:-1"); if (n === 9) await g.key('Enter'); else if (n === 1) await g.pad('tap', 0); else if (!n) await g.key('KeyS'); await p.waitForTimeout(120); } console.log('    zaman aşımı:', f, await g.get("[S.phase,S.time.toFixed(1),S.period].join(' ')")); return false; },
    start: async () => { await g.key('Enter'); return g.play("G.started&&!G.busy&&S.phase==='play'"); },
    /** the last seconds of the second half with this score, once the commentator has all of his recordings. The whistle itself comes from the match */
    late: async (h, a) => { await g.play("S.phase==='play'&&!!G.snd.tape&&G.snd.tape.got===G.snd.tape.bytes.length"); await p.evaluate(`(()=>{const S=__game.S;S.score=[${h},${a}];S.period=2;S.addT=0;S.over=0;S.time=S.len+1;__said.length=__heard.length=0})()`); return g.play("S.phase==='half'||S.phase==='full'"); },
    /** what the commentator was told of a match that has ended level, and what he then really says in his language */
    nobody: async (l) => { await g.until("__heard.some(([k])=>k==='draw')", 8000); const [said, heard] = await p.evaluate('[__said,__heard]'); check('spiker de kimseyi kazandırmaz: düdük, sonra berabere', drawn(said), said.join()); check(`${l}: duyulan da bu`, drawn(heard.map(([k]) => k)) && DRAW[l].test(heard.find(([k]) => k === 'draw')[1]), heard.map(([, t]) => t).join(' ')); },
    end: async () => { check('sayfada hata yok', !err.length, err.slice(0, 3).join(' | ')); await c.close(); },
  }; return g;
};
const FRESH = "S.period===1&&!S.score[0]&&!S.score[1]&&!G.busy&&(S.phase==='kickoff'||S.phase==='play')";

console.log('\n1. BERABERLİK  ?home=3&rakip=2&draw=draw&time=day');
{
  const g = await open('home=3&rakip=2&draw=draw&time=day&yagmur=0&sure=60'); check('menüde hızlı maç, rakipler arasında kendi kulübüm yok', (await g.on()) === 'quick' && (await g.get('M.now.people')) === 'single' && (await g.rivals()) === others(3), await g.rivals()); await g.shot('menu'); check('adres kayda geçmez', (await g.p.evaluate("localStorage.getItem('sd.match')")) === null);
  check('başlar', await g.start()); check('skorbord ve formalar', (await g.board()) === 'FLK-RON' && (await g.shirts()) === `${FIRST[3]},${FIRST[2]}`, `${await g.board()} ${await g.shirts()}`); check('tribün ev sahibinin renginde', (await g.get('G.w.stadium.u.uTeam.value.getHexString()')) === FIRST[3].slice(1)); check('iki takım aynı futbolu oynar, kural seçilen', await g.get('S.sty(0)===S.sty(1)&&S.cfg.style.includes(S.sty(1))&&S.cfg.draw&&!S.cfg.extra')); await g.shot('gunduz');
  check('eşit skorla düdük maçı bitirir', (await g.late(1, 1)) && (await g.get("S.phase==='full'&&S.period===2&&!S.so"))); check('kaptanlar orta noktada', await g.until("G.D.mode==='row'")); await g.p.waitForTimeout(1800); await g.shot('el_sikisma'); const t = await g.result(), all = await g.text(); check('panel: BERABERE, kazanan ve kaybeden yok', /^BERABERE \[>RÖVANŞ \| YENİ RAKİP/.test(t) && !/KAZAN|KAYBET|Galibiyet/.test(all), t); await g.shot('berabere');
  await g.nobody('tr'); await g.key('Enter'); check('rövanş: aynı kulüpler, aynı kural, sıfırdan', (await g.until(FRESH)) && (await g.board()) === 'FLK-RON' && (await g.get('S.cfg.draw')) && !(await g.panel()));
  await g.late(0, 0); await g.result(); await g.key('ArrowRight'); await g.key('Enter'); check('yeni rakip: ben aynıyım, o değil', (await g.until(FRESH)) && SHORT.filter((s) => s !== 'FLK' && s !== 'RON').map((s) => `FLK-${s}`).includes(await g.board()), await g.board()); await g.end();
}

console.log('\n2. UZATMA VE PENALTI');
{
  const g = await open('home=1&rakip=4&draw=extra&time=evening&yagmur=0&sure=60'); await g.start(); check('yeşile yakın turkuaza karşı konuk ikinci formasıyla', (await g.shirts()) === `${FIRST[1]},#ff9e1b`, await g.shirts()); await g.shot('ikinci_forma'); check('eşitlikte uzatmaya gider', (await g.late(2, 2)) && (await g.get("S.phase==='half'&&S.next==='extra'")) && /^BERABERE \[>UZATMALARA GEÇ/.test(await g.result()), await g.panel()); await g.key('Enter'); check('uzatma oynanır', await g.until('S.period===3&&!G.busy')); await g.end();
  const h = await open('rakip=1&yagmur=0&sure=60'); await h.start(); check('varsayılan: eşitlikte doğrudan seri', (await h.late(0, 0)) && (await h.get("S.phase==='half'&&S.next==='shootout'")) && /PENALTILARA GEÇ/.test(await h.result()), await h.panel()); await h.key('Enter'); check('seri başlar', await h.until('S.period===5&&!!S.so&&!G.busy'));
  await h.p.evaluate("(()=>{const S=__game.S;S.so.won=1;S.setPhase('full')})()"); check('seriyi kaybeden kaybetmiştir, skor eşit olsa da', /^KAYBETTİN/.test(await h.result()), await h.panel()); await h.end();
}

console.log('\n3. MENÜDEN VE PROGRAMDAN SEÇİM');
{
  const g = await open('yagmur=0'); check('ilk ziyaret: kupa, 1. tur', (await g.on()) === 'cup' && (await g.board()) === 'ŞMK-SMB'); await g.key('ArrowRight'); await g.get("M.pick('home',4)"); check('ev sahibi seçilir: rakipler, skorbord ve saha hemen onu gösterir', (await g.rivals()) === others(4) && (await g.board()) === 'SMB-TOR', await g.board()); await g.key('Digit1'); check('1: ilk rakip', (await g.board()) === 'SMB-ŞMK', await g.board()); await g.get("M.pick('home',0)"); check('rakibin kulübünü seçince yer değiştirirler', (await g.board()) === 'ŞMK-SMB', await g.board()); await g.get('M.swap()');
  const men = () => g.get('[...[0,11].map(k=>S.ps.slice(k,k+11).map(p=>[p.speed,p.skill,p.power,p.left].join()).join(" ")),S.cfg.difficulty,S.cfg.seed]'), m0 = await men(); check('ok tuşlarıyla zorluğa, ENTER, Esc ile geri', await g.press('level')); const m1 = await men(); check('zorluk o maçın rakibinin kararlarını keskinleştirir, iki takımın oyuncularını ve maçı değiştirmez', m0[0] === m0[1] && m1[0] === m0[0] && m1[1] === m0[0] && m1[2] > m0[2] && m1[3] === m0[3], `${m0.slice(2)} → ${m1.slice(2)}`);
  await g.key('ArrowLeft'); check('kupaya dönünce ŞİMŞEK ve turun rakibi, uzatmalı', (await g.board()) === 'ŞMK-SMB' && (await g.get('S.cfg.extra&&!S.cfg.draw&&S.people.all.length===1')), await g.board()); await g.key('ArrowRight'); check('hızlı maça dönünce kendi kulüplerim', (await g.board()) === 'SMB-ŞMK', await g.board());
  await g.get("M.set({half:180,time:'evening',draw:'extra'})"); check('süre, gün ve maç sonu bir kerede', await g.get('S.cfg.half===180&&S.cfg.extra')); await g.reload(); check('yenilemeden sonra hepsi yerinde', (await g.board()) === 'SMB-ŞMK' && (await g.on()) === 'quick' && (await g.get('M.now.people')) === 'single' && (await g.get("S.cfg.half===180&&S.cfg.extra&&M.now.time==='evening'&&M.now.level===2")), await g.board()); await g.shot('aksam');
  await g.p.evaluate("(()=>{const M=__game.match;for(let i=0;i<40;i++){M.turn(i%2?'home':'rival',i%3-1||1);M.step('people');M.step('time');if(i%5===0)M.step('mode')}M.set({mode:'quick',people:'single'})})()"); const want = await g.get(`[M.now.home,M.now.rival].map(i=>${JSON.stringify(SHORT)}[i]).join('-')`); check('hızlı hızlı değiştirince son seçim sahada', (await g.start()) && (await g.board()) === want && (await g.get('S.people.all.length')) === 1, want);
  await g.get("M.set({mode:'cup',home:2})"); check('süren maç seçimden etkilenmez', (await g.board()) === want && (await g.get('G.started&&!G.busy'))); await g.key('Escape'); for (let i = 0; i < 6 && !/>ANA MENÜ/.test(await g.panel()); i++) await g.key('ArrowRight'); await g.key('Enter'); check('menüye dönünce o seçim hazır: kupa', (await g.until('!G.started&&!G.busy')) && (await g.on()) === 'cup' && (await g.board()) === 'ŞMK-SMB', await g.board()); await g.key('ArrowRight'); check('hızlı maçta da yeni ev sahibi', /^RON-/.test(await g.board()), await g.board()); await g.end();
}

console.log('\n4. KAR, FORMALAR VE EKRAN KARTI');
{
  const g = await open('home=3&rakip=0&yagmur=2&sure=60'); check('karda beyaz takım koyu formasını giyer, kulübün rengi beyaz kalır', (await g.shirts()) === `#14171d,${FIRST[0]}` && (await g.get('G.w.stadium.u.uTeam.value.getHexString()')) === FIRST[3].slice(1), await g.shirts()); await g.start(); await g.p.waitForTimeout(1200); await g.shot('kar'); await g.end();
  const h = await open('mode=single'), tour = () => h.p.evaluate(`(async()=>{const G=__game,M=G.match,wait=()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));for(const sky of ['clear','snow'])for(let h=0;h<${N};h++)for(let r=0;r<${N};r++)if(h!==r){M.set({home:h,rival:r,sky});await wait()}const i=G.r.info;return [i.memory.geometries,i.memory.textures,i.programs.length,G.w.scene.children.length]})()`); await tour(); const one = await tour(), two = await tour();
  check(`${N * (N - 1) * 2} kuruluş daha: ne geometri, ne doku, ne gölgelendirici birikir`, one.every((v, i) => two[i] - v < 8) && two[3] === one[3], `${one} → ${two}`); await h.end(); // one match that is not let go of would be more than twenty of each
}

console.log('\n5. KARŞILIKLI BERABERLİK, KUMANDAYLA, İNGİLİZCE SPİKER');
{
  const g = await open('mode=versus&home=2&rakip=3&draw=draw&yagmur=0&sure=60&voice=en'); await g.pad('plug'); await g.pad('tap', 0); check('P2 başlatır', await g.play("G.started&&!G.busy&&S.phase==='play'"));
  // the same man at every number and at both ends, whatever the clubs are called (ability.ts). Only the keepers have legs of their own, and both the same ones
  const { men, seats } = await g.get('({men:S.ps.map(({team,idx,off,speed,skill,power,left})=>({team,idx,off,speed,skill,power,left})),seats:S.people.all.map(c=>c.team).join()})'), sides = [men.slice(0, 11), men.slice(11)], kinds = (L) => [...new Set(L.map(({ speed, skill, power, left }) => [speed, skill, power, left].join(' ')))], field = kinds(men.filter((p) => p.idx)), keepers = kinds(men.filter((p) => !p.idx));
  check('iki tarafta da bir kişi ve sahada on bir oyuncu', seats === '0,1' && men.length === 22 && sides.every((q, t) => q.every((p, i) => p.team === t && p.idx === i && !p.off)), `kişiler ${seats}, oyuncular ${sides.map((q) => q.length).join('-')}`);
  check('sahadaki yirmi oyuncu birebir aynı: hız, beceri, güç ve ayak', field.length === 1, field.join(' | ')); check('iki kaleci birebir aynı', keepers.length === 1, keepers.join(' | '));
  await g.late(3, 3); const t = await g.result(), all = await g.text(); check('ne P1 ne P2 kazandı', /^BERABERE \[>RÖVANŞ/.test(t) && !/KAZAN|KAYBET|ZORLUK/.test(all), t); await g.nobody('en'); await g.shot('versus_berabere');
  await g.pad('tap', 0); check('A: rövanş, yine iki kişi', (await g.until(FRESH)) && (await g.board()) === 'RON-FLK' && (await g.get('S.people.all.length===2&&S.cfg.draw')), await g.board()); await g.end();
}

console.log('\n6. HİÇBİR ŞEY SAKLAMAYAN TARAYICI');
{
  const shut = await open('', () => { Storage.prototype.getItem = Storage.prototype.setItem = () => { throw new DOMException('kapalı', 'SecurityError'); }; }); check('depolama kapalı: varsayılan kupa', (await shut.on()) === 'cup' && (await shut.board()) === 'ŞMK-SMB'); await shut.get("M.set({mode:'quick',home:2})"); check('seçim yine işler, maç başlar', /^RON-/.test(await shut.board()) && (await shut.start()), await shut.board()); await shut.end();
  const junk = await open('', () => { localStorage.setItem('sd.match', '{"home":99,"rival":"x","half":-1,"time":"noon","mode":"quick"'); localStorage.setItem('sd.level', 'zor'); }); check('bozuk kayıt: varsayılanlar', (await junk.on()) === 'cup' && (await junk.get('M.now.level===1&&S.cfg.half===110'))); await junk.end();
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); await b.close(); process.exitCode = bad ? 1 : 0;
