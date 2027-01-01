// node tools/penalties.ts [atış serisi sayısı] - penaltılar: saat, hakem, kadraj, girdi, düello, sonuç, maç içi; aynı tohumla hep aynı sonuç. ÖNCE = Tur 12'den önceki kodla aynı düzenekte ölçülen değerler
import { readFileSync } from 'node:fs';
import { Rng } from '../src/core/math.ts';
import { Controls } from '../src/core/input.ts';
import { F } from '../src/game/field.ts';
import { lens, WIDE } from '../src/game/penalty.ts';
import { sudden } from '../src/game/shootout.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input } from '../src/game/types.ts';

const N = +(process.argv[2] ?? 90), DT = 1 / 60, T0 = Date.now(), LV: [string, number][] = [['KOLAY', 0.45], ['ORTA', 0.76], ['ZOR', 0.95]];
/** the game itself uses Math.random only for looks, the scripted player of bot.js for decisions: seeded, a run can be repeated */
let R = new Rng(7); Math.random = () => R.next();
let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
const pc = (a: number, b: number) => (b ? Math.round((100 * a) / b) : 0), head = (t: string) => console.log('\n' + t);

/** a drawn match goes into the shoot-out the way the game does it */
const draw = (seed: number, d: number, o: { human?: boolean; extra?: boolean } = {}) => { const S = new Sim({ half: 110, difficulty: d, seed, human: o.human ?? true, extra: o.extra, style: STYLES[2] }, [0.8, 0.78]); S.score = [3, 3]; S.period = 2; S.time = S.len; S.phase = 'half'; S.next = 'shootout'; return S; };
const series = (seed: number, d: number, human = true) => { const S = draw(seed, d, { human }); S.nextHalf(); S.events.length = 0; return S; };
/** arrows are meant for the picture: app.ts turns them into the pitch with the heading of the lens */
const turn = (S: Sim, I: Input, x: number, up = 0) => { const k = S.pk!, q = lens(k.end, k.lens), h = Math.atan2(q.lx - q.x, q.lz - q.z); I.mx = Math.sin(h) * up - Math.cos(h) * x; I.mz = Math.cos(h) * up + Math.sin(h) * x; };
const used = (I: Input) => { for (const k of BTNS) { I[k].pressed = false; I[k].released = false; } };
const hold = (I: Input, k: (typeof BTNS)[number], d: boolean) => { const b = I[k]; if (d && !b.down) { b.pressed = true; b.t = 0; } if (!d && b.down) b.released = true; b.down = d; if (d) b.t += DT; };

// ------------------------------------------------------------------
head('1. SAAT');
{
  /** plays the end of the current period and tells what comes next */
  const end = (S: Sim) => { S.time = S.len + 0.01; S.phase = 'play'; const I = newInput(); for (let i = 0; i < 1500 && S.phase === 'play'; i++) S.step(DT, I); return S.phase === 'half' ? S.next : S.phase; }, clock = (S: Sim) => `${Math.floor(Math.min(S.minute, S.cap))}:00`;
  const q = new Sim({ half: 40, difficulty: 0.76, seed: 3, human: false }), c = new Sim({ half: 40, difficulty: 0.76, seed: 3, human: false, extra: true }); for (const S of [q, c]) { S.period = 2; S.score = [3, 3]; }
  const a = end(q); q.score = [3, 3]; q.phase = 'half'; q.next = a as typeof q.next; q.nextHalf(); check('hızlı maç: 90. dakikadan doğrudan seriye', a === 'shootout' && clock(q) === '90:00', `skorbord ${clock(q)} (önce 120:00)`);
  const w: string[] = []; for (let i = 0; i < 3; i++) { c.score = [3, 3]; const n = end(c); w.push(n); c.score = [3, 3]; c.phase = 'half'; c.next = n as typeof c.next; c.nextHalf(); if (i < 2) w.push(String(Math.floor(c.minute))); }
  check('kupa: iki uzatma devresi, sonra seri', w.join(' ') === 'extra 90 extra2 105 shootout' && clock(c) === '120:00', `${w.join(' → ')} → ${clock(c)}`);
  for (let i = 0; i < 60 * 30; i++) q.step(DT, newInput()); check('seri boyunca saat durur', clock(q) === '90:00');
}

