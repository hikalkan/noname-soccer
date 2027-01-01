// node tools/keepernotice.ts [corners] - the keeper who goes up for the last corner (src/game/lastcorner.ts), as the HUD tells it. The same in Chrome has to be looked at: here nobody sees where a word stands
// 1. the ribbon while the corner is awaited: both sides, both ends, both flags, whoever plays, in both languages, and gone in the very picture the ball is struck in  2. when it has to keep quiet
// 3. what else happens meanwhile: a pause, another language, another line in the same place, a corner that goes to the other side  4. whose goal is called the keeper's: real ones out of real corners, and those that only look like one
// 5. the same ribbon when it says who takes a set piece, and the name over whoever has just struck a free kick, as long as it is seen from behind
// Limits are written here on purpose, not imported from the game. The exit code is 1 when one of them is broken.
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { LANGS, setLang } from '../src/core/lang.ts';
import { F } from '../src/game/field.ts';
import type { Side } from '../src/game/people.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput, type Ev, type Input, type Pl, type SetKind } from '../src/game/types.ts';
import { copy } from '../src/net/flow.ts';
import { words } from '../src/ui/match-words.ts';

/** he scores from about one corner in forty-five: with four hundred of them there are nine goals for two teams at two ends, and every third or fourth time one of the four gets none of them by mere luck */
const CORNERS = +(process.argv[2] ?? 1400), DT = 1 / 60, IDLE = newInput(), SIDES: readonly Side[] = [0, 1], ENDS = [1, -1] as const;
let bad = 0; const ok = (name: string, good: boolean, note: unknown = '') => { if (!good) bad++; console.log(`  ${good ? '✓' : '✗ HATA'} ${name.padEnd(66)} ${note}`); }, head = (text: string) => console.log(`\n${text}`);

// ------------------------------------------------------------------ the HUD on a page made of cardboard, as in tools/languages.ts, with a clock that only runs when it is told to
registerHooks({ resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)) });
class El {
  cls = new Set<string>(); style: Record<string, unknown> = { setProperty() {} }; dataset: Record<string, string> = {}; textContent = ''; /** how often it has been written anew */ writes = 0; private html = ''; private found = new Map<string, El>();
  get innerHTML() { return this.html; } set innerHTML(x) { this.html = x; this.writes++; }
  get className() { return [...this.cls].join(' '); } set className(x) { this.cls = new Set(x.split(' ').filter(Boolean)); } get classList() { const c = this.cls; return { add: (x: string) => c.add(x), remove: (x: string) => c.delete(x), contains: (x: string) => c.has(x), toggle: (x: string, on = !c.has(x)) => (on ? c.add(x) : c.delete(x)) }; }
  querySelector(s: string): El { if (!this.found.has(s)) this.found.set(s, new El()); return this.found.get(s)!; } querySelectorAll() { return [new El(), new El()]; } get firstElementChild() { return this.querySelector('>'); } get lastElementChild() { return this.querySelector('<'); } appendChild(e: El) { return e; }
  getAnimations() { return []; } animate() { return {}; } getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0 }; }
}
let now = 0, id = 0; const timers = new Map<number, { at: number; f: () => void }>(), pass = (ms: number) => { now += ms; for (const [k, t] of timers) if (t.at <= now) { timers.delete(k); t.f(); } };
Object.assign(globalThis, { document: { createElement: () => new El() }, innerWidth: 1600, innerHeight: 900, devicePixelRatio: 1, window: { setTimeout: (f: () => void, ms: number) => { timers.set(++id, { at: now + ms, f }); return id; } }, clearTimeout: (k: number) => void timers.delete(k) });
const { Hud, keeperScored, PERSON } = await import('../src/ui/hud.ts'), { TEAMS } = await import('../src/player/kit.ts');

