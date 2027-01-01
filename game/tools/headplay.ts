// node tools/headplay.ts - does a header go where the person, his timing and his body send it?
// 1. D in time and too late; 2. the arrow: near post, far post, changed in the air; 3. the bar: a tap heads it down, holding on heads it up
// 4. a ball that comes down behind him; 5. S: down to a free man at his back, softly; 6. one press is one press; 7. the computer, on every difficulty
// Real crosses from both wings at both goals, everything goes through the buttons and is measured from outside. Every limit is checked; the exit code is 1 when one of them is broken.
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type KickKind, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, DEG = 180 / Math.PI, N = 48, hyp = Math.hypot, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** measured here on purpose, not imported from the game */
const LIMIT = {
  /** where an arrow sends it, metres from the middle of the goal; how far the mean may be off that */ corner: F.GW - 0.45, off: 0.45,
  /** m/s: a header in time, a lay-off to somebody near */ strong: 21, soft: 13.5,
  /** degrees between his chest and the ball's way: any header, one faster than 20 m/s */ turned: 80, hard: 60,
};
const SEATS: Record<string, readonly Side[]> = { 'tek kişi': [0], 'karşılıklı': [0, 1], 'aynı takım': [0, 0] };
let bad = 0; const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / (a.length || 1), rms = (a: number[]) => Math.sqrt(mean(a.map((x) => x * x)));
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };

