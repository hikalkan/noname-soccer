// node tools/terrace.ts [matches] - do the stands live with the match? Levels and times, without a browser
// 1. moments put up by hand: an attack that builds up, a break, one that comes to nothing, the last minutes, both sides, a penalty
// 2. what they shout: post, save, near miss, block and the second chance differ, nothing piles up, nobody knows a goal before it is in
// 3. the real sound engine on an audio context made of cardboard: what reaches the loudspeakers after a goal, in a pause, muted, turned down, without recordings
// 4. whole matches, against the rule as it was before, which only asked how far up the pitch the ball was
import { readFileSync } from 'node:fs';
import { clamp01, smooth } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { newInput, type Ev } from '../src/game/types.ts';
import { Terrace, type Cry, type Moment, type Scene } from '../src/audio/terrace.ts';

const T0 = Date.now(), DT = 1 / 60, GAMES = +(process.argv[2] ?? 40), f2 = (x: number) => x.toFixed(2), f1 = (x: number) => x.toFixed(1), root = (l: number[]) => Math.sqrt(l.reduce((s, x) => s + x * x, 0)), mean = (l: number[]) => l.reduce((s, x) => s + x, 0) / (l.length || 1), most = (l: number[]) => l.reduce((m, x) => Math.max(m, x), -Infinity);
let bad = 0; const check = (name: string, ok: boolean, got: unknown = '') => { if (!ok) bad++; console.log(ok ? 'OK ' : 'BAD', name, got === '' ? '' : '-> ' + got); }, head = (t: string) => console.log('\n' + t);
/** loudness of both beds together, and of several shouts at once */
const loud = (T: { beds: { calm: number; hot: number } }) => root([T.beds.calm, T.beds.hot]), sum = (l: readonly Cry[]) => root(l.map((c) => c.g)), name = (l: readonly Cry[]) => l.map((c) => `${c.kind} ${f2(c.g)}${c.brief ? ' kısa' : ''}${c.dull ? ' boğuk' : ''}`).join(' + ');

/** the rule as it was: how far up the pitch the ball is, and heat after everything that happens */
class Before {
  mood = 0.3; heat = 0;
  get beds() { return { calm: 0.6 + this.mood * 0.1, hot: 0.95 * smooth(0.22, 0.95, this.mood), tone: 12000 }; }
  hear(e: Ev) {
    const up = (v: number) => { this.mood = Math.max(this.mood, v); }, warm = (v: number) => { this.heat = Math.max(this.heat, v); };
    switch (e.e) {
      case 'kick': if (['shot', 'volley', 'bicycle', 'header'].includes(e.kind)) warm(1); break; case 'post': up(0.8); warm(1); break; case 'save': if (e.by) { up(e.gk.team ? 0.8 : 0.7); warm(1); } break; case 'block': up(e.p.team ? 0.8 : 0.7); break; case 'miss': if (e.close) up(0.8); break;
      case 'beat': up(e.p.team ? 0.8 : 0.75); warm(e.p.team ? 0.4 : 0.7); break; case 'steal': if (!e.p.team) warm(0.55); break; case 'foul': if (!e.by.team) up(0.8); warm(0.5); break; case 'set': warm(e.kind === 'corner' ? 0.7 : 0.3); break; case 'goal': if (e.team) this.mood = Math.min(this.mood, 0.45); else up(1); warm(1); break;
    }
  }
  step(dt: number, S: Sim, party: boolean) { this.heat = Math.max(0, this.heat - dt * 0.35); const x = clamp01(S.danger * (S.phase === 'play' ? 0.75 : 0.3) + this.heat * 0.5 + (S.lastMinute || S.period > 2 ? 0.22 : 0) + +party); this.mood += (x - this.mood) * (1 - Math.exp(-dt * (x > this.mood ? 2.6 : 0.5))); }
}

