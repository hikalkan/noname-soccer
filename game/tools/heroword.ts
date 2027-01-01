// node --experimental-transform-types tools/heroword.ts [maç] - GOOOL! yazısı ne zaman gelir, nerede durur: ağ planı tertemiz kalır, yazı golcünün planıyla gelir, sonraki plandan önce gider, hiçbir karede yüzüne çıkmaz. Aynı tohumla hep aynı sonuç
// 1. sıra: bütün gösteri türleri (tekrar ve sinematik açık/kapalı, özel, kendi kalesine), geçme tuşu, app.ts'nin bağlantıları
// 2. giriş ve boy: gerçek Hud, iki dilin bütün gol sözleri, büyük ve küçük pencereler
// 3. yüz: gerçek maçların golleri, gerçek kamera, her sevinç, yerde yatan golcü; yazının yeri hud.css'teki sayılardan
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import * as THREE from 'three';
import { DEG, hypot, Rng } from '../src/core/math.ts';
import type { Clock } from '../src/game/actors.ts';
import { Director } from '../src/game/director.ts';
import { feeling, Party, REACH, Show, type Cue, type Goal } from '../src/game/highlight.ts';
import { Sim } from '../src/game/sim.ts';
import { STYLES } from '../src/game/styles.ts';
import { BTNS, newInput, type Input, type Pl } from '../src/game/types.ts';
import { AT, CHANNELS, unpack } from '../src/player/face.ts';
import { Rig } from '../src/player/pose.ts';
import { words } from '../src/ui/match-words.ts';

const T0 = Date.now(), DT = 1 / 60, MATCHES = +(process.argv[2] ?? 14), G = globalThis as any, V3 = THREE.Vector3, IDLE = newInput(); type V = THREE.Vector3; let dice = new Rng(1), bad = 0; Math.random = () => dice.next();
const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); }, r1 = (x: number) => x.toFixed(1), r2 = (x: number) => x.toFixed(2), text = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8');
const app = text('../src/app.ts'), css = text('../src/ui/hud.css'), find = (s: string, re: RegExp) => { const m = s.match(re); if (!m) throw Error('bulunamadı: ' + re); return m.slice(1).map(Number); };