/** directions: 0 = towards the goal line, 180 = away from it, + = towards the wing the cross comes from. Seconds and metres */
interface Case {
  seed: number; end: 1 | -1; wing: 1 | -1; seats?: string; /** nobody plays him */ cpu?: number; /** to the goal line */ D?: number;
  key?: BtnName; /** pressed so long before he would head it at the earliest, and held */ lead?: number; held?: number; /** the arrow for a shot, 1 = near post; before `turn` seconds were left it was `from` */ az?: number; from?: number; turn?: number;
  /** the ball comes down so far in front of him, below 0 behind him */ gap?: number; /** a team-mate that way and that far, and somebody marked beside him */ way?: number; mate?: number; marked?: boolean;
}
interface Hit {
  step: number; kind: KickKind; x: number; z: number; /** m/s */ v: number; /** height of the ball */ y: number; /** where it gets to the goal line, + = near post */ to: number; up: number; on: boolean; shot: boolean;
  hips: number; /** degrees off the team-mate, and whether that one has got it */ off: number; got: boolean; /** something of the press is left after it */ left: boolean;
}
/** `ref` = the same cross for somebody who has been ready for it all the time */
function play(c: Case, ref: Hit | null): Hit | null {
  const seats = SEATS[c.seats ?? 'tek kişi'], team = c.cpu === undefined ? seats.at(-1)! : 0, s = new Sim({ half: 6000, difficulty: c.cpu ?? 0.76, seed: c.seed, human: c.cpu === undefined, seats }, [0.8, 0.8]), { ball: b, ps } = s, d = c.end, w = c.wing, I = seats.map(() => newInput()), J = I.at(-1)!, me = s.people.all.at(-1)!;
  const [p, by, mate, other, foe] = [team * 11 + 9, team * 11 + 8, team * 11 + 10, team * 11 + 7, (1 - team) * 11 + 3].map((i) => ps[i]), key = c.key ?? 'shoot', far = (c.gap ?? 0) < 0 ? 9 : c.D ?? 11; s.dir = team ? [-d, d] : [d, -d]; s.set = null; s.setPhase('play');
  for (const q of ps) { s.resetTo(q); q.x = s.dir[q.team] * (!q.idx ? -49 : q.team === team ? -30 : -12); q.z = q.idx ? (q.idx - 5.5) * 5 : 0; }
  Object.assign(p, { x: d * (F.HX - far), z: 0, face: (Math.PI / 2) * d }); Object.assign(by, { x: d * (F.HX - 5), z: w * 17 }); me.man = p; if (seats.length > 1 && !team) s.people.all[0].man = by;      // the other person crosses it
  s.sinceKick = s.now = 1; s.putBall(by.x, by.z); s.gain(by); s.startKick(by, 'cross', 0.6, 0, -w, p);
  let i = 0, out: Hit | null = null; const emit = s.emit.bind(s); s.emit = (e) => {
    emit(e); if (e.e === 'kick' && e.p === by && c.gap !== undefined) { (s as any).launch(p.x + d * c.gap, 1.9, p.z, 1); b.target = p; } if (e.e !== 'kick' || e.p !== p || out) return;
    const a = Math.atan2(b.vx, b.vz), G = s.reach(s.goalX(team)); out = { step: i, kind: e.kind, x: p.x, z: p.z, v: hyp(b.vx, b.vz), y: b.y, to: G ? G.z * w : 99, up: G ? G.y : 99, on: !!G && Math.abs(G.z) < F.GW && G.y < F.GH, shot: !!b.shot, hips: Math.abs(wrap(a - p.face)) * DEG, off: Math.abs(wrap(a - Math.atan2(mate.x - b.x, mate.z - b.z))) * DEG, got: false, left: false };
  };
  const stand = (q: Pl, way: number, D: number) => Object.assign(q, { x: ref!.x + d * Math.cos(way / DEG) * D, z: ref!.z + w * Math.sin(way / DEG) * D, vx: 0, vz: 0, wx: 0, wz: 0, state: 'move', face: (Math.PI / 2) * d });
  const on = ref ? ref.step - Math.round((c.lead ?? 0.5) * 60) : 15, off = ref ? on + Math.round((c.held ?? 0.25) * 60) : 1e9;
  for (; i < 260; i++) {
    const h = out as Hit | null; if (!h) { if (c.cpu === undefined) me.man = p; if (ref && c.mate) { stand(mate, c.way!, c.mate); if (c.marked) { stand(other, c.way! + 25, c.mate); stand(foe, c.way! + 25, c.mate - 1.2); } } }
    hold(J, key, i >= on && i < off && !(h && i > h.step + 1)); const az = ref && c.turn !== undefined && i < ref.step - c.turn * 60 ? c.from! : c.az ?? 0; [J.mx, J.mz] = h ? [0, 0] : key === 'shoot' ? [0, az * w] : [d * Math.cos(c.way! / DEG), w * Math.sin(c.way! / DEG)];
    s.step(DT, I); for (const q of I) for (const k of BTNS) q[k].pressed = q[k].released = false; s.events.length = 0;
    if (h && i === h.step + 3) h.left = !!me.buf || !!me.charging || me.fine !== 0; if (h && c.mate && (b.owner || b.last !== p)) { h.got = b.owner === mate || b.last === mate; if (i > h.step + 3) break; } if (h && i > h.step + 90) break;
  }
  return out;
}
/** the same with other luck, at both goals and from both wings; only what he has taken with his head */
function many(c: Partial<Case>, n = N) {
  const a: Hit[] = []; for (let i = 0; i < n; i++) { const q: Case = { seed: 100 + i, end: i % 2 ? 1 : -1, wing: i % 4 < 2 ? 1 : -1, ...c }, ref = play(q, null), h = ref && (q.cpu === undefined ? play(q, ref) : ref); if (h?.kind === 'header') a.push(h); } return a;
}
const get = (a: Hit[], g: (h: Hit) => number) => mean(a.map(g)), pct = (a: Hit[], g: (h: Hit) => boolean) => Math.round((100 * a.filter(g).length) / (a.length || 1)), v = (a: Hit[]) => get(a, (h) => h.v), side = (a: Hit[]) => get(a.filter((h) => h.to < 90), (h) => h.to), up = (a: Hit[]) => get(a.filter((h) => h.to < 90), (h) => h.up);
/** how far from the middle of all of them */ const wild = (a: Hit[]) => { const z = a.map((h) => h.to).filter((x) => x < 90), m = mean(z); return rms(z.map((x) => x - m)); };
const show = (t: string, a: Hit[]) => console.log(`  ${t.padEnd(30)} ${String(a.length).padStart(3)} kafa  ${v(a).toFixed(1)} m/s  top ${get(a, (h) => h.y).toFixed(2)} m  çizgide ${side(a).toFixed(2).padStart(5)} ±${wild(a).toFixed(2)} m, ${up(a).toFixed(2)} m yüksek  %${pct(a, (h) => h.on)} kaleye  kalça ${get(a, (h) => h.hips).toFixed(0)}°`);
const all: Hit[] = [], shots = (t: string, c: Partial<Case>, n = N) => { const a = many(c, n); show(t, a); all.push(...a); return a; };

