// node tools/netpad.ts - a friend on another device, as far as hands go: two computers with a keyboard and a pad each, with the real Controls, Binds, Session, Sim, Rumble and key strip.
// Whoever has joined is the second person of the match and the first one at his own computer: his keys go by his man, his pad shakes for him, his strip names his own keys, and nothing of it reaches the other side.
// app.ts needs a graphics card. What it says to the controls, the motors and the strip is taken out of its text word for word, so it is the game that is tried here and not a copy of it.
// The keys themselves and two people at one computer: tools/padprofiles.ts. The connection: tools/netmatch.ts
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { Binds, type Dev } from '../src/core/binds.ts';
import { Controls } from '../src/core/input.ts';
import { Rng } from '../src/core/math.ts';
import { Rumble } from '../src/core/rumble.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Ev, type Pl } from '../src/game/types.ts';
import { Session } from '../src/net/session.ts';

registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) });
const { Hud, personAt, placeOf } = await import('../src/ui/hud.ts'), { Duel } = await import('../src/net/duel.ts');

let bad = 0; const check = (name: string, ok: boolean, info: unknown = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, head = (t: string) => console.log('\n' + t);
type Seat = 0 | 1; const SEATS: readonly Seat[] = [0, 1], P = (seat: number) => `P${seat + 1}`;

// ------------------------------------------------------------------ what app.ts says
const APP = readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8'), told = (what: string, re: RegExp) => { const m = re.exec(APP); if (!m) throw new Error(`app.ts: ${what} bulunamadı`); return m[1]; };
interface Wires { wear(): void; /** has the man of whoever sits at this place got the ball? */ ball(place: number): boolean; /** the pad that shakes for this person */ shakes(person: number): Gamepad | null; /** does his strip show pad buttons? */ onPad(c: unknown, person: number): boolean; /** the settings have been closed during a match over the net */ back(): void }
const WIRES = `const wear = () => ${told('düzen', /wear = \(\) => (ctl\.wear\(.*?\)); wear\(\)/)}; return { wear, ball: ${told('top', /ctl\.ball = (.*?); binds\.watch/)}, shakes: ${told('titreşim', /new Rumble\((.*?)\), \/\*\*/)},
  onPad: (c, i) => ${told('ipucu', /hud\.hints\(S\.people\.all\.map\(\(c, i\) => \(\{ pad: (.*?), mode:/)}, back() { ${told('ayarlar', /if \(this\.duel\.shared\) \{ (.*?) this\.repanel\(\)/)} } };`;
const wires = (game: { S: Sim; real: Sim | null }, seat: number, ctl: Controls, binds: Binds): Wires => new Function('seat', 'ctl', 'binds', 'personAt', 'placeOf', WIRES).call(game, seat, ctl, binds, personAt, placeOf);

// ------------------------------------------------------------------ a computer, and somebody at it
const pad = (index: number) => {
  const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes = [0, 0, 0, 0], shook: number[] = [];
  return { index, connected: true, mapping: 'standard', axes, buttons, /** how hard, every time */ shook, vibrationActuator: { playEffect: async (_: string, o: { strongMagnitude: number }) => { shook.push(o.strongMagnitude); } }, set(i: number | string, on: boolean) { buttons[+i].pressed = on; buttons[+i].value = +on; } };
};
class Desk {
  readonly ears: [string, (e: object) => void][] = []; readonly pad = pad(0); pads = [this.pad]; readonly B = new Binds(); readonly C: Controls;
  s!: Session; /** what Duel keeps of his buttons */ hands!: { s: Session; still: ReturnType<typeof newInput> }; w: Wires | null = null; rumble!: Rumble; readonly hz: number; next = 0; readonly post: string[] = [];
  /** done to both machines before the same step */ jobs: [number, (S: Sim) => void][] = []; /** what the people have done with their men, as this machine has it */ saw: string[] = []; /** how often the match has been given a button, by person */ got = SEATS.map(() => ({}) as Partial<Record<BtnName, number>>); private men: Pl[] = [];
  /** he looks and presses, before a picture; and what has become of it in his controls */ play: ((D: Desk) => void) | null = null; heard: ((D: Desk) => void) | null = null;
  constructor(hz = 60) { this.hz = hz; here = this; this.C = new Controls(); }
  get S() { return this.s.S!; } get tick() { return this.s.net?.tick ?? 0; } get me() { return this.S.people.all[this.s.seat]; }
  press(dev: Dev, key: string, on: boolean) { if (dev === 'pad') this.pad.set(key, on); else for (const [type, f] of this.ears) if (type === (on ? 'keydown' : 'keyup')) f({ code: key, preventDefault() {} }); }
  /** the match begins, see joined() and deal() in app.ts */
  sit() { const { C, B, s } = this; C.people = 1; C.locked = true; this.hands = { s, still: newInput() }; this.w = wires({ S: this.S, real: null }, s.seat, C, B); C.ball = this.w.ball; this.w.wear(); this.rumble = new Rumble(this.w.shakes, () => 0); }
  /** one picture, see netted() */
  picture() {
    here = this; const { s, C } = this; for (const m of this.post.splice(0)) s.receive(m); s.tick(true); if (s.stage === 'card' && !s.yes[s.seat]) s.ready(); if (!s.live) return;
    if (!this.w) this.sit(); this.play?.(this); C.poll(1 / this.hz); this.heard?.(this); Duel.prototype.sample.call(this.hands as never, C.I, false); C.used(); s.time(1 / this.hz); while (s.step(() => this.before())) this.look();
  }
  private before() { const n = this.tick; this.jobs = this.jobs.filter(([at, f]) => at !== n || (f(this.S), false)); this.men = this.S.people.all.map((c) => c.man); }
  private look() {
    const { S, saw } = this; for (const seat of SEATS) for (const k of BTNS) if (this.s.given[seat][k].pressed) this.got[seat][k] = (this.got[seat][k] ?? 0) + 1;
    for (const e of S.events) { this.rumble.hear(e, S); if (e.e !== 'kick' && e.e !== 'trick' && e.e !== 'slide') continue; const c = S.people.had(e.p) ?? S.who(e.p); if (c) saw.push(`${P(c.seat)} ${e.e === 'kick' ? e.kind : e.e}`); }
    S.people.all.forEach((c, i) => { if (c.man !== this.men[i]) saw.push(P(i) + ' man'); });
  }
}
let here: Desk; Object.assign(globalThis, { addEventListener: (type: string, f: (e: object) => void) => here.ears.push([type, f]), location: { search: '' } }); Object.defineProperty(globalThis, 'navigator', { value: { language: 'tr-TR', getGamepads: () => here.pads }, configurable: true });

/** Both of them in a match, by their places. What one of them sends the other one has with his next picture */
class Net {
  readonly desks: readonly [Desk, Desk]; private t = 0;
  constructor(hz: readonly [number, number] = [60, 60], half = 600, auto: readonly [boolean, boolean] = [false, false]) {
    this.desks = [new Desk(hz[0]), new Desk(hz[1])]; this.desks.forEach((D, i) => { const his = this.desks[1 - i]; D.next = i * 3; D.s = new Session({ host: !i, send: (m) => his.post.push(m), close() {} }, { choice: () => ({ home: 0, away: 3, lines: ['4-4-2', '4-4-2'], half, sky: 0, time: 'day', draw: 'draw' }), auto: () => auto[i], clock: () => this.t, changed() {} }); });
    this.run(() => this.desks.every((D) => D.tick > 60));
  }
  /** on with the pictures of both, each at its own pace */
  run(stop: () => boolean, most = 900) { const end = this.t + most * 1000, [a, b] = this.desks; while (!stop()) { const D = a.next <= b.next ? a : b; this.t = D.next; D.next += 1000 / D.hz; if (this.t > end || a.s.why || b.s.why) throw new Error(`maç durdu: ${a.s.why || 'süre'} ${b.s.why}`); D.picture(); } }
  steps(n: number) { const to = Math.max(...this.desks.map((D) => D.tick)) + n; this.run(() => this.desks.every((D) => D.tick >= to)); }
  /** Before the same step on both machines: 8 of this side has the ball `x` metres into the other half, or its 9 plays it to him right now; 8 of the other side stands a few steps away. Those two are the men the people play, and each has two more on his side */
  stage(side: Seat, x = 0, coming = false) {
    const at = Math.max(...this.desks.map((D) => D.tick)) + 2, f = (S: Sim) => {
      const d = S.dir[side], put = (team: number, idx: number, px: number, z: number, face: number) => { const q = S.ps[team * 11 + idx]; Object.assign(q, { off: false, x: d * px, z, vx: 0, vz: 0, face: (d * face * Math.PI) / 2, cool: 0 }); Object.assign(S.plan[q.id], { x: q.x, z, run: false }); return q; };
      S.set = null; S.setPhase('play'); S.sinceKick = 1; for (const q of S.ps) { S.resetTo(q); q.off = !!q.idx; q.x = -S.dir[q.team] * 49; q.z = 0; q.think = 1e9; } const me = put(side, 8, x, 0, 1), pal = put(side, 9, x + 12, 3, -1); put(side, 4, x - 16, -9, 1); put(1 - side, 8, x + 5, 8, -1); put(1 - side, 9, x + 10, -14, -1); put(1 - side, 4, x + 16, 16, -1);
      for (const c of S.people.all) { c.clear(); c.man = S.ps[c.team * 11 + 8]; } S.ball.lastTeam = side; if (coming) { S.putBall(pal.x - d * 0.5, pal.z); S.gain(pal); S.startKick(pal, 'pass', 0.3, -d, 0, me); } else { S.putBall(me.x + d * 0.5, 0); S.gain(me); } S.events.length = 0;
    }; for (const D of this.desks) D.jobs.push([at, f]); this.run(() => this.desks.every((D) => D.tick >= at)); this.forget();
  }
  forget() { for (const D of this.desks) { D.saw = []; D.got = SEATS.map(() => ({})); D.pad.shook.length = 0; } }
  /** what both machines have seen since then, '≠' = not the same */ get saw() { const [a, b] = this.desks.map((D) => D.saw.join(', ')); return a === b ? a : `${a} ≠ ${b}`; }
  /** a key down for n steps, and what comes of it */ push(seat: Seat, dev: Dev, key: string, n = 4, after = 20) { const D = this.desks[seat]; D.press(dev, key, true); this.steps(n); D.press(dev, key, false); this.steps(after); return this.saw; }
}
/** attack and defence on keys of their own */
const KEY: Record<Dev, Record<'trick' | 'switch' | 'pass' | 'through' | 'shoot' | 'lob' | 'tackle' | 'slide', string>> = { kb: { trick: 'KeyF', switch: 'KeyQ', pass: 'KeyS', through: 'KeyW', shoot: 'KeyD', lob: 'KeyA', tackle: 'KeyD', slide: 'KeyA' }, pad: { trick: '5', switch: '4', pass: '2', through: '3', shoot: '1', lob: '0', tackle: '1', slide: '0' } };
const apart = (B: Binds, dev: Dev) => { if (dev === 'pad') B.choose('pad', 'classic'); else { B.part('kb', true); B.assign('kb', 'trick', KEY.kb.trick); } };

// ------------------------------------------------------------------
head('1. BASILAN TUŞ KENDİ ADAMINA GÖRE');
for (const seat of SEATS) for (const dev of ['kb', 'pad'] as const) {
  const N = new Net(), D = N.desks[seat], K = KEY[dev], foe = (1 - seat) as Seat, name = `${seat ? 'katılan' : 'kuran'}, ${dev === 'kb' ? 'klavye' : 'kumanda'}`, me = P(seat); apart(D.B, dev); D.w!.wear(); N.steps(4);
  const act = (side: Seat, key: string) => { N.stage(side); return N.push(seat, dev, key); }, own = [act(seat, K.trick), act(seat, K.switch)], his = [act(foe, K.switch), act(foe, K.trick)];
  check(`${name}: top bendeyken çalım tuşu çalım, adam tuşu susar`, own[0] === `${me} trick` && !own[1], own.join(' / ') || 'hiçbir şey'); check(`${name}: top rakipteyken adam tuşu yalnız benim adamımı değiştirir, çalım tuşu susar`, his[0] === `${me} man` && !his[1], his.join(' / ') || 'hiçbir şey');
  D.B.assign(dev, 'switch', K.pass); D.w!.wear(); N.stage(seat, 0, true); N.run(() => N.desks.every((x) => !x.S.ball.owner && x.me.man.idx === 8)); const waits = D.me.onBall, came = N.push(seat, dev, K.pass, 5, 80); check(`${name}: pas yoldayken aynı tuş pastır, adam değişmez`, waits && came.startsWith(`${me} pass`), came);
  const now = act(foe, K.pass); check(`${name}: top rakipteyken o tuş adam değiştirir, pas olmaz`, now === `${me} man`, now || 'hiçbir şey');
}
{ // both press the same button in the same step, each for what is on his own screen
  const N = new Net(), [a, b] = N.desks; for (const D of N.desks) { apart(D.B, 'pad'); D.w!.wear(); } N.steps(4); N.stage(1); a.pad.set(5, true); b.pad.set(5, true); N.steps(4); const trick = N.saw; a.pad.set(5, false); b.pad.set(5, false); N.steps(20); N.stage(1); a.pad.set(4, true); b.pad.set(4, true); N.steps(20); check('ikisi birden RB, sonra ikisi birden LB: yalnız topu olan çalım atar, yalnız öteki adam değiştirir', trick === 'P2 trick' && N.saw === 'P1 man', `${trick} / ${N.saw}`); a.pad.set(4, false); b.pad.set(4, false);
}

// ------------------------------------------------------------------
head('2. TEK VE ÇİFT BASIŞ, HER KARE HIZINDA');
for (const hz of [[60, 60], [144, 30], [30, 144]] as const) for (const seat of SEATS) {
  const N = new Net(hz), D = N.desks[seat], foe = (1 - seat) as Seat, name = `${seat ? 'katılan' : 'kuran'} ${hz[seat]} Hz`, times = (k: BtnName) => N.desks.map((x) => `${x.got[seat][k] ?? 0}${x.got[foe][k] ? '!' : ''}`).join(); apart(D.B, 'pad'); apart(D.B, 'kb'); D.w!.wear(); N.steps(4);
  N.stage(seat); D.pad.set(5, true); N.steps(10); const trick = N.saw, one = times('change'); N.stage(foe); D.pad.set(4, true); N.steps(8); const man = N.saw, two = times('change'); D.pad.set(5, false); N.steps(4); const held = N.desks.every((x) => x.s.given[seat].change.down); D.pad.set(4, false); N.steps(6); const free = N.desks.every((x) => !x.s.given[seat].change.down);
  check(`${name}: RB basılıyken LB de tam bir kez sayılır, takılmaz`, trick === `${P(seat)} trick` && man === `${P(seat)} man` && one === '1,1' && two === '1,1' && held && free, `${trick}, ${man}, ${one} ve ${two}`);
  N.stage(foe); D.press('kb', KEY.kb.switch, true); D.press('kb', KEY.kb.switch, false); N.steps(12); check(`${name}: iki kare arasındaki dokunuş bir kez sayılır`, times('change') === '1,1' && N.saw === `${P(seat)} man`, times('change'));
  N.steps(14);      // the man Q has given him is no news any more when the next scene begins: see `movedAt` in control.ts. The button still goes down as soon as he has the ball
  N.stage(seat, 30); D.pad.set(1, true); N.steps(12); const both = N.desks.every((x) => x.s.given[seat].shoot.down && x.s.given[seat].tackle.down && !x.s.given[seat].pass.down); D.pad.set(1, false); N.steps(30); check(`${name}: iki anlamlı B topla yalnız şut`, both && N.saw.startsWith(`${P(seat)} shot`) && times('shoot') === '1,1', N.saw);
}

// ------------------------------------------------------------------
head('3. YÖN, ÇUBUK VE MAÇ İÇİNDE AYARLAR');
for (const seat of SEATS) {
  const N = new Net(), D = N.desks[seat], foe = (1 - seat) as Seat, name = seat ? 'katılan' : 'kuran', place = () => N.desks.map((x) => x.S.people.all.map((c) => c.man.x)); apart(D.B, 'pad'); D.B.setTilt('dead', 0.4); D.B.setTilt('full', 0.7); D.B.choose('pad', 'modern', 1); D.w!.wear(); N.steps(4);
  const runs = (go: (on: boolean) => void) => { N.stage(foe); const was = place(); go(true); N.steps(30); const now = place(); go(false); N.steps(6); return now.map((L, i) => [L[seat] - was[i][seat], Math.abs(L[foe] - was[i][foe])]); }, right = runs((on) => D.press('kb', 'ArrowRight', on)), left = runs((on) => { D.pad.axes[0] = on ? -1 : 0; });
  check(`${name}: → sağa, çubuk sola koşturur, yalnız kendi adamını, iki uçta da`, right.every(([mine, his]) => mine > 1 && his < 0.3) && left.every(([mine, his]) => mine < -1 && his < 0.3), [...right, ...left].map((x) => x.map((v) => v.toFixed(1)).join('/')).join(' '));
  const feel = () => { D.pad.axes[0] = 0.35; N.steps(4); const slow = N.desks.map((x) => x.s.given[seat].mx); D.pad.axes[0] = 0.7; N.steps(4); const fast = N.desks.map((x) => x.s.given[seat].mx); D.pad.axes[0] = 0; N.steps(4); return slow.every((v) => !v) && fast.every((v) => v === 1); }, hard = () => { N.stage(seat); return N.push(seat, 'pad', KEY.pad.pass, 26, 20).split(', ')[0]; };
  const before = feel(), long = hard(); D.w!.back(); N.steps(4); check(`${name}: çubuk ve uzun X bu bilgisayardaki P1 düzeninden`, before && long === `${P(seat)} pass`, long); const again = hard(); check(`${name}: maçta F3 kapanınca düzen, uzun pas ve ölü bölge aynı kalır`, feel() && again === `${P(seat)} pass` && !D.C.seats[0].hold && D.C.seats[0].dead === 0.4, again);
  N.stage(seat); D.pad.set(1, true); N.steps(8); D.w!.back(); N.steps(6); const loose = N.desks.every((x) => !x.s.given[seat].shoot.down); D.pad.set(1, false); N.steps(6); check(`${name}: F3 açılırken basılı kalan tuş takılı kalmaz`, loose);
}

// ------------------------------------------------------------------
head('4. TİTREŞİM VE ELİNDEKİ CİHAZ');
for (const seat of SEATS) {
  const N = new Net(), D = N.desks[seat], F = N.desks[1 - seat], name = seat ? 'katılan' : 'kuran', goal = (team: Seat) => { N.forget(); for (const x of N.desks) x.rumble.hear({ e: 'goal', team } as Ev, x.S); return [D, F].map((x) => x.pad.shook[0] ?? 0); }; for (const x of N.desks) { apart(x.B, 'pad'); x.w!.wear(); x.pad.axes[0] = 1; } N.steps(4); for (const x of N.desks) x.pad.axes[0] = 0; N.steps(4);
  const shoots = () => { N.stage(seat, 30); D.pad.set(1, true); N.steps(14); D.pad.set(1, false); N.run(() => N.desks.every((x) => x.saw.includes(`${P(seat)} shot`))); return [D, F].map((x) => x.pad.shook.length); }, shot = shoots(); check(`${name}: kendi şutu yalnız kendi kolunda`, shot[0] === 1 && !shot[1], shot.join('/')); for (const x of N.desks) x.rumble = new Rumble(x.w!.shakes, () => 1e6);
  const scored = goal(seat); for (const x of N.desks) x.rumble = new Rumble(x.w!.shakes, () => 2e6); const lost = goal((1 - seat) as Seat); check(`${name}: golü atan güçlü, yiyen hafif duyar`, scored[0] === 1 && scored[1] > 0 && scored[1] < 0.3 && lost[1] === 1 && lost[0] > 0 && lost[0] < 0.3, `${scored.join('/')} ve ${lost.join('/')}`);
  D.press('kb', 'ArrowUp', true); D.press('kb', 'ArrowUp', false); N.steps(4); check(`${name}: klavyeye geçince kolu susar, ötekininki sürer`, !D.w!.shakes(seat) && D.C.device === 'kb' && !!F.w!.shakes(1 - seat)); check(`${name}: arkadaşın kolu bu bilgisayarda aranmaz`, !D.w!.shakes(1 - seat));
}
{ // the title screen has been left at two people, and there is nothing for the second one: that is about this computer, not about the friend elsewhere
  const D = new Desk(), join = told('joined', /private joined\(t: Terms\) \{\s*([\s\S]*?)hud\.wipe\(/); D.pads = []; D.C.people = 2; D.C.poll(1 / 60); const alone = D.C.ready; if (/\bctl\.people = 1\b/.test(join)) D.C.people = 1; D.C.poll(1 / 60); check('açılışta "İki kişi" seçili kalmışsa da eksik ikinci kumanda çevrimiçi maçı duraklatmaz', !alone && D.C.ready && D.C.seats[0].kb);
  D.pads = [D.pad]; D.C.layout = 'pad+pad'; D.C.people = 2; D.C.poll(1 / 60); const without = !D.C.seats[0].kb; D.C.people = 1; D.C.poll(1 / 60); check('iki kumanda düzeninden gelince de klavye ve kumanda birlikte onun', without && D.C.seats[0].kb && D.C.seats[0].pad === 0 && D.C.seats[1].pad < 0);
}

// ------------------------------------------------------------------
head('5. TUŞ ŞERİDİ');
{
  class El { cls = new Set<string>(); style: Record<string, unknown> = { setProperty() {} }; dataset: Record<string, string> = {}; textContent = ''; innerHTML = ''; private kids = new Map<string, El>(); get className() { return [...this.cls].join(' '); } set className(x) { this.cls = new Set(x.split(' ').filter(Boolean)); } get classList() { const c = this.cls; return { add: (x: string) => c.add(x), remove: (x: string) => c.delete(x), contains: (x: string) => c.has(x), toggle: (x: string, on = !c.has(x)) => (on ? c.add(x) : c.delete(x)) }; } querySelector(s: string): El { if (!this.kids.has(s)) this.kids.set(s, new El()); return this.kids.get(s)!; } querySelectorAll() { return [new El(), new El()]; } get firstElementChild() { return this.querySelector('>'); } get lastElementChild() { return this.querySelector('<'); } appendChild(e: El) { return e; } }
  Object.assign(globalThis, { document: { createElement: () => new El() } }); const plain = (t: string) => t.replace(/<\/kbd>/g, ']').replace(/<kbd>/g, '[').replace(/<[^>]+>/g, ' ').replace(/ +/g, ' ').trim();
  /** what stands on the strip of this one; `run` = whose man could let a pass run on */ const strip = (C: Controls, B: Binds, S: Sim, w: Wires, seat: number, mode: 'att' | 'def', run = -1) => { const hud = new Hud(new El() as unknown as HTMLElement, B), my = hud as unknown as { ht: El; offer: { seat: number } }; hud.seat = seat; hud.people('versus'); my.offer.seat = run; hud.hints(S.people.all.map((c, i) => ({ pad: w.onPad(c, i), mode: seat < 0 || c.seat === seat ? mode : '' }))); return plain(my.ht.innerHTML); };
  for (const seat of SEATS) {
    const N = new Net(), D = N.desks[seat], name = seat ? 'katılan' : 'kuran'; apart(D.B, 'pad'); apart(D.B, 'kb'); D.B.choose('pad', 'modern', 1); D.B.put('pad', 'change', '7', 1); D.B.put('pad', 'dummy', '10', 1); D.w!.wear(); D.pad.axes[0] = 1; N.steps(4); D.pad.axes[0] = 0; N.steps(4); const say = (mode: 'att' | 'def', run?: number) => strip(D.C, D.B, D.S, D.w!, seat, mode, run), att = say('att'), def = say('def'), chip = say('att', seat);
    check(`${name}: kumandada kendi P1 düzeni yazar, ayrı duran P2 düzeni değil`, att === `${P(seat)} [X]Pas [Y]Ara pası [B]Şut [A]Orta [RB]Çalım [RT]Depar` && def === `${P(seat)} [B]Bas, omuz at [A]Kay [LB]Oyuncu değiştir [RT]Depar`, `${att} · ${def}`); check(`${name}: arkaya bırakma da kendi tuşuyla, arkadaşınki yazılmaz`, chip.includes(`${P(seat)} [R3]Pas gelirken`) && !say('att', 1 - seat).includes('Pas gelirken'), chip);
    D.press('kb', 'ArrowUp', true); D.press('kb', 'ArrowUp', false); N.steps(2); const kb = say('att') + ' · ' + say('def'); check(`${name}: klavyeye dokununca klavyesi yazar`, /\[S\]Pas .*\[F\]Çalım .* · .*\[Q\]Oyuncu/.test(kb), kb);
    // the button that is named is the one that does it
    const does = (key: string, side: Seat) => { N.stage(side); return N.push(seat, 'pad', key); }; check(`${name}: şeritte yazan tuş sahada o işi yapar`, does('5', seat) === `${P(seat)} trick` && does('4', (1 - seat) as Seat) === `${P(seat)} man`);
  }
}

// ------------------------------------------------------------------
head('6. AYNI BİLGİSAYARDA HER ŞEY YERİNDE');
{
  const table = [-1, 0, 1].map((seat) => [0, 1].map((n) => `${personAt?.(n, seat)}${placeOf?.(n, seat)}`).join()); check('yerler: herkes buradayken bire bir, çevrimiçi yalnız birinci yer dolu', table.join(' ') === '00,11 00,-1-1 1-1,-10', table.join(' '));
  for (const [name, seats] of [['tek kişi', [0]], ['karşılıklı', [0, 1]], ['aynı takım', [0, 0]]] as const) {
    const S = new Sim({ half: 600, difficulty: 0.76, seed: 11, human: true, seats }, [0.8, 0.8]), D = new Desk(), { C, B } = D, q = pad(1), two = seats.length > 1; C.people = two ? 2 : 1; C.layout = 'pad+pad'; D.pads = [D.pad, q]; B.choose('pad', 'classic', 1); const w = wires({ S, real: null }, -1, C, B); w.wear(); D.pad.axes[0] = 1; C.poll(1 / 60); S.set = null; S.setPhase('play'); const off: string[] = [];
    S.people.all.forEach((c, i) => { c.man = S.ps[c.team * 11 + 5 + i]; }); S.people.all.forEach((c, i) => { S.ball.owner = c.man; S.people.all.forEach((_, n) => { if (w.ball(n) !== (n === i)) off.push(`${P(n)} top`); }); if (w.shakes(i) !== (C.seats[i].pad ? q : D.pad) as unknown) off.push(`${P(i)} kol`); if (!w.onPad(c, i)) off.push(`${P(i)} ipucu`); if (C.seats[i].padMap !== B.fit(i).map) off.push(`${P(i)} düzen`); }); check(`${name}: top, kol, ipucu ve düzen herkesin kendisinin`, !off.length && w.ball(1) === (two && S.ball.owner === S.people.all[1].man), off.join());
  }
  const S = new Sim({ half: 600, difficulty: 0.76, seed: 11, human: true, seats: [0, 1] }, [0.8, 0.8]), T = new Sim({ half: 600, difficulty: 0.76, seed: 11, human: true, seats: [0, 1] }, [0.8, 0.8]), D = new Desk(); for (const X of [S, T]) { X.set = null; X.setPhase('play'); } S.ball.owner = S.people.all[0].man; T.ball.owner = T.people.all[1].man; check('gol kopyadan gösterilirken tuşlar gerçek maça bakar', wires({ S, real: T }, 1, D.C, D.B).ball(0) && !wires({ S: T, real: S }, 1, D.C, D.B).ball(0));
}

// ------------------------------------------------------------------
head('7. HER İŞ SAHADA, İKİ DÜZENDE');
/** What everybody has to be able to do, as it is seen on the pitch, and what his key for it means. Every match has dice of its own and may never give him the chance (session.ts): here he gets it every time, whatever the dice say */
const JOBS = [['pass', 'pass'], ['through', 'through'], ['shot', 'shoot'], ['trick', 'trick'], ['slide', 'slide'], ['man', 'switch']] as const;
for (const own of [false, true]) {
  const N = new Net(); if (own) for (const D of N.desks) { apart(D.B, 'kb'); D.B.choose('pad', 'modern'); D.w!.wear(); } N.steps(4);
  for (const dev of ['kb', 'pad'] as const) for (const seat of SEATS) {
    const me = P(seat), did = JOBS.map(([job, act]) => {
      const { key, hold } = N.desks[seat].B.find(dev, act), guards = act === 'slide' || act === 'switch'; N.stage((guards ? 1 - seat : seat) as Seat, act === 'shoot' ? 30 : 0); N.steps(14);      // he has to have seen it first: see BLIND in control.ts
      const came = N.push(seat, dev, key, hold ? 24 : act === 'shoot' ? 12 : 4, 40), want = `${me} ${job}${act === 'pass' || act === 'through' ? `, ${me} man` : ''}`; return { ok: came === want, text: `${key}${hold ? ' basılı' : ''} → ${came || 'hiçbir şey'}` };      // with a pass he goes on as the one it is for
    });
    check(`${me}, ${dev === 'kb' ? 'klavye' : 'kumanda'}, ${!own ? 'varsayılan' : dev === 'kb' ? 'ayrı tuşlar' : 'modern'}: altı işi de kendi tuşuyla yapar, iki uçta aynı`, did.every((x) => x.ok), did.map((x) => x.text).join(' · '));
  }
}

// ------------------------------------------------------------------
head('8. BÜTÜN MAÇ, İKİ CİHAZ');
/** Runs to the goal or after the ball and presses what makes sense, now and then what does not. `wrong` = a press that did not mean what his own screen says, whatever the key; `presses` = those for the trick or for another man */
const player = (seed: number, dev: Dev, tally: { wrong: number; presses: number }) => {
  const R = new Rng(seed), K = KEY[dev]; let key: keyof typeof K | '' = '', left = 40, turn = 0, fresh = false, ball = false, way: string[] = []; return {
    play: (D: Desk) => {
      const S = D.S, me = D.me.man, own = S.ball.owner === me, x = (own ? S.goalX(me.team) : S.ball.x) - me.x, z = own ? -me.z : S.ball.z - me.z, l = Math.hypot(x, z) || 1, step = 60 / D.hz; ball = D.me.onBall; fresh = false;
      if ((turn -= step) < 0) { turn = 12; if (dev === 'pad') { D.pad.axes[0] = x / l; D.pad.axes[1] = z / l; } else { const to = [Math.abs(x) > l * 0.38 ? (x > 0 ? 'ArrowRight' : 'ArrowLeft') : '', Math.abs(z) > l * 0.38 ? (z > 0 ? 'ArrowDown' : 'ArrowUp') : ''].filter(Boolean); for (const k of way) if (!to.includes(k)) D.press('kb', k, false); for (const k of to) if (!way.includes(k)) D.press('kb', k, true); way = to; } }
      if ((left -= step) >= 0) return; if (key) { D.press(dev, K[key], false); key = ''; left = R.int(8, 30); return; } key = R.chance(0.1) ? R.pick(['trick', 'switch'] as const) : own ? (l < 24 ? 'shoot' : R.pick(['pass', 'pass', 'through', 'lob', 'trick'] as const)) : R.pick(['tackle', 'slide', 'switch', 'switch'] as const); left = key === 'shoot' ? R.int(16, 28) : R.int(4, 14); D.press(dev, K[key], true); fresh = true;
    },
    heard: (D: Desk) => { if (!fresh || !key) return; const two = key === 'trick' || key === 'switch', I = D.C.I; if (two) tally.presses++; if (I.change.pressed !== (two && (key === 'trick' ? ball : !ball)) || (key !== 'trick' && key !== 'switch' && !I[key].pressed)) tally.wrong++; },
  };
};
for (const [devs, hz, n] of [[['kb', 'pad'], [60, 144], 3], [['pad', 'kb'], [144, 60], 8]] as [[Dev, Dev], [number, number], number][]) {
  const N = new Net(hz, 60, [true, false]), tally = SEATS.map(() => ({ wrong: 0, presses: 0 })); N.desks.forEach((D, i) => { apart(D.B, devs[i]); D.w!.wear(); Object.assign(D, player(n + i, devs[i], tally[i])); }); N.forget(); const auto = N.desks.map((D) => D.S.people.all.map((c) => c.auto).join()); N.run(() => N.desks.every((D) => D.s.stage === 'over'));
  const [a, b] = N.desks, name = devs.map((d) => (d === 'kb' ? 'klavye' : 'kumanda')).join(' - '); check(`${name}: maç biter, iki uçta aynı olaylar ve sonuç, otomatik seçim kişiye özel`, a.s.settled && b.s.settled && !N.saw.includes('≠') && a.S.score.join() === b.S.score.join() && auto.every((t) => t === 'true,false'), `${a.S.score.join('-')}, ${a.tick} adım`);
  for (const seat of SEATS) { const did = new Set(a.saw.filter((t) => t.startsWith(P(seat))).map((t) => t.slice(3))), { wrong, presses } = tally[seat]; check(`${name}: ${P(seat)} her tuşu kendi ekranına göre anlam kazanır ve sahaya ulaşır`, !wrong && presses > 20 && did.has('man'), `${presses} basışta ${wrong} yanlış, ${[...did].join(' ')}`); }      // which of the jobs come up is up to the dice: all of them are in 7
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