// ------------------------------------------------------------------
head('2. HAKEM VE KADRAJ');
/** a penalty during the match for team t, up to the whistle */
const spot = (seed: number, t: 0 | 1, d: number, human: boolean, flip = false) => { const S = new Sim({ half: 110, difficulty: d, seed, human }, [0.8, 0.78]), I = newInput(); if (flip) S.dir = [-1, 1]; S.setPhase('kickoff'); for (let i = 0; i < 6; i++) S.step(DT, I); S.setPhase('play'); S.set = null; for (let i = 0; i < 20; i++) S.step(DT, I); S.phase = 'play'; S.dead('penalty', t, S.goalX(t) - S.dir[t] * F.SPOT, 0, 'foul'); for (let i = 0; i < 200 && S.phase !== 'setpiece'; i++) S.step(DT, I); S.events.length = 0; return S; };
{
  const angle = (S: Sim, x: number, z: number, side: number, half = 0.3) => { const e = S.pk!.end, q = lens(e, side), dx = (x - q.x) * e, dz = (z - q.z) * e; return { a: Math.atan2(dz, dx), w: Math.atan2(half, Math.max(0.1, dx)), d: dx }; }, over = (p: { a: number; w: number; d: number }, q: { a: number; w: number; d: number }) => p.d > 0.2 && p.d < q.d && Math.abs(p.a - q.a) < p.w + q.w;
  const ONCE: Record<string, [number, number]> = { 'seri': [24.7, 36], 'maç içi': [17.9, 21] };
  for (const kind of ['seri', 'maç içi']) {
    let way = 0, block = 0, late = 0, hide = 0, was = 0, near = 99, kicks = 0, side = 0; for (let s = 0; s < 44; s++) {
      const S = kind === 'seri' ? series(100 + s, 0.76, false) : spot(100 + s, (s & 1) as 0 | 1, 0.76, false, s % 4 > 1), I = newInput(), k = S.pk!, r = S.refs[0]; if (kind === 'seri') { const so = S.so!; so.order[so.turn] = [S.mates(so.turn)[1 + (s % 10)]]; so.stage = 'after'; so.t = 9; so.turn = (1 - so.turn) as 0 | 1; so.order[so.turn] = [S.mates(so.turn)[1 + (s % 10)]]; so.turn = (1 - so.turn) as 0 | 1; S.step(DT, I); }
      const K = S.pk ?? k; let x = r.x, z = r.z, t = 0; for (let i = 0; i < 700 && t < 90 && S.pk === K; i++) { S.step(DT, I); if (S.pk !== K) break; if (K.t >= 0) t++; way += Math.hypot(r.x - x, r.z - z); x = r.x; z = r.z; const g = angle(S, r.x, r.z, K.lens); for (const q of [angle(S, S.ball.x, S.ball.z, K.lens, 0.15), angle(S, K.taker.x, K.taker.z, K.lens), angle(S, K.end * F.HX, 0, K.lens, F.GW)]) if (over(g, q)) { if (S.events.some((e) => e.e === 'save' || e.e === 'post' || e.e === 'goal' || e.e === 'miss')) late++; else block++; break; }
        if (K.t < 0) { const p = angle(S, K.gk.x, K.gk.z, K.lens), q = angle(S, K.gk.x, K.gk.z, 1); if (over(angle(S, K.taker.x, K.taker.z, K.lens), p)) hide++; if (over(angle(S, K.taker.x, K.taker.z, 1), q)) was++; } else if (S.phase === 'play') near = Math.min(near, Math.hypot(S.ball.x - r.x, S.ball.z - r.z)); if (r.z * K.end < 5) side++; } kicks++; }
    check(`${kind}: hakem yerinde durur`, way / kicks < (kind === 'seri' ? 0.05 : 3), `atış başına ${(way / kicks).toFixed(2)} m (önce ${ONCE[kind][0]} m)`); check(`${kind}: sonuç belli olana kadar top, atıcı ve kalenin önüne girmez`, block === 0 && late / kicks < 2, `${block} kare; seken top arkasından geçerken atış başına ${(late / kicks).toFixed(1)} (önce toplam ${ONCE[kind][1]})`); check(`${kind}: kendi tarafında kalır, şut yolundan uzak`, side === 0 && near > 0.8, `topa en yakın ${near.toFixed(1)} m`); check(`${kind}: atıcı kaleciyi örtmez`, hide === 0, was ? `sabit kamerada ${was} kare örtüyordu` : '');
  }
}