// ------------------------------------------------------------------ 1. put up by hand
interface Setting { side?: Side; min?: number; score?: [number, number]; two?: boolean }
class Pitch {
  S: Sim; T = new Terrace(); B = new Before(); t = 0; said: { t: number; c: Cry }[] = []; side: Side; hush = false; alone = 0; party: Moment['party'] = 0;
  constructor({ side = 0, min = 20, score = [0, 0], two = false }: Setting = {}) {
    const S = (this.S = new Sim({ half: 145, difficulty: 0.76, seed: 5, human: false }, [0.8, 0.8])); this.side = side; S.phase = 'play'; S.set = null; S.events.length = 0; S.score = score; S.period = min > 45 ? 2 : 1; S.time = ((min > 45 ? min - 45 : min) / 45) * 145; if (two) S.manned = () => true; this.T.match(); this.ball(60); this.run(6);
  }
  get d() { return this.S.dir[this.side]; }
  /** the ball m metres from the goal they attack, z to the side, at this speed towards it; `back` defenders are behind it. kept = at somebody's feet */
  ball(m: number, v = 0, back = 9, z = 0, kept = true) {
    const { S, d } = this, b = S.ball, p = S.ps[this.side * 11 + 9]; for (const q of S.ps) if (q.team !== this.side && q.idx) Object.assign(q, { x: q.idx <= back ? (F.HX - 1) * d : -(F.HX - 1) * d, z: q.idx * 3 - 16, state: 'move' });
    Object.assign(b, { x: (F.HX - m) * d, z, vx: v * d, vz: 0, owner: kept ? p : null, lastTeam: this.side }); Object.assign(p, { x: b.x, z, vx: v * d, vz: 0 }); return this;
  }
  /** the other side has it, just there */
  lose() { const b = this.S.ball; b.owner = this.S.ps[(1 - this.side) * 11 + 4]; b.lastTeam = (1 - this.side) as Side; b.shot = null; Object.assign(b.owner, { vx: 0, vz: 0 }); b.vx = b.vz = 0; return this; }
  tell(e: Ev) { this.T.hear(e, this.S); this.B.hear(e); return this; }
  run(secs: number, each?: () => void) {
    for (let i = 0; i < Math.round(secs * 60); i++) { const b = this.S.ball; this.t += DT; this.S.now += DT; b.x += b.vx * DT; if (b.owner) b.owner.x = b.x; this.S.danger = smooth(0.35, 0.95, Math.abs(b.x) / F.HX) * (b.owner ? 1 : 0.8); for (const c of this.T.step(DT, { S: this.S, party: this.party, hush: this.hush, alone: this.alone })) this.said.push({ t: this.t, c }); this.B.step(DT, this.S, !!this.party); each?.(); } return this;
  }
  man(i: number, team = this.side) { return this.S.ps[team * 11 + i]; }
  shoot(m = 16) { const by = this.man(9); this.S.shotFrom = m; this.S.lastShot = { by, t: this.S.now }; this.S.ball.shot = { by, t: 0, on: true, fine: false, dist: m, pen: false }; this.S.ball.owner = null; return this; }
}
const AUDIBLE = 0.15;      // of the excited bed: from here on you hear that something is up
head('1. BEKLENTİ');
{
  const P = new Pitch(); P.ball(48, 1); let top = 0; P.run(5, () => { top = Math.max(top, P.T.beds.hot); }); check('orta sahada paslaşma: sakin mırıltı', top < 0.02 && P.T.beds.calm > 0.6, `coşku ${f2(top)}, mırıltı ${f2(P.T.beds.calm)}`);
}
{
  const at = (m: number, v: number, back: number) => { const P = new Pitch(); P.ball(m, v, back).run(1.2, () => P.ball(m, v, back)); return P.T.beds; }, L = [40, 32, 25, 18, 12].map((m) => at(m, 2, 8)), H = L.map((b) => b.hot), step = Math.max(...H.slice(1).map((x, i) => x - H[i])); check('yerleşik hücum: kaleye yaklaştıkça basamak basamak', H.every((x, i) => !i || x > H[i - 1]) && step < 0.25 && H[0] < 0.03 && H[4] > 0.15, `40/32/25/18/12 m: ${H.map(f2).join(' ')}`); check('renk de açılıyor', L.every((b, i) => !i || b.tone > L[i - 1].tone), L.map((b) => `${Math.round(b.tone)} Hz`).join(' '));
}
/** seconds before he runs into the box at which it can be heard */
const lead = (back: number, v: number, o: Setting = {}) => { const P = new Pitch(o); P.ball(58, v, back); let now = 0, was = 0, box = 0; const from = P.t; for (let i = 0; i < 1200 && !box; i++) { P.run(DT); const m = F.HX - P.S.ball.x * P.d; if (!now && P.T.beds.hot > AUDIBLE) now = P.t; if (!was && P.B.beds.hot > AUDIBLE) was = P.t; if (m < F.BOXX) box = P.t; } return { now: now ? box - now : 0, was: was ? box - was : 0, run: box - from, hot: P.T.beds.hot, old: P.B.beds.hot }; };
{
  const quick = lead(2, 8.2), slow = lead(8, 4), same = lead(8, 8.2); check('kontra ceza alanından önce duyuluyor, eskisinden erken', quick.now > 1.4 && quick.now > quick.was + 0.4, `${f2(quick.now)} s önce, eski kural ${f2(quick.was)} s`); check('aynı hızda ama kalabalık savunmaya karşı daha sönük', same.hot < quick.hot * 0.7, `ceza alanı çizgisinde ${f2(same.hot)} / ${f2(quick.hot)}, eski kural ikisine de ${f2(quick.old)}`); check('yavaş hücum kaleye daha yakınken ve daha kısık duyuluyor', slow.now > 0 && slow.now * 4 < quick.now * 8.2 && slow.hot < quick.hot * 0.6, `ceza alanına ${f1(slow.now * 4)} m kala, kontra ${f1(quick.now * 8.2)} m kala; çizgide ${f2(slow.hot)}`);
}
{ const P = new Pitch(); P.ball(45, 20, 3, 0, false).run(0.9); const a = P.T.beds.hot; const Q = new Pitch(); Q.ball(45, 20, 3, 0, false); Q.S.ball.vx *= -1; Q.run(0.9); check('hızlı ileri pas yükseltiyor, geri pas yükseltmiyor', a > 0.2 && Q.T.beds.hot < 0.02, `${f2(a)} / ${f2(Q.T.beds.hot)}, 0.9 s sonra`); }
{
  const P = new Pitch(); P.ball(16, 0, 4).run(3); const top = P.T.beds.hot; P.lose().run(0.3); const foot = P.T.beds.hot; P.ball(16, 0, 4).run(0.3); const back = P.T.beds.hot; check('araya giren ayak havayı bozmuyor', foot > top * 0.9 && back > top * 0.9, `${f2(top)} > ${f2(foot)} > ${f2(back)}`); const n = P.said.length; P.lose(); let half = 0; const from = P.t; P.run(6, () => { if (!half && P.T.beds.hot < top / 2) half = P.t - from; }); check('boşa giden hücum çözülüyor, birden susmuyor', half > 0.7 && half < 2 && P.T.beds.hot < 0.02, `yarıya ${f2(half)} s, 6 s sonra ${f2(P.T.beds.hot)}`); check('ardından bir kez, kısık bir iç çekiş', P.said.length === n + 1 && P.said[n].c.kind === 'miss' && P.said[n].c.dull === true && P.said[n].c.g < 0.35, name(P.said.slice(n).map((s) => s.c)));
  P.ball(16, 0, 4).run(3); P.lose().run(3); check('hemen sonrakine iç çekiş yok', P.said.length === n + 1);
}
{ const P = new Pitch(); P.ball(14, 0, 4).run(3); const top = P.T.beds.hot; P.ball(34, -3, 9).run(1.5, () => P.ball(34, -3, 9)); const back = P.T.beds.hot; check('top geriye dönünce umut yavaşça iniyor', back < top * 0.75 && back > top * 0.2, `${f2(top)} > ${f2(back)}, 1.5 s`); }
{
  const at = (min: number, score: [number, number], m = 22) => { const P = new Pitch({ min, score }); P.ball(m, 2, 7).run(2.5, () => P.ball(m, 2, 7)); return P.T; }, early = at(20, [1, 1]), late = at(89, [1, 1]), one = at(89, [1, 2]), done = at(89, [4, 0]); check('son dakikada berabere: aynı hücum daha çok heyecan', late.beds.hot > early.beds.hot + 0.15 && late.beds.hot < 0.95, `${f2(early.beds.hot)} > ${f2(late.beds.hot)}, tek fark ${f2(one.beds.hot)}`); check('fark açıkken son dakika sıradan', Math.abs(done.beds.hot - early.beds.hot) < 0.03, f2(done.beds.hot)); const calm = at(89, [1, 1], 55); check('son dakikada bile orta saha uğultusu dolmuyor', calm.beds.hot < 0.1, f2(calm.beds.hot));
}
{
  const at = (o: Setting) => { const P = new Pitch(o); P.ball(14, 5, 3).run(2, () => P.ball(14, 5, 3)); return P.T.beds; }, us = at({}), them = at({ side: 1 }), two = at({ side: 1, two: true }); check('konuk hücumu ev sahibininkinden kısık ve karanlık', them.hot < us.hot * 0.75 && them.tone < us.tone * 0.6 && them.calm >= 0.52, `coşku ${f2(us.hot)} / ${f2(them.hot)}, ${Math.round(us.tone)} / ${Math.round(them.tone)} Hz`); check('iki kişi karşılıklı oynarken iki tarafın da tribünü var', Math.abs(two.hot - us.hot) < 0.01);
}
{ const P = new Pitch(); P.ball(12, 0, 4).run(3); const top = loud(P.T); P.S.phase = 'setpiece'; P.hush = true; P.run(2.5); check('penaltıda nefesler tutuluyor ama ses kesilmiyor', loud(P.T) < top * 0.7 && P.T.beds.calm >= 0.52, `${f2(top)} > ${f2(loud(P.T))}`); }
{ const P = new Pitch({ side: 1 }); P.ball(10, 0, 4).run(2); P.S.phase = 'goal'; P.T.sink(0.45); P.party = -1; P.run(2); const them = P.T.beds, m = P.T.mood; const Q = new Pitch(); Q.S.phase = 'goal'; Q.party = 1; Q.run(2); check('yenen golde tribün sönük, atılanda dolu; spikerin yükselen sesi ikisinde de sürüyor', them.hot < 0.45 && Q.T.beds.hot > 0.9 && m > 0.8 && Q.T.mood > 0.8, `${f2(them.hot)} / ${f2(Q.T.beds.hot)}`); }