// ------------------------------------------------------------------ 1
console.log('\n1. NE ZAMAN');
{
  const run = (big: boolean, own: boolean, replay: boolean, cinema: boolean, skip = Infinity) => { const h = new Show(big, own, { replay, cinema }), L: [number, Cue][] = []; for (let i = 1; i < 900; i++) { if (i * DT >= skip) h.press('Enter'); const c = h.step(DT); if (c) L.push([i * DT, c]); if (c === 'tape' || c === 'end') break; } return L; }, B = [false, true], all = B.flatMap((big) => B.flatMap((own) => B.flatMap((replay) => B.map((cinema) => [big, own, replay, cinema] as const))));
  const seen = all.map((k) => { const L = run(...k), on = L.findIndex(([, c]) => c === 'hero'), off = L.findIndex(([, c], i) => i > on && c !== 'hero'), next = L.find(([, c], i) => i > on && /react|tape|end/.test(c))!; return { heroes: L.filter(([, c]) => c === 'hero').length, leaves: L[off]?.[1], on: L[on]?.[0], stays: L[off]?.[0] - L[on]?.[0], spare: next[0] - L[off]?.[0] }; }), least = (k: 'on' | 'stays' | 'spare') => Math.min(...seen.map((s) => s[k]));
  check('golcünün planı her türde bir kez gelir', seen.every((s) => s.heroes === 1), `${seen.length} tür`); check('ağ planı yazısız: yazı en erken', least('on') > 1.15, `${r2(least('on'))} sn`);
  check('en kısa planda da okunacak kadar kalır', least('stays') > 1.1, `en az ${r2(least('stays'))} sn`); check('sonraki plan gelmeden gitmiş olur', seen.every((s) => /quiet|cast/.test(s.leaves!)) && least('spare') > 0.3 - 1.5 * DT, `en az ${r2(least('spare'))} sn önce çekilir, çıkışı 0.3 sn`);
  check('golcüden önce geçilirse hiç gelmez', all.every((k) => [0.1, 0.6, 1].every((t) => !run(...k, t).some(([, c]) => c === 'hero'))));
  check('app.ts: yazı kamerayla aynı adımda gelir, başka yerde çağrılmaz', app.includes("D.cut('hero'); q.word();") && app.split('q.word()').length === 2 && app.split('hud.goal(').length === 3 /* and the champions */); check("app.ts: 'quiet' ve 'cast' onu gönderir", /case 'quiet': hud\.goalOff\(\)/.test(app) && /case 'cast': \{ hud\.goalOff\(\)/.test(app)); check('kupa yazısı eskisi gibi büyük başlar, sonra küçülür', /hud\.goal\(words\(\)\.champion,[^;]*home\.kit\.accent\);/.test(app) && app.split('hud.goalLow(').length === 2);
}

// ------------------------------------------------------------------ the real Actors with real bones, without skin and canvas, as in heroface.ts, and a page made of cardboard for the real Hud, as in highlights.mjs
const BONES = Object.fromEntries(['player', 'keeper'].map((n) => [n, JSON.parse(text(`../public/assets/${n}.json`)).bones]));
G.__view = (look: any) => { const root = new THREE.Group(), ch = new Float32Array(CHANNELS.length); root.scale.set(look.height * look.bulk, look.height, look.height * look.bulk); return { look, root, rig: new Rig(BONES[look.keeper ? 'keeper' : 'player']), u: { uSway: { value: new V3() }, uFlap: { value: 0 }, uDirt: { value: 0 } }, nod: 0, tilt: 0, setLod() {}, express(v: any, o: number) { unpack(v, o, ch); this.nod = ch[AT.nod]; this.tilt = ch[AT.tilt]; } }; };
class El {
  cls = new Set<string>(); style: any = { setProperty() {} }; dataset: any = {}; kids = new Map<string, El>(); innerHTML = '';
  get className() { return [...this.cls].join(' '); } set className(x: string) { this.cls = new Set(x.split(' ').filter(Boolean)); }
  get classList() { const c = this.cls; return { add: (x: string) => c.add(x), remove: (x: string) => c.delete(x), contains: (x: string) => c.has(x), toggle: (x: string, on = !c.has(x)) => (on ? c.add(x) : c.delete(x)) }; }
  querySelector(s: string) { if (!this.kids.has(s)) this.kids.set(s, new El()); return this.kids.get(s)!; } querySelectorAll() { return [new El(), new El()]; } get firstElementChild() { return this.querySelector('>'); } get lastElementChild() { return this.querySelector('<'); }
  appendChild(e: El) { return e; } getContext() { return { fillRect() {} }; } getAnimations() { return []; } animate() { return {}; } getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0 }; }
}
G.document = { createElement: () => new El() }; G.window = G; G.innerWidth = 1440; G.innerHeight = 810; G.devicePixelRatio = 1;
registerHooks({ resolve: (s, c, next) => (s.endsWith('/player/view.ts') ? { url: 'stub:view', shortCircuit: true } : s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)), load: (u, c, next) => (u === 'stub:view' ? { format: 'module', shortCircuit: true, source: 'export const HAIRS = []; export class PlayerView { constructor(kit, look) { return globalThis.__view(look); } }' } : next(u, c)) });
const { Actors, blow, pass } = await import('../src/game/actors.ts'), { Hud } = await import('../src/ui/hud.ts'), BOT = text('./bot.js'), TEAM: any = { name: 'X', skin: Array(11).fill(0), boots: Array(7).fill('#fff'), players: Array(11).fill(''), kit: {}, gk: {} };