// ------------------------------------------------------------------
head('3. GERÇEK KLAVYE VE OYUN KOLU');
{
  const on: Record<string, (e: unknown) => void> = {}; (globalThis as any).addEventListener = (t: string, f: (e: unknown) => void) => { on[t] = f; }; let pads: unknown[] = []; Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => pads }, configurable: true });
  const key = (code: string, down: boolean) => on[down ? 'keydown' : 'keyup']({ code, repeat: false, preventDefault() {} }), stick = (x: number, shoot = false) => { pads = [{ connected: true, mapping: 'standard', axes: [x, 0, 0, 0], buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: i === 2 && shoot })) }]; };
  /** a kick of the home side: everything the game does between key and simulation */
  const mine = (seed: number) => { let S = series(seed, 0.76); while (S.set!.team !== 0) S = series(++seed, 0.76); return S; }, frame = (S: Sim, C: Controls, n = 1) => { for (let i = 0; i < n; i++) { const I = C.poll(DT); if (I.mx || I.mz) turn(S, I, I.mx, -I.mz); S.step(DT, I); C.used(); } };
  { const S = mine(20), C = new Controls(); key('KeyD', true); frame(S, C, 90); const held = S.charge; key('KeyD', false); frame(S, C, 30); check('düdükten önce basılı D şutu başlatmaz', held === 0 && !S.pk!.taker.kick); key('KeyD', true); frame(S, C, 31); check('bırakıp yeniden basınca bar dolar', S.charging === 'shoot' && S.charge > 0.6 && S.charge < 0.84, `bar ${S.charge.toFixed(2)}`); key('KeyD', false); frame(S, C); check('yeşilde bırakmak temiz vuruş', !!S.pk!.taker.kick && S.pk!.taker.kick.fine > 0); }
  { const S = mine(20), C = new Controls(); key('KeyD', true); key('KeyD', false); frame(S, C, 40); check('yakın çekimi geçen tuş atışa taşmaz', !S.charging && !S.pk!.taker.kick); for (const c of ['KeyS', 'KeyW', 'KeyA', 'KeyQ']) { key(c, true); frame(S, C, 8); key(c, false); frame(S, C, 8); } check('pas, orta, çalım tuşları penaltıyı harcamaz', !S.pk!.taker.kick && S.phase === 'setpiece'); }
  { const S = mine(20), C = new Controls(); key('ArrowLeft', true); frame(S, C, 25); check('önceki yön tuşu nişanı kaydırmaz', S.pk!.aim === 0); key('ArrowLeft', false); frame(S, C, 2); key('ArrowLeft', true); frame(S, C, 30); key('ArrowLeft', false); const a = S.pk!.aim; frame(S, C, 20); check('nişan bırakıldığı yerde kalır', a * S.pk!.end < -0.9 && S.pk!.aim === a, `nişan ${a.toFixed(2)}`); key('ArrowUp', true); frame(S, C, 30); key('ArrowUp', false); check('yukarı tuşu nişanı bozmaz', S.pk!.aim === a); }
  { const S = mine(20), C = new Controls(); stick(0); frame(S, C, 3); stick(-0.6); frame(S, C, 20); const half = S.pk!.aim * S.pk!.end; stick(-1); frame(S, C, 20); stick(0, true); frame(S, C, 31); stick(0); frame(S, C); check('oyun kolu: çubuk oranlı kayar, X vurur', half < -0.2 && half > -0.7 && S.pk!.aim * S.pk!.end < -0.95 && S.pk!.taker.kick!.fine > 0, `yarım çubuk ${half.toFixed(2)}, tam ${(S.pk!.aim * S.pk!.end).toFixed(2)}`); pads = []; }
  { // our keeper: the arrow of the picture has to be the side he dives to
    let hit = 0, n = 0; for (let s = 0; s < 24; s++) { const S = series(60 + s, 0.45), C = new Controls(); if (S.set!.team !== 1) continue; const x = s % 2 ? 'ArrowLeft' : 'ArrowRight', k = S.pk!, z0 = k.gk.z; let down = false; for (let i = 0; i < 400 && k.t < 0.3; i++) { const K = k.taker.kick; if (K && !down && K.at - k.taker.t < 0.06) { key(x, true); down = true; } frame(S, C); } key(x, false); n++; const way = (s % 2 ? -1 : 1) * k.end; if (k.side === way && (k.gk.z - z0) * way > 0.2) hit++; } check('kaleci basılan yöne atlar', n > 5 && hit === n, `${hit}/${n}`); }
}