// ------------------------------------------------------------------ 2. what they shout
head('2. TEPKİLER');
const kind = (P: Pitch, what: 'post' | 'save' | 'catch' | 'miss' | 'block'): Ev => { const by = P.man(9), gk = P.man(0, (1 - P.side) as Side); return what === 'post' ? { e: 'post', hot: false } : what === 'miss' ? { e: 'miss', by, close: true, pen: false } : what === 'block' ? { e: 'block', p: P.man(4, (1 - P.side) as Side), by, v: 20, hot: false } : { e: 'save', gk, caught: what === 'catch', hot: false, by, kind: 'low' }; };
/** what is shouted at once after this, and what follows within three seconds */
const answer = (P: Pitch, what: Parameters<typeof kind>[1], wait = 0) => { const n = P.said.length, t = P.t; P.tell(kind(P, what)).run(DT); const first = P.said.slice(n).map((s) => s.c); if (wait) P.run(wait); return { first, then: P.said.slice(n + first.length).map((s) => ({ ...s.c, at: s.t - t })) }; };
const WHAT = ['post', 'save', 'catch', 'miss', 'block'] as const, fresh = (o: Setting = {}) => { const P = new Pitch(o); return P.ball(16, 0, 5).run(2).shoot(); };
for (const side of [0, 1] as const) {
  const all = WHAT.map((w) => ({ w, ...answer(fresh({ side }), w, 3) })), sign = (l: readonly Cry[]) => l.map((c) => `${c.kind}${c.rate ?? 1}${c.brief ?? ''}${c.dull ?? ''}${Math.round(c.g * 10)}`).join(); check(`${side ? 'konuk' : 'ev sahibi'} hücumunda beş olayın beş ayrı tepkisi`, new Set(all.map((a) => sign(a.first) + '/' + sign(a.then))).size === 5 && all.every((a) => a.first.length > 0)); for (const a of all) console.log(`     ${{ post: 'direk', save: 'çelinen şut', catch: 'tutulan şut', miss: 'yakın aut', block: 'blok' }[a.w].padEnd(12)} ${name(a.first)}${a.then.length ? `, sonra ${a.then.map((c) => `${name([c])} (${f1(c.at)} s)`).join(', ')}` : ''}`);
  check('hiçbiri eskinin en yükseğinden yüksek değil', all.every((a) => sum(a.first) <= 0.96), `en çok ${f2(Math.max(...all.map((a) => sum(a.first))))}, eskisi 0.96`);
}
{
  const P = fresh(), a = answer(P, 'save', 1.1); P.shoot(8); const b = answer(P, 'save', 1.1); P.shoot(6); const c = answer(P, 'post', 1.1); P.shoot(6); const d = answer(P, 'miss', 3), L = [a, b, c, d].map((x) => sum(x.first)); check('kurtarış, kurtarış, direk, aut: dördü ayrı ve giderek büyük, hepsi öncekini geri çekiyor', new Set([a, b, c, d].map((x) => name(x.first))).size === 4 && L[1] > L[0] && L[2] > L[1] && [a, b, c, d].every((x) => x.first[0].fresh && x.first.slice(1).every((y) => !y.fresh)), [a, b, c, d].map((x) => name(x.first)).join(' | ')); check('canlı topta inilti kısa, son auttan sonra alkış', !!a.first.at(-1)!.brief && !!b.first.at(-1)!.brief && !d.first[0].brief && d.then.some((x) => x.kind === 'clap'), name(d.then));
}
{ const P = fresh(); answer(P, 'save'); P.S.ball.shot = null; P.S.ball.lastTeam = 1; P.S.ball.x = 40 * P.d; P.S.ball.vx = 0; const top = P.T.beds.hot; P.run(1.6); check('kaleciden dönen top: beklenti ikinci fırsat için ayakta', P.T.beds.hot > Math.min(top, 0.6) * 0.8, `${f2(top)} > ${f2(P.T.beds.hot)}, 1.6 s`); }
{ const P = fresh(); P.tell(kind(P, 'save')).run(0.1); P.tell(kind(P, 'post')).run(0.1); P.tell(kind(P, 'save')).run(0.1); check('aynı topta eldiven, direk, eldiven: yalnız büyüğü öne geçiyor', P.said.filter((s) => s.c.fresh).length === 2 && P.said.at(-1)!.c.kind === 'miss', name(P.said.map((s) => s.c))); }
{ const P = fresh({ side: 1 }); P.tell(kind(P, 'save')).run(0.5); P.shoot(7).tell(kind(P, 'save')).run(0.5); const a = P.said.filter((s) => s.c.kind === 'clap').length; P.run(2); check('alkış ancak tehlike geçince', !a && P.said.filter((s) => s.c.kind === 'clap').length === 1); }
{ const P = fresh({ side: 1 }), n = P.said.length; P.tell(kind(P, 'miss')).run(DT); const m = P.said.length; P.tell({ e: 'goal', team: 0, by: P.man(9, 0), own: false, hot: false, dist: 9, how: 'shot', pen: false }); P.S.phase = 'goal'; P.party = 1; P.run(4); check('gol olunca bekleyen hiçbir ses gelmiyor', m > n && P.said.length === m); }
{ const P = fresh(); P.S.so = { stage: 'flight' } as Sim['so']; const a = answer(P, 'save', 2); check('seri penaltılarda kurtarışta yalnız kısa bir soluk, asıl tepki sonuçta', name(a.first).startsWith('gasp') && a.first.length === 1 && !a.then.length, name(a.first)); }
{ const P = fresh(); answer(P, 'save', 1); P.S.phase = 'dead'; P.tell({ e: 'set', kind: 'corner', team: 0, why: '' }).run(2); const n = P.said.filter((s) => s.c.kind === 'clap').length; P.tell({ e: 'set', kind: 'corner', team: 0, why: '' }).run(2); check('fırsattan doğan korner alkışlanıyor, hemen ikincisi değil', n === 1 && P.said.filter((s) => s.c.kind === 'clap').length === 1); }
{ // behind a ball off our post there is the same murmur as in a sigh: not again right away, but nothing else may be lost over it
  const attack = (P: Pitch, side: Side) => { const n = P.said.length; P.side = side; P.S.ball.shot = null; P.ball(16, 0, 4).run(4); P.lose().run(1); return P.said.slice(n).map((s) => s.c); }, chance = (P: Pitch, side: Side) => { P.side = side; P.S.ball.shot = null; P.ball(16, 0, 5).run(2).shoot(); return answer(P, 'post').first; }, dull = (l: readonly Cry[]) => l.filter((c) => c.kind === 'miss' && c.dull).length;
  const P = fresh({ side: 1 }), post = answer(P, 'post').first, soon = attack(P, 0); P.run(10); const later = attack(P, 0); check('konuğun direğinden hemen sonra aynı boğuk iç çekiş yok, sonra yine var', dull(post) === 1 && !soon.length && later.length === 1 && dull(later) === 1, `direk ${name(post)} | 5 s içinde ${name(soon) || 'yok'} | 20 s sonra ${name(later) || 'yok'}`);
  const Q = fresh({ side: 1 }); answer(Q, 'post'); const relief = attack(Q, 1), R = fresh({ side: 1 }); answer(R, 'post'); const ourPost = chance(R, 0), U = new Pitch(), sigh = attack(U, 0), theirs = chance(U, 1); check('direk tepkileri ve rahatlama alkışı bunun için susmuyor', name(relief).startsWith('clap') && relief.length === 1 && ourPost.length === 2 && !dull(ourPost) && dull(sigh) === 1 && theirs.length === 2 && dull(theirs) === 1, [relief, ourPost, theirs].map(name).join(' | '));
}
{ const P = new Pitch(); let n = 0; for (let i = 0; i < 600; i++) { if (P.T.room()) n++; P.run(DT); } const Q = fresh(); answer(Q, 'post'); check('küçük tepkiler art arda gelmiyor, büyüğün üstüne de binmiyor', n <= 5 && !Q.T.room(), `10 saniyede ${n}`); }
{ // the picture and nothing else: every other question to the match is an error
  const asked = new Set<string>(), eye = (S: Sim) => new Proxy(S, { get: (o, k) => { asked.add(String(k)); const v = (o as any)[k]; return k === 'ball' ? new Proxy(v, { get: (b, q) => { asked.add('ball.' + String(q)); return q === 'shot' && b.shot ? new Proxy(b.shot, { get: (s, r) => { asked.add('ball.shot.' + String(r)); return s[r]; } }) : b[q]; } }) : typeof v === 'function' ? v.bind(o) : v; } }) as Scene;
  for (const w of WHAT) { const P = fresh(), T = new Terrace(); for (let i = 0; i < 90; i++) T.step(DT, { S: eye(P.S), party: 0, hush: false, alone: 0.3 }); T.hear(kind(P, w), eye(P.S)); T.step(DT, { S: eye(P.S), party: 0, hush: false, alone: 0 }); } const may = ['ball', 'dir', 'goalX', 'lastShot', 'manned', 'minute', 'now', 'period', 'phase', 'pk', 'ps', 'score', 'set', 'shotFrom', 'so', 'ball.x', 'ball.z', 'ball.vx', 'ball.vz', 'ball.owner', 'ball.lastTeam', 'ball.shot', 'ball.shot.by'], more = [...asked].filter((k) => !may.includes(k)); check('şutun nereye gittiğini sormuyor: ne isabet, ne topun yolu, ne zar', !more.length && asked.has('ball.shot.by'), more.join() || `${asked.size} soru, hepsi görünen şeyler`);
}