// ------------------------------------------------------------------ a match one goal short with a corner to come, and what app.ts writes into the same ribbon
const WHO = { bilgisayar: null, 'tek kişi': [0], karşılıklı: [0, 1], 'yan yana': [0, 0] } as const satisfies Record<string, readonly Side[] | null>; type Who = keyof typeof WHO;
interface Scene { by: Side; end?: 1 | -1; flag?: 1 | -1; period?: number; lead?: number; left?: number | null; kind?: SetKind; who?: Who; seed?: number }
function stage({ by, end = 1, flag = 1, period = 2, lead = -1, left = 6, kind = 'corner', who = 'bilgisayar', seed = 11 }: Scene) {
  const seats = WHO[who], S = new Sim({ half: 110, difficulty: 0.76, seed, human: !!seats, draw: true, seats: seats ?? [0] }, [0.8, 0.8]), gx = end * F.HX, my = S as any; S.dir = by ? [-end, end] : [end, -end]; S.period = period; S.score = by ? [3, 3 + lead] : [3 + lead, 3]; S.lastMinute = true; S.set = null; S.setPhase('play');
  my.addT = left === null ? -1 : 12; S.time = left === null ? S.len - 3 : S.len + 12 - left; for (const p of S.ps) { S.resetPl(p); [p.x, p.z] = S.anchor(p, gx * 0.8, flag * 20, p.team === by); } S.events.length = 0;
  S.dead(kind, by, kind === 'goalkick' ? -gx * 0.89 : kind === 'corner' ? gx - end * 0.35 : gx * 0.6, flag * (kind === 'corner' ? F.HZ - 0.35 : kind === 'throwin' ? F.HZ : kind === 'goalkick' ? 3.6 : 8), kind === 'freekick' ? 'foul' : '');
  const hud = new Hud(new El() as unknown as HTMLElement), nt = (hud as unknown as { nt: El }).nt; hud.people(who === 'karşılıklı' ? 'versus' : who === 'yan yana' ? 'coop' : 'single'); hud.teams(TEAMS[0], TEAMS[1]); hud.play(true);
  /** the ribbon as it is read, '' = there is none */ const ribbon = () => (nt.cls.has('off') ? '' : nt.innerHTML.replace(/<[^>]+>/g, ' ').replace(/ +/g, ' ').trim()), draw = () => hud.update(S, TEAMS[0], TEAMS[1], () => [800, 450, true]);
  /** one step and its picture */ const step = (I: Input | Input[] = IDLE): Ev[] => {
    S.step(DT, I); pass(DT * 1000); const E = S.events.splice(0), T = words(); for (const e of E) {
      if (e.e === 'set') hud.note(T.set[e.kind], [T.why[e.why], TEAMS[e.team].name].filter(Boolean).join(' · '), '#c00', e.why ? 2400 : 1500);
      if (e.e === 'phase' && e.p === 'setpiece' && S.people.all.length > 1) { const c = S.who(S.set!.taker); if (c) hud.turn(T.set[S.set!.kind], T.takes(PERSON[c.seat].tag), PERSON[c.seat].color, 2400); } if (e.e === 'goal') hud.clearBanner();
    } draw(); return E;
  };
  /** until everybody has found his place */ const ready = () => { for (let i = 0; i < 200 && S.phase === 'dead'; i++) step(); return S.phase === 'setpiece'; };
  return { S, hud, nt, ribbon, draw, step, ready };
}
type Stage = ReturnType<typeof stage>; const about = () => { const { keeperUp } = words(); return (s: string) => s.includes(keeperUp); };
/** what it has to say, letter by letter */
const wanted = (S: Sim, by: Side) => { const T = words(), c = S.people.all.length > 1 ? S.who(S.set!.taker) : null; return `${T.keeperUp} ${T.set.corner} · ${TEAMS[by].name}${c ? ` · ${T.takes(PERSON[c.seat].tag)}` : ''}`; };