// ------------------------------------------------------------------ where the word stands, by the numbers of hud.css. All in hundredths of the height of the picture, x from its middle to the right
type Side = 'up' | 'down';
const RULE = Object.fromEntries((['up', 'down'] as const).map((s) => [s, find(css, new RegExp(`\\.gl\\.${s}\\{--y:(\\d+)%;--d:-?1;--s:min\\(([.\\d]+)vh,(\\d+)vh/var\\(--n\\),(\\d+)vw/var\\(--n\\)\\)\\}`))])) as Record<Side, number[]>, [NARROW] = find(css, /@media \(max-aspect-ratio:1\/1\),\(max-height:480px\)\{\.gl\.up\{--y:(\d+)%\}\}/), [STRIPE] = find(css, /\.st\{top:calc\(var\(--y\) - var\(--s\)\*([.\d]+)\)/), [LEAN] = find(css, /\.gl \.w\{[^}]*rotate\(-(\d+)deg\)/), [KICK] = find(css, /animation-name:kick,wob;animation-duration:([.\d]+)s/), [OVER, GROWS] = find(css, /@keyframes kick\{.*60%\{transform:translateY\(calc\(var\(--d\)\*-([.\d]+)em\)\) scale\(([.\d]+)\)/);
const WORDS = [...new Set((['tr', 'en'] as const).flatMap((l) => { const T = words(l); return [T.goal, T.screamer, T.own]; }))], size = (side: Side, n: number, aspect: number) => { const [, h, a, w] = RULE[side]; return Math.min(h, a / n, (w * aspect) / n); };
/** the edge of it that looks to his face. A capital of Anton is 0.87 em high, the dot of an İ stands 0.2 em over that; stripes, swing of the letters and the overshoot of their entrance included */
const edge = (side: Side, w: string, aspect: number, x: number) => { const s = size(side, [...w].length, aspect), [y] = side === 'up' && aspect <= 1 ? [NARROW] : RULE[side], caps = 0.44 * GROWS + OVER; return (side === 'down' ? y - s * Math.max(STRIPE, caps, /[İÖÜ]/.test(w) ? 0.68 : 0) : y + s * caps) - x * Math.tan(LEAN * DEG); };
/** how much room there is between his face and any of these words, from its brow to its chin. Below 0 = one of them is on it */
const room = (side: Side, aspect: number, x: number, brow: number, chin: number) => Math.min(...WORDS.map((w) => (side === 'down' ? edge(side, w, aspect, x) - chin : brow - edge(side, w, aspect, x))));

// ------------------------------------------------------------------ 2
console.log('\n2. GİRİŞ VE BOY');
{
  const hud = new Hud(new El() as any) as any, delays = (w: string, side: '' | Side) => { hud.goal(w, 'RÜZGAR', "45'", '#c5081c', '#ffc531', side); return [...(hud.gl.innerHTML as string).matchAll(/<span style="animation-delay:([\d.]+)s/g)].map((m) => +m[1]); }, last = WORDS.map((w) => Math.max(...delays(w, 'down')) + KICK), [plate, late] = find(css, /max-width:94vw;[^}]*animation-duration:([.\d]+)s;animation-delay:([.\d]+)s/);
  check('kısa ya da uzun, her söz aynı hızda yerine oturur', last.every((t) => t < 0.62) && plate + late < 0.62, WORDS.map((w, i) => `${w} ${r2(last[i])}`).join(', ') + ` sn, isim ${r2(plate + late)} sn`);
  delays(WORDS[0], 'up'); const up = hud.gl.className; delays(WORDS[0], 'down'); const down = hud.gl.className, cup = delays(words('tr').champion, ''); check('yan sınıfla gelir, kupa yazısı sınıfsız ve eski ritminde', up === 'gl up' && down === 'gl down' && hud.gl.className === 'gl' && cup.every((d, i) => Math.abs(d - 0.12 - i * 0.05) < 0.006));
  const PAGES = [[1920, 1080], [2560, 1080], [1024, 768], [640, 480], [667, 375], [375, 667]], tight: string[] = []; let small = 1e9; for (const [W, H] of PAGES) for (const side of ['up', 'down'] as const) for (const w of WORDS) { const n = [...w].length, px = (size(side, n, W / H) * H) / 100; small = Math.min(small, px); if (n * 0.5 * px > W * (side === 'up' ? 0.501 : 0.94)) tight.push(`${w} ${W}x${H} ${side}`); } check('her pencereye sığar ve büyük kalır', !tight.length && small > 24, tight.join(', ') || `${PAGES.length} pencere, en küçük harf ${Math.round(small)} px`);
}

// ------------------------------------------------------------------ 3
console.log('\n3. YÜZÜ');
const LOW = find(app, /const LOW = ([\d.]+);/)[0], VIEWS: [string, number][] = [['16:9', 16 / 9], ['21:9', 21 / 9], ['4:3', 4 / 3], ['9:16', 9 / 16]], JOYS = ['kneeslide', 'belly', 'backflip', 'roar', 'fistpump', 'badge', 'ears', 'clapup'], CASES: { score: [number, number]; down: number; pal?: boolean; dist?: number }[] = [{ score: [1, 0], down: 0 }, { score: [2, 1], down: 1, pal: true }, { score: [1, 1], down: 1 }, { score: [1, 0], down: 0, dist: 25 }, { score: [1, 3], down: 3, pal: true }];
/** one goal in one window: how near the word gets to his face, when and what he is doing then, and how near it would have been on the other side */
interface Seen { view: string; clip: string; side: Side; lies: boolean; /** when the word comes he is up and celebrates */ free: boolean; room: number; other: number; note: string; n: number }
const SEEN: Seen[] = [], near = (q: { x: number; z: number }, L: Pl[]) => L.filter((p) => p.idx && !p.off).sort((a, b) => hypot(a.x - q.x, a.z - q.z) - hypot(b.x - q.x, b.z - q.z));
/** the nth goal, told as app.ts tells it, as long as the word is up */
function film(S: Sim, A: any, eyes: { cam: THREE.PerspectiveCamera; D: Director }[], e: Goal, n: number) {
  const { score, down, pal: helped, dist = 11 } = CASES[n % CASES.length], hero = e.by.team === e.team && e.by.idx ? e.by : S.mates(e.team)[9], mood = feeling({ team: e.team, own: false }, S, down), clip = /hurry|solace/.test(mood) ? ['p_fist', 'g_clap'][n % 2] : JOYS[n % JOYS.length], pal = helped ? near(hero, S.mates(e.team)).filter((p) => p !== hero)[n % 4] : null, lies = n % 6 === 5; S.shotFrom = dist; S.lastShot = { by: hero, t: S.now };
  if (lies) { S.resetTo(hero); Object.assign(hero, { state: 'down', clip: 'fall', t: 0.2, lock: 1.28, hurt: 0, blow: null }); } // brought down as he struck it
  const party = new Party(S, hero, e.team, Math.sign(S.ball.x), clip, '', { pal, mood, unlucky: null }), show = new Show(n % 2 > 0, false), C: Clock = { acc: 0, ts: 1, tsWant: 0.3, stop: 0.13, slow: 1.1, due: DT }, a = A.a[hero.id], J = (y = 0, z = 0): V => A.joint(a, a.view.rig.idx.head, new V3(), 0, y, z); A.party = party; let side: Side | null = null, L: Seen[] = [], t = 0;
  for (let i = 0; i < 400; i++) {
    let sdt = pass(C, DT); C.acc += sdt; while (C.acc >= DT) { C.acc -= DT; const q = C.stop; A.prev(); party.step(DT); S.step(DT, IDLE); S.events.length = 0; sdt -= blow(C, q); } A.update(sdt, C.acc * 60, eyes[0].cam, i * DT, 900); const cue = show.step(DT); if (cue === 'quiet' || cue === 'cast') break;
    if (cue === 'hero') { side = party.clip === 'belly' || J().y < LOW ? 'up' : 'down'; L = VIEWS.map(([view]) => ({ view, clip, side: side!, lies, free: hero.state === 'emote', room: 1e9, other: 1e9, note: '', n: 0 })); for (const { D } of eyes) { D.heroId = hero.id; D.heroSide = party.side; D.top = REACH[party.clip] ?? 0; D.cut('hero'); } } if (!side) continue;
    t += DT; const c = J(0.08), nose = J(0.08, 0.12); eyes.forEach(({ cam, D }, v) => {
      D.update(DT, S, i * DT, C.ts); const aspect = VIEWS[v][1], P = [nose.clone(), c.clone().setY(c.y + 0.08), c.clone().setY(c.y - 0.1)].map((p) => p.project(cam)) /* from the forehead to the chin */; if (P.some((p) => p.z > 1)) return; const Y = P.map((p) => 50 - 50 * p.y), x = P[1].x * 50 * aspect, s = L[v], brow = Math.min(...Y), chin = Math.max(...Y), free = room(side!, aspect, x, brow, chin); s.n++; s.other = Math.min(s.other, room(side === 'up' ? 'down' : 'up', aspect, x, brow, chin)); if (free < s.room) { s.room = free; s.note = `${r2(t)} sn, ${hero.clip || 'koşu'}, yüz %${r1(brow)}-${r1(chin)}, x ${r1(x)}`; }
    });
  }
  A.party = null; SEEN.push(...L);
}
/** match g, played by bot.js, as in heroface.ts */
function match(g: number, first: number): number {
  dice = new Rng(4100 + g); const foe = 1 + (g % 4), S = new Sim({ half: 80, difficulty: 0.76, seed: 910 + g * 7, human: true, style: STYLES[foe] }, [0.86, [0, 0.8, 0.76, 0.78, 0.76][foe]]), A = new Actors(S, TEAM, TEAM) as any, I = newInput(), game = (G.__game = { S, ctl: {} as { bot?: (I: Input) => void } }); (0, eval)(BOT); S.setPhase('kickoff');
  const luck = dice; dice = new Rng(9); const eyes = VIEWS.map(([, aspect]) => { const cam = new THREE.PerspectiveCamera(40, aspect, 0.1, 300); return { cam, D: new Director({ cam, post: { setDof() {} }, focusShadows() {} } as any, A) }; }); dice = luck; let on = false, n = 0;
  for (let t = 0; t < 60 * 400 && S.phase !== 'full' && !S.so; t++) {
    if (S.ball.shot && !on) A.sync(true); on = !!S.ball.shot; A.prev(); game.ctl.bot!(I); S.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false; if (on) A.update(DT, 1, eyes[0].cam, t * DT, 900); const e = S.events.find((e) => e.e === 'goal'); S.events.length = 0;
    if (e?.e === 'goal') { const { shotFrom, lastShot } = S, was = [...S.score], { score } = CASES[(first + n) % CASES.length]; S.score[e.team] = score[0]; S.score[1 - e.team] = score[1]; film(S, A, eyes, e, first + n); S.shotFrom = shotFrom; S.lastShot = lastShot; S.score[0] = was[0]; S.score[1] = was[1]; S.afterGoal((1 - e.team) as 0 | 1); on = false; n++; }
    if (S.phase === 'half') { if (S.next === 'shootout') break; S.nextHalf(); on = false; }
  }
  return n;
}
let goals = 0; for (let g = 0; g < MATCHES; g++) goals += match(g, goals);
check('yeterince örnek: her sevinç, iki yer, yerde yatanlar', goals > 15 && JOYS.every((c) => SEEN.some((s) => s.clip === c)) && SEEN.some((s) => s.lies && s.clip !== 'belly') && SEEN.every((s) => s.n > 60), `${MATCHES} maç, ${goals} gol, ${VIEWS.length} pencere`);
for (const [view] of VIEWS) { const L = SEEN.filter((s) => s.view === view).sort((a, b) => a.room - b.room), w = L[0]; check(`${view}: yazı hiçbir karede yüzüne çıkmaz`, !!w && w.room > 0, w && `en yakın yüzde ${r1(w.room)} (${w.clip}${w.lies ? ', yerden' : ''}, ${w.side}: ${w.note})`); }
{ const low = SEEN.filter((s) => s.side === 'up'), over = low.filter((s) => s.other < 0); check('üstte durması boşuna değil: altta kalsa yüzünü kapatırdı', over.length > low.length * 0.3, `${low.length} çekimin ${over.length}'inde`); check('ayakta sevinen golcüde hep altta', SEEN.every((s) => s.side === 'down' || s.clip === 'belly' || !s.free),`${SEEN.length - low.length} çekim altta, ${low.length} üstte`); }
console.log(`\n${bad ? bad + ' HATA' : 'HEPSİ GEÇTİ'} · ${((Date.now() - T0) / 1000).toFixed(0)} sn`); process.exitCode = bad ? 1 : 0;