// ------------------------------------------------------------------
head('4. DÜELLO');
interface Memo { s?: number; k?: number; h?: number[]; mid?: boolean }
/** what a person does: arrow in the picture (-1, 0, 1) and the shot button; left = seconds until the strike */
type Plan = (S: Sim, t: number, m: Memo, left: number) => { x: number; d: boolean };
const any = (m: Memo) => (m.s ??= R.chance(0.5) ? 1 : -1), press = (len: number, side: (m: Memo) => number, arrow: (t: number) => boolean): Plan => (_, t, m) => ({ x: arrow(t) ? side(m) : 0, d: t >= 0.6 && t < 0.6 + len }), GREEN = 0.52;
const SHOT: [string, Plan, number[] | null][] = [
  ['yönsüz, yeşil', press(GREEN, () => 0, () => false), [39, 36, 34]], ['köşe, yeşil', press(GREEN, any, (t) => t > 0.6), [47, 37, 34]], ['ok erken bırakıldı, yeşil', press(GREEN, any, (t) => t > 0.6 && t < 1.06), [42, 37, 36]], ['köşe, kısa basış', press(0.34, any, (t) => t > 0.6), [74, 77, 70]], ['köşe, taşmış', press(0.71, any, (t) => t > 0.6), [7, 7, 7]], ['hep aynı köşe, yeşil', press(GREEN, () => -1, (t) => t > 0.6), [42, 33, 33]],
  ['yarım köşe, yeşil', press(GREEN, any, (t) => t > 0.6 && t < 0.85), null], ['geç seçim, yeşil', press(GREEN, any, (t) => t > 1.12), null], ['usta: geç ve karışık', (_, t, m) => { m.mid ??= R.chance(0.16); return { x: m.mid || t < 1.12 ? 0 : any(m), d: t >= 0.6 && t < 1.12 }; }, null],
];
const go = (lead: number, side: (S: Sim, m: Memo) => number): Plan => (S, _, m, left) => ({ x: left < lead && left > lead - 0.12 ? (m.k ??= side(S, m)) : 0, d: false });
const KEEP: [string, Plan, number[] | null][] = [
  ['hiç basmadan', () => ({ x: 0, d: false }), [56, 52, 50]], ['baştan basılı', (_, __, m) => ({ x: any(m), d: false }), [51, 55, 55]], ['rastgele, anında', go(0.06, (_, m) => any(m)), null], ['rastgele, geç', go(-0.12, (_, m) => any(m)), null],
  ['atıcıyı okuyan', (S, _, m, left) => { const h = (m.h ??= []), seen = h[h.length - 16] ?? 0; h.push(S.pk!.look * S.pk!.end); if (left < 0.06) m.k ??= Math.abs(seen) > 0.35 ? Math.sign(seen) : any(m); return { x: m.k && left > -0.06 ? m.k : 0, d: false }; }, null],      // a quarter of a second behind what the body shows
];
const tally = { kicks: 0, save: 0, saveIn: 0, name: 0, rule: 0, order: 0, stat: 0, series: 0, sudden: 0, long: 0, stuck: 0, aim: 0, aimS: 0, aimN: 0, sad: 0 };
/** the law, written down a second time: decided as soon as one side cannot be caught, in pairs after the fifth */
const verdict = (K: boolean[][]) => { const g = K.map((k) => k.filter(Boolean).length), n = K.map((k) => k.length); if (Math.max(...n) <= 5) return g[0] > g[1] + 5 - n[1] ? 0 : g[1] > g[0] + 5 - n[0] ? 1 : n[0] === 5 && n[1] === 5 && g[0] !== g[1] ? (g[0] > g[1] ? 0 : 1) : -1; return n[0] === n[1] && g[0] !== g[1] ? (g[0] > g[1] ? 0 : 1) : -1; };
interface Sum { me: number; meIn: number; cpu: number; cpuIn: number; fine: number; win: number; how: Record<string, number>; howC: Record<string, number>; why: Record<string, number>; whyC: Record<string, number> }
const play = (d: number, shot: Plan, keep: Plan, n: number, seed = 5000): Sum => {
  const T: Sum = { me: 0, meIn: 0, cpu: 0, cpuIn: 0, fine: 0, win: 0, how: {}, howC: {}, why: {}, whyC: {} }, add = (o: Record<string, number>, k: string) => { o[k] = (o[k] ?? 0) + 1; }; R = new Rng(seed + Math.round(d * 100));
  for (let s = 0; s < n; s++) {
    const S = series(seed + s, d), I = newInput(), st = JSON.stringify(S.stats); let t = 0, m: Memo = {}, last = S.pk, saved = false, loose = false, i = 0, turn0 = -1; tally.series++;
    for (; S.phase !== 'full' && i < 60 * 300; i++) {
      const so = S.so!; if (S.pk !== last) { last = S.pk; t = 0; m = {}; saved = loose = false; } const k = S.pk!, K = k.taker.kick, left = k.t >= 0 ? -k.t : K ? K.at - k.taker.t : 9, a = so.stage === 'after' ? { x: 0, d: false } : (k.taker.team ? keep : shot)(S, t, m, left); turn(S, I, a.x); hold(I, 'shoot', a.d); hold(I, 'tackle', a.d); const bx = S.ball.x * k.end, bz = S.ball.z; S.step(DT, I); used(I); t += DT; if (S.events.some((e) => e.e === 'post' || e.e === 'save')) loose = true;
      if (k.fine && !k.taker.team && !loose && bx < F.HX && S.ball.x * k.end >= F.HX) { const u = (F.HX - bx) / (S.ball.x * k.end - bx), off = Math.abs(bz + (S.ball.z - bz) * u - k.aim * WIDE); loose = true; tally.aimN++; tally.aim = Math.max(tally.aim, off); tally.aimS += off; }      // the first time it gets to the line, untouched
      for (const e of S.events) {
        if (e.e === 'save') saved = true; if (e.e === 'goal') tally.stat++; if (e.e !== 'so') continue; tally.kicks++; if (saved) { tally.save++; if (e.ok) tally.saveIn++; }
        if ((e.how === 'save') !== saved || (e.how === 'goal') !== e.ok) tally.rule++; if (e.by !== k.taker || e.gk !== k.gk || e.by.team !== e.team || e.gk.team === e.team) tally.name++; if (k.gk.clip === 'handshead') tally.sad++; if (so.won !== verdict(so.kicks) || e.last !== so.won >= 0) tally.rule++; if (turn0 === e.team) tally.order++; turn0 = e.team; if (so.won < 0 && sudden(so)) tally.long++;
        if (e.team === 0) { T.me++; T.meIn += +e.ok; T.fine += +e.fine; add(T.how, e.how); add(T.why, e.why); } else { T.cpu++; T.cpuIn += +e.ok; add(T.howC, e.how); add(T.whyC, e.why); } if (so.won < 0) so.t = 2.69;
      } S.events.length = 0;
    }
    if (S.phase !== 'full') tally.stuck++; if (Math.max(...S.so!.kicks.map((k) => k.length)) > 5) tally.sudden++; if (JSON.stringify(S.stats) !== st || S.score.join() !== '3,3') tally.stat++; if (S.so!.won === 0) T.win++;
  } return T;
};
const mix = (o: Record<string, number>, n: number, w: string[]) => w.map((k) => `${pc(o[k] ?? 0, n)}`.padStart(4)).join(''), RES: Record<string, Sum[]> = {};
{
  console.log('  Sen atıyorsun (kaleci sende rastgele, anında)'.padEnd(50) + 'gol % KOLAY ORTA ZOR   önce      ORTA: kurtarış direk aut üst   ters köşe  okundu');
  for (const [n, p, old] of SHOT) { const T = (RES[n] = LV.map(([, d]) => play(d, p, KEEP[2][1], N))), o = T[1]; console.log(`  ${n}`.padEnd(50) + T.map((x) => String(pc(x.meIn, x.me)).padStart(6)).join('') + '   ' + (old ? old.join(' ') : 'yok').padStart(8) + '        ' + mix(o.how, o.me, ['save', 'post', 'wide', 'over']) + '      ' + mix(o.why, o.me, ['wrong']) + '      ' + mix(o.why, o.me, ['read'])); }
  console.log('\n' + '  Kaledesin (sen: köşe, yeşil)'.padEnd(50) + 'rakip % KOLAY ORTA ZOR önce    seriyi kazanma %    ORTA: zamanında geç erken ters');
  for (const [n, p, old] of KEEP) { const T = (RES['k ' + n] = LV.map(([, d]) => play(d, SHOT[1][1], p, N))), o = T[1]; console.log(`  ${n}`.padEnd(50) + T.map((x) => String(pc(x.cpuIn, x.cpu)).padStart(6)).join('') + '   ' + (old ? old.join(' ') : 'yok').padStart(8) + '     ' + T.map((x) => String(pc(x.win, N)).padStart(5)).join('') + '         ' + mix(o.whyC, o.cpu, ['timed', 'late', 'early', 'wrong'])); }
  const g = (n: string, l: number) => pc(RES[n][l].meIn, RES[n][l].me), c = (n: string, l: number) => pc(RES['k ' + n][l].cpuIn, RES['k ' + n][l].cpu), L = [0, 1, 2]; console.log('');
  check('nişangâh = top: temiz vuruş gösterilen yere gider', tally.aim < 0.45 && tally.aimN > 500, `sapma ortalama ${(tally.aimS / tally.aimN).toFixed(2)} m, en çok ${tally.aim.toFixed(2)} m, ${tally.aimN} atış`);
  check('iyi zamanlama öder', L.every((l) => g('köşe, yeşil', l) - g('köşe, kısa basış', l) >= 10 && g('köşe, yeşil', l) - g('köşe, taşmış', l) >= 35), L.map((l) => `${g('köşe, yeşil', l)}/${g('köşe, kısa basış', l)}/${g('köşe, taşmış', l)}`).join('  ') + ' (yeşil/kısa/taşmış)');
  check('oku biraz erken bırakmak cezalandırılmaz', L.every((l) => Math.abs(g('köşe, yeşil', l) - g('ok erken bırakıldı, yeşil', l)) <= 9)); check('köşe, yarım köşeden iyidir', L.every((l) => g('köşe, yeşil', l) - g('yarım köşe, yeşil', l) >= 12)); check('ezber ve erken bakış ustalıktan kötüdür', L.every((l) => g('usta: geç ve karışık', l) >= g('hep aynı köşe, yeşil', l) && g('usta: geç ve karışık', l) >= g('yönsüz, yeşil', l)));
  check('kesin gol yok, umutsuz atış yok', SHOT.every(([n]) => L.every((l) => g(n, l) <= 94 && (n === 'köşe, taşmış' || g(n, l) >= 30)))); check('zorluk hissedilir', g('köşe, yeşil', 0) > g('köşe, yeşil', 1) && g('köşe, yeşil', 1) > g('köşe, yeşil', 2) && c('atıcıyı okuyan', 0) < c('atıcıyı okuyan', 1) && c('atıcıyı okuyan', 1) < c('atıcıyı okuyan', 2));
  check('kaleci: an doğruysa kurtarır, erken yatan görülür, geç kalan yetişemez', [1, 2].every((l) => c('rastgele, anında', l) < c('rastgele, geç', l) && c('rastgele, anında', l) < c('baştan basılı', l)) && L.every((l) => c('atıcıyı okuyan', l) <= c('rastgele, anında', l) + 6)); check('iki tarafın da şansı var', L.every((l) => c('rastgele, anında', l) >= 40 && c('rastgele, anında', l) <= 75 && c('atıcıyı okuyan', l) >= 15));
}

