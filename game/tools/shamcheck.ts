// node --experimental-transform-types tools/shamcheck.ts - the sham (shot button, then trick button) against one defender: two teams, two directions, keyboard and pad, from near and far, left and right, Q before, with and after the release of D
// It plays the real match step by step with the real keys and looks only at where ball and men are. To lose the ball is no error: a boot that gets to it, a shoulder or a ball that comes off a leg is fair.
// An error is what no body can do: the ball through a man, a touch without anybody near, a jump, a leg that snaps round, or his own foot pulling a ball that was already past a man back into him.
// Every scene with an error is printed with all that is needed to play it again; the exit code is 1 when there is one.
import { Seat } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, type Ev, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, hyp = Math.hypot;
/** Bodies and boots, measured here on purpose and not taken from the game. Metres, middle to middle, and radians */
const LIMIT = {
  /** a ball this near is in him, not beside him */ BODY: 0.24, /** the outer edge of his legs and half a ball: further away it goes past him untouched */ LEG: 0.32,
  /** what a man gets to on his feet, and at full length on the grass; a ball that comes off him was no further away than that */ REACH: 1.2, SLIDE: 1.5, TOUCH: 0.5,
  /** the ball at his own foot: never further away, and in one step no further than a foot moves (12 m/s), seen from him, from the pitch and upwards */ HOLD: 1.1, FOOT: 0.2, WORLD: 0.42, RISE: 0.16,
  /** a loose ball goes as far as its speed says and that much more */ SLACK: 0.03, /** back the way it came: more than its own width in one step is a jump for the eye */ BALL: 0.22,
  /** neither his body nor the leg with the ball turns that far in a blink */ TURN: Math.PI / 2,
};
/** steps: a blink of an eye; what still belongs to the sham once it is over; how long a scene is watched after the Q */
const BLINK = 3, AFTER = 12, WATCH = 48;

interface Spot { x: number; z: number }
const at = ({ x, z }: Spot): Spot => ({ x, z }), minus = (a: Spot, b: Spot): Spot => ({ x: a.x - b.x, z: a.z - b.z }), plus = (a: Spot, b: Spot): Spot => ({ x: a.x + b.x, z: a.z + b.z }), size = (a: Spot) => hyp(a.x, a.z);
/** how near the way from a to b comes to the origin; `far` = 1 ends at b, more goes on the same way for so many steps */
function nearest(a: Spot, b: Spot, far = 1) { const d = minus(b, a), l = d.x * d.x + d.z * d.z, u = l ? Math.max(0, Math.min(far, -(a.x * d.x + a.z * d.z) / l)) : 0; return hyp(a.x + d.x * u, a.z + d.z * u); }
const turned = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));

/** x, z = where he starts, as if he attacked to the right; the rival stands `ahead` and `aside` of him and comes with `comes` m/s. D goes down at step 0 and up at `up`, Q goes down at `q` */
interface Scene { seed: number; team: 0 | 1; way: 1 | -1; pad: boolean; x: number; z: number; ahead: number; aside: number; comes: number; up: number; q: number; arrows: string }
const label = (c: Scene) => `takım ${c.team + 1} ${c.way > 0 ? '→' : '←'} ${c.pad ? 'kol' : 'klavye'}, x${c.x} z${c.z}, rakip ${c.ahead} m önde ${c.aside} yanda ${c.comes} m/s, D 0-${c.up} Q ${c.q}, ok '${c.arrows}', tohum ${c.seed}`;
const KEY: Record<string, [string, number]> = { D: ['KeyD', 2], Q: ['KeyQ', 4], u: ['ArrowUp', 12], d: ['ArrowDown', 13], l: ['ArrowLeft', 14], r: ['ArrowRight', 15] }, FLIP: Record<string, string> = { u: 'd', d: 'u', l: 'r', r: 'l' };

