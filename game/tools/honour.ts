// node tools/honour.ts - the man of the match over the farewell: is he the one of the analysis, has he really done what stands beside his name, does he come up over a picture with his own side in it, and is nothing of him left afterwards. What it looks like can only be seen in the browser
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { setLang, type Lang } from '../src/core/lang.ts';
import { widen } from '../src/game/follow.ts';
import { Ledger, minutes } from '../src/game/ledger.ts';
import { CLEAR, standouts } from '../src/game/merits.ts';
import { Level, Salute, type Scene } from '../src/game/parade.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { Territory } from '../src/game/territory.ts';
import { newInput, type Ev, type KickKind, type Pl } from '../src/game/types.ts';

const DT = 1 / 60; let bad = 0;
const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);

// ------------------------------------------------------------------ a page made of cardboard, no more than the caption and the page of the analysis touch
class El {
  kids: (El | string)[] = []; cls = new Set<string>(); attrs: Record<string, string> = {}; style: Record<string, unknown> = { setProperty() {} }; innerHTML = ''; lang = '';
  get className() { return [...this.cls].join(' '); } set className(x) { this.cls = new Set(x.split(' ').filter(Boolean)); } get classList() { const c = this.cls; return { add: (x: string) => c.add(x), remove: (x: string) => c.delete(x), contains: (x: string) => c.has(x) }; }
  get textContent(): string { return this.kids.map((k) => (typeof k === 'string' ? k : k.textContent)).join(''); } set textContent(x) { this.kids = [x]; }
  append(...K: (El | string)[]) { this.kids.push(...K); } replaceChildren(...K: (El | string)[]) { this.kids = K; } setAttribute(k: string, v: string) { this.attrs[k] = v; }
  /** what was put in front of it on the page */ front: El[] = []; before(e: El) { this.front.push(e); }
  find(cls: string): El[] { return this.kids.flatMap((k) => (typeof k === 'string' ? [] : [...(k.cls.has(cls) ? [k] : []), ...k.find(cls)])); }
}
Object.assign(globalThis, { document: { createElement: () => new El(), createElementNS: () => new El() }, location: { search: '?lang=tr' } });
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : s.endsWith('/player/view.ts') ? { url: 'data:text/javascript,export const HAIRS = []; export class PlayerView {}', shortCircuit: true } : next(s, c)) });
const { hero, Honour, STAY, told, when } = await import('../src/ui/honour.ts'), { SAY, StarPage } = await import('../src/ui/analysis-star.ts'), { words } = await import('../src/ui/match-words.ts'), { TEAMS } = await import('../src/player/kit.ts'), { NUMS } = await import('../src/game/actors.ts');

/** the caption as it is read */
const over = new El(), honour = new Honour(over as unknown as HTMLElement), e = over.front[0], up = () => !e.cls.has('off');
const read = () => { const b = [...e.innerHTML.matchAll(/<b class="an">([^<]*)<\/b>/g)].map((m) => m[1]); return { head: /<small>([^<]*)</.exec(e.innerHTML)?.[1], num: b[0], name: b[1], done: b.slice(2) }; };