// ------------------------------------------------------------------
head('5. SONUÇ VE SERİ');
check('kurtarılan top gol sayılmaz', tally.saveIn === 0, `${tally.save} kurtarış (önce ORTA kısa basışta 301 kurtarışın 120'si kendi ağlarına)`); check('yazı ile olan aynı: kurtarış KURTARDI, aut KAÇTI', tally.rule === 0, `${tally.kicks} atış`); check('sonuç doğru adama yazılır, kurtaran kaleci başını tutmaz', tally.name === 0 && tally.sad === 0); check('sıra hep değişir, erken bitiş ve ani ölüm kurala uyar', tally.order === 0 && tally.sudden > 10 && tally.long > 10, `${tally.series} seri, ${tally.sudden} ani ölüm`); check('seri ne skora ne maç istatistiğine karışır', tally.stat === 0); check('her seri biter', tally.stuck === 0);
{
  const S = series(77, 0.76), I = newInput(), out = S.mates(1).at(-1)!; out.off = true; const T = draw(78, 0.76); T.mates(1)[5].off = true; T.nextHalf(); check('eksik takıma karşı atıcı sayısı eşitlenir', T.so!.order[0].length === 10 && T.so!.order[1].length === 10); out.off = false;
  let cheer = '', n = 0; const seen = new Set<string>(); for (let s = 0; s < 40 && seen.size < 3; s++) { const Q = series(300 + s, 0.76, false); for (let i = 0; i < 3000 && Q.phase !== 'full'; i++) { Q.step(DT, I); const so = Q.so!; if (so.stage === 'after' && so.t > 2.5 && !Q.ball.owner) { cheer = so.how + ':' + Q.pk!.gk.clip; seen.add(cheer); n++; } } } check('kaleci sonuca göre tepki verir', [...seen].some((x) => x === 'save:roar') && [...seen].some((x) => x === 'goal:pound'), [...seen].join(' ')); void S; void n;
}

