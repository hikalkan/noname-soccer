// The last goal as a video file, for whoever wants it: switched on with F7 (sd.video, ?video=1|0), off until then. While it is on, the last seconds of the match are kept encoded in memory;
// a goal cuts its own film out of them, and a button in the pause and result panels hands it to the browser. Nothing is downloaded by itself and nothing leaves the computer.
//   Another menu can switch it with set(on), read `on` and `able`, and hears of every change through `changed`.
import { lang } from '../core/lang.ts';
import { make, write } from '../marks/dom.ts';
import { download } from '../marks/shelf.ts';
import { able, FPS, open, type Camera, type Sink, type Source } from './capture.ts';
import { Reel } from './reel.ts';
import { ending } from './tails.ts';
import { webm, type Movie } from './webm.ts';
import { texts } from './words.ts';

/** Seconds: before the goal at least, after it, and between two key pictures. A film begins on a key picture, so there are PRE to PRE + KEY before the goal. POST ends before the replay begins; it only gets longer if the commentator is about to finish his sentence and the celebration goes on until then (tails.ts) */
export const PRE = 7, POST = 4, KEY = 2;
/** whoever switches it on less than this before a goal has not got the goal; up to FULL he is told that something is missing */
const LEAST = 2, FULL = 6;
/** ms: what the encoders have not delivered by then does not come any more; before another try after a failure; how long a message stays */
const PATIENCE = 1500, AGAIN = 1500, NOTE = 4600, TRIES = 3;
/** seconds without a step of the match: that is no slow frame any more, a goal is being shown again */
const STILL = 0.05;
/** the end of a film whose scene has ended: just behind its last picture, before anything of the next one */
const JUST = 3e-3;

/** what is needed of the match. tick = its steps, they stand still while a goal is shown again */
export interface Match { period: number; phase: string; so: unknown; tick?: number }
export interface Info { home: string; away: string; score: readonly [number, number]; /** as it is written, 45+2 */ min: string }
/** a goal whose film is still being made. All on the clock of the film: it went in at `at`, the film wants to begin at `from`, not before the scene began at `since`, and ends at `end`. `due` = when to stop waiting for the encoders, 0 = it has not ended yet */
interface Pending { info: Info; at: number; from: number; since: number; late: boolean; end: number; due: number }
/** a finished one */
interface Clip { info: Info; /** seconds before the goal */ pre: number; bytes: number; movie: Movie }
type Store = (key: string, value?: string) => string | null;