console.log('1. ZAMANLAMA  (D, ok yakın köşede; saniye = en erken temastan önce)');
/** crosses for each moment, the N of the other parts first. Half of the late buttons end in a volley and few of the headers meet a ball that has dropped: N crosses leave too few of those to judge their spread */ const TIMED = N * 2;
const ready = shots('0.50 s önce', { az: 1, lead: 0.5 }, TIMED); {
  const by = [0.35, 0.25, 0.2, 0.15, 0.1].map((lead) => shots(`${lead.toFixed(2)} s önce`, { az: 1, lead }, TIMED)), late = by.slice(1).flat().filter((h) => h.y < 1.85); show('  bunlardan top üstüne düşmüş', late);
  check('zamanında: sert ve köşeye', ready.length > TIMED * 0.7 && v(ready) > LIMIT.strong && Math.abs(side(ready) - LIMIT.corner) < LIMIT.off && wild(ready) < 0.7, `${v(ready).toFixed(1)} m/s, köşeden ${Math.abs(side(ready) - LIMIT.corner).toFixed(2)} m`);
  check('geç kalan: daha zayıf, köşeyi bulamaz, daha dağınık', late.length > 9 && v(late) < v(ready) - 3 && side(late) < side(ready) - 0.4 && wild(late) > wild(ready) * 1.4, `${late.length} kafa, ${v(ready).toFixed(1)} > ${v(late).toFixed(1)} m/s, ${side(ready).toFixed(2)} > ${side(late).toFixed(2)} m, ±${wild(ready).toFixed(2)} < ±${wild(late).toFixed(2)} m`);
}
{
  const groups = [...Object.keys(SEATS).map((seats) => ({ seats })), { end: 1 as const }, { end: -1 as const }, { wing: 1 as const }, { wing: -1 as const }].map((c) => many({ az: 1, ...c })), d = (g: (a: Hit[]) => number) => Math.max(...groups.map(g)) - Math.min(...groups.map(g));
  check('iki kale, iki kanat, bir ve iki kişi: aynı kafa', d(v) < 0.6 && d(side) < 0.35 && groups.every((a) => a.length > N * 0.5), `fark ${d(v).toFixed(2)} m/s, ${d(side).toFixed(2)} m, ${groups.map((a) => a.length).join('/')} kafa`);
}

console.log('\n2. OK  (zamanında D)'); {
  const far = shots('uzak direk', { az: -1 }), half = shots('yakına çapraz', { az: 0.7 }), swap = [0.25, 0.1].map((turn) => shots(`havada uzaktan yakına, ${turn} s kala`, { az: 1, from: -1, turn }));
  check('top okun gösterdiği köşeye', pct(far, (h) => h.to < 0) > 97 && pct(ready, (h) => h.to > 0) > 97 && Math.abs(side(far) + LIMIT.corner) < LIMIT.off, `uzak ${side(far).toFixed(2)}, yakın ${side(ready).toFixed(2)} m`); check('çapraz ok direğin içine', side(half) < side(ready) - 0.6 && side(half) > 1.2, `${side(half).toFixed(2)} m`);
  check('havada değişen ok sayılır', swap.every((a) => pct(a, (h) => h.to > 0) > 97), swap.map((a) => side(a).toFixed(2)).join(', ') + ' m');
}

console.log('\n3. BASIŞ  (0.6 s önce, yakın köşe)'); {
  const tap = shots('dokun bırak', { az: 1, lead: 0.6, held: 0.1 }), mid = shots('0.35 s tut', { az: 1, lead: 0.6, held: 0.35 }), long = shots('temasa kadar tut', { az: 1, lead: 0.6, held: 2 });
  check('dokunuş alçağa, basılı tutmak yukarı', up(tap) < 0.6 && up(mid) > up(tap) + 0.5 && up(long) > up(mid), `${up(tap).toFixed(2)} < ${up(mid).toFixed(2)} < ${up(long).toFixed(2)} m`); check('alçak kafa da sert', v(tap) > LIMIT.strong && pct(tap, (h) => h.on) > 60, `${v(tap).toFixed(1)} m/s, %${pct(tap, (h) => h.on)} kaleye`);
}