// ------------------------------------------------------------------ 3. the engine on cardboard
head('3. SES MOTORU');
{
  const G = globalThis as any, INDEX = JSON.parse(readFileSync(new URL('../public/assets/sound.json', import.meta.url), 'utf8')) as Record<string, { d: number; a?: number; b?: number }[]>; let clock = 0;
  /** a parameter that is only ever led towards something, as the engine does it */
  class Param {
    base: number; list: { t: number; v: number; k: number }[] = []; constructor(v: number) { this.base = v; } get value() { return this.at(clock); } set value(v: number) { this.base = v; }
    at(t: number) { let x = this.base, on: { t: number; v: number; k: number } | null = null; const to = (u: number) => { if (on) x = on.k ? on.v + (x - on.v) * Math.exp(-(u - on.t) / on.k) : on.v; }; for (const e of this.list) { if (e.t > t) break; to(e.t); on = e; } to(t); return x; }
    setTargetAtTime(v: number, t: number, k: number) { this.base = this.at(Math.min(t, clock)); if (t <= clock) this.list = [{ t, v, k }, ...this.list.filter((e) => e.t > clock)]; else this.list = [...this.list, { t, v, k }].sort((a, b) => a.t - b.t); }
    setValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } linearRampToValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } exponentialRampToValueAtTime(v: number, t: number) { this.setTargetAtTime(v, t, 0); } cancelScheduledValues(t: number) { this.list = this.list.filter((e) => e.t < t || e.t <= clock); }
  }
  class Node { made: string; to: Node[] = []; gain = new Param(1); pan = new Param(0); frequency = new Param(350); Q = new Param(1); detune = new Param(0); playbackRate = new Param(1); threshold = new Param(0); ratio = new Param(1); attack = new Param(0); release = new Param(0); buffer: any = null; loop = false; from = -1; constructor(made: string) { this.made = made; } connect(n: Node) { this.to.push(n); return n; } disconnect() { this.to = []; } start(t = 0) { this.from = t; } stop() {}
    /** how much of it gets to n */ reach(n: Node): number { if (this === n) return 1; const g = this.made === 'Gain' ? this.gain.value : 1; let s = 0; for (const x of this.to) s += x.reach(n); return g * s; } }
  let made: Node[] = []; const make = (k: string) => () => { const n = new Node(k); made.push(n); return n; }, end = new Node('end'), ctx = { sampleRate: 48000, state: 'running', destination: end, get currentTime() { return clock; }, resume: async () => {}, suspend: async () => {}, ...Object.fromEntries(['Gain', 'StereoPanner', 'BiquadFilter', 'BufferSource', 'Oscillator', 'Convolver', 'DynamicsCompressor', 'WaveShaper'].map((k) => ['create' + k, make(k)])) };
  Object.assign(G, { location: { search: '?voice=off' }, localStorage: { getItem: () => null, setItem: () => {} }, document: { hidden: false, addEventListener: () => {} }, AudioContext: class { constructor() { return ctx; } } }); const { Sound } = await import('../src/audio/audio.ts');
  /** the engine, running, with a match on. recorded = with the recordings of the stands */
  const engine = (recorded = true) => {
    clock = 0; made = []; const s = new Sound() as any, P = new Pitch(), heard: { kind: string; t: number }[] = []; s.ir = { sampleRate: 48000 }; s.prep = Promise.resolve(); if (recorded) s.attach(Object.fromEntries(Object.entries(INDEX).map(([k, l]) => [k, l.map((e) => ({ b: { duration: e.d, kind: k }, a: e.a ?? 0, z: e.b ?? e.d, t: '' }))]))); else s.B = Object.fromEntries(['mu', 'ro', 'oo', 'bo', 'ol'].map((k) => [k, { duration: 3, kind: k }]));
    void s.start(); s.startSong('none'); s.onPlay = (k: string, _i: number, t: number) => heard.push({ kind: k, t }); s.chantT = 1e9;
    /** `secs` of the match, dt = 0 for a pause */ const run = (secs: number, dt = DT) => { for (let i = 0; i < Math.round(secs * 60); i++) { clock += DT; P.S.now += dt; s.update(dt, { S: P.S, party: P.party, hush: false, alone: 0 }, 1); } }, tell = (e: Ev) => { s.hear(e, P.S); };
    /** loudness of everything of a kind at the loudspeakers, now */ const out = (...kinds: string[]) => root(made.filter((n) => n.made === 'BufferSource' && n.from >= 0 && n.from <= clock && kinds.includes(n.buffer?.kind) && (n.loop || clock < n.from + n.buffer.duration)).map((n) => n.reach(s.master) * s.master.gain.value)); return { s, P, run, tell, out, heard };
  };
  {
    const { s, P, run, tell, out, heard } = engine(); P.ball(55); run(4); const quiet = out('calm', 'hot'); P.ball(15, 0, 4); run(3); const hot = out('calm', 'hot'); check('hücumda yataklar: uğultu hep var, coşku ekleniyor', quiet > 0.4 && hot > quiet * 1.05 && hot < quiet * 1.8, `${f2(quiet)} > ${f2(hot)}`);
    P.shoot(); tell(kind(P, 'save')); run(0.1); const a = out('miss'); run(0.7); P.shoot(8); tell(kind(P, 'post')); const n = made.length; run(DT); const first = made.slice(0, n).filter((x) => x.buffer?.kind === 'miss'), was = first.reduce((x, y) => x + y.reach(s.master), 0); run(0.7); const now = first.reduce((x, y) => x + y.reach(s.master), 0); check('ikinci fırsatta ilk inilti geri çekiliyor', a > 0.2 && now < was * 0.35, `${f2(was)} > ${f2(now)}`);
    s.roar(0.3); run(0.2); const before = out('miss', 'gasp', 'clap'); tell({ e: 'goal', team: 0, by: P.man(9), own: false, hot: false, dist: 9, how: 'shot', pen: false }); s.roar(1.15); P.S.phase = 'goal'; P.party = 1; run(0.4); const left = out('miss', 'gasp', 'clap'), goal = out('goal'); check('gol patlaması temiz: 0.4 s sonra eski tepkiden iz yok', before > 0.2 && left < 0.04 && goal > 0.8, `eski ${f2(before)} > ${f2(left)}, gol ${f2(goal)}`); const k = heard.length; run(4); check('kutlamanın üstüne ses binmiyor', heard.length === k);
  }
  {
    const { P, run, tell, heard, out, s } = engine(); P.side = 1; P.ball(14, 0, 4); run(2); P.shoot(); tell(kind(P, 'miss')); run(DT); const n = heard.length, hot = out('calm', 'hot'); run(3, 0); const low = out('calm', 'hot'); check('duraklatınca bekleyen alkış gelmiyor, tribün kısılıyor', heard.length === n && low < hot * 0.6 && low > 0, `${f2(hot)} > ${f2(low)}`); run(1.5); check('devam edince geliyor', heard.slice(n).some((x) => x.kind === 'clap'));
    s.setLevel('crowd', 0.5); run(2); const half = out('calm'); s.setLevel('crowd', 0); run(2); P.shoot(); tell(kind(P, 'post')); run(0.2); check('kullanıcının tribün seviyesi her şeye uyuyor, sıfır sessiz', half > 0.1 && out('calm', 'hot', 'miss', 'gasp') < 1e-3, `yarıda ${f2(half)}`); s.setLevel('crowd', 1); run(2); s.setMuted(true); run(1); tell(kind(P, 'post')); run(0.2); check('kapalıyken hiçbir şey çıkmıyor', out('calm', 'hot', 'miss', 'gasp') < 1e-3);
  }
  { const { s, P, run, tell } = engine(); P.ball(14, 0, 4); run(1); P.shoot(); const osc = made.filter((n) => n.made === 'Oscillator').length; for (const w of WHAT) { tell(kind(P, w)); run(0.5); } const src = made.filter((n) => n.made === 'BufferSource' && ['miss', 'gasp', 'clap'].includes(n.buffer?.kind)); check('bütün tepkiler tribün yolundan geçiyor, müzik ve yeni ses yok', src.length > 6 && src.every((n) => Math.abs(n.reach(s.crowd)) > 0) && made.filter((n) => n.made === 'Oscillator').length === osc && s.song === 'none' && s.air.length <= 12, `${src.length} kayıt`); }
  { const { P, run, tell, out } = engine(false); P.ball(14, 0, 4); run(1); P.shoot(); tell(kind(P, 'post')); run(0.2); check('kayıtlar yokken yedek ses tepki veriyor', out('oo') > 0.3, f2(out('oo'))); }
  { const app = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8').split('\n'), line = (k: string) => app.filter((l) => l.trimStart().startsWith(`case '${k}':`)).join(), at = app.findIndex((l) => l.trimStart().startsWith("case 'save':")); check('oyun olayı bir kez duyuruyor, tepkiyi iki kez istemiyor', app.filter((l) => l.includes('snd.hear(e, S)')).length === 1 && ![line('post'), line('miss'), line('block'), app[at] + app[at + 1]].some((l) => /snd\.(ooh|roar|boo)\(/.test(l))); }
}