const slug = (s: string) => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export class Saver {
  on: boolean; /** something in the panels has to be written anew */ changed?: () => void;
  private sound: () => Source | null; private store: Store; private begin: typeof open;
  private cam: Camera | null = null; private opening = false; /** which session is on: whatever comes from an older one is not listened to */ private session = 0; private fails = 0; private again = 0; private reel = new Reel();
  private match: Match | null = null; private period = 0; private telling = false; private goal: Pending | null = null; private clip: Clip | null = null; private missed = false;
  /** the next picture is the first one of a scene */ private scene = true; /** where this scene began, and whether it was already running when the recording did */ private since = 0; private late = true; /** the last picture, the last key picture, when the next one is due */ private t = -1; private key = 0; private next = 0; /** the last step of the match, and since when there has been none, NaN = it runs */ private tick?: number; private stood = NaN;
  private box = make('div', 'gv off'); private head = make('b', 'an'); private sub = make('span'); private said = false; private lit = false; private timer = 0;

  /** `sound` = where the match can be heard, null while it cannot be used yet */
  constructor(parent: HTMLElement, sound: () => Source | null, store: Store, search = '', begin = open) {
    this.sound = sound; this.store = store; this.begin = begin; const asked = new URLSearchParams(search).get('video'); this.on = (asked === '1' || asked === '0' ? asked : store('sd.video')) === '1'; this.box.setAttribute('role', 'status'); this.box.append(make('i'), this.head, this.sub); parent.append(this.box);
  }
  get able() { return able(); }
  private get T() { return texts(lang()); }

  // ------------------------------------------------------------------ switch
  toggle() { this.set(!this.on); }
  /** at any time, and remembered. A film that is finished stays there until the next goal or match */
  set(on: boolean) {
    if (on === this.on) return; this.store('sd.video', on ? '1' : '0'); this.on = on; this.fails = this.again = 0; if (!on) this.close(); else if (this.telling && !this.clip) this.missed = true;
    this.say(on ? (this.missed && this.telling ? this.T.late : this.T.on) : this.T.off); this.changed?.();
  }

  // ------------------------------------------------------------------ the match
  /** The ball is in. From now on the film of the one before is not the last goal any more */
  scored(info: Info) { this.clip = null; this.missed = false; this.goal = this.on ? { info, at: NaN, from: 0, since: 0, late: false, end: Infinity, due: 0 } : null; }

  /** Once per animation frame, right after the picture has been drawn. `telling` = a goal is being celebrated and shown again */
  frame(now: number, cv: HTMLCanvasElement, S: Match, started: boolean, paused: boolean, telling: boolean) {
    const other = S !== this.match, cut = other || S.period !== this.period || (this.telling && !telling), p = S.phase; this.match = S; this.period = S.period; this.telling = telling; if (other) { this.clip = this.goal = null; this.missed = false; this.fails = 0; }
    if (!this.on) return; if (cut) this.cut(now); if (this.goal?.due) this.settle(now);
    if (!started || S.so || p === 'intro' || p === 'full') { if (p === 'full' && this.goal?.due) this.cam?.hold(true); /* its film first */ else if (this.cam || this.opening) this.close(); return; }
    const cam = this.cam; if (!cam) { if (this.goal) this.miss(); if (!this.opening && now >= this.again) this.open(cv); return; }
    cam.hold(paused || p === 'half' || (telling && !this.goal)); this.light(!cam.held); const t = cam.clock(now), g = this.goal; if (t !== null) { if (S.tick === undefined || S.tick !== this.tick) this.stood = NaN; else if (Number.isNaN(this.stood)) this.stood = t; this.tick = S.tick; }
    if (g && !g.due) { const at = t ?? this.t, still = at - this.stood; if (at >= g.at + POST) this.end(g, still >= 0 ? this.stood : at, still >= STILL, now); } if (t === null || t < this.t + 2e-3) return;
    if (g && Number.isNaN(g.at)) { g.at = t; g.since = this.scene ? t : this.since; g.late = this.late; g.from = Math.max(g.since, t - PRE); }
    const first = this.scene, key = first || t - this.key >= KEY - 5e-3; if ((!first && t < this.next - 5e-3) || !cam.shoot(cv, t, key)) return;
    this.t = t; this.next = Math.max(this.next, t - 0.02) + 1 / FPS; if (first) { this.scene = false; this.since = t; } if (key) { this.key = t; const old = this.reel.trim(g ? g.from : t - PRE); cam.drop?.(old); }
  }
  /** Another scene begins, with everybody somewhere else: nothing from before belongs to its goals. A film that has not ended yet ends with the old one */
  private cut(now: number) { const g = this.goal; if (g && Number.isNaN(g.at)) this.miss(); else if (g && !g.due) this.end(g, this.t + JUST, true, now); this.scene = true; this.late = false; }
  /** POST seconds are enough, unless he is still talking. The scene goes on up to `last` so far, `over` = and no further */
  private end(g: Pending, last: number, over: boolean, now: number) { const want = g.at + POST, end = last < want ? last : ending(this.cam?.said ?? [], want, last, over); if (end !== null) { g.end = end; g.due = now + PATIENCE; } }
  /** the film is over: as soon as everything has come out of the encoders it is put aside. If its own sound does not come in time, it gets the one that was encoded on the way */
  private settle(now: number) {
    const g = this.goal!, cam = this.cam, late = now >= g.due; if (!late && !this.reel.past(Math.min(g.end, this.t))) return; const from = this.reel.start(g.from, g.since), pre = from === null ? 0 : g.at - from; if (!cam || from === null || (g.late && pre < LEAST)) { this.miss(); return; }
    const own = cam.sound?.(from, g.end); if (own === null && !late) return;
    this.goal = null; const { home, away, score, min } = g.info, cut = this.reel.cut(from, g.end); if (own) cut.audio = own; const result = score.join('-'), end = (L: Movie['video'], long: number) => (L.at(-1)?.t ?? 0) + long, secs = Math.max(end(cut.video, 1 / FPS), end(cut.audio, 0.02));
    this.clip = { info: g.info, pre, bytes: [...cut.video, ...cut.audio].reduce((n, p) => n + p.data.length, 0), movie: { ...cut, secs, format: { ...cam.format }, title: `Noname Soccer ·${home} ${result} ${away} · ${min}'` } };
    this.say(g.late && pre < FULL ? this.T.short(Math.round(pre)) : this.T.ready); this.changed?.();
  }
  private miss() { this.goal = null; this.missed = true; this.say(this.T.missed); this.changed?.(); }

  // ------------------------------------------------------------------ the camera
  private open(cv: HTMLCanvasElement) {
    const from = this.sound(); if (!from) return; const id = ++this.session, mine = (f: () => void) => { if (id === this.session) f(); }, reel = this.reel; this.opening = true;
    const sink: Sink = { video: (p) => mine(() => reel.video(p)), audio: (p) => mine(() => reel.audio(p)), fail: (e) => mine(() => this.fail(e)) };
    this.begin(cv, from, sink, this.fails > 0).then((cam) => { if (id !== this.session) { cam?.close(); return; } this.opening = false; if (!cam) { this.giveUp(this.T.none); return; } this.cam = cam; this.scene = this.late = true; this.t = -1; this.key = this.next = 0; }, (e) => mine(() => this.fail(e)));
  }
  /** everything goes, except a film that is finished */
  private close() { this.session++; this.opening = false; this.cam?.close(); this.cam = null; this.reel.clear(); this.goal = null; this.light(false); }
  private fail(e: unknown) { console.warn('gol videosu kaydı durdu', e); const lost = !!this.goal; this.close(); this.again = performance.now() + AGAIN; if (++this.fails >= TRIES) this.giveUp(this.T.broke); else if (lost) this.miss(); }
  /** off as long as the page is open, or until somebody switches it on again. What he has chosen for the next visit stays */
  private giveUp(why: string[]) { this.on = false; this.close(); this.say(why); this.changed?.(); }

  // ------------------------------------------------------------------ what can be seen and pressed
  /** for a panel of hud.ts: the button, if there is something to download */
  button(): [string, string, () => void][] { const c = this.clip; return c ? [[`${this.T.button} · ${c.info.score.join('-')}`, 'g', () => this.save(c)]] : []; }
  /** and one line that says how things are */
  line() {
    const L = this.T.line, c = this.clip, mb = c && (c.bytes / 1048576).toLocaleString(lang(), { maximumFractionDigits: 1 }); return `<p class="gv-line">${c ? L.ready(`${c.info.home} ${c.info.score.join('-')} ${c.info.away}`, c.info.min, Math.round(c.movie.secs), mb!) : !this.on ? L.off : this.goal ? L.making : this.missed ? L.missed : L.wait}</p>`;
  }
  /** the file is called as it is in the language of the screen by now */
  private save(c: Clip) { const { home, away, score, min } = c.info; try { download(this.T.file(`${slug(home)}-${slug(away)}`, score.join('-'), min), new Blob(webm(c.movie), { type: 'video/webm' })); this.say(this.T.saved); } catch (e) { console.warn('gol videosu yazılamadı', e); this.say(this.T.unsaved); } }
  private say([head, sub]: string[]) { clearTimeout(this.timer); this.said = true; write(this.head, head); write(this.sub, sub); this.paint(); this.timer = setTimeout(() => { this.said = false; this.paint(); }, NOTE) as unknown as number; }
  /** the red dot: pictures are being kept right now */
  private light(on: boolean) { if (on === this.lit) return; this.lit = on; this.paint(); }
  private paint() { if (!this.said && this.lit) { write(this.head, this.T.rec); write(this.sub, ''); } this.box.className = `gv${this.said ? '' : this.lit ? ' small' : ' off'}${this.lit ? ' rec' : ''}`; }
}
