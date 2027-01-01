import { F } from '../game/field.ts';
import type { Sim } from '../game/sim.ts';
import { BTNS, type Ev, type Input, type Pl } from '../game/types.ts';
import type { Team } from '../player/kit.ts';
import { COLS, Film, SEAT_COLS, type Club, type Scene, type Told } from './film.ts';

const FPS = 60, SECONDS = 20, CAP = FPS * SECONDS, WIDTH = COLS.length;
/** what the simulation does not know about its own match */
export interface Extra { teams: [Team, Team]; nums: readonly number[]; mode: string; together: string; sky: number; time: string; scene: Scene; /** the picture on the screen right now, it belongs to the marked step: the lens moves on between two steps, and a replay has its own */ eye?: { cam: Lens; mode: string } }
/** what is needed of three's camera */
interface Lens { matrixWorld: { elements: ArrayLike<number> }; fov: number; aspect: number }
/** the name of the script changes with every build of the game */
const BUILD = /assets\/([\w.-]+)\.js/.exec(import.meta.url)?.[1] ?? 'dev';
const id = (p: Pl | null | undefined) => (p ? p.id : -1);
/** players become their numbers */
const plain = (e: Ev): Told[2] => Object.fromEntries(Object.entries(e).filter(([k]) => k !== 'e').map(([k, v]) => [k, v && typeof v === 'object' ? (v as Pl).id : v]));

/**
 * The last twenty seconds of the match that is being played, one row for every step of the simulation, in a ring of fixed size. It only reads and allocates next to nothing;
 * the events are the objects the simulation has made anyway. A new match begins with an empty ring.
 */
export class Recorder {
  private d = new Float32Array(CAP * WIDTH); private ev: (Ev[] | null)[] = Array(CAP).fill(null); private words = new Map<string, number>([['', 0]]); private sim: Sim | null = null; private at = 0; private count = 0;
  /** steps of this match that are still there */
  rows(S: Sim) { return this.sim === S ? this.count : 0; }
  get bytes() { return this.d.byteLength; }
  private word(s: string) { let n = this.words.get(s); if (n === undefined) this.words.set(s, (n = this.words.size)); return n; }

  /** right after every step, before anybody has dealt with its events. `input` = what the step was given */
  step(S: Sim, input: Input | readonly Input[]) {
    if (this.sim !== S) { this.sim = S; this.at = this.count = 0; this.ev.fill(null); }
    const d = this.d, b = S.ball, set = S.set, k = S.so?.kicks; let o = this.at * WIDTH;
    d[o++] = S.tick; d[o++] = S.now; d[o++] = S.time; d[o++] = S.minute; d[o++] = S.period; d[o++] = this.word(S.phase); d[o++] = S.phaseT; d[o++] = S.score[0]; d[o++] = S.score[1]; d[o++] = k ? hits(k[0]) : -1; d[o++] = k ? hits(k[1]) : -1;
    d[o++] = S.meter[0]; d[o++] = S.meter[1]; d[o++] = S.dir[0]; d[o++] = this.word(set?.kind ?? ''); d[o++] = set ? set.team : -1; d[o++] = id(set?.taker); d[o++] = S.count;
    d[o++] = b.x; d[o++] = b.y; d[o++] = b.z; d[o++] = b.vx; d[o++] = b.vy; d[o++] = b.vz; d[o++] = b.curl; d[o++] = b.lift; d[o++] = b.wob; d[o++] = b.hot; d[o++] = id(b.owner); d[o++] = id(b.last); d[o++] = id(b.target); d[o++] = id(b.shot?.by);
    for (let i = 0; i < 9; i++) d[o++] = 0;      // the picture is still to be drawn, see eye()
    for (let i = 0; i < 2; i++) {
      const c = S.cfg.human ? S.people.all[i] : undefined, I = 'mx' in input ? (i ? undefined : input) : input[i]; if (!c || !I) { d.fill(0, o, o + SEAT_COLS); d[o] = -1; o += SEAT_COLS; continue; }
      let down = 0, pressed = 0, released = 0; for (let n = 0; n < BTNS.length; n++) { const q = I[BTNS[n]]; if (q.down) down |= 1 << n; if (q.pressed) pressed |= 1 << n; if (q.released) released |= 1 << n; }
      d[o++] = c.man.id; d[o++] = I.mx; d[o++] = I.mz; d[o++] = +I.sprint; d[o++] = +I.holdThrough; d[o++] = down; d[o++] = pressed; d[o++] = released; d[o++] = this.word(c.charging); d[o++] = c.charge; d[o++] = id(c.aimAt); d[o++] = c.cue;
    }
    for (const p of S.ps) {
      const q = p.kick; d[o++] = p.x; d[o++] = p.z; d[o++] = p.vx; d[o++] = p.vz; d[o++] = p.face; d[o++] = p.wx; d[o++] = p.wz; d[o++] = this.word(p.state); d[o++] = this.word(p.clip); d[o++] = p.t; d[o++] = p.ph; d[o++] = +p.run; d[o++] = p.off ? (p.leave > 0 ? 1 : 2) : 0;
      d[o++] = this.word(q?.kind ?? ''); d[o++] = q ? q.at : 0; d[o++] = q ? +q.done : 0; d[o++] = q ? q.power : 0; d[o++] = id(q?.target); d[o++] = this.word(p.save?.kind ?? ''); d[o++] = this.word(p.trap?.part ?? ''); d[o++] = p.cool; d[o++] = p.daze; d[o++] = p.rub.poise; d[o++] = p.rub.press;
    }
    for (const r of S.refs) { d[o++] = r.x; d[o++] = r.z; d[o++] = r.vx; d[o++] = r.vz; d[o++] = r.face; d[o++] = this.word(r.clip); }
    this.ev[this.at] = S.events.length ? S.events.slice() : null; this.at = (this.at + 1) % CAP; this.count = Math.min(CAP, this.count + 1);
  }
  /** the picture has been set up: this lens shows the last `n` steps */
  eye(n: number, cam: Lens, mode: string) { for (let i = 1; i <= Math.min(n, this.count); i++) this.look(this.d, (this.at - i + CAP) % CAP, cam, mode); }
  private look(d: Float32Array, row: number, cam: Lens, mode: string) { const e = cam.matrixWorld.elements; let o = row * WIDTH + EYE_AT; d[o++] = e[12]; d[o++] = e[13]; d[o++] = e[14]; d[o++] = -e[8]; d[o++] = -e[9]; d[o++] = -e[10]; d[o++] = cam.fov; d[o++] = cam.aspect; d[o++] = this.word(mode); }