/** the match with only these two and the keepers, and the hands of the one who plays */
function stage(c: Scene) {
  const s = new Sim({ half: 6000, difficulty: 0.76, seed: c.seed, human: true, seats: [c.team] }, [0.8, 0.8]), k = c.way, foe = 1 - c.team, b = s.ball;
  s.dir = c.team ? [-k, k] : [k, -k]; s.set = null; s.setPhase('play'); s.now = 10;
  for (const p of s.ps) { s.resetTo(p); p.off = !!p.idx; p.x = s.dir[p.team] * -49; p.z = 0; }
  const put = (p: Pl, x: number, z: number, vx: number) => { Object.assign(p, { off: false, x: x * k, z: z * k, vx: vx * k, face: Math.atan2(vx * k || s.dir[p.team], 0), juke: -2 }); return p; };
  const p = put(s.ps[c.team * 11 + 9], c.x, c.z, 6); put(s.ps[foe * 11 + 3], c.x + c.ahead, c.z + c.aside, -c.comes);
  s.putBall(p.x + 0.55 * k, p.z); b.vx = p.vx; s.people.all[0].man = p; s.gain(p); s.sinceKick = 1; p.ownT = 1;

  const seat = new Seat(), held = new Set<string>(), edge = new Set<string>(), pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) }; seat.kb = !c.pad; seat.device = c.pad ? 'pad' : 'kb';
  const press = (name: string, on = true) => { const [code, i] = KEY[name]; if (on) { held.add(code); edge.add(code); } else held.delete(code); pad.buttons[i] = { pressed: on, value: +on }; };
  for (const a of c.arrows) press(k > 0 ? a : FLIP[a]);
  /** one step of 1/60 s and what has happened in it */
  const step = (t: number): Ev[] => {
    if (t === 0) press('D'); if (t === c.up) press('D', false); if (t === c.q) press('Q'); if (t === c.q + 3) press('Q', false);
    seat.read(DT, held, edge, c.pad ? (pad as unknown as Gamepad) : undefined, null); edge.clear(); s.step(DT, seat.I); for (const n of BTNS) seat.I[n].pressed = seat.I[n].released = false; return s.events.splice(0);
  };
  return { s, p, step, foes: s.ps.filter((q) => q.team !== p.team && !q.off) };
}

/** what has been found in a scene: the kind of it, and the worst time it happened */
type Found = Map<string, { bad: number; text: string }>;
interface Verdict { end: string; /** speaks against the sham */ faults: Found; /** measured all the same, but before the Q or long after it */ beside: Found; /** the rival when Q goes down */ rival: string; /** the ball to the nearest rival during the sham */ near: number }
/** the furthest of everything that was measured, right or wrong */
const most: Record<string, number> = {}, top = (name: string, v: number) => { most[name] = Math.max(most[name] ?? 0, v); };

