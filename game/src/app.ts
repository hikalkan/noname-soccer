import * as THREE from 'three';
import { clamp, clamp01, damp, hypot, lerp, smooth, V3 } from './core/math.ts';
import { Binds } from './core/binds.ts';
import { Controls, type From, type Seat } from './core/input.ts';
import { lang, LOCALE, onLang } from './core/lang.ts';
import { Rumble } from './core/rumble.ts';
import { loadPlayers } from './player/view.ts';
import { playerUniforms } from './player/view.ts';
import { TEAMS } from './player/kit.ts';
import { colours, dress } from './player/wardrobe.ts';
import { breath, World } from './render/world.ts';
import { faint, showBall, trim } from './render/ball.ts';
import { Contacts, FEEL, meeting, type Contact } from './render/contact.ts';
import { ringLength, ringPoint } from './render/stadium.ts';
import { flank } from './render/tifo.ts';
import { Sim, SWEET } from './game/sim.ts';
import { Actors, blow, NUMS, pass } from './game/actors.ts';
import { Director, Grip, type Shot } from './game/director.ts';
import { Assist, cast, COVER, feeling, GREAT, openers, Party, plan, REACH, Show, sighs, Tape, trailed, weight, type Goal, type Strike } from './game/highlight.ts';
import { CUT, Encore, Stops, type Stop } from './game/savecut.ts';
import { Level, Salute, WalkOut, type Scene } from './game/parade.ts';
import { CLIPS } from './player/clips.ts';
import { CARD, drawn, hold } from './player/card.ts';
import type { Mood } from './player/face.ts';
import type { Control } from './game/control.ts';
import { Breakaway } from './game/breakaway.ts';
import { F } from './game/field.ts';
import { FlightBeat, type Meets } from './game/flightbeat.ts';
import { tell, type GoalBeat } from './game/goalbeat.ts';
import { GoalNews } from './game/goalnews.ts';
import { inNet } from './game/mouth.ts';
import { moment, stamp } from './game/ledger.ts';
import { rise, WIDE } from './game/penalty.ts';
import { FEW, Reel, Screening, type Clip } from './game/reel.ts';
import { NEXT } from './game/shootout.ts';
import { newInput, type Input, type Pl } from './game/types.ts';
import { AnalysisDoor } from './ui/analysis-door.ts';
import { Bindings } from './ui/bindings.ts';
import { hero, Honour, until, when } from './ui/honour.ts';
import { Hud, keeperScored, PERSON, personAt, placeOf, type Scored } from './ui/hud.ts';
import { Lobby } from './ui/lobby.ts';
import { put, still as calm } from './ui/menu.ts';
import { words, type MatchWords, type Merit } from './ui/match-words.ts';
import type { Icon } from './ui/icons.ts';
import { stats, type Board, type PauseAct } from './ui/pause.ts';
import { onPage } from './ui/rim.ts';
import { Settings, type Sample } from './ui/settings.ts';
import { WORDS } from './ui/words.ts';
import { Sound } from './audio/audio.ts';
import { eventCalls, staged, type News, type Say } from './audio/commentator.ts';
import { CUP, grade, newCup, PTS, readCup } from './cup.ts';
import { Tactics } from './formations.ts';
import { Guides } from './guides.ts';
import { CHOICES, difficulty, QuickMatch, rules, type Key } from './match.ts';
import { Duel } from './net/duel.ts';
import { FLOW, rest } from './net/flow.ts';
import { fixture, halfTime, type Choice, type Terms } from './net/pact.ts';
import { CAMERAS, Preferences, type Key as Liking } from './preferences.ts';
import { Presentation, texts as shows } from './presentation.ts';
import { Pointers } from './render/pointers.ts';
import { buildTrophy } from './render/trophy.ts';
import './marks/marks.css';
import { Desk } from './marks/desk.ts';
import { Recorder } from './marks/recorder.ts';
import { texts } from './marks/words.ts';
import './video/video.css';
import { POST, Saver } from './video/saver.ts';
import { ground, type Take } from './training/moment.ts';
import type { DrillKey } from './training/progress.ts';
import type { Loop } from './training/session.ts';
import { Training } from './training/training.ts';

const store = (k: string, v?: string) => { try { if (v !== undefined) localStorage.setItem(k, v); return localStorage.getItem(k); } catch { return null; } };
/** A match over the net: which of the two sits here, -1 = whoever plays is at this computer. He has the first place at the controls all the same */
let seat = -1;
/** Three things are chosen and remembered, each in one place: which key does what (`binds`, 'sd.keys', changed in the editor `Game.keys`), what is played (`match` below, 'sd.match') and how both teams line up (`tactics`, 'sd.formations'), changed on the title screen `Game.lobby`. Whoever changes one of them does it there, the game hears of it by itself: binds.watch(), match.onChange() and tactics.onChange(). How it looks, sounds and feels is chosen in the settings `Game.settings`; what has no module of its own is in `prefs`, and prefs.onChange() tells the game. What helps on the pitch is in `Game.guides`, with an onChange() as well */
const Q = new URLSearchParams(location.search), app = document.getElementById('app')!, binds = new Binds((v) => store('sd.keys', v)), hud = new Hud(app, binds), snd = new Sound(), ctl = new Controls(), rumble = new Rumble((n) => ctl.padOf(placeOf(n, seat))), /** everybody gets the keys that count now */ wear = () => ctl.wear(binds.keyMap, binds.fit(0), binds.fit(1)); wear();
/** the walk-out, the replay, the close-ups: three switches for any screen or address, asked right before each of them begins (presentation.ts). There is only this one: the settings change it, the scenes ask it */
const presentation = new Presentation(store, location.search), prefs = new Preferences(store, location.search), /** what the stadium is built with, until the page is loaded again */ quality = prefs.now.quality;
snd.memory = (v) => store('sd.spk', v); snd.setMuted(prefs.now.mute); snd.musicOn = prefs.now.music; rumble.on = prefs.now.rumble;
const auto = Q.has('auto'), RINGS = ['#ffd21f', '#2fc0ff'];
// ---- What are we playing: the cup or a quick match. `match` is what has been chosen, by whatever screen or address, and any screen may change it (match.ts); `tie` is the match that comes of it, the one on the pitch
const match = new QuickMatch(TEAMS.length, store, location.search), tactics = new Tactics(store); let cup = readCup(store('sd.cup')), tie = match.fixture(cup);
/** 0 clear, 1 rain, 2 snow. A white shirt is no reason against snow any more: that club changes */
const anySky = () => { const x = Math.random(); return x < 0.26 ? 1 : x < 0.46 ? 2 : 0; }; let sky: 0 | 1 | 2 = tie.sky ?? anySky(), wet = sky === 1 ? 1 : 0;
/** both clubs in what they wear today */
const walkOut = () => dress(TEAMS[tie.home], TEAMS[tie.away], sky === 2, TEAMS.map((t) => t.gk)); let [home, away] = walkOut();

async function boot() {
  const cv = document.createElement('canvas'), gl = cv.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance', preserveDrawingBuffer: Q.has('shot') });
  if (!gl) { hud.fail('Bu oyun WebGL 2 gerektiriyor. Tarayıcında donanım hızlandırmayı aç ve sayfayı yenile.'); return; }
  app.prepend(cv); const r = new THREE.WebGLRenderer({ canvas: cv, context: gl, antialias: false, powerPreference: 'high-performance' });
  const sound = snd.prepare().catch((e) => console.warn('ses hazırlanamadı', e)); hud.progress(0.08, 'Formalar ütüleniyor'); await Promise.all([document.fonts.load("50px 'Anton'", 'AĞŞİ'), document.fonts.load("700 20px 'Saira Variable'", 'AĞŞİ'), loadPlayers()]);
  const w = new World(r, quality); w.setTimeOfDay(tie.time); await w.init(home, away, (p, s) => hud.progress(p, s)); w.crowd.detail(quality);
  hud.progress(0.9, 'Tribünler ısınıyor'); await Promise.all([sound, breath(20)]); await new Game(r, w).load();
}

/** what the commentators call the rounds of the cup, the first one has no name */
const STAGE: (Say | null)[] = [null, 'quarter', 'semi', 'final'];
/** banner colour of a club that white lettering can sit on */
const tone = (t: typeof home) => { const c = new THREE.Color(t.kit.shirt); return c.r * 0.3 + c.g * 0.6 + c.b * 0.1 > 0.45 ? t.kit.shirt2 : t.kit.shirt; };
/** a round of the cup by its full name, and what two people play. The menu calls them the same */
const roundName = (r: number) => WORDS[lang()].round[r][0], together = (p: 'versus' | 'coop') => WORDS[lang()].people[p];
/** can the next kick of team u end the shoot-out? */
const decisive = (K: boolean[][], u: number) => { const g = K.map((k) => k.filter(Boolean).length), n = K[u].length + 1, m = K[1 - u].length, N = Math.max(5, n, m); return [0, 1].some((ok) => g[u] + ok > g[1 - u] + N - m || g[1 - u] > g[u] + ok + N - n); };
/** The big word of a goal comes with the picture of the scorer: until then ball, net and the beaten man have theirs to themselves. It stands at the foot, under his face; with his head lower than so many metres, after an overhead kick or a diving header, his face is down there itself */
const LOW = 1.3;
/** Shoot-out, seconds: how long the match waits on the sign over a kick that can end it, and after the close-up at the start; and how long a blink takes until it is dark */
const SIGN = 0.9, READY = 0.3, DARK = 0.31;