console.log('1. Korner beklenirken');
for (const l of LANGS) {
  setLang(l); const says = about(), wrong: string[] = [], seen = new Set<string>(); let n = 0, long = 0; for (const who of Object.keys(WHO) as Who[]) for (const by of SIDES) for (const end of ENDS) for (const flag of ENDS) {
    const g = stage({ by, end, flag, who, seed: 11 + n++ }), { S } = g, miss = (what: string) => wrong.push(`${who} takım ${by} kale ${end} bayrak ${flag}: ${what} "${g.ribbon()}"`); g.step(); if (g.ribbon() !== `${words().set.corner} · ${TEAMS[by].name}`.replace(' · ', ' ')) miss('önce sıradan korner');
    if (!g.ready() || !S.raid.man) { miss('kaleci çıkmadı'); continue; } const want = wanted(S, by), person = S.who(S.set!.taker), I = S.people.all.map(() => newInput()), mine = I[person?.seat ?? 0], writes = g.nt.writes; if (g.ribbon() !== want) miss('yazmıyor'); else seen.add(want); if (!g.nt.innerHTML.includes(`--c:var(--${by ? 'a' : 'h'})`)) miss('renk');
    let i = 0; for (; i < 900 && S.phase === 'setpiece'; i++) { // a person takes his time, longer than any other line would stand there
      if (person && i >= 300) { const down = i < 312, b = mine.lob; b.pressed = down && !b.down; b.released = !down && b.down; b.t = down ? b.t + DT : 0; b.down = down; } g.step(I.length > 1 ? I : I[0]); if (S.phase === 'setpiece' && g.ribbon() !== want) { miss('beklerken kayboldu'); break; }
    } long = Math.max(long, i); if (g.nt.writes !== writes) miss('yeniden yazıldı'); if (S.phase !== 'play') miss('vurulmadı'); if (g.ribbon()) miss('top oyunda, hâlâ duruyor');
    for (let k = 0; k < 600 && S.phase === 'play'; k++) { g.step(I.length > 1 ? I : I[0]); if (says(g.ribbon())) { miss('oyunda geri geldi'); break; } }
  } ok(`${l}: iki takım, iki kale, iki bayrak, dört kullanan`, !wrong.length, wrong[0] ?? `${n} korner, en uzun bekleyiş ${(long * DT).toFixed(1)} s`); for (const s of [...seen].slice(0, 7)) console.log(`      ${s}`);
}

head('2. Sustuğu yerler'); setLang('tr');
{
  const says = about(), quiet = (c: Scene) => { const g = stage(c); g.step(); let good = !says(g.ribbon()) && g.ready(); for (let i = 0; i < 240; i++) { good &&= !says(g.ribbon()); g.step(); } return good; }, all = (L: Partial<Scene>[]) => L.flatMap((c) => SIDES.flatMap((by) => ENDS.map((end) => quiet({ by, end, ...c })))).every(Boolean);
  ok('berabere, önde, iki fark geride', all([{ lead: 0 }, { lead: 1 }, { lead: -2 }])); ok('ilk yarıda, ilk uzatmada, süre çokken, tabela kalkmadan', all([{ period: 1 }, { period: 3 }, { left: 30 }, { left: null }])); ok('öteki duran toplarda', all((['freekick', 'throwin', 'goalkick', 'penalty'] as const).map((kind) => ({ kind }))));
}

head('3. Beklerken olanlar');
{
  const up = (by: Side, who: Who = 'tek kişi') => { const g = stage({ by, who }); g.ready(); return { ...g, want: wanted(g.S, by) }; }; const says = about();
  { const g = up(0), writes = g.nt.writes; for (let i = 0; i < 1200; i++) { pass(1000 / 60); g.draw(); } ok('duraklatma ve F8: yirmi saniye aynı resim, aynı yazı', g.ribbon() === g.want && g.nt.writes === writes); }
  { const g = up(0, 'karşılıklı'); setLang('en'); g.draw(); const en = g.ribbon(), fits = en === wanted(g.S, 0) && en !== g.want; setLang('tr'); g.draw(); ok('dil beklerken değişince o da değişir', fits && g.ribbon() === g.want, en); }
  { const g = up(0); g.hud.note('BAŞKA', '', '#fff', 700); const other = g.ribbon(); g.draw(); ok('yerine başka satır yazılırsa geri gelir, onun süresi bunu silmez', other === 'BAŞKA' && g.ribbon() === g.want && (pass(5000), g.draw(), g.ribbon() === g.want)); }
  { const g = up(0); setLang('en'); g.S.setPhase('play'); g.draw(); setLang('tr'); ok('dil ile vuruş aynı resme düşse de takılı kalmaz', !g.ribbon()); }
  const lost = SIDES.map((by) => { const g = up(by); g.S.set!.t = 1e3; g.step(); const first = g.ribbon(), T = words(), other = `${T.set.corner} ${T.why.delay} · ${TEAMS[1 - by].name}`; return first === other && g.ready() && !g.S.raid.man && !says(g.ribbon()); }); ok('süre aşılıp korner rakibe geçince onun satırı durur, kaleci yok', lost.every(Boolean));
}