// ------------------------------------------------------------------ 4. whole matches
head(`4. ${GAMES} MAÇ`);
{
  interface Tally { hot: number[]; loud: number[]; early: number[]; shot: number[]; turns: number } const tally = (): Tally => ({ hot: [], loud: [], early: [], shot: [], turns: 0 }), now = tally(), was = tally(), gaps: number[] = [], sighs: number[] = [], crowd: number[] = [], each: number[] = []; let mins = 0, goals = 0, after = 0, boxes = 0, us = 0, steps = 0, torn = 0; const pool = new Map<string, number>();
  for (let g = 0; g < GAMES; g++) {
    const S = new Sim({ half: 110, difficulty: 0.76, seed: 41000 + g, human: false, style: STYLES[1 + (g % 4)], draw: true }, [0.8, 0.8]), T = new Terrace(), B = new Before(), none = newInput(), said: { t: number; c: Cry }[] = []; S.setPhase('kickoff'); T.match(); let inBox = -1, open = { now: 0, was: 0 }, goalAt = -99, low = { now: 0, was: 0 }, high = { now: 0, was: 0 }, up = { now: false, was: false };
    for (let i = 0; i < 40000 && S.phase !== 'full'; i++) {
      S.step(DT, none); for (const e of S.events.splice(0)) { const c = performance.now(); T.hear(e, S); us += performance.now() - c; B.hear(e); if (e.e === 'goal') { goals++; goalAt = S.now; } if (e.e === 'kick' && ['shot', 'volley', 'bicycle'].includes(e.kind) && S.phase === 'play') { now.shot.push(T.beds.hot); was.shot.push(B.beds.hot); } }
      const party = S.phase === 'goal' ? (S.lastGoal ? -1 : 1) : 0, hush = S.set?.kind === 'penalty', c = performance.now(), L = T.step(DT, { S, party, hush, alone: 0 }); us += performance.now() - c; steps++; B.step(DT, S, !!party); if (L.length && party) after++; for (const c of L) { pool.set(c.kind, (pool.get(c.kind) ?? 0) + 1); if (c.fresh) { const last = said.findLast((x) => x.c.fresh); if (last) gaps.push(S.now - last.t); } if (c.dull && c.kind === 'miss' && L.length === 1) { const last = said.findLast((x) => x.c.dull && x.c.g < 0.33); if (last) sighs.push(S.now - last.t); } said.push({ t: S.now, c }); } if (L.length) crowd.push(new Set(said.filter((x) => S.now - x.t < 6).map((x) => x.t)).size);
      if (S.phase === 'play') {
        mins += DT / 60; const o = S.ball.owner, x = o ? o.x * S.dir[o.team] : 0; for (const [k, M, R] of [['now', now, T], ['was', was, B]] as const) { const h = R.beds.hot; M.hot.push(h); M.loud.push(loud(R)); if (up[k]) { high[k] = Math.max(high[k], h); if (h < high[k] - 0.2) { up[k] = false; low[k] = h; M.turns++; } } else { low[k] = Math.min(low[k], h); if (h > low[k] + 0.2) { up[k] = true; high[k] = h; M.turns++; } } if (h > AUDIBLE) open[k] ||= S.now; else open[k] = 0; }
        if (o && x > F.HX - F.BOXX && Math.abs(o.z) < F.BOXZ) { if (inBox !== o.team && S.now - goalAt > 8) { boxes++; now.early.push(open.now ? Math.min(4, S.now - open.now) : 0); was.early.push(open.was ? Math.min(4, S.now - open.was) : 0); } inBox = o.team; } else if (o && x < 20) inBox = -1; if (!Number.isFinite(T.mood) || T.mood < 0 || T.mood > 1) torn++;
      }
      if (S.phase === 'goal' && S.phaseT > 6) S.afterGoal((1 - S.lastGoal) as Side); if (S.phase === 'half' && S.phaseT > 3) S.nextHalf();
    } each.push(said.length);
  }
  const share = (l: number[], f: (x: number) => boolean) => l.filter(f).length / l.length, q = (l: number[], p: number) => [...l].sort((a, b) => a - b)[Math.floor((l.length - 1) * p)], spread = (l: number[]) => { const m = mean(l); return Math.sqrt(mean(l.map((x) => (x - m) ** 2))); }, row = (M: Tally) => `coşku yatağı %10/50/90: ${[0.1, 0.5, 0.9].map((p) => f2(q(M.hot, p))).join(' / ')}, sakin süre %${Math.round(100 * share(M.hot, (x) => x < 0.05))}, dolu süre %${Math.round(100 * share(M.hot, (x) => x > 0.7))}, ortalama seviye ${f2(mean(M.loud))}, dakikada ${f1(M.turns / mins)} dönüş`; console.log(`     önce : ${row(was)}\n     şimdi: ${row(now)}`);
  check('ortalama ve tepe eskisinden yüksek değil', mean(now.loud) <= mean(was.loud) * 1.02 && most(now.loud) <= most(was.loud), `ortalama ${f2(mean(was.loud))} > ${f2(mean(now.loud))}, tepe ${f2(most(was.loud))} > ${f2(most(now.loud))}`);
  check('şut anı sıradan andan ayrışıyor, eskisinden çok', mean(now.shot) / mean(now.hot) > mean(was.shot) / mean(was.hot), `şutta ${f2(mean(now.shot))}, maç boyu ${f2(mean(now.hot))} (${f1(mean(now.shot) / mean(now.hot))} kat); eskiden ${f2(mean(was.shot))} / ${f2(mean(was.hot))} (${f1(mean(was.shot) / mean(was.hot))} kat)`);
  check('ceza alanına girilmeden duyuluyor', q(now.early, 0.5) > 0.5, `ortanca ${f2(q(now.early, 0.5))} s önce (eskiden ${f2(q(was.early, 0.5))}), ${boxes} giriş`);
  check('hava dakikada birkaç kez dönüyor, titremiyor', now.turns / mins < 14, `${f1(now.turns / mins)}, değişim ${f2(spread(now.hot))}`);
  check('tepkiler yığılmıyor', Math.min(...gaps) >= DT * 0.9 && share(gaps, (x) => x < 0.35) < 0.05 && Math.max(...crowd) <= 6, `maç başına ${f1(mean(each))} ses (${[...pool].map(([k, n]) => `${k} ${f1(n / GAMES)}`).join(', ')}), 6 saniyede en çok ${Math.max(...crowd)} an`); check('iç çekişler seyrek', !sighs.length || Math.min(...sighs) > 10, sighs.length ? `en yakını ${f1(Math.min(...sighs))} s` : 'yok');
  check('golden sonra tepki yok', !after && goals > GAMES / 2, `${goals} gol`); check('bir karede yük', (us * 1000) / steps < 10 && !torn, `${f2((us * 1000) / steps)} µs`);
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}, ${((Date.now() - T0) / 1000).toFixed(0)} s`); if (bad) process.exitCode = 1;