  /** a copy of all there is, the oldest step first. `back` = how many steps ago what is on the screen has happened: 0 in the match itself, more in a replay */
  take(S: Sim, back: number, x: Extra): Film | null {
    const n = this.rows(S); if (!n) return null; const from = (this.at - n + CAP) % CAP, k = Math.min(n, CAP - from), mark = Math.max(0, n - 1 - Math.max(0, Math.round(back))), data = new Float32Array(n * WIDTH), events: Told[] = [], c = S.cfg;
    data.set(this.d.subarray(from * WIDTH, (from + k) * WIDTH)); data.set(this.d.subarray(0, (n - k) * WIDTH), k * WIDTH); if (x.eye) this.look(data, mark, x.eye.cam, x.eye.mode); for (let r = 0; r < n; r++) for (const e of this.ev[(from + r) % CAP] ?? []) events.push([r, e.e, plain(e)]);
    const club = (t: Team, s: number): Club => ({ name: t.name, short: t.short, shirt: t.kit.shirt, number: t.kit.number, gk: t.gk.shirt, gkNumber: t.gk.number, men: t.players.map((name, i) => ({ num: x.nums[i], name, role: S.ps[s * 11 + i].role })) }), { HX, HZ, GW, GH, GD, BOXX, BOXZ, SIXX, SIXZ, SPOT, CIRC } = F;
    return new Film({
      build: BUILD, at: new Date().toISOString(), note: '', fps: FPS, rows: n, mark, scene: x.scene,
      match: { mode: x.mode, together: x.together, seed: c.seed, half: c.half, difficulty: c.difficulty, human: c.human, extra: !!c.extra, draw: !!c.draw, wet: S.wet, sky: x.sky, time: x.time },
      pitch: { HX, HZ, GW, GH, GD, BOXX, BOXZ, SIXX, SIXZ, SPOT, CIRC }, clubs: [club(x.teams[0], 0), club(x.teams[1], 1)], seats: c.human ? S.people.all.map((p) => p.team) : [], keys: [...BTNS], cols: [...COLS], words: [...this.words.keys()], events,
    }, data);
  }
}
const EYE_AT = COLS.indexOf('cx'), hits = (k: readonly boolean[]) => { let n = 0; for (const ok of k) if (ok) n++; return n; };