console.log('\n4. ARKAYA DÜŞEN TOP  (9 m, zamanında D, uzak köşe: ondan uzağa uçar)'); {
  const good = shots('önüne', { az: -1, gap: 0 }), near = shots('bir adım arkasına', { az: -1, gap: -1 }), back = shots('3.5 m arkasına', { az: -1, gap: -3.5 }), cpu = shots('  aynı top bilgisayara', { gap: -3.5, cpu: 0.76 }), fair = shots('  önüne düşen bilgisayara', { gap: 0, cpu: 0.76 });
  check('pozisyonu iyi olan bir şey kaybetmez', Math.abs(v(good) - v(near)) < 0.8 && v(good) > LIMIT.strong, `${v(good).toFixed(1)}, ${v(near).toFixed(1)} m/s`); check('geri uçarak vuran zayıf ve ortaya vurur', back.length > N * 0.5 && v(back) < v(good) - 2 && Math.abs(side(back)) < Math.abs(side(good)) - 0.3 && wild(back) > wild(good), `${v(good).toFixed(1)} > ${v(back).toFixed(1)} m/s, ${side(good).toFixed(2)} ve ${side(back).toFixed(2)} m`); check('bilgisayar da aynı bedeli öder', cpu.length > N * 0.5 && v(cpu) < v(fair) - 2, `${v(fair).toFixed(1)} > ${v(cpu).toFixed(1)} m/s`);
}
check('gövdeye ters sert kafa yok', all.every((h) => h.hips <= (h.v > 20 ? LIMIT.hard : LIMIT.turned)), `${all.length} kafa, en çok ${Math.max(...all.map((h) => h.hips)).toFixed(0)}°, 20 m/s üstünde ${Math.max(...all.filter((h) => h.v > 20).map((h) => h.hips)).toFixed(0)}°`);

console.log('\n5. S İLE İNDİRME  (ok arkadaki arkadaşa)'); const laid: Hit[] = [], lay = (t: string, c: Partial<Case>) => { const a = many({ key: 'pass', held: 0.1, ...c }, N / 2); console.log(`  ${t.padEnd(30)} ${String(a.length).padStart(3)} kafa  ${v(a).toFixed(1)} m/s  hedeften ${get(a, (h) => h.off).toFixed(0)}°  kalça ${get(a, (h) => h.hips).toFixed(0)}°  %${pct(a, (h) => h.got)} arkadaşta`); laid.push(...a); return a; }; {
  const back = [180, 140, -140].flatMap((way) => [5, 9].map((mate) => lay(`${way}° ${mate} m`, { way, mate }))).flat(), free = [180, 140].map((way) => lay(`${way}° 7 m, yanında markajda biri`, { way, mate: 7, marked: true })).flat(), late = [180, -140].map((way) => lay(`${way}° 7 m, geç basış`, { way, mate: 7, lead: 0.2 })).flat(), long = lay('180° 7 m, S basılı', { way: 180, mate: 7, held: 2 });
  check('arkadaki arkadaşa gider', back.length > 90 && get(back, (h) => h.off) < 8 && pct(back, (h) => h.got) >= 95, `%${pct(back, (h) => h.got)}, ${get(back, (h) => h.off).toFixed(1)}°`); check('markajdakine değil boş olana', pct(free, (h) => h.off < 8) >= 95 && pct(free, (h) => h.got) >= 90, `%${pct(free, (h) => h.off < 8)}`);
  const top = Math.max(...laid.map((h) => h.v)); check('şut hızında geri pas yok, uzun basışta da', !!long.length && top <= LIMIT.soft && !laid.some((h) => h.shot), `en çok ${top.toFixed(1)} m/s`); check('geç basış da gövdenin izin verdiği yere', late.length > 9 && Math.max(...late.map((h) => h.hips)) <= LIMIT.turned, `${late.length} kafa, en çok ${Math.max(...late.map((h) => h.hips)).toFixed(0)}°`);
}

console.log('\n6. TUŞ'); { const n = [...all, ...laid].filter((h) => h.left).length; check('bir basış bir kafa: sonraki adama bir şey kalmaz', !n, `${n} artık, ${all.length + laid.length} kafa`); }

console.log('\n7. BİLGİSAYAR'); {
  const by = [0.45, 0.76, 0.95].map((cpu) => shots(`zorluk ${cpu}`, { cpu })), d = Math.max(...by.map(v)) - Math.min(...by.map(v)); check('kafası insandan sert değil, zorluk hızını değiştirmez', by.every((a) => a.length > N * 0.5 && v(a) < v(ready) + 0.5 && v(a) > v(ready) - 3) && d < 0.3, `${by.map((a) => v(a).toFixed(1)).join(', ')} m/s, zamanında D ${v(ready).toFixed(1)}`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