head(`4. Kalecinin golü (${CORNERS} korner, bilgisayar oynuyor)`);
{
  /** on until the next goal or the ball is dead */ const goal = (g: Stage, most = 1500) => { for (let i = 0; i < most; i++) { const e = g.step().find((e) => e.e === 'goal'); if (e?.e === 'goal') return e; if (g.S.phase !== 'play' && g.S.phase !== 'setpiece') return null; } return null; };
  const T = { own: 0, mates: 0, foes: 0, wrong: 0, twin: 0, how: [] as string[], where: new Map<string, number>() }, place = (by: number, end: number) => `takım ${by} ${end > 0 ? 'sağ' : 'sol'}`; for (let n = 0; n < CORNERS; n++) {
    const by = (n & 1) as Side, end = ENDS[(n >> 1) & 1], g = stage({ by, end, flag: ENDS[(n >> 2) & 1], left: 9.5, seed: 500 + n * 13 }), k = g.S.gk(by); if (!g.ready()) continue; const e = goal(g); if (!e) continue; const says = keeperScored(g.S, e); if (says !== (e.by === k && !e.own)) T.wrong++; if (g.ribbon()) T.wrong++;
    if (e.by === k) { T.own++; T.how.push(`${e.how} ${e.dist.toFixed(0)} m`); T.where.set(place(by, end), (T.where.get(place(by, end)) ?? 0) + 1); const c = copy(g.S); if (keeperScored(c, { ...e, by: c.ps[e.by.id] })) T.twin++; } else if (e.team === by) T.mates++; else T.foes++;
  }
  ok('gerçek kornerlerde yalnız onun golü onun diye yazılıyor', T.own > 0 && !T.wrong, `kaleci ${T.own}, arkadaşları ${T.mates}, boş kaleye yenen ${T.foes}`); ok('iki takımda, iki kalede', T.where.size === 4, `${SIDES.flatMap((by) => ENDS.map((end) => `${place(by, end)} ${T.where.get(place(by, end)) ?? 0}`)).join(', ')}; ${[...new Set(T.how)].slice(0, 6).join(', ')}`); ok('ağ maçında golü anlatan kopya da aynısını söylüyor', T.twin === T.own);

  /** the ball on its way over that line, last played by this man */ const into = (S: Sim, p: Pl, x: number) => { S.putBall(x * (F.HX - 1.5), 0); Object.assign(S.ball, { last: p, lastTeam: p.team, vx: x * 24, y: 0.6 }); S.sinceKick = 1; for (const q of S.ps) if (q !== p && Math.abs(q.x - x * F.HX) < 12) q.z = 20; };
  const made = (what: (g: Stage, k: Pl, d: number, by: Side) => void) => SIDES.map((by) => { const g = stage({ by }), k = g.S.gk(by); g.ready(); what(g, k, g.S.dir[by], by); const e = goal(g, 120); return e && { e, says: keeperScored(g.S, e), k }; });
  /** he had gone up, a rival has it, and he is on his way back */ const back = (g: Stage, k: Pl, d: number, by: Side) => { const { S } = g; S.set = null; S.setPhase('play'); S.putBall(-d * 10, 5); S.ball.lastTeam = (1 - by) as Side; k.x = -d * 12; k.z = 0; g.step(); };
  const far = made((g, k, d, by) => { back(g, k, d, by); into(g.S, k, d); }), plain = made((g, k, d) => { const { S } = g; S.raid.joins((1 - k.team) as Side); S.set = null; S.setPhase('play'); k.x = -d * F.HX * 0.9; into(S, k, d); }), own = made((g, k, d, by) => { back(g, k, d, by); into(g.S, k, -d); });
  ok('dönerken uzağa vurduğu top girerse sıradan gol', far.every((r) => r && r.e.by === r.k && !r.e.own && !r.says)); ok('hiç çıkmadığı maçta kendi alanından gol de', plain.every((r) => r && r.e.by === r.k && !r.e.own && !r.says)); ok('kendi kalesine', own.every((r) => r && r.e.by === r.k && r.e.own && !r.says));
  const mark = SIDES.map((by) => { const g = stage({ by }), { S } = g, says = about(); g.ready(); S.set = null; S.setPhase('play'); S.dead('penalty', by, S.dir[by] * (F.HX - 11), 0, 'foul'); g.step(); g.ready(); return !S.raid.plays(S.gk(by)) && !says(g.ribbon()) && !keeperScored(S, { by: S.gk(by), own: false }); }); ok('o kornerden doğan penaltıda ne satır ne etiket', mark.every(Boolean));
}