// ------------------------------------------------------------------
head('6. MAÇ İÇİ PENALTI');
{
  const W = { ref: 0, nan: 0, stay: 0, back: 0 }, H: Record<string, number> = {};
  /** one kick and seven seconds of the match that goes on after it: what became of the kick */
  const one = (seed: number, t: 0 | 1, d: number, human: boolean, flip: boolean, hot = false) => {
    const S = spot(seed, t, d, human, flip), I = newInput(), k = S.pk!, shots = S.stats.shots[t]; let m: Memo = {}, tt = 0, r = '', age = 0; R = new Rng(seed - 799); if (hot) S.meter[t] = 1;
    for (let i = 0; i < 1100 && S.phase !== 'goal' && age <= 7; i++) {
      const K = k.taker.kick, left = k.t >= 0 ? -k.t : K ? K.at - k.taker.t : 9, a = human && S.pk ? (t ? KEEP[2][1] : SHOT[1][1])(S, tt, m, left) : { x: 0, d: false }; if (S.pk) turn(S, I, a.x); else I.mx = I.mz = 0; hold(I, 'shoot', a.d && !t); S.step(DT, I); used(I); tt += DT;
      for (const e of S.events) { if (e.e === 'goal' && !r) { r = e.pen && e.by === k.taker ? 'gol' : 'sonradan gol'; } if (e.e === 'save' && !r) r = 'kurtarış'; if (e.e === 'miss' && !r) r = e.pen ? 'aut' : '?'; if (e.e === 'post' && !r) r = 'direk'; if (e.e === 'set' && e.why === 'ref' && k.t < 6) W.ref++; } S.events.length = 0; if (!Number.isFinite(S.ps.reduce((a, p) => a + p.x + p.z + p.face + p.ph, S.ball.x + S.ball.y + S.ball.z + S.refs[0].x))) { W.nan++; break; } if (k.t >= 0) age += DT; if (S.pk === k && age > 6.5 && S.phase === 'play') { W.stay++; break; }
    } if (S.stats.shots[t] !== shots + 1 && r !== 'kurtarış' && r !== 'direk') W.back++; return r || 'yok';      // a rebound may be shot at again
  };
  for (const human of [false, true]) for (let s = 0; s < 120; s++) { const r = one(800 + s, (s & 1) as 0 | 1, LV[s % 3][1], human, s % 4 > 1); H[r] = (H[r] ?? 0) + 1; }
  const fire = LV.map(([, d]) => { let g = 0; for (let s = 0; s < 120; s++) if (one(2000 + s, 0, d, true, s % 4 > 1, true) === 'gol') g++; return pc(g, 120); });
  check('her atış bir sonuca varır, oyun sürer', W.nan === 0 && W.stay === 0 && !H['?'] && !H.yok, Object.entries(H).map(([a, b]) => `${a} ${pc(b, 240)}%`).join(', ')); check('dönen top hakeme çarpıp oyunu durdurmaz', W.ref === 0); check('şut istatistiği bir kez yazılır', W.back === 0); check('FIRTINA penaltısı güçlü ama kesin değil', fire.every((x, l) => x <= 94 && x >= pc(RES['köşe, yeşil'][l].meIn, RES['köşe, yeşil'][l].me)), `gol % ${fire.join(' ')} (KOLAY ORTA ZOR)`);
}