/** one close-up: who, how long, what he feels, the words around him; live = he breathes, otherwise he is frozen in his movement */
interface Close { id: number; d: number; mood: Mood; big: string; name: string; num: string; color: string; live: number }
class Game {
  S!: Sim; A!: Actors; D!: Director; acc = 0; ts = 1; tsWant = 1; stop = 0; slow = 0; due = 0; /** what a shot does to that clock */ private beat = new FlightBeat(this); /** the pace of the goal that is being told, null = there is none; and whether its ball has met the net already: that is felt once */ curve: GoalBeat | null = null; private felt = false; time = 0; last = performance.now(); started = false; paused = false; idle = newInput(); goals: Scored[] = [];
  /** which angle of the replay is on, 0 = none. Only the goal that is being told knows: a new one has no pictures yet, whatever was on the screen before it */
  get rp() { const h = this.seq?.show; return h?.takes.length ? h.n + 1 : 0; }
  /** a goal is being told: running order, people, the strike on the tape */
  seq: { kind: 'goal'; t: number; ev: Goal; hero: Pl; show: Show; party: Party; strike: Strike; face: Pl | null; /** it was let go in the green */ fine: boolean; /** puts the big word up */ word: () => void } | null = null; tape = new Tape(); /** seen last time, so that it comes differently now */ lastAngle = ''; lastFace = ''; private grips = [new Grip(), new Grip()];
  /** short scenes while the ball is dead: the flag and the line, the pointing referee, the card. on = begins, tick = every frame */
  /** the match holds its breath while one face after the other fills the screen */
  face: { q: Close[]; t: number; back: Shot } | null = null; /** seconds a kick of the shoot-out waits until everybody can see it: men, lens and sound go on, only the match does not */ wait = 0; /** a chance that was missed or saved: when the ball is out, look at the man */ moment: { p: Pl; gk: Pl | null; t: number } | null = null; /** who wound up for a special shot last, and when: after a sham the stands do not gasp a second time */ private wound: { p: Pl; t: number } | null = null; /** whose pass or cross is on its way with a gust behind it (gust.ts): the air behind it has the colour of a storm */ private gusty: Pl | null = null; reactT = -99; /** a man alone in front of the keeper */ breakaway = new Breakaway(); /** whose pass it was */ private assist = new Assist(); /** which save is worth a second look */ private stops = new Stops(); lastParty = ''; siege = 0; siegeT = -99;
  /** sounds, words and panels that come a moment after what caused them. They wait on the clock of the match: while it stands still, for a pause or a note, nothing comes up */ later: { t: number; f: () => void }[] = [];
  cuts: { d: number; t: number; on: () => void; tick?: (t: number) => void; off?: () => void }[] = []; /** seconds back in the recording that are frozen on the screen, -1 = live */ still = -1; faded: object | null = null; foamT = 0; /** the booked player may stand in front of the lens */ lens = -1;
  /** the teams come out, or say goodbye (parade.ts): while it is on, it has the men and the lens */ scene: Scene | null = null; /** the picture of it that is on the screen */ private picture = -1; /** the way out of a scene for whoever has seen enough, and from when on a press means that. null = there is none, or it has been taken */ private exit: { at: number; go: () => void } | null = null; /** pressed once more while the title was still being wiped away: straight to the whistle */ private hasty = false;
  /** the few moments of this match that are worth seeing again at its end (reel.ts) */ private reel = new Reel();
  /** They are on the screen, and the match behind them stands still. at = from when on a press means that somebody has seen enough, out = he has said so, quit = where that leads, done = and where the last picture does. back, cup = where the lens was, and whether the trophy was to be seen */
  private film: { R: Screening; at: number; out: boolean; quit: () => void; done: () => void; back: Shot; cup: boolean } | null = null;
  /** the whole picture for a blink, when a frozen moment comes on */ flash = 0; flashC = new THREE.Color('#fff'); /** what a hit does to the picture, see accent() */ glow = 0; glowC = new THREE.Color('#fff'); radial = 0; lines = 0; led = 0; heat = 0; wave = -1; pr = 1; slowFrames = 0; frames = 0; degr = 0; behindHold = 0; hintT = +(store('sd.games') ?? 0) < 3 ? 75 : 12; w1 = V3(); /** the word across the big screens */ bigMsg: '' | keyof MatchWords['big'] = ''; /** what boards, screens and stands know of the goal in the picture that is on */ private news = new GoalNews(); busy = false; get mute() { return prefs.now.mute; } get cam() { return prefs.now.camera; } /** close-ups hold a match up: over the net there are none */ private get cinema() { return presentation.now.cinema && !this.duel.live; }
  /** over the net a goal is told with a copy of the match (net/flow.ts): this is the match itself meanwhile, null = it is `S` */ private real: Sim | null = null; /** for which goal or break the curtain has fallen already */ private veil = '';
  /** the last seconds of the match, and where marked moments get their note and are watched again */ log = new Recorder(); desk = new Desk(app, lang, () => this.release());
  /** the match stands still for the desk or the settings: whether it had been paused before, which button of a panel had the focus and how it gets it back once the panel has been written anew, and whether somebody has lost his pad, meanwhile or just before */ private held: { paused: boolean; at: HTMLElement | null; back: () => void; gone: boolean } | null = null;
  /** the curtain falls on this match, and what comes behind it: from now on no moment of it is marked, and on the way to the title no pause holds it up either */ private leaving: '' | 'title' | 'match' = '';
  /** the last goal as a video file, F7 */ video = new Saver(hud.root, () => snd.live, store, location.search); /** the replay is about to begin and that film is not over yet, as it happens without cinematics: it ends here */ private early = false; /** the pause panel is about somebody's lost pad */ private lost = false;
  /** what helps on the pitch: who changes the men, which marks are drawn, see guides.ts. It has to stand above `settings`, which offer it */ guides = new Guides(store, location.search); private pointers: Pointers;
  constructor(public r: THREE.WebGLRenderer, public w: World) {
    this.pointers = new Pointers(w.scene, RINGS); this.guides.onChange((k) => { if (k === 'auto') this.steer(); else if (k === 'hints' && this.guides.now.hints) this.hintT = Math.max(this.hintT, 45); /* asked for: long enough to be read */ this.settings.refresh(); });
    this.fresh(); const s = () => this.size(); addEventListener('resize', s); s(); hud.teams(home, away);
    this.weather(); ctl.layout = match.now.layout; this.menu(); this.lobby.open(); match.onChange((k) => this.chosen(k)); tactics.onChange(() => { if (!this.started) this.prepare(false); }); prefs.onChange((k) => this.tuned(k)); this.keys.closed = () => this.lobby.refocus(); this.settings.opened = () => { if (this.duel.shared) this.duel.pause(); else if (this.started) this.halt(); }; this.settings.closed = () => this.settled(); this.training.closed = (from) => (this.started ? hud.regain(from) : this.lobby.refocus()); this.trophy.visible = false; w.scene.add(this.trophy);
    this.video.changed = () => { this.repanel(); this.settings.refresh(); }; onLang(() => { this.screen(); this.repanel(); if (this.film) this.caption(); }); addEventListener('keydown', (e) => { if (e.code === 'F7' && this.started) e.preventDefault(); /* the browser would ask about its text cursor, also while the desk or the analysis keeps all keys to itself */ }, true);
    /* what a press means depends on the man of whoever sits there, in the match that is going on */ ctl.ball = (n) => !!(this.real ?? this.S).people.all[personAt(n, seat)]?.onBall; binds.watch(() => { wear(); hud.rekey(); this.hintT = Math.max(this.hintT, 45); /* new keys: the strip shows them long enough once more */ });
    ctl.onKey = (c, from) => { if (!this.duel.hear(c, from) && !this.training.hear(c, from) &&!this.settings.hear(c, from) && !this.keys.hear(c, from) && !this.analysis.hear(c, from)) this.key(c, from); }; ctl.onSeats = (gone) => this.seats(gone); addEventListener('pointerdown', (e) => { if (this.started && !this.paused && !(e.target as Element).closest?.('button') && !this.enough('Click') && !this.real) this.seq?.show.press('Click'); }); document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause(true); });
  }
  /** The rest of the loading screen: every program, then one picture of everything. The page is alive meanwhile, but no frame runs and nothing can be chosen before the last line, see `free` */
  async load() {
    const w = this.w; this.screen(); w.fx.setLaw(0); w.fx.setFoam(0); w.fx.setArrow(false); /* these three are only built when somebody asks for them */ await w.compile((k) => hud.progress(0.9 + 0.09 * k, 'Tribünler ısınıyor')); w.update(0.016); await this.warm(); hud.progress(1, 'Hazır');
    (window as any).__game = Object.assign(this, { snd, ctl, rumble, match, presentation }); void hud.warm(this.S, home, away).then(() => requestAnimationFrame((t) => { this.last = t;
      void snd.openTitle().catch((e) => console.warn('Could not start menu audio', e));
      this.frame(t); this.lobby.open(); hud.loaded(); if (Q.has('auto')) this.start(); (window as any).__ready = true; this.duel.invited(); }));
  }
  /** the title screen can be used: everything has been loaded, no match is on or about to begin, and nobody is watching a marked moment over it */ private get free() { return !!(window as any).__ready && !this.started && !this.busy && !this.desk.on && !this.duel.busy; }
  /** the key editor, on the title screen: F2, SELECT or its button */ keys = new Bindings(hud.root, binds, () => this.free && !this.settings.busy && !this.training.busy, ctl);
  /** the settings, F3 or their button: on the title screen, and in a match, which stands still as long as they are open. They change `prefs`, `presentation`, `guides`, the sound and the goal video, all of which count at once; only another quality waits until rebuild() */
  settings = new Settings(hud.root, {
    prefs, sound: snd, presentation, quality, guides: this.guides,
    video: ((v) => ({ get on() { return v.on; }, get able() { return v.able; }, set: (on: boolean) => { store('sd.video', on ? '1' : '0'); /* also when the address or a failure has already done it */ v.set(on); } }))(this.video),
    can: () => !this.training.busy && (this.started ? !this.leaving && !this.held && !this.analysis.busy && (!this.busy || !!this.seq) : this.free && !this.keys.busy), playing: () => this.started, live: () => this.started && !this.held?.paused && !hud.panelOn && !this.duel.shared, pads: () => ctl.count,
    rebuild: () => { if (this.started) return; const u = new URL(location.href); if (prefs.keeps) u.searchParams.delete('q'); else u.searchParams.set('q', prefs.now.quality); history.replaceState(null, '', u); location.reload(); },
    tick: () => snd.ui(), sample: (what) => this.sample(what),
  });
  /** the training, T or its button on the title screen: train() begins it, and as long as it has a `session` that is stepped instead of the match */
  training = new Training(hud.root, {
    binds, store, seat: ctl.seats[0], title: hud.tt, can: () => (this.started ? !!this.training.session && this.paused && !this.held && !this.busy : this.free && !this.keys.busy && !this.settings.busy), live: () => this.started && !this.paused && !this.busy,
    start: (d) => this.train(d), resume: () => this.pause(false), saved: (from) => { const list = () => { if (this.free) this.desk.list(false, (t) => this.retake(t), from); }; if (this.started) this.home(list); else list(); }, note: (t, sub, c, ms) => hud.note(t, sub, c, ms), cheer: (loud) => (loud ? snd.roar(0.35) : snd.ping()), tick: () => snd.ui(),
  });
  /** a friend on another device, F or its button on the title screen, or an invitation in the address: joined() begins the match, netted() plays it */
  duel = new Duel(hud.root, {
    can: () => this.free && !this.keys.busy && !this.settings.busy && !this.training.busy, covered: () => this.settings.on, choice: () => this.offered(), auto: () => this.guides.now.auto,
    start: (t) => this.joined(t), news: () => this.renew(), home: () => this.home(), back: () => this.lobby.refocus(), settings: () => this.settings.open(), tick: () => snd.ui(),
  });
  /** the title screen: clubs, people, settings of the match. It changes `match` and `tactics`, this.menu() tells it what has come of it */
  lobby = new Lobby(hud.tt, { match, tactics, launch: this.keys.launch, keys: (dev) => this.keys.open(dev), settings: { launch: this.settings.launch, open: (dev) => this.settings.open(dev) }, online: { launch: this.duel.launch, open: () => this.duel.open() }, training: { launch: this.training.launch, open: (dev) => this.training.open(dev) }, can: () => this.free && !this.keys.busy && !this.settings.busy && !this.training.busy, start: () => this.start(), tick: () => snd.ui() });
  /** shot map, xG and pressure, at half-time and at the end: Tab, Y or its button, but not from under the note of F8 or the settings. As long as the match runs Tab does nothing */ analysis = new AnalysisDoor(hud.root, () => !this.desk.on && !this.settings.busy && !this.duel.busy, () => this.started && !hud.panelOn);
  /** the man of the match, over the farewell, see praise() */ private honour = new Honour(hud.tt);
  trophy = buildTrophy(); tally: Partial<Record<Merit, number>> = {}; rockets = 0;
  /** somebody at this computer plays this side: what it does well is good news */
  ours(t: number) { return seat < 0 ? !t || this.S.manned(1) : t === seat; }
  /** points are for somebody who plays alone */
  award(k: Merit, n: number) { if (tie.people === 'single') this.tally[k] = (this.tally[k] ?? 0) + n; }
  weather() { const w = this.w; wet = sky === 1 ? 1 : 0; w.fx.setRain(wet); w.fx.setSnow(sky === 2 ? 1 : 0); w.pitch.u.uWet.value = wet ? 1 : 0.35; w.pitch.u.uSnow.value = sky === 2 ? 1 : 0; playerUniforms.uWet.value = wet ? 0.85 : this.dry; (w.ball.material as THREE.MeshStandardMaterial).color.set(sky === 2 ? '#ff7d1e' : '#ffffff'); if (this.S) this.S.wet = wet; }
  private dry = playerUniforms.uWet.value;
  /** What has been chosen walks out without reloading the page: clubs, shirts, sky, light and rules of the next match, worked out afresh every time, so nothing of the last one is left. `anew` = another match, with another coin. If not, only what has changed is made again: another difficulty, ending or number of people is the same men on the same grass. `roll` = look at the sky again, if that is up to chance */
  prepare(anew = true, roll = anew) {
    const was = { tie, home, away }; tie = match.fixture(cup); sky = tie.sky ?? (roll || was.tie.sky !== null ? anySky() : sky); [home, away] = walkOut(); this.w.clubs(home, away); this.w.setTimeOfDay(tie.time);
    if (anew || home !== was.home || away !== was.away) { this.fresh(); hud.teams(home, away); } else { this.deal(this.S.cfg.seed); this.A.sim = this.S; this.A.sync(true); } this.weather(); this.screen();
  }
  /** Somebody has chosen something, here or on any other screen. Before the whistle it counts at once. A match that is on keeps what it was started with, only the difficulty may change in it; the rest waits for the next one */
  private chosen(k: ReadonlySet<Key>) {
    if (k.has('layout')) ctl.layout = match.now.layout; if (this.started) { if (k.has('level') && !this.duel.on) { tie = { ...tie, level: match.now.level }; this.S.cfg.difficulty = difficulty(tie); } return; }
    if (k.size > 1 || !k.has('layout')) this.prepare(false, (['mode', 'home', 'rival', 'sky'] as const).some((x) => k.has(x))); this.menu();
  }
  /** one of the preferences has moved, by a key, in the pause panel or in the settings */
  private tuned(k: Liking) {
    const { mute, music, rumble: shake, camera } = prefs.now; if (k === 'mute') snd.setMuted(mute); else if (k === 'music') snd.musicOn = music; else if (k === 'rumble') { rumble.on = shake; ctl.playing.forEach((_, n) => rumble.play(personAt(n, seat), 'shot')); } else if (k === 'camera') { this.D.zoom = camera; this.repanel(); }
  }
  /** What has just been set in the settings can be heard. The stands and the music of the menu play anyway, as soon as somebody has touched a key; the pitch gets a click, and on the title screen the commentator says a sentence, unless he is still in the middle of one */
  private sample(what: Sample) {
    void snd.start(); clearTimeout(this.demo); if (what === 'sfx') { this.demo = window.setTimeout(() => snd.ui(), 90); return; } if (this.started || this.mute || snd.lang === 'off' || (what !== 'commentator' && (what !== 'voice' || performance.now() < this.spoken))) return; let left = 20;
    const say = () => { if (snd.caller) { this.spoken = performance.now() + 2600; snd.match(); snd.say('final'); } else if (left--) this.demo = window.setTimeout(say, 300); /* his recordings are on their way */ }; this.demo = window.setTimeout(say, 200);
  }
  private demo = 0; private spoken = 0;
  menu() {
    this.keys.plugged(ctl.count, ctl.strange);
    this.lobby.show({ tie, sky, teams: [home, away], cup, best: +(store('sd.best') ?? 0), titles: +(store('sd.titles') ?? 0), seats: ctl.playing.map(({ pad, ready }) => ({ pad, ready })), pads: ctl.count, strange: ctl.strange });
  }
  /** what everybody holds in his hands, only when two play */
  private holds() { const { dev } = WORDS[lang()], { pad } = words(); return tie.people === 'single' ? [] : ctl.playing.map((s) => ({ ok: s.ready, text: s.pad >= 0 ? dev.pad(s.pad + 1) : s.kb ? dev.kb : ctl.strange ? pad.strange : pad.plug })); }
  private holding(name = (i: number) => '') { return `<div class="st">${this.holds().map((h, i) => `<span class="${i ? 'two' : ''}${h.ok ? '' : ' no'}"><i class="who an">${PERSON[i].tag}</i>${name(i)}${h.text}</span>`).join('')}</div>`; }
  /** a pad has come or gone. Whoever loses the one he plays with gets a pause and is told what to do. Under another screen the pause panel hears of it when that one is closed */
  seats(gone: Seat | null) { const h = this.held; if (!this.started) this.menu(); else if (this.duel.on) { if (gone) this.duel.pause(); } else if (h) h.gone = !!gone || (h.gone && !h.paused); else if (this.paused) { const out = !ctl.ready || !!gone; this.pausing(out, this.lost && !out && ctl.playing.some((s) => s.pad >= 0)); } else if (gone) { this.pause(true); if (this.paused) this.pausing(true); } this.settings.refresh(); }
  /** back to the title screen from anywhere, and from there on to whatever `then` opens */
  home(then?: () => void) { this.duel.quit(); this.paused = false; ctl.locked = false; rumble.stop(); snd.hush(); hud.panelOff(); this.busy = true; this.leaving = 'title'; hud.wipe(tone(home), 'NONAME SOCCER', () => { this.clean(); this.prepare(); this.busy = false; this.leaving = ''; this.started = false; hud.play(false); hud.score(false); this.menu(); this.lobby.open(true); this.D.cut('title'); snd.startSong('title'); then?.(); }); }
  /** wipe away everything the last match left behind */
  clean() { this.unreel(); this.leave(); this.training.end(); this.bodies.clear(); this.real = null; this.veil = ''; this.A.party = null; this.face = null; this.wait = 0; hud.cutin(); this.moment = null; hud.replay(false); hud.goalOff(); hud.clearBanner(); hud.count(-1); hud.shootout(null); hud.hint(false, ''); hud.focus(''); this.seq = null; this.cuts.length = this.later.length = 0; this.still = -1; this.w.fx.setLaw(0); this.w.fx.setFoam(this.foamT = 0); this.bigMsg = ''; this.led = 0; this.trophy.visible = false; this.rockets = 0; this.w.stadium.u.uEvent.value = 0; this.w.stadium.last.clear(); this.w.fx.setConfetti(false); this.w.fx.flares.length = 0; this.w.fx.clearAir(); /* or the smoke of the last party hangs in front of the next welcome */ }
  /** a match by the rules of this fixture, and nothing but the match */
  private deal(seed: number, own: Partial<Sim['cfg']> = {}) { this.tally = {}; this.wound = this.gusty = null; this.breakaway = new Breakaway(); this.assist = new Assist(); this.stops = new Stops(); this.reel = new Reel(); this.goals = []; seat = hud.seat = this.duel.seat; hud.people(tie.people); ctl.people = tie.people === 'single' || seat >= 0 ? 1 : 2; this.S = this.duel.S ?? /* both have agreed on that one */ new Sim({ ...rules(tie), seed, human: !auto, formations: tactics.formations(tie.cup), ...own }); this.S.wet = wet; this.steer(); }
  /** everybody at this computer: may the game give him another man by itself? Over the net that has been said before the match */
  private steer() { if (!this.duel.on) for (const c of this.S.people.all) c.auto = this.guides.now.auto; }
  fresh(own?: Partial<Sim['cfg']>) {
    snd.match(); snd.colours(home.kit.word ?? null, away.kit.word ?? null); this.w.crowd.calm(); this.deal(Q.has('seed') ? +Q.get('seed')! : (Date.now() ^ (Math.random() * 1e9)) >>> 0, own);
    const old = this.A; this.A = new Actors(this.S, home, away); old?.dispose(); /* after the new ones have dressed: a shirt that is still worn stays on the GPU */ this.w.scene.add(this.A.group); this.D = new Director(this.w, this.A); this.D.zoom = this.cam; this.tape = new Tape(); this.seq = null; this.bodies.clear(); this.w.fx.resetTrail(); this.w.fx.setConfetti(false);
  }
  size() { const W = innerWidth, H = innerHeight, cap = 3.4e6, dpr = Math.min(devicePixelRatio || 1, 2); this.pr = Math.min(dpr, Math.sqrt(cap / (W * H))) * [1, 0.82, 0.82, 0.62][this.degr]; this.w.resize(W, H, this.pr); }
  key(c: string, from: From = 'kb') {
    if (this.desk.on) { if (from !== 'kb') this.desk.pad(c); return; }      // its keys the desk takes itself, before they get here
    if (c === 'KeyM') { prefs.set('mute', !this.mute); return; } if (c === 'KeyN') { prefs.set('music', !prefs.now.music); return; }
    if (c === 'Blur') { if (!this.duel.on) /* two windows side by side: a friend is not stopped by a click */ this.pause(true); return; }
    if (!this.started) { this.lobby.key(c, from); return; }
    if (c === 'F8') { this.keep(true); return; } if (c === 'F7') { this.video.toggle(); return; }
    if (c === 'KeyL' || c === 'Pad8') { this.zoom(); hud.toast(words().camera, words().cams[this.cam], this.cam); return; }
    if (this.enough(c, from)) return;
    if (c === 'KeyP' || c === 'Escape') { if (this.duel.on) this.duel.pause(); else if (this.S.phase !== 'full' && this.S.phase !== 'half') this.pause(!this.paused); return; }
    if (hud.panelOn) { const d = /ArrowLeft|ArrowUp|Pad14|Pad12/.test(c) ? -1 : /ArrowRight|ArrowDown|Pad15|Pad13/.test(c) ? 1 : 0; if (d) hud.move(d); else if (c === 'Enter' || c === 'Space') hud.press(); return; }
    const steer = binds.steers(c, from, ctl.seatOf(from)); /* arrows and sprint, on whatever key it is now, never skip a scene */ if (this.face) { if (this.face.t > 0.3 && !steer) this.face.t = 1e3; return; }
    if (!this.real) this.seq?.show.press(c, from !== 'kb'); if (this.cuts.length && this.cuts[0].t > 0.9 && !steer) this.cuts[0].t = 1e3;
  }
  /** the next camera */ private zoom() { prefs.set('camera', CAMERAS[(this.cam + 1) % CAMERAS.length]); }
  start() {
    if (this.started || !ctl.ready || this.keys.busy || this.settings.busy) return; this.started = ctl.locked = true; this.hasty = false; ctl.rest(); const two = tie.people; if (two !== 'single') this.hintT = Math.max(this.hintT, 45); store('sd.games', String(+(store('sd.games') ?? 0) + 1)); void snd.start().then(() => snd.setMuted(this.mute)); snd.setMuted(this.mute); snd.ui(); snd.startSong('none'); this.busy = true;
    hud.wipe(tone(home), tie.cup ? roundName(cup.r) : two === 'single' ? words().start : together(two), () => { this.lobby.close(); this.busy = false; const come = presentation.now.intro && !this.hasty; this.flares(10, come ? 10 : 7, home, true); this.wave = 0; if (come) this.entrance(); else this.kickOff(); });
  }
  /** From the title screen into the training: both clubs under the same sky, for one person. It is no match that has been played, and what has been chosen for the next one stays: home() reads it afresh */
  private train(d: DrillKey) { this.practise(() => { this.deal((Date.now() ^ (Math.random() * 1e9)) >>> 0); this.A.sim = this.S; }, () => this.training.begin(this.S, d)); }
  /** The same with a marked moment: both clubs in the shirts they wore, under the sky of that match, and whoever is played is the home side now */
  private retake(t: Take) {
    this.practise(() => {
      const { clubs, sky: air, time, level, config } = ground(t, TEAMS.map((c) => c.name)); tie = { ...tie, home: clubs[0], away: clubs[1], sky: air, time, level, d: 0 }; sky = air; [home, away] = walkOut(); if (t.side) { [home, away] = [away, home]; tie = { ...tie, home: clubs[1], away: clubs[0] }; }
      this.w.clubs(home, away); this.w.setTimeOfDay(time); this.fresh(config); hud.teams(home, away); this.weather(); this.screen();
    }, () => this.training.replay(this.S, t));
  }
  /** `set` = who is there, under the curtain, `begin` = what they do */
  private practise(set: () => void, begin: () => void) {
    if (!this.free) return; tie = { ...tie, cup: false, people: 'single' }; ctl.people = 1; this.started = ctl.locked = true; ctl.rest(); void snd.start().then(() => snd.setMuted(this.mute)); snd.setMuted(this.mute); snd.startSong('none'); this.busy = true;
    hud.wipe(tone(home), this.training.label, () => { this.lobby.close(); this.busy = false; set(); ctl.rest(); hud.play(true); hud.score(false); begin(); if (this.paused) this.pausing(!ctl.ready); });
  }
  /** Training: from one step to the next everybody stands somewhere else. Whatever was still going on belongs to the attempt before */
  private placed() { this.later.length = 0; this.moment = null; this.stop = this.slow = 0; this.ts = 1; this.curve = null; hud.clearBanner(); hud.clearPops(); this.w.fx.setFoam(this.foamT = 0); this.w.fx.resetTrail(); this.A.sync(true); this.A.clearRecord(); this.tape.cut(); this.D.cut('play'); }
  /** one step of it. The picture is dark for a blink when the next attempt begins by itself, not when somebody has asked for it */
  private drilled(s: Loop, given: Input | Input[]) { s.step(1 / 60, Array.isArray(given) ? given[0] : given); if (s.placed) this.placed(); else if (s.left <= 0.31 && !this.fadeT) { this.slow = 0; this.ts = 1; this.blink(); } }
  /** the first whistle of the evening */
  private kickOff() { if (!this.duel.on) this.S.setPhase('kickoff'); this.w.crowd.welcome(this.S.cfg.seed, false); this.D.cut('behind'); this.D.setDir = this.S.dir[this.S.set!.team]; this.D.update(0.001, this.S, this.time); this.D.to('play', 1.7); hud.play(true); if (tie.people === 'versus') hud.banner(together('versus'), seat < 0 ? `P1 ${home.name} · P2 ${away.name}` : this.duel.side((seat ? away : home).name), '#0b0e15', 2600); else hud.banner(away.name, away.motto[lang()], tone(away), 2100); snd.whistle(1); this.stage(); }

  // ------------------------------------------------------------------ scenes on the pitch: parade.ts knows who walks where, here they get their light, words and sounds
  /** the men and the lens belong to `s` until leave(). exit = where somebody ends up who does not want to see it, star = the man the lens looks for, -1 = nobody in particular */
  private act(s: Scene, exit = this.exit, star = -1) { this.leave(); s.front(star); this.scene = this.A.stage = s; this.exit = exit; this.A.sync(true); this.w.fx.resetTrail(); this.look(s); if (exit) hud.skip(this.caps() + ' ' + shows(lang()).skip); }
  private leave() { this.scene = this.exit = this.A.stage = this.D.eye = null; this.picture = -1; hud.skip(''); hud.versus(); this.honour.off(); }
  /** Something that belongs to this scene, t seconds after it began: not to the next one, and not when somebody has left. The clock of the scene counts: it falls behind when the computer stutters, and the picture with it */
  private cue(t: number, f: () => void) { const s = this.scene!, wait = (d: number) => this.later.push({ t: d, f: () => { if (this.scene !== s || !this.exit) return; const left = t - s.t; if (left > 0.02) wait(left); else f(); } }); wait(t); }
  /** the lens of the scene. Two men face to face have a camera of their own already */
  private look(s: Scene) { const D = this.D, e = (D.eye = s.eye()); if (s.shot === this.picture) return; this.picture = s.shot; if (!e) [D.heroId, D.byId] = s.pair; D.cut(e ? 'parade' : 'row'); }
  /** ENTER, A, START or a click ends the scene that is on. Arrows, sprint and the buttons that play the ball do not, ESC and P stop the picture as they do in the match */
  private enough(c: string, from: From = 'kb') {
    if (!/^(Enter|NumpadEnter|Space|Click)$/.test(c) && !(c === 'Escape' && (from !== 'kb' || this.S.phase === 'full'))) return false; if (this.paused || hud.panelOn) return false; if (this.busy && !this.scene && this.S.phase === 'intro') { if (c !== 'Click') this.hasty = true; /* many people click twice without meaning it */ return true; }
    if (this.film) { if (this.time >= this.film.at) this.film.out = true; return true; } /* with the next picture, see rolling(): the panel that comes up then must not get this press as well */
    const e = this.exit; if (!e || this.busy) return !!this.scene && this.S.phase === 'intro'; /* on its way out already: START twice is not a pause */ if (this.time >= e.at) { this.exit = null; hud.skip(''); e.go(); } return true;
  }
  /** Before the first match of an evening both teams come out. A return match, or the next round, begins with the whistle */
  private entrance() {
    // The match that follows is dealt again from the same seed: it is the one that would have been played without all this
    const go = () => { this.exit = null; hud.skip(''); hud.versus(); this.blink(); this.later.push({ t: 0.31, f: () => { this.leave(); this.deal(this.S.cfg.seed); this.A.sim = this.S; this.A.sync(true); this.A.clearRecord(); this.tape.cut(); this.screen(); this.stop = this.slow = this.acc = this.led = 0; this.ts = 1; this.curve = null; ctl.rest(); this.kickOff(); } }); }, mood = this.w.crowd.mood;
    this.act(new WalkOut(this.S), { at: this.time + 0.25, go }); snd.roar(0.6); mood.sing(0, 0.8); mood.sing(1, 0.6); this.w.crowd.welcome(this.S.cfg.seed, true); this.ledMsg(`${home.short} - ${away.short}`, tone(home), '#ffffff', WalkOut.END); this.cue(0.35, () => hud.versus(home, away, tie.cup ? roundName(cup.r) : '')); this.cue(4.5, () => snd.roar(0.35)); this.cue(5.9, () => { hud.versus(); snd.roar(0.6); }); this.cue(WalkOut.END - 0.31, go);
  }
  /** the commentator names the round of the cup */
  private stage() { const s = tie.cup && STAGE[cup.r]; if (s) snd.say(s); }
  pause(on: boolean) {
    if (this.duel.on) { if (on) this.duel.pause(); return; } if (!this.started || this.leaving === 'title' || on === this.paused || this.S.phase === 'full' || this.S.phase === 'half' || auto || (!on && !ctl.ready)) return; this.paused = on; if (!on) { hud.panelOff(); ctl.rest(); return; } snd.hush(); rumble.stop(); this.pausing(!ctl.ready);
  }
  /** F8, or the button in the pause panel: the last seconds are kept as they are at this moment, in a replay the picture that is on. Only then the match stands still and there is time for a note */
  keep(typing = false) {
    const S = this.S, h = this.seq?.show; if (!this.started || this.duel.on /* two people wait for no notes */ || this.held || this.leaving || (this.busy && !this.seq) /* the way into a match, or into its next half */) return;
    const back = this.rp && h ? this.A.total - 1 - h.takes[h.n].from - h.frame : Math.max(0, this.still * 60), film = this.log.take(S, back, { teams: [home, away], nums: NUMS, mode: tie.cup ? 'cup' : 'quick', together: tie.people, sky, time: tie.time, scene: this.rp ? 'replay' : this.still >= 0 ? 'still' : this.paused ? 'pause' : 'live', eye: this.film ? undefined /* that lens is with another moment */ : { cam: this.w.cam, mode: this.D.mode } });
    this.halt(); if (film) this.desk.note(film, typing); else this.desk.list(typing);
  }
  /** another screen lies over the match, which stands still under it until release() */
  private halt() { this.held = { paused: this.paused, at: hud.chosen, back: this.focused(), gone: this.paused && this.lost }; this.paused = true; snd.hush(); rumble.stop(); }
  /** The settings are closed: back to where they were opened, with the focus on the same button. Whatever is still held down was pressed for them, or before them: it has to be let go first, and a kick that was being charged is off. If the panel has something else to say by now, because a pad has gone or come back, its first button has the focus */
  private settled() {
    clearTimeout(this.demo); if (!this.started) { snd.match(); this.lobby.refocus(); return; } if (this.duel.shared) { wear(); this.repanel(); return; } /* the pause is his to end, net/table.ts */
    const h = this.held, was = this.lost; wear(); this.S.people.clear(); this.release(); if (this.lost === was) h?.back();
  }
  /** the desk is closed: on with the match, or back to the panel it was opened from. Nothing that was pressed in between counts */
  private release() { const h = this.held; if (!h) { if (!this.started) this.lobby.refocus(); return; } this.held = null; if (h.paused) { this.pausing(!ctl.ready || h.gone); return; } this.paused = false; ctl.rest(); hud.regain(h.at); this.repanel(); this.renew(); if (h.gone) { this.pause(true); if (this.paused) this.pausing(true); } }
  /** The pause (ui/pause.ts): how it stands, and what can be done. lost = somebody's pad has gone: what has happened, and how it goes on. back = it is there again, that is said once */
  private pausing(lost: boolean, back = false) {
    this.lost = lost; const T = words(), two = tie.people, i = ctl.playing.findIndex((s) => !s.ready), menu = () => this.pausing(false), act = (role: PauseAct['role'], icon: Icon, name: string, go: () => void, more: Partial<PauseAct> = {}): PauseAct => ({ role, icon, name, go, ...more }), home1 = act('out', 'home', T.menu, () => this.home());
    const show = (title: string, say: string, acts: PauseAct[], line = '') => hud.pause({ title, lost: lost || i >= 0, back, say, seats: two === 'single' ? '' : this.holding(), line, board: this.board(lost || i >= 0), acts });
    if (i >= 0) { const { tag } = PERSON[i]; show(T.pad.whose(tag), ctl.strange ? T.pad.other : T.pad.help, [ctl.free(i) ? act('go', 'kb', T.pad.keyboard(tag), () => { ctl.keyboard(i); this.pause(false); }) : act('go', 'again', T.retry, () => this.pausing(true)) /* what ENTER does must never be to throw the match away */, home1]); return; }
    const say = lost ? (two === 'single' ? T.pad.alone : T.pad.both) : back ? T.pad.back : '', resume = act('go', 'play', T.resume, () => this.pause(false)), camera = act('set', 'lens', T.camera, () => { this.zoom(); menu(); }, { value: T.cams[this.cam].toLocaleUpperCase(lang()) }), setup = act('set', 'gear', this.settings.label, () => this.settings.open(), { key: 'F3' });
    if (this.training.session) { show(lost ? T.pad.gone : this.training.paused, say, [resume, ...this.training.buttons().map(([name, icon, go]) => act('set', icon, name, go)), camera, setup, home1]); return; }
    const level = act('set', 'level', T.level, () => { match.step('level'); menu(); }, { value: T.levels[match.now.level] }), shake = act('set', 'buzz', T.rumble, () => { prefs.set('rumble', !rumble.on); menu(); }, { value: rumble.on ? T.on : T.off }), again = act('out', 'restart', T.restart, () => this.rematch());
    const goal = this.video.button().map(([text, , go]) => { const [name, note] = text.split(' · '); return act('tool', 'save', name, go, { note }); }), mark = act('tool', 'flag', texts(lang()).mark, () => this.keep(), { key: 'F8' });
    show(lost ? T.pad.gone : T.paused, say, [resume, ...(two === 'versus' ? [] : [level]), camera, ...(ctl.playing.some((s) => s.pad >= 0) ? [shake] : []), setup, ...(tie.cup ? [] : [again]), home1, ...goal, mark], this.video.line());
  }
  /** what the pause shows of what is being played. While somebody's pad is what matters (`bare`) the match has only its score */
  private board(bare: boolean): Board {
    if (this.training.session) return this.training.board(home, away); const { S } = this, { time, half, plus } = hud.clock(S), two = tie.people, { quick, cup: trophy } = WORDS[lang()].tab;
    return { what: tie.cup ? `${trophy} · ${roundName(cup.r)}` : two === 'single' ? quick : together(two), home, away, score: S.score, half, clock: S.so ? S.so.kicks.map((k) => k.filter(Boolean).length).join(' - ') : time, plus, who: two === 'versus' ? [PERSON[0].tag, PERSON[1].tag] : undefined, people: true, stats: bare ? undefined : stats(S) };
  }
  /** Something in the panel that is up has changed: it is written anew, and the button that had the focus keeps it. The one of a break or of the end only gets another language. Under the settings it waits until they are closed, see release() */
  private repanel() { if (this.desk.on || this.settings.on || !hud.panelOn || (!this.paused && this.tongue === lang())) return; const back = this.focused(); if (this.paused && !this.duel.on) this.pausing(this.lost); else this.sheet(); back(); }
  /** Which button of the panel has the focus, for later: called, this gives it to the one that is called the same, whatever has been chosen with it since. In another language no button reads as before, there it is the one in the same place */
  private focused() {
    const all = () => [...document.querySelectorAll<HTMLElement>('.pn:not(.off) button')], name = (b: HTMLElement) => b.textContent!.split(':')[0], at = hud.chosen, was = at && name(at), n = at ? all().indexOf(at) : -1, l = lang(); return () => { if (at) all().find((b, i) => (l === lang() ? name(b) === was : i === n))?.focus({ preventScroll: true }); };
  }
  /** the next match right away: the same two again under the same sky, the next round of the cup, or whoever `first` chooses */
  rematch(title = words().rematch, first?: () => void) { this.paused = false; hud.panelOff(); this.busy = true; this.leaving = 'match'; hud.wipe(tone(home), title, () => { this.clean(); ctl.rest(); first?.(); this.prepare(true, !!first); this.busy = false; this.leaving = ''; snd.startSong('none'); hud.play(true); this.S.setPhase('kickoff'); this.w.crowd.welcome(this.S.cfg.seed, false); this.D.cut('play'); const motto = away.motto[lang()]; hud.banner(tie.cup ? roundName(cup.r) : away.name, tie.cup ? away.name + ' · ' + motto : motto, tone(away), 2100); snd.whistle(1); this.stage(); }); }

  // ------------------------------------------------------------------ a friend on another device (net/duel.ts). The match runs in steps that both machines share, the pictures follow it and never write into it
  /** what we would play, if the room is ours: what stands in the menu for a quick match, also while the cup is on. A sky that is up to chance is decided here, and it is the one over the title screen if that shows a quick match */
  private offered(): Choice {
    const { home, rival, half, sky: air, time, draw, mode } = match.now; return { home, away: rival, lines: tactics.formations(), half: halfTime(half), sky: air !== 'random' ? ((CHOICES.sky.indexOf(air) - 1) as 0 | 1 | 2) : mode === 'quick' ? sky : anySky(), time, draw };
  }
  /** Both want this match: on to the pitch, from the title screen or from the result of the last one. What has been chosen here for the next match stays as it is, home() reads it afresh */
  private joined(t: Terms) {
    this.settings.close(); this.analysis.close(); hud.panelOff(); ctl.people = 1; /* the title screen may have been waiting for a second pad */ this.started = ctl.locked = true; this.paused = this.hasty = false; void snd.start().then(() => snd.setMuted(this.mute)); snd.setMuted(this.mute); snd.startSong('none'); this.busy = true; this.leaving = 'match'; this.hintT = Math.max(this.hintT, 45);
    hud.wipe(tone(TEAMS[t.home]), together('versus'), () => {
      this.clean(); this.lobby.close(); tie = fixture(t); sky = t.sky; [home, away] = walkOut(); this.w.clubs(home, away); this.w.setTimeOfDay(tie.time); this.fresh(); hud.teams(home, away); this.weather(); this.screen();
      ctl.rest(); this.busy = false; this.leaving = ''; this.flares(10, 7, home, true); this.wave = 0; this.kickOff(); this.duel.begin(); if (document.hidden) this.duel.pause();
    });
  }
  /** With every picture, before anything else: does the match stand still, and why. The card on the screen says so (net/table.ts), here only sound and hands have to know */
  private attend() { const { duel } = this; duel.frame(); if (!duel.shared || duel.stopped === this.paused) return; this.paused = duel.stopped; if (this.paused) { snd.hush(); rumble.stop(); } else ctl.rest(); }
  /** The steps that are due, returns how many. What this one presses goes out first, directions already those of the pitch. While a goal is told the match goes on out of sight, and it says when the telling is over */
  private netted(dt: number): number {
    const { duel, A } = this, S = duel.S!, deaf = this.paused || this.settings.busy || duel.busy || hud.panelOn; let n = 0; duel.sample(deaf ? this.idle : this.view(ctl.I), deaf); if (!deaf) ctl.used(); duel.time(dt);
    for (let was = S.phase; duel.step(this.real ? undefined : () => A.prev()); was = S.phase) {
      n++; this.log.step(S, duel.given); if (this.real && S.phase !== 'goal') this.resume(this.seq!.ev.team); if (was === 'half' && S.phase !== 'half') { hud.panelOff(); A.sync(true); this.D.cut('play'); hud.play(true); snd.whistle(1); ctl.rest(); } if (!this.real) { this.events(); this.skims(); }
    }
    if (!this.real) this.acc = duel.part / 60; this.curtain(S); if (S.phase === 'half') { const e = document.querySelector('.pn .next'); if (e) put(e, duel.next(rest(S))); } return n;
  }
  /** After a goal and after the break everybody is put somewhere else. The match knows when, so the wipe that hides it begins a moment before */
  private curtain(S: Sim) {
    const goal = S.phase === 'goal', key = `${S.phase} ${S.period} ${S.score}`; if ((!goal && S.phase !== 'half') || S.phaseT < (goal ? FLOW.GOAL : FLOW.BREAK) - COVER || this.veil === key) return; this.veil = key;
    if (!goal) hud.wipe(tone(away), words().half[S.next][2], () => {}); else if (this.seq) this.cover(`${S.score[0]} - ${S.score[1]}`, () => {});
  }
  /** The other one wants a rematch, or has gone: the result says so, and the button that had the focus keeps it, wherever that is */
  private renew() { if (this.held || !hud.panelOn || !this.duel.on || this.S.phase !== 'full') return; const at = document.activeElement as HTMLElement | null, back = hud.chosen ? this.focused() : () => { if (at?.isConnected) at.focus({ preventScroll: true }); }; this.sheet(); back(); }

  /** n of them, for about so many seconds, somewhere in the far stand and behind the left goal. beside = the supporters hold something up, or are about to: then they burn left and right of it, and no smoke drifts over a crest or a scarf */
  flares(n: number, sec: number, who = home, beside = this.w.crowd.tifo.busy) { const o = { x: 0, z: 0, nx: 0, nz: 0 }, f = this.w.fx.flares, rows = this.w.stadium.flareRows(this.w.venue), free = () => { const row = rows[Math.floor(Math.random() * rows.length)]; ringPoint(row[0], ringLength(row[0]) * (0.72 + (Math.random() - 0.5) * 0.42), o); return { x: o.x, y: row[1], z: o.z }; }; f.length = 0; for (let i = 0; i < n; i++) { f.push({ ...(beside ? flank(this.w.venue, i, Math.random()) : free()), c: new THREE.Color(Math.random() < 0.75 ? colours(who).shirt : colours(who).accent), on: sec * (0.6 + Math.random() * 0.6) }); } }
  ledMsg(m: string, bg: string, fg: string, sec: number) { this.w.stadium.message(m, bg, fg, m === words().big.goal ? (bg === tone(away) ? away : home).kit.shirt : ''); this.led = sec; }
  screen() { // big screens
    const S = this.S, C = this.film?.R.clip /* back in the time of that moment */, word = C ? 'goal' : this.bigMsg, score = this.news.score(C?.score ?? S.score, (this.seq?.ev ?? C?.ev)?.team); this.w.overlay((g, W, H) => { g.fillStyle = 'rgba(5,7,12,.86)'; g.fillRect(0, H - 92, W, 92); g.fillStyle = home.kit.shirt; g.fillRect(0, H - 92, 14, 92); g.fillStyle = away.kit.shirt; g.fillRect(W - 14, H - 92, 14, 92); g.font = "64px 'Anton'"; g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(home.name, 40, H - 44); g.textAlign = 'right'; g.fillText(away.name, W - 40, H - 44); g.textAlign = 'center'; g.fillStyle = '#ffc531'; g.fillText(`${score[0]} - ${score[1]}${S.so && !C ? `  (P ${S.so.kicks.map((k) => k.filter(Boolean).length).join(' - ')})` : ''}`, W / 2, H - 44); if (word && this.news.known) { g.fillStyle = 'rgba(197,8,28,.92)'; g.fillRect(0, 120, W, 190); g.fillStyle = '#fff'; g.font = "170px 'Anton'"; g.fillText(words().big[word], W / 2, 222); } });
  }

  // ------------------------------------------------------------------ simulation events → spectacle
  /** cut to the eyes of one man after the other, then back to where the camera was. Without cinematics nothing holds the match up */
  hold(q: Close[]) { if (this.face || !q.length || !this.cinema) return; this.face = { q, t: 0, back: this.D.mode }; this.close(); }
  private close() { const D = this.D, f = this.face!.q[0]; D.faceId = f.id; D.faceSide = D.sideOf(this.A.a[f.id].f, 0.5); D.cut('face'); hud.cutin(f.big, f.name, f.num, f.color); this.accent(0.3); this.A.feel(f.id, f.mood, f.d + 0.6); }
  /** A hit the whole picture feels: its rim takes on a colour, it is pulled towards the ball, streaks run in from the edge. Soft, short and never over the ball (post.ts); not for somebody who has asked for less movement */
  private accent(glow: number, colour = '#ffffff', radial = 0, lines = 0) { if (calm()) return; this.glow = Math.max(this.glow, glow); this.glowC.set(colour); this.radial = Math.max(this.radial, radial); this.lines = Math.max(this.lines, lines); }
  /** the ball has met wood, gloves or a man at `v` m/s: a hard one is felt in the lens, a soft one is not. The match runs on either way */
  private jolt(on: Meets, v: number) { this.D.shake(0.5 * this.beat.meets(on, v)); }
  shot(p: Pl, d: number, mood: Mood, big: string, live: number, color = tone(p.team ? away : home)): Close { return { id: p.id, d, mood, big, name: (p.team ? away : home).players[p.idx], num: String(NUMS[p.idx]), color, live }; }
  /** a short scene with one man, seen from the belt up */
  react(p: Pl, clip: string, d: number, wait = 0.45) { let on = false; this.cuts.push({ t: 0, d, on: () => {}, tick: (t) => { if (on || t < wait) return; on = true; if (p.off) return; this.S.resetTo(p); p.state = 'emote'; p.clip = clip; p.t = 0.12; p.wx = p.wz = p.vx = p.vz = 0; this.D.heroId = p.id; this.D.heroSide = this.D.sideOf(this.A.a[p.id].f, 0.5); this.D.cut('react'); } }); }
  /** A save worth seeing twice (savecut.ts), while the ball is out anyway and in the time of a face. Its last moments run on under the blink that puts everybody in his place, unless a card comes first. `instead` = there is no place to see it from: then it is the face after all */
  private again(q: Stop, instead: () => void) {
    const D = this.D, h = new Encore(this.tape, q), cut: Game['cuts'][number] = { t: 0, d: CUT.WAIT + CUT.LOOK, on: () => {}, tick: (t) => {
      switch (h.step(t, this.w.cam.aspect)) {
        case 'film': D.take = h.take; D.cut('replay'); hud.replay(true, false); this.w.jump(); break;
        case 'none': cut.d = 0; instead(); break;
        case 'dark': if (this.cuts.length < 2) { this.faded = this.S.set; this.blink(); } break;
      }
      if (h.take) { D.frame = h.frame; this.still = h.back; }
    }, off: () => { if (h.take) { hud.replay(false); D.cut('play'); } } }; this.cuts.push(cut);
  }
  // ------------------------------------------------------------------ the match once more, at its end: reel.ts knows what was worth it, here it gets its pictures, words and sounds
  /** From here on these are shown, each once. Nothing of the match runs meanwhile, and unreel() puts everything back that is changed here */
  private roll(clips: Clip[], quit: () => void, done = quit) {
    const R = (this.news.film = new Screening(clips)); this.film = { R, at: this.time + 0.3, out: false, quit, done, back: this.D.mode, cup: this.trophy.visible }; this.trophy.visible = false; hud.clearBanner(); hud.score(false); hud.shootout(null); this.w.fx.setConfetti(false); this.clip();
  }
  /** the next of them comes on, out of the dark */
  private clip() { const { D } = this; D.take = this.film!.R.load(this.w.cam.aspect); D.frame = 0; D.cut('replay'); hud.replay(true, false); this.caption(); this.w.jump(); this.screen(); this.fadeT = DARK; }
  /** when it was, what it was, and whose. And how to get out of it */
  private caption() {
    const T = words(), c = this.film!.R.clip, e = c.ev, N = T.reel, by = (c.hero.team ? away : home).players[c.hero.idx], how = e?.pen ? T.penalty : (T.how as Partial<Record<string, string>>)[e?.how ?? c.kick?.kind ?? ''];
    hud.skip(this.caps() + ' ' + shows(lang()).skip); hud.reel(c === this.reel.best() ? N.play : N.all, [c.so ? T.period[4] : `${c.when}'`, e?.own ? T.own : N.kind[c.kind], c.kind !== 'save' && c.kind !== 'line' && !e?.own && how, by].filter(Boolean).join(' · '));
  }
  private rolling(dt: number) { const f = this.film!; if (f.out) { this.unreel(); f.quit(); } else switch (f.R.step(dt)) { case 'dark': this.blink(); break; case 'next': this.clip(); break; case 'end': this.unreel(); f.done(); } }
  /** the boot, and what the ball came to, as it was heard then */
  private heard({ clip: c, struck, met }: Screening) {
    const b = this.A.ball, k = c.kick, [x] = this.project(b.x, b.y, b.z), pan = clamp((x / innerWidth) * 2 - 1, -0.8, 0.8); snd.far = smooth(20, 85, b.distanceTo(this.w.cam.position) * this.D.nearer); if (struck && k) snd.kick(k.kind === 'header' ? 0.3 : 0.45 + k.power * 0.55, k.hot, pan, k.kind, k.v); if (!met) return;
    if (c.kind === 'goal') { snd.net(pan, c.v); snd.roar(0.5); return; } if (c.save) snd.glove(!!k?.hot, pan, c.save.kind, c.save.caught, c.v, c.save.out); else if (c.kind === 'post') snd.post(pan, c.v, c.bar); else if (c.kind === 'line') snd.block(c.v, true, pan); snd.ooh(c.save || c.kind === 'line' ? 0.7 : 0.9);
  }
  /** it is over, whoever or whatever has ended it: nothing of it is left, and where the lens was it is again */
  private unreel() { const f = this.film; if (!f) return; this.film = this.news.film = null; hud.replay(false, false); hud.reel(); hud.skip(''); hud.score(true); hud.shootout(this.S); this.trophy.visible = f.cup; this.A.sync(true); this.w.jump(); this.screen(); this.picture = -1; this.D.cut(f.back); this.fadeT = DARK; }
  /** the few best ones, from the panel of the result. It comes back by itself, or as soon as somebody has seen enough, and is as it was: with the focus on the next match */
  private highlights() { if (this.busy || this.film) return; hud.panelOff(); this.roll(this.reel.show(), () => this.sheet()); }
  /** a chance has come to nothing: those near it show it with their hands, on the clock of the match. With a goal or a kick from the mark in between nobody sighs any more, and whoever has to do with the ball is busy */
  private sigh(by: Pl, how: 'post' | 'save' | 'miss') { const S = this.S, b = S.ball; if (!S.so) for (const { p, clip, t, mood, d } of sighs(S, by, how)) this.later.push({ t, f: () => { if (this.S !== S || S.phase === 'goal' || p.state !== 'move' || p.off || b.owner === p || b.target === p) return; this.A.tell(p.id, clip); this.A.feel(p.id, mood, d); } }); }
  /** a bad one: a friend of the victim plants himself in front of the culprit, two hands into the chest, others run in between */
  row(on: Pl, by: Pl) {
    const S = this.S, D = this.D, near = (t: number, not: Pl[]) => S.mates(t as 0 | 1).filter((p) => !not.includes(p) && p.idx && !p.off && p.state === 'move').sort((a, b) => hypot(a.x - by.x, a.z - by.z) - hypot(b.x - by.x, b.z - by.z)), [m, m2] = near(on.team, [on]), [pal] = near(by.team, [by]); if (!m || !by.idx) return; let last = 0, st = 0, ux = 1, uz = 0;
    this.cuts.push({ t: 0, d: 2.3, on: () => {
      const l = hypot(m.x - by.x, m.z - by.z) || 1; ux = (m.x - by.x) / l; uz = (m.z - by.z) / l; const put = (p: Pl | undefined, d: number, s: number, clip: string, t: number, back = false) => { if (!p) return; const x = by.x + ux * d - uz * s, z = by.z + uz * d + ux * s; S.resetTo(p); p.state = 'emote'; p.clip = clip; p.t = t; p.wx = p.wz = p.vx = p.vz = 0; p.x = x; p.z = z; p.face = back ? Math.atan2(ux, uz) : Math.atan2(by.x - x, by.z - z); };
      put(by, 0, 0, 'g_open', 0.2, true); put(m, 0.74, 0, 'g_protest', 0.1); put(m2, 1.5, 0.95, 'g_shout', 0.2); put(pal, -0.9, 0.95, 'g_open', 0.1, true); this.A.sync(); this.A.feel(m.id, 'angry', 3); D.heroId = m.id; D.byId = by.id; D.cut('row'); snd.boo(0.7);
    }, tick: (t) => { const dt = t - last; last = t; if (t > 0.6 && !st) { st = 1; m.clip = 'push'; m.t = 0; } if (t > 0.87 && st === 1) { st = 2; by.clip = 'shoved'; by.t = 0; snd.thud(0.8, 0); snd.grunt(0.8, 0); snd.ooh(0.9); D.shake(0.3); this.later.push({ t: 0.35, f: () => snd.whistle(2, true) }); } if (t > 1.3 && m.clip === 'push') { m.clip = 'g_shout'; m.t = 0.1; } if (st === 2) { const v = 2.8 * Math.exp(-(t - 0.87) * 4) * dt; by.x -= ux * v; by.z -= uz * v; } } });
  }
  /** two men who meet, as far as the turf has to do with it (render/contact.ts) */ private bodies = new Contacts();
  /** the blow itself is heard at once. Which boot slips for it, and who hits the ground, is told by `turf` when it can be seen. False = these two have just been told of, and it is still that blow */
  private meet(c: Contact, pan: number): boolean { if (!this.bodies.add(c, this.S.now)) return false; const { shake, groans } = FEEL[c.meet]; snd.thud(c.k, pan, c.meet); if (c.k >= groans) snd.grunt(c.meet === 'crash' ? 0.5 + c.k * 0.5 : c.k, pan, c.out.id); this.D.shake(lerp(...shake, c.k)); return true; }
  /** once per picture, after everybody has been drawn: boots that slip under a blow, and bodies that hit the grass */
  private turf() {
    const { S, A, D, w: { fx, cam } } = this, at = V3(), joint = (id: number, j: string) => A.joint(A.a[id], A.a[id].view.rig.idx[j], at), side = (x: number) => clamp((x - cam.position.x) / 26, -0.8, 0.8);
    for (const t of this.bodies.step(S, { planted: (id, i) => A.a[id].ft[i].lock, boot: (id, i) => joint(id, i ? 'footR' : 'footL'), hips: (id) => joint(id, 'hips') })) {
      if (t.what === 'slip') { fx.slip(t.x, t.z, t.dx, t.dz, t.k, t.marks); if (t.k > 0.24) snd.scuff(t.k, side(t.x), !!wet); continue; }
      const c = S.who(t.p); fx.lands(t.x, t.z, t.vx, t.vz, t.k); snd.thud(t.k, side(t.x), 'fall'); snd.scuff(0.35 + 0.4 * t.k, side(t.x), !!wet); /* he slides on over the grass */ D.shake(0.05 + 0.13 * t.k); if (c) rumble.play(c.seat, 'bump', 0.4 + 0.4 * t.k);
    }
  }
  /** From where the ball is heard: tells the sound how far the lens is from it, returns the side it is on, -0.8..0.8 */
  private ear() { const { D } = this, b = this.S.ball; snd.far = smooth(20, 85, V3(b.x, b.y, b.z).distanceTo(this.w.cam.position) * D.nearer); return clamp(D.mode === 'net' ? (this.project(b.x, b.y, b.z)[0] / innerWidth) * 2 - 1 /* this lens looks along the pitch: the net is heard where it is seen */ : (b.x - this.w.cam.position.x) / 26, -0.8, 0.8); }
  /** after every step, once events() has told it: side and roof of the net are no news of the match, and only the sound wants to know of them */
  private skims() { snd.ball(this.S.ball, () => this.ear()); }
  events() {
    const drill =!!this.training.session; if (!drill && !this.real) this.analysis.step(this.S); this.assist.step(this.S); this.stops.step(this.S, this.tape.total); if (!drill && !this.duel.on && presentation.now.replay) this.reel.step(this.S, this.tape, this.A); if (!this.S.events.length) return; const T = words(), S = this.S, fx = this.w.fx, D = this.D, b = S.ball, pan = this.ear(), at = V3(b.x, b.y, b.z), /** the pace of the ball before the contact, which has slowed it already */ came = () => Math.max(fx.pace, hypot(b.vx, b.vy, b.vz)), /** what he says of a yellow card, until the picture gets to it */ cued = new Map<object, News[]>(); for (const e of S.events) { if (!drill) { const news = eventCalls(e, S); if (e.e === 'card' && this.cinema) cued.set(e, staged(news, S)); else snd.say(...news); } snd.hear(e, S); this.w.crowd.hear(e, S); rumble.hear(e, S); }
    for (const e of S.events) switch (e.e) {
      case 'kick': {
        this.tape.kick(e.p.id); this.gusty = null; const shot =e.kind === 'shot' || e.kind === 'volley' || e.kind === 'bicycle', pw = shot ? 0.45 + e.power * 0.55 : e.kind === 'clear' || e.kind === 'gkkick' ? 0.7 : e.kind === 'pass' ? 0.12 : 0.3; snd.kick(pw, e.hot, pan, e.kind, e.v, e.p.kick);
        if (shot || e.kind === 'clear') { fx.impact(at, hypot(b.vx, b.vy, b.vz), 'boot', e.hot); D.shake(0.12 + e.power * 0.3); D.kick(e.power * 0.35); if (b.y < 0.6) { /* out of the air no turf comes along */ fx.divot(b.x, b.z, b.vx * 0.12, b.vz * 0.12, Math.round(4 + e.power * 12)); if (wet) fx.spray(b.x, b.z, b.vx * 0.2, b.vz * 0.2, Math.round(8 + e.power * 10)); } }
        if (shot || e.kind === 'header' || e.kind === 'chip') this.beat.strike();
        if (e.hot) { this.accent(0.26, '#ffb478', 0.2, 0.22); D.shake(0.4); /* the lens is still again by the time the ball arrives */ D.kick(1); snd.swell(true); }
        else if (e.kind === 'chip') { this.pop(T.chip, e.p, '#8fd0ff'); snd.whoosh(pan); }
        else if (e.kind === 'bicycle') { this.accent(0.12, '#ffffff', 0.16); hud.banner(T.overhead, (e.p.team ? away : home).players[e.p.idx], '#5a1fd1', 900); }
        if (shot || e.kind === 'header') this.heat = 1; break;
      }
      case 'wind': { // the leg goes back in the middle of play: a word over his head and a gasp from the stands. No close-up, nobody loses sight of the ball for it
        const again = this.wound?.p === e.p && S.now - this.wound.t < 3; this.wound = { p: e.p, t: S.now };
        if (!S.so) { if (!again) snd.cutin(1); this.pop(T.wind, e.p, '#ff9a2a'); } break;
      }
      case 'bounce': snd.bounce(e.v, pan); if (e.v > 4) { fx.divot(b.x, b.z, b.vx * 0.05, b.vz * 0.05, 3); if (wet) fx.spray(b.x, b.z, b.vx * 0.3, b.vz * 0.3, 12); } break;
      case 'trap': snd.touch(pan, clamp(came() * 0.045, 0.3, 1)); break;
      case 'touch': if (e.p.state === 'dive' /* a keeper who lies in its way */ || (e.v > 9 && b.y > 0.55)) snd.block(e.v, false, pan); else snd.touch(pan, e.p.clip.startsWith('poke') ? 0.55 /* a boot that takes the ball off somebody is no step of a dribble */ : clamp01(e.v / 26)); break;
      case 'trick': snd.whoosh(pan); fx.divot(e.p.x, e.p.z, -e.p.vx * 0.2, -e.p.vz * 0.2, 5); break;
      case 'beat': { const mine = this.ours(e.p.team); if (mine) this.award('beat', PTS.beat); this.pop(T.trick[e.kind], e.p, mine ? '#ffc531' : '#ff6a5a'); fx.swirl(e.p.x, e.p.z, mine ? '#ffd257' : '#ff7a5a'); if (mine) { snd.ole(1); this.slow = 0.26; this.tsWant = 0.42; D.kick(0.3); this.heat = Math.max(this.heat, 0.7); } else { snd.ooh(0.35); this.heat = Math.max(this.heat, 0.4); } break; }
      case 'perfect': snd.ping(pan); if (e.p.team === 0 && !S.so) this.award('perfect', PTS.perfect); if (this.ours(e.p.team) || !S.cfg.human) this.pop(e.pen ? T.clean : e.air ? T.timed : T.perfect, e.p, '#7dffa6'); /* from the mark the keeper has a word in it as well: whether it was "tam isabet" is said when it is in */ break;
      case 'ready': snd.power(this.ours(e.team)); if (this.ours(e.team)) { this.pop(T.ready, S.people.of(e.team)[0]?.man ?? S.ctrl, '#ff9a2a'); this.ledMsg(T.storm, '#c40d12', '#ffd257', 4); } else hud.banner(T.danger, T.theirs, '#7a0a10', 1100); break;
      case 'chain': if (e.p.team === 0 && e.n >= 3) this.award('chain', PTS.pass * e.n); if (this.ours(e.p.team) && e.n >= 4) { snd.ole(clamp(0.35 + e.n * 0.08, 0, 1)); if (e.n % 2 === 0) this.pop(T.passes(e.n), e.p, '#ffffff'); this.heat = Math.max(this.heat, 0.35); } break;
      case 'juke': snd.touch(pan, 0.3); fx.divot(e.p.x, e.p.z, -e.p.vx * 0.3, -e.p.vz * 0.3, 5); break;
      case 'slide': snd.slide(pan, hypot(e.p.vx, e.p.vz)); fx.divot(e.p.x, e.p.z, e.p.vx * 0.7, e.p.vz * 0.7, 12); if (wet) fx.spray(e.p.x, e.p.z, e.p.vx, e.p.vz, 40); this.w.pitch.scar(e.p.x, e.p.z, e.p.x + Math.sin(e.p.face) * 3.4, e.p.z + Math.cos(e.p.face) * 3.4, 0.42, 0.75); break;
      case 'tackle': if (this.meet(meeting(e), pan) && e.hard) { if (!b.shot) this.stop = Math.max(this.stop, 0.06); /* a shot that is on its way waits for nobody */ if (e.on.team === 0) snd.boo(0.5); else snd.ooh(0.4); } break;
      case 'steal': if (this.ours(e.p.team)) { this.heat = Math.max(this.heat, 0.55); this.award('steal', PTS.steal); } break;
      case 'gust': // a full meter has blown along with something else than a shot. Seen and heard on the grass and over in a moment: no word, no face, and the match does not wait for it. Kick and shoulder have made their own noise already
        snd.whoosh(pan); this.accent(0.12, '#ffb478'); if (e.kind === 'through' || e.kind === 'cross') { this.gusty = e.p; fx.impact(at, Math.max(20, hypot(b.vx, b.vy, b.vz)), 'boot', true); fx.divot(b.x, b.z, b.vx * 0.12, b.vz * 0.12, 8); if (e.kind === 'cross') { snd.ping(pan); /* the crack of the whip */ D.kick(0.3); } }
        else { fx.swirl(e.p.x, e.p.z, '#ff9a4a'); if (e.kind === 'tackle') { fx.divot(e.p.x, e.p.z, e.p.vx * 0.3, e.p.vz * 0.3, 8); if (e.p.state === 'charge') D.shake(0.3); /* his shoulder is still in. When he has had to run on to the ball the bump is over */ } } break;
      case 'block': { const leg = b.y < 0.6; snd.block(e.v, leg, pan, e.hot); if (e.hot || !leg) snd.grunt(e.hot ? 1 : 0.5, pan, e.p.id); } this.jolt('body', e.v); fx.impact(this.A.ball, e.v, 'body', e.hot); if (this.ours(e.p.team)) this.pop(T.block, e.p, '#7dffb0'); break;
      case 'clash': if (this.meet(meeting(e), pan) && e.s > 0.5) snd.ooh(0.35); break;
      case 'land': snd.thud(clamp01(e.v / 20), pan, 'fall'); D.shake(0.2); break;
      case 'post': snd.post(pan, came(), b.y > F.GH - 0.45 && Math.abs(b.z) < F.GW - 0.25); this.w.goals[b.x > 0 ? 1 : 0].shake(0.05); fx.impact(at, came(), 'wood', e.hot); this.jolt('wood', came()); hud.banner(T.post, '', '#0b0e15', 900); this.heat = 1; if (S.lastShot) { this.moment = { p: S.lastShot.by, gk: null, t: this.time }; this.sigh(S.lastShot.by, 'post'); } break;
      case 'net': snd.net(pan, came(), smooth(0.4, 1, Math.max(b.y / F.GH, Math.abs(b.z) / F.GW)), !inNet(b)); if (inNet(b)) { const hard = this.beat.meets('net', came()); if (this.seq && !this.felt) { this.felt = true; if (!calm()) D.shake(0.4 * hard); } } break;
      case 'board': snd.thud(clamp01(came() / 26), pan, 'board'); break;
      case 'save': {
        snd.glove(e.hot, pan, e.kind, e.caught, came(), e.out); fx.impact(at, came(), 'glove', e.hot); if (e.by) { if (!e.caught && (e.hot || S.shotFrom < 17)) this.moment = { p: e.by, gk: e.gk, t: this.time }; this.jolt('glove', came()); this.sigh(e.by, 'save'); if (!e.caught) this.later.push({ t: 1.05, f: () => this.A.tell(e.gk.id, 'g_shout') }); if (this.ours(e.gk.team)) { if (!S.so) this.award('save', PTS.save); if (!S.so) hud.banner(T.saved, this.penSave((e.gk.team ? away : home).players[0]), '#0c8f5a', 900); } else if (!S.so) hud.banner(e.hot ? T.great : e.caught ? T.caught : T.kept, this.penSave((e.gk.team ? away : home).players[0]), '#0b0e15', 800); this.heat = 1; } break;
      }
      case 'miss': if (e.close && !e.pen) hud.banner(T.close, '', '#0b0e15', 900); if (e.pen) hud.banner(T.missed, `${(e.by.team ? away : home).players[e.by.idx]} · ${b.y > F.GH ? T.over : T.wide}`, '#0b0e15', 1300); if (e.close || e.pen) { this.moment = { p: e.by, gk: null, t: this.time }; this.sigh(e.by, 'miss'); } break;
      case 'whistle': { const late = S.foul && S.phase === 'dead' && S.set?.why === 'foul'; if (late) this.later.push({ t: 0.3, f: () => snd.whistle(S.foul && S.foul.sev > 0.9 ? 2 : 1, true) }); else if (S.phase !== 'goal') /* a goal belongs to the net and the stands, the next whistle is the kick-off */ snd.whistle(e.n, e.n === 1); break; }
      case 'foul': {
        if (e.by.team === 1) snd.boo(clamp(0.45 + e.sev * 0.6, 0.5, 1.2)); else snd.ooh(0.5); this.heat = Math.max(this.heat, 0.5); this.pop(T.foul, e.on, '#ff5a3c'); if (e.sev > 0.5) { this.slow = 0.3 + e.sev * 0.22; this.tsWant = 0.34; D.kick(0.45); D.shake(0.3 + e.sev * 0.25); this.stop = Math.max(this.stop, 0.05 + e.sev * 0.05); snd.thud(1, pan); }
        const pen = S.set?.kind === 'penalty', big = pen || S.shown === 2; if (this.cinema && S.phase === 'dead' && !S.so && (e.sev > 0.62 || pen || S.shown)) { // first the blow itself, then him on the ground with the offender beside him
          const A = this.A, mark = A.total, set = (): void => { D.heroId = e.on.id; D.byId = e.by.id; this.lens = -1; D.cut('foul'); }; let st = 0; this.cuts.push({ t: 0, d: 1.55, on: () => {}, tick: (t) => { if (t > 0.42 && !st) { st = 1; set(); this.slow = 0.4; this.tsWant = 0.45; } } });
          if (S.shown && (e.sev > 0.72 || Math.random() < 0.45)) this.row(e.on, e.by);
          if (big) { let on = false; this.cuts.push({ t: 0, d: 2.7, on: () => {}, tick: (t) => { this.still = Math.max(0, (A.total - mark) / 60 + 0.75 - t * 0.5); if (on) return; on = true; A.play(this.still, this.w.cam, innerHeight); set(); hud.replay(true); this.flash = 0.3; this.flashC.set('#ffffff'); }, off: () => { hud.replay(false); this.w.fx.resetTrail(); } }); }
        } break;
      }
      case 'leap': if (e.ball) { snd.whoosh(pan); fx.divot(e.p.x, e.p.z, -e.p.vx * 0.25, -e.p.vz * 0.25, 6); if (this.ours(e.p.team)) { snd.ooh(0.35); this.pop(T.leap, e.p, '#ffc531'); } } break;
      case 'playon': this.pop(T.playOn, e.on, '#e9ff3a'); if (e.on.team === 0) snd.boo(0.45); break;
      case 'advantage': hud.note(T.advantage, (e.team ? away : home).name, tone(e.team ? away : home), 1500); break;
      case 'advback': break;
      case 'card': { // the referee walks over, everybody waits
        const p = e.p, tell = () => { hud.banner(e.card === 2 ? T.red : T.yellow, (p.team ? away : home).players[p.idx] + (e.second ? ' · ' + T.second : ''), '#0b0e15', 2100, e.card === 2 ? '#e3131f' : '#ffd21f'); if (e.card === 2) { p.team ? snd.roar(0.6) : snd.boo(1.2); snd.say('red'); } snd.say(...(cued.get(e) ?? [])); };
        if (!this.cinema) { if (!this.duel.live /* there the match does it itself */) { const r = S.refs[0]; Object.assign(r, { vx: 0, vz: 0, clip: 'ref_card', t: 0.12, face: Math.atan2(p.x - r.x, p.z - r.z) }); if (p.off) { S.resetPl(p); p.state = 'emote'; p.clip = 'handshead'; p.leave = 0.01; } } this.showCard(e.card === 2, p); tell(); break; }      // he shows it from where he stands, and on they go
        this.cuts.push({ t: 0, d: e.card === 2 ? 3.1 : 2.2, on: () => {
          const r = S.refs[0], sx = Math.sign(r.x - p.x) || 1; this.showCard(e.card === 2, p); Object.assign(r, { x: p.x + sx * 2.1, z: p.z + 0.4, vx: 0, vz: 0, clip: 'ref_card', t: 0.12 }); r.face = Math.atan2(p.x - r.x, p.z - r.z); S.resetPl(p); p.state = 'emote'; p.clip = e.card === 2 ? 'handshead' : 'g_protest'; p.face = r.face + Math.PI; if (p.off) p.leave = 0.01; this.A.sync(); D.refId = 22; D.refR = 4.5; D.refUp = 0.3; D.refA = 0.5; this.lens = p.id; D.cut('ref'); tell();
        } }); break;
      }
      case 'offside': { // first the flag, then the frozen moment of the pass with the line across the pitch
        const A = this.A, mark = A.total - Math.round(e.ago * 60), id = e.p.id, as = S.dir[e.team] > 0 ? 1 : 2, x = e.line * S.dir[e.team], who = (e.team ? away : home).players[e.p.idx], flag = this.cinema ? 1.05 : 0; let seen = false; this.cuts.push({ t: 0, d: 2.05 + flag, on: () => { if (this.duel.live) return; const r = S.refs[as]; r.clip = 'flag_offside'; r.t = 0.1; r.vx = r.vz = 0; if (!flag) return; D.refId = 22 + as; D.refR = 4.3; D.refUp = 1; D.refA = 0.45; this.lens = -1; D.cut('ref'); }, tick: (t) => {
          t -= flag; if (t < 0) return; this.still = Math.max(0, (A.total - mark) / 60) + Math.max(0, 0.26 - t * 0.45); if (seen) { const o = A.a[id].view.root.position, w = (o.x - x) * S.dir[e.team] + 0.35; this.w.fx.setLaw(clamp01((t - 0.3) * 4), x, S.dir[e.team], w * clamp01((t - 0.55) * 3)); return; }
          seen = true; A.play(this.still, this.w.cam, innerHeight); const o = A.a[id].view.root.position; D.lawX = x; D.lawD = S.dir[e.team]; D.lawZ = clamp(o.z, -26, 26); D.lawS = clamp(Math.abs(o.x - x) + 1, 1, 7); D.cut('law'); this.flash = 0.35; this.flashC.set('#ffffff'); snd.ooh(0.3); hud.banner(T.offside, who, '#0b0e15', 1900);
        } }); break;
      }
      case 'infringe': if (e.p.team === 0) snd.ooh(0.4); break;
      case 'count': hud.count(e.n); if (e.n > 0 && e.n <= 5) snd.tick(e.n); break;
      case 'added': hud.added(e.n); hud.note(T.added, T.atLeast(e.n), '#0b0e15', 2200); break;
      case 'nogoal': hud.banner(T.noGoal, e.why ? T.why[e.why] : T.notDirect, '#0b0e15', 1600); break;
      case 'extra': snd.roar(0.4); break;
      case 'shootout': hud.shootout(S); break;
      case 'so': { const mine = this.ours(e.team), t = e.team ? away : home, k = e.team ? home : away, save = e.how === 'save', good = seat < 0 && S.manned(1) ? e.ok || save : mine === e.ok, hero = save ? e.gk : e.by; hud.shootout(S); this.screen();
        hud.banner(e.ok ? T.in : save ? T.saved : T.missed, [(save ? k : t).players[hero.idx], e.how === 'post' ? T.offPost : e.how === 'over' ? (mine ? T.tooHard : T.over) : e.how === 'wide' ? T.wide : e.ok && mine && e.fine && e.why !== 'wrong' ? T.spotOn : T.pen[e.why][mine ? 0 : 1]].filter(Boolean).join(' · '), e.ok ? tone(t) : save ? tone(k) : '#0b0e15', 1700); if (good && (mine || save)) this.award('shootout', mine ? PTS.perfect : PTS.save);
        this.later.push({ t: 1.15, f: () => { if (this.S !== S || S.so?.stage !== 'after' || this.face || !this.cinema) return; D.heroId = hero.id; D.heroSide = D.sideOf(this.A.a[hero.id].f, 0.5); D.cut('react'); } }); good ? snd.roar(0.75) : mine ? snd.ooh(1.2) : snd.boo(0.9); this.heat = 1; D.shake(0.3); if (e.ok) this.accent(0.36, tone(t)); break; }
      case 'sowin': break;
      case 'set': { const t = e.team ? away : home, ind = S.set?.indirect, M = this.moment, { cinema } = this, { replay } = presentation.now, quiet = this.time - this.reactT > 20 && !this.cuts.length, stop = quiet && replay && cinema ? this.stops.take() : null; this.moment = null; let face: ((gone: number) => void) | null = null;
        if (M && !this.duel.live /* its dice belong to both */ && (e.kind === 'corner' || e.kind === 'goalkick') && this.time - M.t < 3.4 && quiet) { this.reactT = this.time; const [p, clip, d]: [Pl, string, number] = M.gk && !M.gk.team ? [M.gk, 'roar', 1.7] : [M.p, S.rng.chance(0.7) ? 'handshead' : 'despair', 1.8]; if (cinema) face = (gone) => this.react(p, clip, d - gone, 0.45 - gone); }
        if (stop) this.again(stop, () => face?.(CUT.WAIT)); else face?.(0); if (e.kind === 'corner' && !e.team) this.ledMsg(T.go(home.name), tone(home), '#ffffff', 5); if (e.kind === 'penalty') { const tell = () => { hud.banner(T.set.penalty, t.name, '#c40d12', 1700); snd.say('penalty'); }; if (!S.so && !cinema) tell(); else if (!S.so) this.cuts.push({ t: 0, d: 1.9, on: () => { const s = S.set!, r = S.refs[0], g = Math.sign(s.x); Object.assign(r, { x: s.x - g * 5.4, z: s.z + 3.4, vx: 0, vz: 0, clip: 'ref_penalty', t: 0 }); r.face = Math.atan2(s.x - r.x, s.z - r.z); this.A.sync(); D.refId = 22; D.refR = 4; D.refUp = 0; D.refA = 0.45; this.lens = -1; D.cut('ref'); tell(); this.stop = 0.05; D.shake(0.4); } }); } else hud.note(ind ? T.indirect(T.set[e.kind]) : T.set[e.kind], [T.why[e.why], t.name].filter(Boolean).join(' · '), tone(t), e.why ? 2400 : 1500); if (e.kind === 'penalty') { this.ours(e.team) ? snd.roar(0.6) : snd.boo(1.2); } this.heat = Math.max(this.heat, e.kind === 'corner' ? 0.7 : 0.3); break; }
      case 'lastminute': hud.banner(T.lastMinuteCall, T.nowOrNever, '#d10f1c', 1900); this.ledMsg(T.lastMinute, '#d10f1c', '#ffffff', 9); snd.roar(0.45); this.wave = 0; this.flares(8, 9); break;
      case 'phase': this.phase(e.p); break;
      case 'goal': this.goal(e); break;
    }
    S.events.length = 0;
  }
  /** a save from the mark during the match: the name and what decided it */
  penSave(name: string) { const k = this.S.pk, why = k && k.t >= 0 && k.t < 0.8 ? words().pen[k.why][this.ours(k.taker.team) ? 0 : 1] : ''; return why ? name + ' · ' + why : name; }
  /** a word over a man, as long as there is something to play for: from the line until the kick-off the goal has the screen to itself, whatever else happened in the step it fell in */
  pop(t: string, p: Pl, c: string) { if (this.S.phase === 'goal') return; const a = this.A.a[p.id]; hud.pop(t, () => this.project(a.x, 2.5, a.z), c); }
  phase(p: string) {
    const T = words(), S = this.S, D = this.D, s = S.set; if (p === 'kickoff' || (p === 'setpiece' && s?.kind !== 'throwin')) this.tape.cut();      // everybody has been put in his place
    if (p === 'setpiece' && s) {
      if (s.kind !== 'throwin') this.turn(s);
      const gx = S.goalX(s.team), dg = hypot(gx - s.x, s.z), cine = s.kind === 'penalty' || (s.kind === 'freekick' && dg < 31 && !s.indirect); if (s.kind === 'throwin') this.A.ease(); else this.A.sync(true); D.setDir = S.dir[s.team];
      this.w.fx.setFoam(s.wall ? 0.95 : 0, s.wall, s.x, s.z); this.foamT = s.wall ? 1e9 : 0; if (cine) { D.cut('behind'); this.behindHold = S.so ? 9 : 1.5; if (S.so) { hud.shootout(S); if (S.so.kicks[0].length === 5 && S.so.kicks[1].length === 5) hud.banner(T.sudden, T.suddenRule, '#c40d12', 1500); } if (s.kind === 'penalty') this.address(s); } else if (s.kind === 'corner') { D.cut('corner'); this.behindHold = 0.12; } else if (s.kind === 'throwin') { if (D.mode !== 'play') D.to('play', 0.5); } else D.cut('play');
    }
    if (p === 'half') this.half(); if (p === 'full') this.full();
  }
  /** whose turn it is: two on one side share the restarts, and at the mark everybody wants to know who strikes and who dives */
  private turn(s: NonNullable<Sim['set']>) {
    const S = this.S, T = words(); if (S.people.all.length < 2 || this.training.session) return; const a = S.who(s.taker), g = s.kind === 'penalty' ? S.who(S.gk(1 - s.team)) : null, say = [a && T.takes(PERSON[a.seat].tag), g && T.keeps(PERSON[g.seat].tag)].filter(Boolean).join(' · '); if (say) hud.turn(T.set[s.kind], say,PERSON[(a ?? g)!.seat].color, 2400);
  }
  /** Ball on the mark. A penalty of the match shows both faces. A shoot-out is opened once, with whoever begins; from then on it goes from kick to kick, and one that can end it gets a short sign. Nobody's time runs before the picture is there. In training nothing comes before any kick: he strikes as soon as he likes */
  private address(s: NonNullable<Sim['set']>) {
    if (this.training.session) return; const T = words(), S = this.S, K = S.so?.kicks, { cinema } = this, wait = (sec: number) => { if (!this.duel.live) this.wait = sec; }, eyes = this.shot(s.taker, 1.15, 'stare', K ? T.half.shootout[2] : T.penalty, 1);
    if (!K) { if (cinema) { this.hold([eyes, this.shot(S.gk((1 - s.team) as 0 | 1), 1.0, 'stare', '', 1)]); snd.cutin(0.7); } return; }
    const first = !K[0].length && !K[1].length, point = decisive(K, s.team); if (!first && !point) { wait(this.fadeT); return; }
    snd.cutin(0.7); if (first && cinema) { this.hold([eyes]); wait(READY); this.later.push({ t: eyes.d, f: () => { if (S.set === s) this.turn(s); } }); /* the close-up has taken it off the screen */ return; }
    wait(SIGN); hud.banner(first ? eyes.big : T.decider, eyes.name, '#0b0e15', 1300);
  }
  /** one card for the whole evening, it only changes its colour. The referee has it for `p` and looks at him; when it is to be seen says his arm, see `advance` */
  showCard(red: boolean, p: Pl) { const c = this.card, m = c.material; m.color.set(red ? '#e00712' : '#ffd400'); m.emissive.set(red ? '#7a0208' : '#8a6a00'); c.castShadow = true; c.visible = false; hold(c, this.A.a[22].view.rig.bones.by.handR); this.A.booked = p; }
  /** draw every effect once behind the loading screen, otherwise the first goal would stutter on shader compilation. World.compile() has built the programs of the scene by now; those of the shadows and of the post-processing are small and come with the first picture */
  async warm() {
    const w = this.w, b = this.A.ball, S = this.S; w.crowd.held.visible = true; w.fx.setConfetti(true, b); for (const n of [0, 1]) w.fx.setRing(0, 0, 0, 0.5, 1, RINGS[n], n); w.fx.setTarget(0, 0, 1); w.fx.setSpot(true, 0, 0, 0, F.BALL, 1); w.fx.setArrow(true); this.pointers.all(true); w.fx.setRain(1); w.fx.divot(0, 0, 1, 1, 6); w.fx.spray(0, 0, 1, 1, 4); w.fx.impact(V3(0, 1, 0), 30, 'wood', true); w.fx.setLaw(1, 0, 1, 1); w.fx.setFoam(1, { x: 0, z: 2, a: 0, n: 4 }); this.w.pitch.scar(60, 40, 61, 41, 0.1, 0.1);
    for (const m of ['title', 'play', 'hero', 'behind', 'net'] as const) { this.D.cut(m); this.D.update(0.016, S, 0); for (let i = 0; i < 6; i++) w.fx.feedTrail(V3(i, 1, 0), F.BALL, V3(30, 0, 0), 'storm', 0.016, w.cam); this.A.update(0.016, 1, w.cam, 0, 900); w.update(0.016); w.render(0.016); await breath(); }
    w.fx.setSnow(1); this.trophy.visible = true; this.trophy.position.set(0, 1, 0); w.fx.firework(0, 6, 0, '#ffc531'); w.render(0.016); w.render(0.016); this.trophy.visible = w.crowd.held.visible = false; w.fx.setConfetti(false); this.weather(); w.fx.resetTrail(); for (const n of [0, 1]) w.fx.setRing(0, 0, 0, 0, 0, '#fff', n); w.fx.setTarget(0, 0, 0); w.fx.setSpot(false); w.fx.setLaw(0); w.fx.setFoam(0); w.fx.setArrow(false); this.pointers.all(false); w.post.setDof(false); this.D.cut('title');
  }
  blink() { this.fadeT = 0.62; }
  fadeT = 0; card = new THREE.Mesh(new THREE.BoxGeometry(CARD.WIDE, CARD.HIGH, CARD.THICK), new THREE.MeshStandardMaterial({ roughness: 0.5 }));
  half() {
    const S = this.S, { next } = S, T = () => words().half[next]; hud.clearBanner(); hud.count(-1); if (next === 'extra' || next === 'shootout') snd.say(next); const go = () => { if (this.S !== S || S.phase !== 'half' || this.busy) return; this.busy = true; hud.panelOff(); hud.wipe(tone(away), T()[2], () => { this.busy = false; ctl.rest(); S.nextHalf(); this.A.sync(true); this.D.cut('play'); hud.play(true); snd.whistle(1); }); };
    this.later.push({ t: 1.7, f: () => { if (this.S !== S || S.phase !== 'half') return; hud.scoreOnly(); this.result(() => this.duel.live ? { title: T()[0], buttons: [], extra: `<p class="say next">${this.duel.next(rest(S))}</p>` } /* both go on at the same moment, nobody is asked */ : { title: T()[0], buttons: [[T()[1], '', go]] }); if (auto && !this.duel.live) this.later.push({ t: 1.5, f: go }); } }); this.D.to('end', 2);
  }
  /** The panel of a break or of the end: beside its own buttons the last goal as a video, if there is one, and always the way to the analysis. `say` is asked again whenever the language has changed while it is up */
  private result(say: () => { title: string; buttons: [string, string, () => void][]; extra?: string }) { this.sheet = () => { const { title, buttons, extra } = say(); this.tongue = lang(); hud.panel(title, this.S, home, away, this.goals, [...buttons, ...this.video.button()], extra); this.analysis.offer(this.S, home, away, ctl.count > 0); }; this.sheet(); }
  /** writes the last one of them, and the language it was written in */ private sheet = () => {}; private tongue = lang();
  full() {
    const W = words(), S = this.S, won = S.winner, win = won === 0, even = won < 0 && !tie.cup, T = won > 0 ? away : home, cine = presentation.now.cinema; hud.clearBanner(); hud.count(-1); hud.hint(false, ''); hud.scoreOnly(); this.D.to('end', 2); const two = tie.people, on = () => this.S === S && !this.busy && !hud.panelOn;      // nobody has gone on to the result already
    const veil = (mid: () => void) => hud.wipe(even ? '#1b2536' : tone(win ? home : away), W.full, () => { if (on()) mid(); }), bye = () => this.farewell(even ? -1 : win ? 0 : 1); let play = false;
    // the play of the match comes first, if there was one: the curtain falls so much sooner that the result comes when it always does. The champion of the cup has his own ceremony at once
    if (cine && !this.duel.on) this.later.push({ t: 0.8, f: () => { if (!on() || this.champ || !presentation.now.replay) return; this.reel.flush(this.tape, this.A); const c = this.reel.best(); if (!c) return; play = true; veil(() => this.roll([c], tell, () => { this.reel.seen = true; bye(); })); } });
    if (cine) this.later.push({ t: 1.5, f: () => { if (on() && !play) veil(bye); } }); else this.applaud(even ? -1 : won);
    if (even) { snd.roar(0.3); this.bigMsg = 'draw'; this.screen(); this.ledMsg(W.big.draw, '#1b2536', '#ffffff', 60); } else if (this.ours(win ? 0 : 1)) { snd.win(); this.flares(22, 14, T); this.w.fx.setConfetti(true, this.A.ball, T.kit.shirt, '#ffffff', T.kit.accent); this.bigMsg = 'win'; this.screen(); this.ledMsg(W.won(T.name), tone(T), '#ffffff', 60); }
    for (const p of S.ps) { if (p.off) continue; S.resetTo(p); p.state = 'emote'; p.t = 0; p.clip = even ? ['handship', 'g_clap', 'g_open'][p.id % 3] : p.team === won ? ['fistpump', 'roar', 'clapup', 'backflip'][p.id % 4] : ['handship', 'handshead', 'despair'][p.id % 3]; if (even) this.A.feel(p.id, 'calm', 60); }
    // ---- score, grade, and what comes next
    if (win) { this.award('win', PTS.win); if (!S.score[1]) this.award('clean', PTS.clean); }
    const raw = Object.values(this.tally).reduce((a, b) => a + b, 0), { level } = tie, total = Math.round((raw * [1, 1.5, 2][level]) / 10) * 10, best = +(store('sd.best') ?? 0), rec = total > best && !auto; if (rec) store('sd.best', String(total));
    const inCup = tie.cup, round = cup.r, last = inCup && round === CUP.length - 1, champ = last && win, num = (x: number) => x.toLocaleString(LOCALE[lang()]); let left = cup.lives, sum = cup.pts; this.champ = champ; if (!champ && !even && (two !== 'versus' || seat >= 0)) snd.say(this.ours(won) ? 'won' : 'lost');
    if (inCup) { if (win) { cup.pts = sum += total; if (champ) { store('sd.titles', String(+(store('sd.titles') ?? 0) + 1)); cup = newCup(); } else cup.r++; } else { left = --cup.lives; if (!left) cup = newCup(); } store('sd.cup', JSON.stringify(cup)); }
    const report = () => { // written once more if the language changes while it can be read, and over the net when the other one says something
      const W = words(), R = W.result; if (seat >= 0) { const { say, buttons } = this.duel.after(W.rematch); return { title: even ? R.draw : won === seat ? R.win : R.lose, buttons: [...buttons, [W.menu, 'g', () => this.home()] as [string, string, () => void]], extra: say && `<p class="say">${say}</p>` }; }
      const parts =(Object.entries(this.tally) as [Merit, number][]).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${W.merit[k]} ${num(v)}`).join(' · ');
      const extra = two !== 'single' ? this.holding((i) => (two === 'versus' ? (i ? away : home).name + ' · ' : '')) : `<div class="pt"><div class="gr an">${grade(raw)}</div><div><div class="sum an">${W.points(num(total))}</div><small>${parts}${level ? ` · ${W.levels[level]} ×${num([1, 1.5, 2][level])}` : ''}</small></div><div class="rec">${rec ? `<b>${W.newRecord}</b>` : `${W.record} <b>${num(best)}</b>`}${inCup ? `<small>${W.cupTotal(num(sum))}</small>` : ''}</div></div>${inCup ? `<div class="rd">${WORDS[lang()].round.map(([, name], i) => `<span class="${i < round || (i === round && win) ? 'won' : i === round || (win && i === round + 1) ? 'now' : ''}">${name}</span>`).join('')}</div>` : ''}`;
      const now = (l: number) => `${W.level}: ${W.levels[l]}`, lvl: [string, string, () => void] = [now(tie.level), 'g', () => { match.step('level'); [...document.querySelectorAll('.pn button')].forEach((x) => { if (x.textContent!.startsWith(W.level)) x.textContent = now(match.now.level); }); }], menu: [string, string, () => void] = [W.menu, 'g', () => this.home()];
      const buttons: [string, string, () => void][] = !inCup ? [[W.rematch, '', () => this.rematch()], [W.newRival, 'g', () => this.rematch(W.newRival, () => match.pick('rival', match.another()))], ...(two === 'versus' ? [] : [lvl]), menu] : champ || !left ? [[W.newCup, '', () => this.rematch(roundName(0))], menu] : win ? [[roundName(cup.r) + ': ' + TEAMS[CUP[cup.r].v].name, '', () => this.rematch(roundName(cup.r))], menu] : [[W.retryLeft(left), '', () => this.rematch(roundName(cup.r))], menu];
      return { title: even ? R.draw : two === 'versus' ? R.who(PERSON[win ? 0 : 1].tag) : two === 'coop' ? (win ? R.bothWin : R.bothLose) : champ ? R.cup : inCup && win ? R.through : win ? R.win : inCup && !left ? R.out : R.lose, buttons: presentation.now.replay && this.reel.show().length >= FEW ? [...buttons, [W.reel.all, 'g', () => this.highlights()] as [string, string, () => void]] : buttons, extra };
    };
    if (champ && !cine) { hud.banner(W.champion, home.name, tone(home), 1900); snd.say('cup'); }
    // the result comes once, in its own time or as soon as somebody asks for it: whoever was still playing when the whistle went has not
    let told = false; const tell = () => { if (told || this.S !== S) return; this.honour.off(); this.unreel(); if (this.duel.shared) { this.later.push({ t: 0.2, f: tell }); return; } /* the other machine has still to say the same */ told = true; this.exit = null; hud.skip(''); hud.goalOff(); this.result(report); };
    this.later.push({ t: !cine ? 2.2 : champ ? 13.5 : 8.6, f: tell }); this.exit = { at: this.time + (champ && cine ? 4 : 1.2), go: tell };
  }
  champ = false;
  /** Nobody leaves without the stands. Whoever has won, -1 = nobody, goes up to his own and the other side thanks theirs all the same; after a draw they shake hands first. The champion of the cup has a ceremony of his own */
  private farewell(won: number) {
    const S = this.S, exit = this.exit && { ...this.exit, at: Math.max(this.exit.at, this.time + 0.3) }, glad = (k: number) => () => snd.roar(k), mood = this.w.crowd.mood; if (this.champ) { this.podium(won); if (exit) hud.skip(this.caps() + ' ' + shows(lang()).skip); return; }
    const q = this.best(), star = q ? q.team * 11 + q.by : -1; if (won < 0) { this.act(new Level(S), exit, star); this.praise(won); snd.roar(0.3); this.cue(3, () => { snd.roar(0.5); mood.sing(0, 0.6); mood.sing(1, 0.6); }); return; }
    const s = new Salute(S, won), mine = this.ours(won), K = (won ? away : home).kit; this.act(s, exit, star); this.praise(won); snd.roar(mine ? 0.55 : 0.25); this.cue(s.cuts[0], glad(this.ours(1 - won) ? 0.4 : 0.15)); this.cue(s.cuts[1], glad(mine ? 0.65 : 0.3)); mood.sing(won, 1); if (mine) this.w.fx.setConfetti(true, V3(s.at.x, 0, s.at.z), K.shirt, '#ffffff', K.accent);
  }
  /** the man of the match, null = nobody has stood out */
  private best() { return hero(this.S, this.analysis.book, this.analysis.field); }
  /** He has his name on the screen as long as the picture shows his side, and he stands in the middle of it. Not in the ceremony of the champion: the man in that picture is the captain */
  private praise(won: number) { const q = this.best(), s = this.scene; if (!q || !s) return; const t = when(q.team, won); this.cue(t, () => this.honour.show(q, q.team ? away : home, NUMS[q.by])); this.cue(until(t, s.cuts), () => this.honour.off()); }
  /** without a ceremony: when they are through with what they felt at the whistle they stand and clap, the losers just stand */
  private applaud(won: number) { const S = this.S, on = () => { if (this.S !== S) return; for (const p of S.ps) if (p.state === 'emote' && p.clip && p.t > CLIPS[p.clip].dur + 0.3 + (p.id % 4) * 0.2) { p.t = 0; p.clip = won < 0 || p.team === won ? 'g_clap' : ''; } this.later.push({ t: 0.1, f: on }); }; on(); }
  /** the champions dance around their captain and the cup */
  podium(team: number) {
    const S = this.S, T = S.mates(team), n = T.length, cap = T.find((p) => p.idx === 9) ?? T[0], z = -20; let i = 0; for (const p of T) { S.resetTo(p); p.state = 'emote'; p.t = p.id * 0.13; p.wx = p.wz = 0; if (p === cap) { p.x = 0; p.z = z; p.clip = 'lift'; p.t = 0; } else { const a = -1.2 + (i++ / Math.max(1, n - 2)) * 2.4, r = 2.1 + (i % 2) * 1.0; p.x = Math.sin(a) * r * 1.25; p.z = z - Math.cos(a) * r * 0.8; p.clip = ['fistpump', 'clapup', 'roar', 'fistpump', 'clapup'][p.id % 5]; } p.face = Math.sin(p.id) * 0.3; }
    for (const p of S.mates(1 - team)) { S.resetTo(p); p.x = (p.idx - 5) * 4; p.z = -4 + (p.idx % 3) * 3; p.state = 'emote'; p.clip = ['handship', 'handshead', 'despair'][p.id % 3]; } S.ball.owner = null; S.ball.x = 1.2; S.ball.z = z + 1.4; S.ball.y = F.BALL; S.ball.vx = S.ball.vz = 0; this.A.sync(true); this.D.heroId = cap.id; this.D.heroSide = 1; this.D.tall = 1; this.D.top = 0; this.D.cut('hero'); this.trophy.visible = true; this.rockets = 16; hud.goal(words().champion, home.name, words().trophy, home.kit.shirt, home.kit.accent); this.later.push({ t: 1.7, f: () => hud.goalLow() }, { t: 5.2, f: () => hud.goalOff() }); snd.roar(1.3); snd.say('cup'); if (this.ours(team)) { const K = (team ? away : home).kit; this.w.fx.setConfetti(true, V3(0, 0, z + 4), K.shirt, '#ffffff', K.accent); this.flares(26, 14, team ? away : home); }
  }
  goal(e: Goal) {
    this.bodies.clear();
    if (this.duel.live) { const S = this.duel.copy(); this.real = this.S; this.A.moves(S); this.S = S; e = { ...e, by: S.ps[e.by.id] }; this.acc = this.duel.part / 60; this.due = 1 / 60 - this.acc; } /* they celebrate as long as this machine likes, the match itself does not hear of it */
    const S = this.S, t = e.team ? away : home, k = e.team ? home : away, by = e.by, hero = e.own ? S.mates(e.team).filter((p) => p.idx).sort((a, b) => hypot(a.x - S.ball.x, a.z - S.ball.z) - hypot(b.x - S.ball.x, b.z - S.ball.z))[0] : by, min = stamp(moment(S));
    const name = (e.own ? k : t).players[by.idx]; this.goals.push({ team: e.team, name, min, mark: e.own ? 'own' : e.pen ? 'pen' : undefined }); hud.play(false); hud.scoreOnly(); hud.replay(false); hud.clearBanner(); hud.clearPops(); hud.hint(false, ''); this.radial = this.lines = 0;
    // the ball in the net is what everybody wants to see: until the scorer comes on it has the clock, the lens and the one blow that is felt, when it meets the net (case 'net')
    const { cinema } = this, big = weight(e, S, this.goals.filter((g) => g.team === e.team && g.mark !== 'own' && g.name === name).length) >= GREAT, show = new Show(big && cinema, e.own, { replay: presentation.now.replay, cinema }); Object.assign(this, tell(S, show.leaves, calm())); this.felt = false;
    this.accent(0.5, tone(t)); this.D.goalX = Math.sign(S.ball.x) * F.HX; this.D.gz = S.ball.z; this.D.beat = this.curve; this.D.cut('net');
    if (e.team === 0) this.award('goal', PTS.goal + (e.own ? 0 : (e.dist > 17 ? PTS.far : 0) + (e.hot ? PTS.hot : 0) + ((PTS as Record<string, number>)[e.how] ?? 0)));
    const T = words(), how = e.pen ? T.penalty : (T.how as Partial<Record<string, string>>)[e.how], info = [`${min}'`, keeperScored(S, e) && `<b>${T.keeperGoal}</b>`, !e.own && how, !e.own && e.dist > 17 && T.metres(Math.round(e.dist))].filter(Boolean).join('  '); if (this.ours(e.team)) { snd.roar(1.15); this.flares(20, 10, t); } else snd.silence();
    const word = () => { // under his face; across the top if that is down on the grass, or will be when he slides on his belly
      const h = this.A.a[hero.id], low = this.seq!.party.clip === 'belly' || this.A.joint(h, h.view.rig.idx.head, V3()).y < LOW;
      hud.goal(e.own ? T.own : e.how === 'bicycle' || e.hot ? T.screamer : T.goal, name, info, t.kit.shirt, t.kit.accent, low ? 'up' : 'down');
    };
    this.ledMsg(T.big.goal, tone(t), '#ffffff', 11); this.bigMsg = 'goal'; this.screen(); this.w.fx.setConfetti(this.ours(e.team), V3(S.ball.x * 0.86, 0, 0), t.kit.shirt, t.kit.shirt2, t.kit.accent); this.heat = 1;
    this.video.scored({ home: home.name, away: away.name, score: [S.score[0], S.score[1]], min });
    // ---- what it is worth decides how it is told; the scorer never celebrates the same way twice in a row
    const s = Math.sign(this.D.goalX), mood = feeling(e, S, trailed(this.goals, e.team)); this.lastParty = S.rng.pick(openers(mood, big, hero.idx >= 9).filter((c) => c !== this.lastParty));
    this.seq = { kind: 'goal', t: 0, ev: e, hero, show, party: new Party(S, hero, e.team, s, this.lastParty, S.rng.chance(0.6) ? 'wings' : '', { pal: this.assist.by && S.ps[this.assist.by.id], mood, unlucky: e.own ? by : null }), strike: this.tape.strike(e, s, S.gk(1 - e.team).id), face: null, fine: !e.own && !!S.ball.shot?.fine, word }; this.A.party = this.seq.party; this.seq.party.pause = this.curve!.waits;
  }
  /** goal → celebration → replay → kick-off. highlight.ts keeps the order, here it gets its pictures and words */
  sequence(dt: number) {
    const q = this.seq!, S = this.S, D = this.D; q.t += dt;
    switch (q.show.step(dt)) {
      case 'hero': D.heroId = q.hero.id; D.heroSide = q.party.side; D.top = REACH[q.party.clip] ?? 0; D.cut('hero'); q.word(); if (!this.real) hud.skip(this.caps() + ' ' + words().back); break;
      case 'quiet': hud.goalOff(); break;
      case 'cast': { hud.goalOff(); /* an own goal has no 'quiet': the word is gone before the next face */ const c = cast(S, q.ev, this.lastFace); q.face = c.p; this.lastFace = c.key; q.party.leave(c.p); break; }
      case 'react': if (!q.face) break; D.heroId = q.face.id; D.heroSide = D.sideOf(this.A.a[q.face.id].f, 0.5); D.cut('react'); break;
      case 'tape': this.cover(words().replay, () => { if (q.show.skip) { this.resume(q.ev.team); return; } this.early = q.show.t < POST; q.show.roll(plan(this.tape, q.strike, this.w.cam.aspect, q.show.big, this.lastAngle)); this.lastAngle = q.show.takes[0].angle; hud.replay(true, false); hud.score(false); this.w.fx.setConfetti(false); this.angle(); }); break;
      case 'next': this.accent(0.36); this.angle(); break;
      case 'end': if (!this.real) /* else see curtain() */ this.cover(`${S.score[0]} - ${S.score[1]}`, () => this.resume(q.ev.team));
    }
  }
  /** the key that ends a scene, on whatever is being played with */
  private caps() { return [...new Set(ctl.playing.map((s) => (s.device === 'pad' ? 'A' : 'ENTER')))].map((k) => `<kbd>${k}</kbd>`).join(''); }
  /** the picture is wiped in the colours of the scorers, f changes what is behind it */
  private cover(text: string, f: () => void) { const q = this.seq!; if (this.busy) return; this.busy = true; hud.goalOff(); hud.wipe(tone(q.ev.team ? away : home), text, () => { this.busy = false; if (this.seq === q) f(); }); }
  /** the next angle of the replay comes on */
  private angle() { const h = this.seq!.show; this.D.take = h.takes[h.n]; this.D.cut('replay'); this.w.jump(); }
  /** Everybody to the centre spot. Slow motion and whatever was pressed in the meantime belong to the goal, not to the kick-off. With the time up there is none: no whistle for it and no buttons, the match blows the final one by itself (Sim.afterGoal) */
  private resume(scored: 0 | 1) { hud.goalOff(); hud.replay(false); this.seq = null; this.A.party = null; this.bodies.clear(); this.stop = this.slow = this.acc = 0; this.ts = 1; this.curve = null; this.bigMsg = ''; this.screen(); this.w.fx.setConfetti(false); this.w.jump(); if (this.real) { this.S = this.A.sim = this.real; this.real = null; } else this.S.afterGoal((1 - scored) as 0 | 1); this.reel.flush(this.tape, this.A); this.A.sync(true); this.A.clearRecord(); this.tape.cut(); this.D.cut('play'); if (this.S.phase === 'kickoff') { hud.play(true); snd.whistle(1); } else hud.scoreOnly(); ctl.used(); }

  frame = (now: number) => {
    requestAnimationFrame(this.frame); let dt = Math.min(0.1, (now - this.last) / 1000); this.last = now; if (dt <= 0) dt = 1 / 240; this.tune(dt); this.advance(dt); this.w.render(dt); this.video.frame(now, this.r.domElement, this.real ?? this.S, this.started && !this.training.session, this.paused, !!this.seq && !this.early); this.early = false;
  };
  /** drop resolution, then effects, if the GPU cannot keep up */
  tune(dt: number) { if (!this.started || this.paused || document.hidden || Q.has('q') || Q.has('shot')) return; this.frames++; if (dt > 0.0215) this.slowFrames++; if (this.frames >= 150) { if (this.slowFrames > 85 && this.degr < 3) { this.degr++; if (this.degr === 2) { if (this.w.post.ao) this.w.post.ao.enabled = false; this.w.lights.forEach((l, i) => { if (i > 1) l.castShadow = false; }); } if (this.degr > 1 && quality !== 'low') this.w.crowd.detail(this.degr > 2 ? 'low' : 'medium'); this.size(); } this.frames = this.slowFrames = 0; } }

  advance(dt: number) {
    this.attend(); const real = dt; let S = this.S; const A = this.A, w = this.w, D = this.D; if (this.paused) dt = 0; ctl.poll(dt); if (!ctl.ready && this.started && !this.paused) this.pause(true); /* nobody plays on without the other one */ if (this.paused) dt = 0; /* a pad has stopped it only just now: the picture on the screen stays, no lens runs on without the match */ this.time += dt;
    { const f = this.face; if (f && dt > 0) { f.t += dt; if (f.t >= f.q[0].d) { f.q.shift(); f.t = 0; if (f.q.length) this.close(); else { this.face = null; hud.cutin(); D.cut(f.back); } } } }
    // ---- the shoot-out: from one kick to the next in a blink, and no match before the picture is back. A button that was only tapped meanwhile is no shot
    if (this.wait > 0 && !this.face) { this.wait = Math.max(0, this.wait - dt); if (!this.wait && !ctl.seats.some((s) => s.I.shoot.down)) ctl.used(); }
    if (S.so?.stage === 'after' && S.so.won < 0 && S.so.t > NEXT - DARK && this.faded !== S.pk) { this.faded = S.pk; this.blink(); }
    // ---- scenes while the ball is dead, then a blink of the eye and everybody stands in his place
    if (this.cuts.length && dt > 0 && !this.face) { if (S.phase !== 'dead') { this.cuts.length = 0; this.still = -1; w.fx.setLaw(0); D.cut('play'); } else { const c = this.cuts[0]; if (!c.t) c.on(); c.t += dt; c.tick?.(c.t); if (c.t >= c.d) { this.cuts.shift(); c.off?.(); if (this.still >= 0) { this.still = -1; w.jump(); } if (!this.cuts.length) { if (!this.duel.live) S.phaseT = 1.05 + (this.faded === S.set ? 0.62 - this.fadeT : 0) /* the blink is on already: only what is left of it */; if (S.set?.kind === 'throwin') D.cut('play'); } } } }
    if (S.phase === 'dead' && S.set && S.set.kind !== 'throwin' && !this.cuts.length && S.phaseT >= 1.05 && this.faded !== S.set) { this.faded = S.set; this.blink(); }
    for (let i = this.later.length - 1; i >= 0; i--) if ((this.later[i].t -= dt) <= 0) this.later.splice(i, 1)[0].f(); S = this.S;      // the walk-out has just handed over to the match
    if (this.foamT > 0 && !(S.set?.wall)) { this.foamT = Math.min(this.foamT, 7) - dt; w.fx.setFoam(clamp01(this.foamT / 3) * 0.95); }
    // ---- clock warping
    const net = this.duel.live, told = !!this.real, went = net ? this.netted(real) : 0, bare = net && !(told && this.real) /* what is seen is the match itself, not the telling of a goal: nothing holds it up or slows it down */; S = this.S; if (bare && !this.real) { this.stop = this.slow = 0; this.ts = 1; }
    let sdt = bare ? dt : pass(this, dt), steps = went; const drill = this.training.session, replaying = this.rp > 0 || this.still >= 0 || !!this.film, running = this.started && !replaying && (!this.busy || !!this.seq) /* nobody freezes under the wipe after a goal */ && !this.face && !this.wait;
    if (bare) { if (!replaying) { A.update(sdt, this.acc * 60, w.cam, this.time, innerHeight * this.pr); for (let i = 0; i < went; i++) { A.record(); this.tape.push(A.ball, A.a); } } }
    else if (running && !this.paused) {
      this.acc += Math.min(sdt, 0.1); let n = 0; const inp = this.real ? this.idle : ctl.people > 1 ? ctl.seats.map((s, i) => this.view(s.I, i)) : this.view(ctl.I);
      while (this.acc >= 1 / 60 && n < 7 && !this.face && !this.wait) { this.acc -= 1 / 60; n++; const was = this.stop; A.prev(); if (this.cuts.length && S.phase === 'dead') S.phaseT = 0; this.seq?.party.step(1 / 60); const given = S.phase === 'play' || S.phase === 'setpiece' || S.phase === 'kickoff' ? inp : this.idle; if (drill) this.drilled(drill, given); else S.step(1 / 60, given); this.scene?.step(1 / 60); if (!drill && !this.real) { this.log.step(S, given); steps++; } ctl.used(); this.events(); this.skims(); sdt -= blow(this, was); }
      if (n === 7) this.acc = 0; A.update(sdt, this.acc * 60, w.cam, this.time, innerHeight * this.pr); for (let i = 0; i < n; i++) { A.record(); this.tape.push(A.ball, A.a); }
    } else if (!replaying) A.update(this.face ? dt * this.face.q[0].live : this.started && !this.paused && !this.wait ? 0 : dt, running ? this.acc * 60 /* paused between two steps, and there it stays */ : 1, w.cam, this.time, innerHeight * this.pr); if (this.face) A.glare(this.face.q[0].id, this.face.q[0].mood, dt, w.cam);
    this.card.visible = !replaying && drawn(S.refs[0]);
    if (this.seq && this.started && !this.paused) this.sequence(dt);
    if (this.film && !this.paused) this.rolling(dt); const film = this.film?.R /* what is left of it after this picture */;
    let hot = S.ball.hot; const rate = this.seq?.show.rate ?? film?.rate ?? 1; if (film) { D.frame = film.frame; hot = A.show(film.clip.cut, film.at, w.cam, innerHeight * this.pr); if (!this.paused) this.heard(film); } if (this.rp > 0 && this.seq) { const h = this.seq.show; D.frame = h.frame; hot = A.play((A.total - 1 - h.takes[h.n].from - h.frame) / 60, w.cam, innerHeight * this.pr); }
    if (this.still >= 0) hot = A.play(this.still, w.cam, innerHeight * this.pr); else if (!this.cuts.length && S.phase !== 'dead') w.fx.setLaw(0);
    // ---- cameras
    if (this.scene && !film) this.look(this.scene); const side = D.mode === 'behind' && !S.pk && S.phase === 'dead' && S.set?.kind === 'throwin'; /* a free kick that has gone out at the side: everybody walks to his place, so no cut will end this picture */
    if ((D.mode === 'behind' || D.mode === 'corner') && (!S.set || side)) { this.behindHold -= dt * this.ts; if ((this.behindHold <= 0 || (!S.pk && (S.ball.owner || D.tight))) && (S.phase === 'play' || side)) D.to('play', D.mode === 'corner' ? 1.1 : 0.95); }
    if (!this.paused) D.update(dt, S, this.time, this.ts); /* a pause is a photograph: not even another window size moves the lens */ if (!drill) this.log.eye(steps, w.cam, D.mode); const taped = D.mode === 'replay'; if (taped || D.mode === 'net' || (D.swinging && w.cam.position.y < 3.2)) A.clearLens(w.cam, 1.6); else if (D.mode === 'ref') A.clearLens(w.cam, D.refR - 1.5, D.refId, this.lens); else if (D.mode === 'hero') A.clearLens(w.cam, 1.7, D.heroId), A.sight(w.cam, D.heroId); else if (D.mode === 'foul') A.clearLens(w.cam, 4.2, D.heroId, D.byId); else if (D.mode === 'face') A.clearLens(w.cam, 1.7, D.faceId); else if (D.mode === 'react') A.clearLens(w.cam, 2.2, D.heroId), A.sight(w.cam, D.heroId), A.alone(D.heroId, 3.6); else if (D.mode === 'row') A.clearLens(w.cam, 2.7, D.heroId, D.byId);
    if (this.trophy.visible) { const c = A.a[D.heroId], h = c.view.rig.bones.by, L = V3(), R = V3(); c.view.root.updateMatrixWorld(true); L.setFromMatrixPosition(h.handL.matrixWorld); R.setFromMatrixPosition(h.handR.matrixWorld); this.trophy.position.copy(L).add(R).multiplyScalar(0.5); this.trophy.position.y -= 0.02; this.trophy.rotation.y = c.f; }
    if (this.rockets > 0 && dt > 0 && !film) { this.rockets -= dt; if (Math.random() < dt * 2.6) { const c = w.cam.position, a = D.heading() + (Math.random() - 0.5) * 0.9, r = 46 + Math.random() * 16; w.fx.firework(c.x + Math.sin(a) * r, 21 + Math.random() * 10, c.z + Math.cos(a) * r, ['#ffc531', '#ff3b30', '#ffffff', '#5fd0ff'][Math.floor(Math.random() * 4)]); snd.boom(0.12); } }
    { // alone with the keeper, and nobody at his heels: the frame tightens, the stands get up, a heart beats
      const o = S.ball.owner, through = this.breakaway.step(S, dt, !this.seq && !drill); D.chance = this.breakaway.level; if (o && through) { this.heat = 1; const good = this.ours(o.team); this.pop(good ? words().oneOnOne : words().danger, o, good ? '#ffe066' : '#ff6a5a'); good ? snd.roar(0.3) : snd.ooh(0.5); }
    }
    // ---- ball, trail, nets
    { const far = D.mode === 'play' && !replaying, size = (at: THREE.Vector3) => (far ? (F.BALL * innerHeight * w.cam.projectionMatrix.elements[5]) / at.distanceTo(w.cam.position) : Infinity), px = size(A.ball), part = trim(far, D.zoom), r = showBall(w.ball, A.ball, px, part), out = A.stray; if ((w.stray.visible = !!out)) { showBall(w.stray, out!, size(out!), part); w.stray.quaternion.copy(A.strayQ); } w.fx.setSpot(far, A.ball.x, A.ball.y - F.BALL, A.ball.z, r, faint(px)); }
    w.ball.quaternion.copy(A.ballQ); const v = V3(S.ball.vx, S.ball.vy, S.ball.vz); if (taped) { v.copy(A.ball).sub(this.w1).divideScalar(Math.max(dt * rate, 1e-3)); if (v.length() > 60) v.set(0, 0, 0); } this.w1.copy(A.ball);
    // the wake begins behind the ball as it is drawn; in a replay it is told once more as it was, from the strike on
    if (dt > 0) { const q = this.rp ? this.seq : null, h = q?.show, fine = film ? film.sent && film.clip.kick?.fine : q && h ? q.fine && h.takes[h.n].from + h.frame >= q.strike.hit : S.ball.shot?.fine; w.fx.feedTrail(w.ball.position, w.ball.scale.x, film || q || (!S.ball.owner && this.still < 0) ? v : null, hot > 0 || (!film && !q /* the gust is behind the ball of the match, not behind one that is shown again */ && this.gusty && S.ball.last === this.gusty) ? 'storm' : fine ? 'fine' : 'plain', dt, w.cam, !!(film || q)); } for (const g of w.goals) g.update(Math.min(1 / 30, taped ? dt * rate : sdt), A.ball, v);
    // ---- markers
    const help = this.guides.now, two = S.people.all.length > 1, here = (c: Control) => seat < 0 || c.seat === seat /* what a friend is about to do is not shown */, mine = (t: number) => seat < 0 || t === seat, live = this.started && !auto && S.so?.stage !== 'after' && (S.phase === 'play' || S.phase === 'setpiece' || S.phase === 'kickoff') && !this.seq; for (const n of [0, 1]) { const c = S.people.all[n], a = c && A.a[c.man.id]; if (!a) { w.fx.setRing(0, 0, 0, 0, 0, RINGS[n], n); continue; } w.fx.setRing(a.x, a.z, a.f, c.charging && here(c) ? c.charge : 0, live ? 1 : 0, (seat < 0 ? !n : here(c)) && S.meter[c.team] >= 1 ? '#ff7a1c' : RINGS[n], n); w.fx.setSweet(c.charging === 'shoot' && here(c), ...SWEET, n); }
    if (S.phase === 'play' && !this.rp && dt > 0) for (const t of [0, 1]) if (S.meter[t] >= 1) { const o = S.ball.owner?.team === t ? S.ball.owner : live ? S.people.of(t)[0]?.man : null; if (o) { const q = A.a[o.id]; for (let i = 0; i < 2; i++) w.fx.aura(q.x, q.z, q.vx, q.vz, (S.ball.owner === o ? 0.9 : 0.35) * this.ts); } } /* whom a pass would go to: one ring is enough, there is only one ball */ const tg = S.ball.target, own = S.ball.owner, to = !live || !help.pass || !mine((own ?? tg)?.team ?? seat) ? null : own ? S.who(own)?.aimAt : tg && S.manned(tg.team) ? tg : null, low = D.mode === 'corner' || D.mode === 'behind', bad = !!to && !!own && S.rules.beyond(to), his = two ? S.who(own ?? tg) : null; if (to) w.fx.setTarget(A.a[to.id].x, A.a[to.id].z, bad ? 0.95 : own ? 0.5 : 0.95, bad ? '#ff2a1a' : his ? PERSON[his.seat].color : '#ffffff'); else w.fx.setTarget(0, 0, 0); { const m = help.pass && low && live && S.phase === 'setpiece' && S.set && S.set.kind !== 'penalty' && mine(S.set.team) ? S.who(S.set.taker)?.aimAt : null; w.fx.setArrow(!!m, m ? A.a[m.id].x : 0, m ? A.a[m.id].z : 0, D.mode === 'corner' ? 1.9 : 1); }
    this.pointers.update(dt, S, A.a, help, live && (D.mode === 'play' || low) && !this.paused && !this.busy && !this.face && !this.cuts.length && !this.rp && this.still < 0, seat);
    if (S.phase === 'play' && !this.rp && dt > 0) for (const q of S.ps) { const c = A.a[q.id], v = hypot(c.vx, c.vz); if (v > 6.8 && q.state === 'move' && Math.random() < sdt * 7 && hypot(c.x - A.ball.x, c.z - A.ball.z) < 13) w.fx.step(c.x, c.z, c.vx, c.vz, !!wet); }
    A.contacts(); if (dt > 0 && running && !this.rp && !this.film && this.still < 0) this.turf();      // a replay shows what has been, and there it is told already
    for (const c of S.people.all) if (here(c) && c.charging === 'shoot' && c.charge > SWEET[0] && c.charge < SWEET[1]) snd.charge(c.charge);
    if (S.people.all.some((c) => c.cue >= 0 && c.cue < 0.5) && live && this.stop <= 0 && this.slow <= 0.05) { this.slow = 0.05; this.tsWant = 0.62; }
    // ---- a replay takes the stadium back to the time before the goal, in every angle. Whoever ends it has the big screens drawn anew himself
    switch (this.news.step(this.seq?.show)) {
      case 'before': w.fx.lit = false; w.fx.clearAir(); w.crowd.retell(null, S); this.screen(); break;
      case 'in': w.fx.lit = true; w.crowd.retell(this.seq?.ev ?? film?.clip.ev ?? null, S); this.screen(); break;
      case 'live': w.fx.lit = true; w.crowd.live(); if (S.phase === 'full') this.screen(); /* its last word is up again */
    }
    // ---- crowd, light, lens
    this.heat = Math.max(0, this.heat - dt * 0.35); const ot = S.ball.owner?.team ?? S.ball.lastTeam, dn = S.danger * (S.phase === 'play' ? 1 : 0.4), big = this.seq && this.seq.t < 7 ? 1 : 0, last = S.lastMinute || S.period > 2 ? 0.22 : 0;
    // the stands: whoever attacks gets them on their feet, a penalty takes their breath away. What happens they hear in events()
    const near = S.ball.x * S.dir[ot] > 0 ? dn : dn * 0.25, hush = S.set?.kind === 'penalty' || S.so?.stage === 'flight' || (S.phase === 'play' && !!S.pk && S.pk.t >= 0 && S.pk.t < 0.9) ? 1 : 0, stir = (t: number) => 0.28 + last * 0.6 + near * (t === ot ? 0.5 : 0.1) + this.heat * 0.08; w.crowd.update(dt, stir(0), stir(1), hush, A.ball);
    const c = w.crowd.u; c.uFlashes.value = this.news.light(c.uFlashes.value, !!big, 0.2 + dn * 0.3, 3, dt); if (this.wave >= 0) { this.wave += dt * 0.12; if (this.wave > 2) this.wave = -1; c.uWave.value = this.wave < 0 ? -1 : this.wave % 1; }
    // the boards: a last attack goes before all news but its own goal. Its arrows run with the danger and hold their breath with the stands
    const la = S.lastAttack; w.stadium.last.step(dt, la === -1 ? null : { dir: S.dir[la], colour: (la ? away : home).kit.shirt, word: words().lastBall, pace: hush || calm() ? 0 : 0.35 + 0.65 * dn });
    this.led = Math.max(0, this.led - dt); w.stadium.u.uEvent.value = this.news.light(w.stadium.u.uEvent.value, this.led > 0 && la < 0, 0, 9, dt) * (film ? 0 : 1) /* their message is about the end of the match, not about what is shown of it */; w.stadium.u.uPow.value = c.uPow.value = 1;
    this.glow = damp(this.glow, 0, 7, dt); { const g = w.post.g('uGlow'); g.value = this.glow < 0.004 ? 0 : damp(g.value, this.glow, 26, dt); /* it swells, it does not flash */ w.post.g('uGlowC').value.copy(this.glowC); }
    this.flash = damp(this.flash, 0, 9, dt); this.radial = damp(this.radial, 0, 3.6, dt); this.lines = damp(Math.min(this.lines, 0.5), 0, 4.2, dt); this.fadeT = Math.max(0, this.fadeT - dt); const G = w.post; G.g('uFlash').value = this.flash < 0.004 ? 0 : this.flash; G.g('uFlashC').value.copy(this.flashC); G.g('uRadial').value = this.radial < 0.01 ? 0 : this.radial; G.g('uLines').value = this.lines < 0.01 ? 0 : this.lines; G.g('uFade').value = this.fadeT > 0 ? smooth(0, 0.28, Math.min(this.fadeT, 0.62 - this.fadeT)) : 0; G.g('uCA').value = 0.004 + this.radial * 0.004; const hd = this.face ? A.joint(A.a[D.faceId], A.a[D.faceId].view.rig.idx.head, V3(), 0, 0.08, 0.05) : A.ball, cp = this.project(hd.x, hd.y, hd.z); G.g('uCen').value.set(clamp01(cp[0] / innerWidth), clamp01(1 - cp[1] / innerHeight)); G.g('uSat').value = replaying ? 1.2 : 1.12; G.g('uExpo').value = damp(G.g('uExpo').value, D.mode === 'play' ? 1.14 : 1, 4, dt);
    hud.focus(this.face || this.cuts.length || S.so?.stage === 'after' || D.mode === 'ref' || D.mode === 'law' ? 'cut' : D.mode === 'behind' || D.mode === 'corner' ? 'set' : ''); w.update(dt); hud.aims = help.pass; hud.update(S, home, away, (x, y, z) => this.project(x, y, z)); if (drill) this.training.shade(cp[0], cp[1]); this.aim(live);
    const pk = live && !this.face && S.phase === 'setpiece' ? S.pk : null; if (live && !drill && help.hints && S.phase === 'play' && this.hintT > 0 && !hud.aside) this.hintT -= dt; /* nobody reads it while it has stepped aside, and training must not use up the time of the next match */
    const keys = (c: Control) => (this.paused || drill /* its goals name the keys */ ? '' : pk ? (c.mate && c.man !== pk.taker && c.man !== pk.gk ? '' : pk.taker.team !== c.team ? 'gk' : pk.taker.kick ? '' : 'pk') : live && help.hints && S.phase === 'play' && this.hintT > 0 && !S.so ? (ot !== c.team ? 'def' : c.mate && S.who(own) !== c ? '' : 'att') : ''); if (two) hud.hints(S.people.all.map((c, i) => ({ pad: ctl.seats[placeOf(i, seat)]?.device === 'pad', mode: here(c) ? keys(c) : '' }))); else hud.hint(ctl.device === 'pad', keys(S.me));
    snd.update(dt, { S: this.started ? S : null, party: big ? (this.ours(this.seq!.ev.team) ? 1 : -1) : 0, hush: hush > 0, alone: D.chance }, this.face ? 0.15 : this.ts < 0.6 ? 0.35 : 1); { const pen = !!S.set && S.set.kind === 'penalty' && S.phase === 'setpiece', late = S.lastMinute && S.phase === 'play' && Math.abs(S.score[0] - S.score[1]) < 2; snd.heartbeat(dt, pen || late || (D.chance > 0.5 && S.phase === 'play'), pen ? 1 : 0.7, D.chance > 0.5 ? 0.5 : 0.82); hud.tense(late && !this.paused && !replaying && !this.face); const o = S.ball.owner, wall = !drill && !!o && o.team === 1 && S.cpu(1) && S.phase === 'play' && hypot(S.goalX(1) - o.x, o.z) < 24; this.siege = wall ? this.siege + dt : Math.max(0, this.siege - dt * 0.5); if (this.siege > 2.2 && this.led <= 0 && this.time - this.siegeT > 22) { this.siegeT = this.time; this.ledMsg(words().defend(home.name), '#101626', '#ffd257', 5); snd.boo(0.45); } }
  }
  private view(I: typeof this.idle, seat = 0) { if (this.D.relative || !ctl.bot || seat) this.grips[seat].turn(I, this.D.relative, this.D.heading()); return I; }
  private v = new THREE.Vector3();
  project(x: number, y: number, z: number): [number, number, boolean] { return onPage(this.v.set(x, y, z).project(this.w.cam), innerWidth, innerHeight); }
  /** small reticle in the goal mouth while a shot is being charged */
  private ret: HTMLElement | null = null; private retC = '';
  /** the penalty: the reticle is where the ball goes, from the whistle until he plants his foot; between the posts an arrow shows the side he leans to */
  private mark(e: HTMLElement, k: NonNullable<Sim['pk']>) {
    const S = this.S, K = k.taker.kick, shared = seat < 0 && S.manned(1), me = k.taker.team === Math.max(0, seat), who = S.who(k.taker), q = who?.charging === 'shoot' ? who.charge : 0, c = shared ? 'ret off' /* the other one looks at the same screen: only his body tells where it goes, the bar beside his name how hard */ : me ? `ret pk${q ? ' ch' : ''}${q >= SWEET[0] && q <= SWEET[1] ? ' hit' : q > 0.94 ? ' max' : ''}${K ? ' run' : ''}` : k.side ? 'ret gk' : 'ret off'; if (c !== this.retC) { this.retC = c; e.className = c; } if (shared || (!me && !k.side)) return;
    const [x, y] = this.project(k.end * F.HX, me ? rise(q || (K ? K.power : 0.5)) : 1.2, me ? k.aim * WIDE : k.side! * 2.5); e.style.transform = `translate(${x}px,${y}px)`; e.style.setProperty('--q', q.toFixed(3)); if (!me) e.style.setProperty('--f', String(k.side! * k.end));
  }
  private aim(live: boolean) {
    if (!this.ret) { this.ret = document.createElement('div'); this.ret.className = 'ret off'; this.ret.innerHTML = '<i></i>'; this.ret.style.setProperty('--s0', String(SWEET[0])); this.ret.style.setProperty('--s1', String(SWEET[1])); hud.root.appendChild(this.ret); }
    if (live && !this.face && this.S.pk && this.S.phase === 'setpiece') { this.mark(this.ret, this.S.pk); return; } if (this.retC) { this.retC = ''; this.ret.className = 'ret off'; } const S = this.S, c = S.people.all.find((c) => c.charging === 'shoot' && (seat < 0 || c.seat === seat) && (S.ball.owner === c.man || S.set?.taker === c.man)), gx = S.goalX(c?.team ?? 0), on = live && !!c && hypot(gx - c.man.x, c.man.z) < 34; this.ret.classList.toggle('off', !on); if (!on) return; this.ret.style.setProperty('--gold', PERSON[c.seat].color);
    const I = c.lastAim, az = Math.abs(I) > 0.25 ? I : 0, [x, y] = this.project(gx, lerp(0.35, 2.15, Math.pow(c.charge, 1.25)), clamp(az, -1, 1) * (F.GW - 0.45)); this.ret.style.transform = `translate(${x}px,${y}px)`;
  }
}
void boot().catch((e) => { console.error(e); hud.fail(`Yüklenemedi: ${e?.message ?? e}`); });