function judge(c: Scene): Verdict {
  const { s, p, foes, step } = stage(c), b = s.ball, man = foes.find((q) => q.idx)!, faults: Found = new Map(), beside: Found = new Map(), face: number[] = [], leg: number[] = [];
  let end = '', rival = '', near = 9, over = -1, own: Spot = { x: 0, z: 0 } /* the way the ball went in the step before */;
  for (let t = 0; t < c.q + WATCH; t++) {
    const T = t - c.q, had = b.owner === p; if (!T && !had) return { end: "top Q'dan önce gitti", faults, beside, rival, near };
    const B = at(b), y = b.y, v = hyp(b.vx, b.vz), P = at(p), Q = foes.map((q) => ({ ...at(q), state: q.state })), ev = step(t), way = minus(b, B); if (T < 0) { own = way; continue; }
    const on = p.state === 'trick', mine = b.owner === p; if (!on && over < 0) over = T; const mark = on ? `hareketin ${p.t.toFixed(2)}. sn'si` : `hareketten ${T - over} adım sonra`;
    const say = (kind: string, bad: number, text: string, into = on || T - over <= AFTER ? faults : beside) => { if (bad >= (into.get(kind)?.bad ?? -Infinity)) into.set(kind, { bad, text: `${text}, ${mark}` }); };
    if (!T) { rival = `${man.state} ${man.clip}`.trim(); if (!ev.some((e) => e.e === 'trick' && e.kind === 'sham')) { say('Q sahte şut vermedi', 0, p.state); break; } }
    if (ev.some((e) => e.e === 'kick' && e.p === p)) say("Q'ya rağmen şut", 0, 'topa vurdu');

    // ball and man on their way through this step, seen from every rival
    foes.forEach((q, i) => {
      const from = minus(B, Q[i]), d = nearest(from, minus(b, q)), men = nearest(minus(P, Q[i]), minus(p, q)); if (on) near = Math.min(near, d); if (b.owner === q) return;
      if (!T && size(from) < LIMIT.BODY) say("Q'dan önce zaten rakibin ayağındaydı", -d, `${d.toFixed(2)} m`, beside);
      if (d < LIMIT.BODY && d < size(from) - 0.01 && b.y < 1.2) say('top rakibin içinden geçti', -d, `ortasına ${d.toFixed(2)} m (${q.state})`);
      if (men < LIMIT.BODY) say('oyuncu rakibin içinden geçti', -men, `${men.toFixed(2)} m (${q.state})`);
    });

    // his foot leads the ball, or it rolls
    if (had && mine) {
      const foot = size(minus(way, minus(p, P))), far = size(way), up = Math.abs(b.y - y), gap = size(minus(b, p)), back = way.x * own.x + way.z * own.z < 0; if (on) { top('ayak topu bir adımda', foot); top('top sahada bir adımda', far); top('top oyuncudan', gap); if (back) top('ters yöne bir adımda', far); }
      if (foot > LIMIT.FOOT || far > LIMIT.WORLD || up > LIMIT.RISE) say('top ışınlandı', foot, `bir adımda ayağa göre ${foot.toFixed(2)}, sahada ${far.toFixed(2)}, yukarı ${up.toFixed(2)} m`);
      if (gap > LIMIT.HOLD && on) say('top ayaktan uzak', gap, `${gap.toFixed(2)} m`); if (back && far > LIMIT.BALL) say('top ters yöne sıçradı', far, `bir adımda ${far.toFixed(2)} m`);
      face.push(p.face); leg.push(gap > 0.3 ? Math.atan2(b.x - p.x, b.z - p.z) : NaN /* under his body it is on no side of him */);
      for (const [who, a] of [['gövde', face], ['toplu bacak', leg]] as const) { const r = Math.max(...a.slice(-1 - BLINK, -1).map((x) => turned(a.at(-1)!, x) || 0), 0); if (r > LIMIT.TURN) say(`${who} bir anda döndü`, r, `${Math.round(r * 57.3)}°`); }
    } else { face.length = leg.length = 0; if (!had && !mine && size(way) > Math.max(v, hyp(b.vx, b.vz)) * DT + LIMIT.SLACK) say('top ışınlandı', size(way), `boşta bir adımda ${size(way).toFixed(2)} m`); }

    // a foul needs two who touch, and so does a ball that is lost
    for (const e of ev) if (e.e === 'foul') { const d = size(minus(e.by, e.on)); if (d > (e.by.state === 'slide' ? LIMIT.SLIDE : LIMIT.REACH)) say('hayali faul', d, `${d.toFixed(2)} m uzaktan`); }
    if (had && !mine) {
      const took = foes.find((q) => q === b.owner || ev.some((e) => (e.e === 'steal' && e.p === q) || (e.e === 'save' && e.gk === q))), hit = took ?? foes.find((q) => ev.some((e) => e.e === 'touch' && e.p === q)), i = hit ? foes.indexOf(hit) : -1, shoved = ev.some((e) => (e.e === 'tackle' || e.e === 'clash') && (e.on === p || e.p === p)), body = Math.min(...foes.map((q) => size(minus(q, p))));
      const d = hit ? Math.min(nearest(minus(B, Q[i]), minus(b, hit)), size(minus(B, hit)) /* men move first, then the ball */) : 0;
      if (s.phase !== 'play') end ||= ev.some((e) => e.e === 'foul') ? 'faul düdüğü' : 'oyun durdu';
      else if (took) {
        const lies = took.state === 'slide' || took.state === 'dive'; end ||= !took.idx ? 'kaleci aldı' : lies ? 'rakip kayarak kaptı' : 'rakip ayakta kaptı'; top(lies ? 'kayarak kapan toptan' : 'ayakta kapan toptan', d);
        if (d > (lies ? LIMIT.SLIDE : LIMIT.REACH) || Q[i].state === 'down') say('hayali kapma', d, `${d.toFixed(2)} m uzaktan (${Q[i].state})`);
      } else if (hit) { // had his foot let the ball go on as it went, would it have met him too? How he has moved himself counts for him
        const free = nearest(minus(B, Q[i]), minus(plus(B, own), hit), WATCH); end ||= 'rakibe çarptı'; if (d > LIMIT.TOUCH) say('hayali sekme', d, `${d.toFixed(2)} m uzaktan`);
        if (free > LIMIT.LEG) say('kendi ayağı topu rakibe sürdü', free, `bırakılsa ${free.toFixed(2)} m yanından geçecekti (${hit.state})`);
      } else if (shoved && body <= LIMIT.REACH) end ||= 'omuz omuza kaybetti'; else { end ||= 'top sebepsiz kaldı'; say('top sebepsiz boşta', body, `en yakın rakip ${body.toFixed(2)} m`); }
    }
    if (mine && end === 'rakibe çarptı') end += ', geri aldı'; own = way; if ((b.owner && !mine) || s.phase !== 'play') break;
  }
  return { end: end || 'top onda kaldı', faults, beside, rival, near };
}
const list = (f: Found) => [...f].map(([kind, { text }]) => `${kind}: ${text}`).join('; ');