// ------------------------------------------------------------------
head('1. GERÇEK MAÇLAR');
{
  interface Fallen { id: number; own: boolean; pen: boolean; how: KickKind; min: number }
  const wrong: string[] = [], N = 40, kinds: Record<string, number> = {}, seen = { quiet: 0, keeper: 0, back: 0, lost: 0, draw: 0, so: 0, extra: 0, own: 0, late: 0 }, samples: string[] = [];
  for (let i = 0; i < N; i++) {
    const seed = 640000 + i, away = 1 + (i % 4), teams = [TEAMS[0], TEAMS[away]] as const, book = new Ledger(), field = new Territory(), goals: Fallen[] = [], none = newInput(), fail = (what: string) => wrong.push(`${seed}: ${what}`);
    const S = new Sim({ half: 70, difficulty: [0.45, 0.76, 0.95, 0.62][i % 4], seed, human: false, style: STYLES[away], extra: i % 3 === 0, draw: i % 3 === 1 }, [0.8, 0.8]); S.setPhase('kickoff');
    for (let n = 0; n < 60 * 900 && S.phase !== 'full'; n++) {
      S.step(DT, none); book.step(S); field.step(S, book); for (const q of S.events) if (q.e === 'goal') goals.push({ id: q.by.id, own: q.own, pen: q.pen, how: q.how, min: Math.max(1, Math.ceil(S.minute)) }); S.events.length = 0;
      if (S.phase === 'goal' && S.phaseT > 0.6) S.afterGoal(S.lastGoal === 0 ? 1 : 0); if (S.phase === 'half') S.nextHalf();
    }
    if (S.phase !== 'full') fail('maç bitmedi'); const q = hero(S, book, field), page = new StarPage({ S, teams, colors: ['#ffffff', '#ff0000'], book, field, pads: false }); page.draw(); const said = (page.parts[0] as unknown as El).find('said')[0];
    seen.so += +!!S.so; seen.extra += +(S.period > 2); seen.own += goals.filter((g) => g.own).length; if (!q) { seen.quiet++; continue; }
    honour.show(q, teams[q.team], NUMS[q.by]); const c = read(), id = q.team * 11 + q.by, his = goals.filter((g) => g.id === id && !g.own), T = words(), W = SAY.tr;
    if (c.head !== said.find('crown')[0].textContent || c.name !== said.find('an')[0].textContent || c.name !== teams[q.team].players[q.by] || +c.num !== NUMS[q.by] || e.cls.has('away') !== !!q.team) fail(`analizde ${said.textContent}, yazıda ${c.head} ${c.num} ${c.name}`);
    // what he has done once more, from the events and the numbers of the match itself
    if (!c.done.length || c.done.length > 2 || /undefined|NaN/.test(e.innerHTML)) fail(`yazı ${c.done.join(' | ')}`); const [first] = q.deeds, late = (t: string) => t.split('+').reduce((a, b) => a + +b, 0);
    for (const s of c.done) {
      const once = /^(\d+(?:\+\d+)?)' (\D+)$/.exec(s), more = /^(\d+) (\D+)$/.exec(s);
      if (/^[\d+' ]+$/.test(s)) { if (s.split(' ').map((m) => late(m.slice(0, -1))).join() !== his.map((g) => g.min).join()) fail(`goller ${s}, maçta ${his.map((g) => g.min)}`); }
      else if (once && [W.deed.assist(1), W.deed.save(1), W.deed.block(1)].includes(once[2])) { if (once[2] === W.deed.save(1) && (q.by || S.stats.saves[q.team] !== 1)) fail(s); }
      else if (once) { const g = his[0], named = g && (g.pen ? T.penalty : (T.how as Partial<Record<KickKind, string>>)[g.how]); if (his.length !== 1 || late(once[1]) !== g.min || (named ? once[2] !== named && once[2] !== T.set.freekick : ![W.deed.goal(1), T.storm, T.set.freekick].includes(once[2]))) fail(`${s}, maçta ${JSON.stringify(his)}`); if (once[1].includes('+')) seen.late++; }
      else if (more) { const n = +more[1], what = more[2]; if (what === W.deed.goal(n) ? n !== his.length : what === W.deed.save(n) ? q.by || n !== S.stats.saves[q.team] : what === W.deed.assist(n) ? n > S.score[q.team] - his.length : what !== W.deed.block(n) || !q.by) fail(`${s} doğru değil`); } else fail(`okunmuyor: ${s}`);
    }
    kinds[first.kind] = (kinds[first.kind] ?? 0) + 1; seen.keeper += +!q.by; seen.back += +(S.ps[id].role === 'DF'); seen.lost += +(S.winner === 1 - q.team); seen.draw += +(S.winner < 0); if (samples.length < 7) samples.push(`${c.num} ${c.name} ${c.done.join(' · ')}`);
  }
  check(`${N} maçta yazıdaki kişi analizin MAÇIN OYUNCUSU, yaptıkları maçın olaylarıyla aynı`, !wrong.length, wrong.slice(0, 5).join(' | ') || samples.join(' | ')); check('kaleci ve yenilen taraftan biri de seçildi, beraberlik ve uzatma da görüldü', seen.keeper > 0 && seen.lost > 0 && seen.draw > 0 && seen.extra > 0, JSON.stringify({ ...seen, ...kinds })); honour.off();
}

// ------------------------------------------------------------------
head('2. TEK TEK OLAYLAR');
/** a pitch on which only happens what the test says, at the minute it says */
const lab = () => {
  const S = new Sim({ half: 70, difficulty: 0.76, seed: 1, human: true }), book = new Ledger(), field = new Territory(), b = S.ball, tick = (...E: Ev[]) => { S.now += DT; S.events.push(...E); book.step(S); field.step(S, book); S.events.length = 0; }; S.setPhase('kickoff'); S.phase = 'play'; S.set = null; S.events.length = 0; tick();
  const at = (period: number, m: number) => { S.period = period; S.time = (m / minutes(period)) * S.len; b.owner = null; tick(); }, place = (p: Pl, x: number, z: number) => { b.x = x * S.dir[p.team]; b.z = z * S.dir[p.team]; b.owner = null; b.last = p; b.lastTeam = p.team; };
  const shoot = (p: Pl, kind: KickKind = 'shot', o: { pen?: boolean; free?: boolean; hot?: boolean } = {}) => { place(p, 43, 0); p.kick = { kind, at: 0, tot: 1, done: true, power: 0.7, ax: 0, az: 0, target: null, hot: !!o.hot, fine: 0 }; b.shot = { by: p, t: 0, on: false, fine: false, dist: 0, pen: !!o.pen }; S.rules.direct = o.free ? 'freekick' : ''; S.lastShot = { by: p, t: S.now }; S.stats.shots[p.team]++; tick({ e: 'kick', kind, p, power: 0.7, hot: !!o.hot }); S.rules.direct = ''; return book.shots.at(-1)!; };
  const goal = (by: Pl, team = by.team) => { const pen = !!b.shot?.pen; S.score[team]++; S.phase = 'goal'; b.x = 50.6 * S.dir[team]; b.z = 1; tick({ e: 'goal', team, by, own: by.team !== team, hot: false, dist: 10, how: 'shot', pen }); S.phase = 'play'; b.shot = null; };
  const save = (by: Pl) => { const g = S.gk((1 - by.team) as 0 | 1); S.stats.on[by.team]++; b.shot = null; b.last = g; b.lastTeam = g.team; tick({ e: 'save', gk: g, caught: false, hot: false, by, kind: 'low' }); }, block = (p: Pl, by: Pl) => { b.shot = null; b.last = p; b.lastTeam = p.team; tick({ e: 'block', p, by, v: 20, hot: false }); };
  /** the last pass before the next shot */ const feed = (p: Pl, to: Pl) => { place(p, 20, -20); S.stats.pass[p.team]++; tick({ e: 'kick', kind: 'pass', p, power: 0.4, hot: false }); place(to, 36, 0); b.owner = to; S.stats.passOk[p.team]++; tick(); };
  return { S, book, field, at, shoot, goal, save, block, feed, ten: S.ps[10], nine: S.ps[9], back: S.ps[13], foe: S.ps[20], best: () => hero(S, book, field) };
};
{
  /** who, and what he has done, in both languages */
  const line = (L: ReturnType<typeof lab>) => { const q = L.best(); if (!q) return 'kimse'; const say = (l: Lang) => { setLang(l); return told(q).join(' · '); }, en = say('en'), tr = say('tr'); return `${q.team}-${NUMS[q.by]} ${tr} / ${en}`; }, is = (name: string, L: ReturnType<typeof lab>, want: string) => { const got = line(L); check(name, got === want, got === want ? got : `${got}, beklenen ${want}`); };
  is('hiçbir şey olmadıysa yazı da yok', lab(), 'kimse');
  { const L = lab(); L.at(2, 45.4); L.shoot(L.ten, 'volley'); L.goal(L.ten); is('uzayan dakikada tek gol: dakikası ve türü', L, "0-10 90+1' VOLE / 90+1' VOLLEY"); }
  { const L = lab(); L.at(1, 33.5); L.shoot(L.ten, 'shot', { pen: true }); L.goal(L.ten); is('penaltı golü penaltıdır', L, "0-10 34' PENALTI / 34' PENALTY"); }
  { const L = lab(); L.at(3, 6.5); L.shoot(L.ten, 'shot', { free: true }); L.goal(L.ten); is('uzatmada serbest vuruştan gol', L, "0-10 97' SERBEST VURUŞ / 97' FREE KICK"); }
  { const L = lab(); L.at(2, 14.5); L.shoot(L.ten, 'shot', { hot: true }); L.goal(L.ten); is('fırtına golü', L, "0-10 60' FIRTINA / 60' STORM"); }
  { const L = lab(); L.at(2, 14.5); L.shoot(L.ten); L.goal(L.ten); is('düz gol', L, "0-10 60' GOL / 60' GOAL"); }
  { const L = lab(); L.at(1, 11.5); L.shoot(L.ten); L.goal(L.ten); L.at(2, 45.4); L.shoot(L.ten, 'header'); L.goal(L.ten); is('iki gol: sayısı ve dakikaları', L, "0-10 2 GOL · 12' 90+1' / 2 GOALS · 12' 90+1'"); L.at(2, 46.5); L.feed(L.ten, L.nine); L.shoot(L.nine); L.goal(L.nine); is('iki gol ve bir gol pası', L, "0-10 2 GOL · 90+2' GOL PASI / 2 GOALS · 90+2' ASSIST"); }
  { const L = lab(); for (const m of [5, 15, 25, 35]) { L.at(1, m); L.shoot(L.ten); L.goal(L.ten); } is('dört golün dakikaları yazılmaz, satır uzamaz', L, '0-10 4 GOL / 4 GOALS'); }
  { const L = lab(); L.at(2, 30); L.goal(L.back, 0); is('kendi kalesine gol kimseyi maçın oyuncusu yapmaz', L, 'kimse'); L.at(2, 40.5); L.shoot(L.foe); L.goal(L.foe); is('ondan sonra gelen beraberlik golü atanındır', L, "1-9 86' GOL / 86' GOAL"); }
  { const L = lab(); for (const m of [10, 20, 30]) { L.at(1, m); L.shoot(L.ten); L.save(L.ten); } is('kaleci: kurtarışları, forması 1', L, '1-1 3 KURTARIŞ / 3 SAVES'); }
  { const L = lab(), xg = [L.shoot(L.ten).xg]; L.block(L.back, L.ten); L.at(2, 20); xg.push(L.shoot(L.ten).xg); L.block(L.back, L.ten); is('savunmacı: engellediği net pozisyonlar', L, '1-4 2 NET POZİSYON ENGELİ / 2 CLEAR CHANCES BLOCKED'); if (xg.some((v) => v < CLEAR)) check('pozisyonlar netti', false, xg.join()); }
  { const L = lab(); for (let i = 0; i < 9; i++) { L.at(1, i + 1); L.feed(L.nine, L.ten); L.shoot(L.ten); L.block(L.S.gk(1), L.ten); } const q = standouts(L.S.ps, L.book, L.field, 1)[0]; check('yalnız şut pası veren analizde öne çıkar ama unutulmaz diye duyurulmaz', q?.deeds[0].kind === 'key' && !L.best(), q && `${q.deeds[0].n} şut pası`); }
  { const L = lab(); L.at(1, 10); L.shoot(L.ten); L.goal(L.ten); L.ten.off = true; is('oyundan atılan duyurulmaz', L, 'kimse'); }
}

// ------------------------------------------------------------------
head('3. YAZI');
{
  const L = lab(); L.at(2, 45.4); L.shoot(L.ten, 'volley'); L.goal(L.ten); const q = L.best()!; check('perdenin ve panellerin altında, baştan gizli', over.front.length === 1 && !up() && e.attrs.role === 'status'); honour.show(q, TEAMS[0], NUMS[q.by]); const tr = read(); check('Türkçe', up() && e.lang === 'tr' && !e.cls.has('away') && Object.values(tr).flat().join(' ') === "MAÇIN OYUNCUSU 10 RÜZGAR 90+1' VOLE", Object.values(tr).flat().join(' '));
  setLang('en'); const en = read(); check('açıkken dil değişirse o da değişir, ad ve numara aynı kalır', up() && e.lang === 'en' && Object.values(en).flat().join(' ') === "PLAYER OF THE MATCH 10 RÜZGAR 90+1' VOLLEY", Object.values(en).flat().join(' ')); honour.off(); const html = e.innerHTML; setLang('tr'); check('kalkınca gizlidir, dil değişmesi geri getirmez', !up() && e.innerHTML === html); honour.off(); check('iki kez kaldırmak zararsız', !up());
  honour.show({ ...q, team: 1 }, TEAMS[3], NUMS[q.by]); check('konuğun rengi ve oyuncusu', up() && e.cls.has('away') && read().name === 'FUNKE'); honour.off();
}

// ------------------------------------------------------------------
head('4. SELAMIN İÇİNDE');
{
  /** who of a side has his head in the picture, and since when the caption has been there */
  const run = (make: (S: Sim) => Scene, seed: number, team: number, won: number, aspect: number) => {
    const S = new Sim({ half: 110, difficulty: 0.76, seed, human: true }, [0.8, 0.8]); S.setPhase('full'); const scene = make(S), from = when(team, won), seen: number[][] = []; while (scene.t < from + STAY) {
      scene.step(DT); if (scene.t < from) continue; const q = scene.eye(); if (!q) { seen.push([]); continue; } const cam = new THREE.PerspectiveCamera(q.fov * widen(aspect), aspect, 0.1, 300); cam.position.set(q.p.x, q.p.y, q.p.z); cam.lookAt(q.l.x, q.l.y, q.l.z); cam.updateMatrixWorld();
      seen.push(scene.men.filter((m) => m.id < 22 && +(m.id > 10) === team).filter((m) => { const v = new THREE.Vector3(m.x, 1.7, m.z).project(cam); return v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95; }).map((m) => NUMS[m.id % 11]));
    } return seen;
  };
  for (const [name, team, won] of [['ev sahibi kazandı, oyuncu ondan', 0, 0], ['konuk kazandı, oyuncu ondan', 1, 1], ['ev sahibi kazandı, oyuncu yenilenden', 1, 0], ['konuk kazandı, oyuncu yenilenden', 0, 1], ['berabere, ev sahibinden', 0, -1], ['berabere, konuktan', 1, -1]] as const) for (const aspect of [16 / 9, 4 / 3]) {
    const L = [3, 911, 20482].map((seed) => run((S) => (won < 0 ? new Level(S) : new Salute(S, won)), seed, team, won, aspect)), first = Math.min(...L.map((s) => Math.min(...s.slice(0, 60).map((q) => q.length)))), sec = Math.min(...L.map((s) => s.filter((q) => q.length > 1).length / 60)); check(`${name}${aspect < 1.5 ? ', 4:3' : ''}: yazı gelirken kendi takımı resimde`, first >= 2 && sec > 1.5, `ilk saniyede en az ${first} kişi, ${sec.toFixed(1)} / ${STAY} s, formalar ${[...new Set(L.flatMap((s) => s[0]))].sort((a, b) => a - b).join(' ')}`);
  }
  // the clock and the ways out are those of app.ts: whistle, 1.5 s, the curtain is shut 0.39 s later and the scene begins under it
  const app = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8'), line = (s: string) => app.split('\n').find((l) => l.includes(s)) ?? '', end = +(/!cine \? [\d.]+ : champ \? [\d.]+ : ([\d.]+), f: tell/.exec(app)?.[1] ?? 0), begin = +(/if \(cine\) this\.later\.push\(\{ t: ([\d.]+)/.exec(app)?.[1] ?? NaN) + 0.39, all = [[0, 0], [1, 0], [0, -1]].map(([team, won]) => [begin + when(team, won), begin + when(team, won) + STAY]);
  check('düdükten en az üç saniye sonra gelir, sonuçtan önce kalkmıştır', all.every(([a, b]) => a >= 2.98 && b + 0.25 < end), `${all.map((q) => q.map((v) => v.toFixed(1)).join('-')).join(', ')}, sonuç ${end}`);
  check('sahne nasıl biterse bitsin kalkar: geçince, sonuç gelince, rövanşta, menüde', /this\.honour\.off\(\);/.test(line('private leave()')) && /this\.leave\(\)/.test(line('  clean() {')) && /told \|\| this\.S !== S\) return; this\.honour\.off\(\);/.test(line('let told = false; const tell'))); check('yalnız selamda çağrılır, kupa töreninde ve sinematik kapalıyken yok', app.split('this.praise(').length === 3 && line('new Level(S), exit').includes('this.praise(won)') && line('const s = new Salute(S, won)').includes('this.praise(won)'));
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