// ------------------------------------------------------------------
head('7. NORMAL MAÇ VE TEKRARLANABİLİRLİK');
{
  const BOT = readFileSync(new URL('./bot.js', import.meta.url), 'utf8'); (globalThis as any).window = globalThis;
  function sample() {
    let H = 2166136261, shots = 0, goals = 0, secs = 0; const add = (v: number) => { H = Math.imul(H ^ Math.round(v * 1e4), 16777619) >>> 0; };
    // eight matches up to their first penalty: ball, players and referee ten times a second, computer against computer and the scripted player with all his buttons
    for (let g = 0; g < 8; g++) { R = new Rng(40 + g); const human = g % 2 === 0, S = new Sim({ half: 60, difficulty: LV[g % 3][1], seed: 700 + g, human, style: STYLES[1 + (g % 4)] }), I = newInput(); S.setPhase('kickoff'); const G: any = ((globalThis as any).__game = { S, ctl: {} }); (0, eval)(BOT); let pen = false, t = 0;
      while (S.phase !== 'full' && t < 260 && !pen) { if (human) G.ctl.bot(I); S.step(DT, I); used(I); t += DT; if (S.phase === 'goal' && S.phaseT > 0.6) { S.afterGoal(S.ball.x > 0 === S.dir[0] > 0 ? 1 : 0); goals++; } if (S.phase === 'half') { if (S.next === 'shootout') break; S.nextHalf(); } for (const e of S.events) if (e.e === 'set' && e.kind === 'penalty') pen = true; S.events.length = 0; if (!pen && S.tick % 6 === 0) { add(S.ball.x); add(S.ball.y); add(S.ball.z); add(S.refs[0].x); add(S.refs[0].z); for (const p of S.ps) { add(p.x); add(p.z); } } }
      shots += S.stats.shots[0] + S.stats.shots[1]; secs += t; }
    return { hash: H.toString(16), shots, goals, secs };
  }
  const run = sample();
  check('aynı tohumlarla penaltıya kadar aynı maçlar', run.shots > 0 && run.secs > 0 && JSON.stringify(run) === JSON.stringify(sample()),
    `parmak izi ${run.hash}, ${Math.round(run.secs)} sn, ${run.shots} şut, ${run.goals} gol`);
  const a = JSON.stringify(play(0.76, SHOT[8][1], KEEP[4][1], 8, 9100)), b = JSON.stringify(play(0.76, SHOT[8][1], KEEP[4][1], 8, 9100)); check('aynı tohum, aynı seri', a === b);
}
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