// ------------------------------------------------------------------
console.log("1. ÖZGÜN DURUM  (skillmove.ts, 'D bırakılırken Q' x32#5: hamlesi boşa giden rakip topun önüne sendeler)"); let bad = 0;
for (const pad of [false, true]) {
  const c: Scene = { seed: 4005, team: 0, way: 1, pad, x: 32, z: 6, ahead: 3.2, aside: -0.4, comes: 0, up: 18, q: 18, arrows: 'r' }, r = judge(c); if (r.faults.size) bad++;
  console.log(`  ${r.faults.size ? 'HATA' : 'ok  '} ${pad ? 'kol' : 'klavye'}: ${r.end}; Q anında rakip '${r.rival}', top ona en çok ${r.near.toFixed(2)} m yaklaştı${r.faults.size ? `\n         ${list(r.faults)}` : ''}`);
}

// ------------------------------------------------------------------
const scenes: Scene[] = [], R = new Rng(1), WHEN = [[26, 14], [15, 14], [18, 18], [16, 18], [16, 22], [16, 26]] /* D up, Q down: held on, just before, together, 2, 6 and 10 steps after */;
for (const team of [0, 1] as const) for (const way of [1, -1] as const) for (const pad of [false, true]) for (const ahead of [2.4, 3.2, 4, 4.8, 6]) for (const aside of [-0.8, -0.4, 0, 0.4, 0.8]) for (const [up, q] of WHEN) for (const comes of [0, 3])
  scenes.push({ seed: 9000 + scenes.length, team, way, pad, x: R.pick([20, 26, 32]), z: R.pick([-6, 0, 6]), ahead, aside, comes, up, q, arrows: R.pick(['r', 'ur', 'dr', '']) });
const all = scenes.map((c) => ({ c, r: judge(c) })), wrong = all.filter(({ r }) => r.faults.size); bad += wrong.length;

console.log(`\n2. TARAMA  (${scenes.length} sahne)\n  ${'sonuç'.padEnd(28)} kurallı  hatalı`);
for (const end of [...new Set(all.map(({ r }) => r.end))]) { const n = all.filter(({ r }) => r.end === end), f = n.filter(({ r }) => r.faults.size).length; console.log(`  ${end.padEnd(28)} ${String(n.length - f).padStart(7)} ${String(f).padStart(7)}`); }
const share = (name: string, f: (c: Scene) => boolean) => `${name} ${wrong.filter(({ c }) => f(c)).length}/${scenes.filter(f).length}`;
console.log(`  hatalı: ${[share('takım 1', (c) => !c.team), share('takım 2', (c) => !!c.team), share('sağa', (c) => c.way > 0), share('sola', (c) => c.way < 0), share('klavye', (c) => !c.pad), share('kol', (c) => c.pad)].join(', ')}`);
console.log(`  en çok (m): ${Object.entries(most).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', ')}`);

const report = (title: string, of: (r: Verdict) => Found) => {
  const kinds = [...new Set(all.flatMap(({ r }) => [...of(r).keys()]))]; console.log(`\n${title}${kinds.length ? '' : '  yok'}`);
  for (const kind of kinds) { const hits = all.filter(({ r }) => of(r).has(kind)); console.log(`  ${kind}: ${hits.length} sahne`); for (const { c, r } of hits) console.log(`    ${of(r).get(kind)!.text}; ${r.end} | ${label(c)}`); }
};
report('3. HATALAR', (r) => r.faults); report(`4. SAHTE ŞUTUN DIŞINDA KALANLAR  (Q'dan önce ya da hareketten ${AFTER} adımdan sonra; hata sayılmaz)`, (r) => r.beside);
console.log(bad ? `\n${bad} HATALI SAHNE` : '\nHEPSİ KURALLI'); process.exitCode = bad ? 1 : 0;