head('5. Sıra kimde, ve vuranın adı');
{
  const names = (g: Stage) => (g.hud as unknown as { own: { tag: El }[] }).own.map((o) => !o.tag.cls.has('off')), both = (g: Stage) => names(g).every(Boolean), quiet = { lead: 0, left: 40 } as const, struck = (g: Stage) => { g.S.set = null; g.S.setPhase('play'); g.draw(); };
  for (const l of LANGS) {
    setLang(l); const wrong: string[] = [], seen = new Set<string>(); let n = 0, longest = 0; for (const who of ['karşılıklı', 'yan yana'] as const) for (const by of SIDES) for (const end of ENDS) { // a real free kick, struck with the button long before the ribbon would go by itself
      const g = stage({ by, end, who, kind: 'freekick', seed: 60 + n, ...quiet }), { S, hud } = g, miss = (what: string) => wrong.push(`${who} takım ${by} kale ${end}: ${what} "${g.ribbon()}"`); if (!g.ready()) { miss('kurulmadı'); continue; }
      const taker = S.set!.taker, person = S.who(taker); if (!person) continue; /* the computer takes it: it is nobody's turn */ n++; const T = words(), want = `${T.set.freekick} ${T.takes(PERSON[person.seat].tag)}`, I = S.people.all.map(() => newInput()), b = I[person.seat].shoot; hud.focus('set'); g.draw(); seen.add(want);
      let i = 0; for (; i < 135 && S.phase === 'setpiece'; i++) { if (g.ribbon() !== want || !both(g)) { miss('vuruştan önce eksik'); break; } const down = i >= 5 && i < 29; b.pressed = down && !b.down; b.released = !down && b.down; b.t = down ? b.t + DT : 0; b.down = down; g.step(I); }
      longest = Math.max(longest, i); if (S.phase !== 'play' || S.set) { miss('vurulmadı'); continue; } if (g.ribbon()) miss('top yolda, hâlâ duruyor'); if (S.who(taker) !== person || names(g)[person.seat]) miss('vuranın adı kalenin önünde');
      for (let k = 0; k < 60 && S.phase === 'play' && !S.set; k++) { if (S.people.all.some((c, j) => names(g)[j] === (c.man === taker))) { miss('yalnız vuranın adı gizlenmeli'); break; } if (g.ribbon()) { miss('uçuşta geri geldi'); break; } g.step(I); } hud.focus(''); g.draw(); if (!both(g)) miss('maç kamerasında ad yok');
    } ok(`${l}: vurulunca satır biter, ad maç kamerasıyla döner`, !wrong.length && n === 6, wrong[0] ?? `${n} serbest vuruş, en geç ${(longest * DT).toFixed(1)} s; ${[...seen].join(', ')}`);
  }
  setLang('tr'); const set = (kind: SetKind) => { const g = stage({ by: 0, who: 'karşılıklı', kind, ...quiet }); g.ready(); g.hud.focus('set'); g.draw(); return g; };
  ok('korner ve penaltıda satır biter, adlar kalır', (['corner', 'penalty'] as const).every((kind) => { const g = set(kind), T = words(), before = g.ribbon() === `${T.set[kind]} ${T.takes('P1')}` && both(g); struck(g); return before && !g.ribbon() && both(g); }));
  { const g = set('freekick'); g.hud.note('BAŞKA', '', '#fff', 1500); struck(g); const stays = g.ribbon() === 'BAŞKA'; pass(1400); g.draw(); const still = g.ribbon() === 'BAŞKA'; pass(200); g.draw(); ok('yerine gelmiş başka satır vuruşla kapanmaz, kendi süresince durur', stays && still && !g.ribbon()); }
  { const g = set('freekick'); struck(g); g.hud.note('SONRAKİ', '', '#fff', 1500); g.draw(); pass(1400); g.draw(); ok('vuruştan sonra gelen satır da', g.ribbon() === 'SONRAKİ'); }
  ok('app.ts sırayı bu satırla söylüyor', /hud\.turn\(T\.set\[s\.kind\], say,/.test(readFileSync(new URL('../src/app.ts', import.meta.url), 'utf8')));
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
