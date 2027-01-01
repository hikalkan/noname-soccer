// node --experimental-transform-types tools/headwhiff.ts [maç] - top havadayken basılan tuşla kafaya çıkıldı ama ne pas ne şut çıktı: top başına mı çarptı, ıska mı, yoksa komut mu kayboldu?
// 1 sert orta ve tam önünde bir rakip: rakipten seken top birkaç karede başına çarpar, tuşsuz ikizinde de  2 aynı orta rakipsiz: komut oynanır  3 gerçek maçlar (paralel): tuşla çıkılan her kafanın sonucu
// Her adım gerçek Sim adımıdır, kişi yalnız düğmelere basar, topu saptıran da maçtaki gibi rakibin kendisidir. Sınırlar oyundan alınmaz, burada ölçülür. Biri aşılırsa çıkış kodu 1
import { availableParallelism } from 'node:os';
import { isMainThread, parentPort, Worker } from 'node:worker_threads';
import { Rng } from '../src/core/math.ts';
import { Sim } from '../src/game/sim.ts';
import { BTNS, newInput, type BtnName, type Input, type KickPlan, type Pl } from '../src/game/types.ts';

const DT = 1 / 60, MATCHES = +(process.argv[2] ?? 24), hyp = Math.hypot;
const LIMIT = {
  /** bu kadar kareden yeni bir şeyi kimse görmüş olamaz (0.2 s, commandfeel.ts ile aynı): başkasından daha önce çıkan top artık habersiz çarpamaz */ seen: 12,
  /** çarpan top gerçekten başındadır: gövdenin ortasından ve yerden metre; ve gerçekten yön değiştirir, m/s */ gap: 0.4, low: 1.3, high: 2.2, bent: 3,
  /** tuşsuz ikizde aynı topun çarptığı yer, m */ twin: 0.05, /** ıskada top en az bu kadar uzaktadır, m */ away: 1, /** sahnede ve maçlarda en az bu kadarı doğmalı, yoksa hiçbir şey sınanmamıştır */ scenes: 8, nods: 40, /** maçta tuşla çıkılan kafaların en az bu payı oynanır */ played: 0.6,
};
let bad = 0; const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const tally = (a: string[]) => { const m = new Map<string, number>(); for (const k of a) m.set(k, (m.get(k) ?? 0) + 1); return [...m].sort((x, y) => y[1] - x[1]).map(([k, n]) => `${k} ${n}`).join(', ') || 'yok'; }, span = (a: number[], n = 0) => (a.length ? `${Math.min(...a).toFixed(n)}-${Math.max(...a).toFixed(n)}` : '-');
const hold = (I: Input, k: BtnName, on: boolean) => { const q = I[k]; q.pressed = on && !q.down; q.released = !on && q.down; q.t = on ? (q.down ? q.t + DT : 0) : q.t; q.down = on; };

/** Tuşla çıkılan bir kafa. vurdu = pas ya da şut çıktı, çarptı = top ona değdi ama komut çıkmadı, boş = hiç değmedi */
interface Nod { at: number; what: 'vurdu' | 'çarptı' | 'boş'; /** topu başka biri kaç kare önce yolladı */ blind: number; /** top gövdesinin ortasından ve yerden kaç metre, hızı bu karede kaç m/s değişti */ gap: number; high: number; bent: number; /** boşsa neden, '' = kanıtı yok */ why: string }
const side = (p: Pl) => (p.team ? 'rakip' : 'arkadaş') + (p.idx ? '' : ' kaleci');
/** Maçı adım adım oynatır; oynanan adamın kafalarını, vuruşlarını ve ona çarpan topları yazar */
class Scout {
  s: Sim; n = 0; nods: Nod[] = []; kicks: string[] = []; hits: { at: number; x: number; z: number }[] = []; private up: { p: Pl; k: KickPlan; from: number } | null = null; /** kim topu en son hangi karede yolladı */ private sent = new Map<Pl, number>();
  constructor(s: Sim) { this.s = s; }
  step(I: Input) {
    const { s } = this, p = s.ctrl, b = s.ball, was = p.kick, asked = !!s.me.wants || BTNS.some((k) => I[k].pressed), { vx, vy, vz } = b, at = this.n++; s.step(DT, I); for (const k of BTNS) I[k].pressed = I[k].released = false;
    if (asked && p.kick && p.kick !== was && p.kick.kind === 'header') this.up = { p, k: p.kick, from: at }; const up = this.up; let what: Nod['what'] | '' = '', lost = '';
    const man = up?.p ?? p; for (const e of s.events.splice(0)) {
      if (e.e === 'clash') { if (e.on === man && e.p.kick /* o da topa çıkmış, yalnız bir omuz değil */) lost = `kafayı ${side(e.p)} kazandı`; continue; }
      const by = e.e === 'save' ? e.gk : e.e === 'touch' || e.e === 'kick' || e.e === 'block' || e.e === 'steal' ? e.p : null; if (!by) continue; this.sent.set(by, at); if (by !== man) { lost ||= `${side(by)} önce dokundu`; continue; }
      if (e.e === 'kick') { this.kicks.push(e.kind); what = 'vurdu'; } else if (e.e === 'touch') { this.hits.push({ at, x: b.x, z: b.z }); what = 'çarptı'; }
    }
    if (up && !what && (up.k.done || up.p.kick !== up.k)) what = 'boş'; if (!up || !what) return;
    const gap = hyp(b.x - man.x, b.z - man.z), [by, last] = [...this.sent].reduce<[Pl | null, number]>((a, [q, t]) => (q !== man && t > a[1] ? [q, t] : a), [null, -999]);
    const why = what !== 'boş' ? '' : s.phase !== 'play' ? 'oyun durdu' : lost || (by && last > up.from && gap > LIMIT.away ? `o havadayken ${side(by)} topu çevirdi` : ''); this.nods.push({ at, what, blind: at - last, gap, high: b.y, bent: hyp(b.vx - vx, b.vy - vy, b.vz - vz), why }); this.up = null;
  }
}

// ---------------------------------------------------------------- sahne: kanattan sert orta, ceza alanında bekleyen adam, `far` metre önünde bir rakip
interface Scene { seed: number; d: 1 | -1; w: 1 | -1; /** null = tuşa basılmaz */ cmd: BtnName | null; /** null = rakip yok */ far: number | null; /** topun ona vardığı yükseklik, en az ve en çok */ y: readonly [number, number] }
/** top FLY karede ona varır; tuş bundan EARLY kare önce iner ve HELD kare tutulur (commandfeel, maç 4, kare 1149) */
const FLY = 40, EARLY = 21, HELD = 9, CHIN = [1.35, 1.6] as const, BROW = [1.75, 2] as const;
function scene(c: Scene) {
  const s = new Sim({ half: 6000, difficulty: 0.76, seed: c.seed, human: true }, [0.8, 0.8]), R = new Rng(c.seed), I = newInput(), S = new Scout(s), p = s.ps[9], b = s.ball, x = c.d * 43.3, z = -6.5 * c.w, face = c.w > 0 ? 0 : Math.PI;
  s.dir = [c.d, c.d > 0 ? -1 : 1]; s.set = null; s.setPhase('play'); s.sinceKick = s.now = 1; for (const q of s.ps) { s.resetTo(q); q.x = s.dir[q.team] * (q.idx ? (q.team ? 5 : -20) : -49); q.z = q.idx ? (q.idx - 5.5) * 5 : 0; }
  Object.assign(p, { x, z, face }); Object.assign(s.ps[10], { x: x - c.d * 6, z: z + c.w * 3 }); s.ctrl = p; if (c.far !== null) Object.assign(s.ps[17], { x: x + R.range(-0.25, 0.25), z: z + c.w * c.far, face });
  s.putBall(x + c.d * R.range(0, 1.5), z + c.w * R.range(17, 20)); b.y = 1; b.last = s.ps[8]; b.lastTeam = 0; (s as unknown as { launch(x: number, y: number, z: number, T: number): void }).launch(x, R.range(...c.y), z, FLY * DT); b.target = p; s.sinceKick = 0.4;
  for (let i = 0; i < FLY + 60 && !S.nods.length && !S.kicks.length; i++) { if (c.cmd) hold(I, c.cmd, i >= FLY - EARLY && i < FLY - EARLY + HELD); S.step(I); if (!c.cmd && S.hits.length) break; } return { c, nod: S.nods.at(0), kick: S.kicks.at(0) ?? '', hit: S.hits.at(0), passes: s.stats.pass[0] };
}

// ---------------------------------------------------------------- maç: eller topu LIMIT.seen kare gecikmeyle görür, havadan gelen topa S ya da D basar
function match(seed: number): Nod[] {
  const s = new Sim({ half: 45, difficulty: [0.45, 0.76, 0.95][seed % 3], seed, human: true }, [0.8, 0.8]), S = new Scout(s), R = new Rng(seed), I = newInput(), b = s.ball, past: { x: number; y: number; z: number; mine: boolean; comes: boolean; foe: boolean }[] = []; let key: BtnName | null = null, left = 0, rest = 30; s.setPhase('kickoff');
  while (s.phase !== 'full' && !s.so && S.n < 60 * 260) {
    const p = s.ctrl, gx = s.goalX(0) - p.x; past.push({ x: b.x, y: b.y, z: b.z, mine: b.owner === p, comes: !b.owner && b.target === p, foe: !!b.owner?.team }); const v = past[Math.max(0, past.length - 1 - LIMIT.seen)], dx = v.x - p.x, dz = v.z - p.z, far = hyp(dx, dz);
    if (S.n % 6 === 0) { const [ax, az] = v.mine ? [gx, Math.abs(gx) < 26 ? -p.z * 0.6 : Math.sign(p.z || 1) * 9] : far > 0.4 ? [dx, dz] : [0, 0], l = hyp(ax, az) || 1; I.mx = ax / l; I.mz = az / l; I.sprint = Math.sin(S.n / 70) > 0; }
    if (s.phase === 'play') {
      if (!key && --rest < 0) {
        if (v.mine) { if (R.chance(0.06)) key = hyp(gx, p.z) < 22 ? 'shoot' : Math.abs(gx) < 26 && Math.abs(p.z) > 12 ? 'lob' : R.pick<BtnName>(['pass', 'pass', 'lob', 'through']); }
        else if (v.foe) { if (far < 2.5 && R.chance(0.1)) key = 'tackle'; } else if (v.y > 1 && (v.comes || far < 12) && R.chance(0.2)) key = R.pick<BtnName>(['pass', 'pass', 'shoot']);
        if (key) left = R.int(4, 12);
      }
      for (const k of BTNS) hold(I, k, k === key && left > 0); if (key && --left < 0) { key = null; rest = R.int(6, 20); }
    } else { key = null; const { set } = s, on = set?.taker === p && set.ready && S.n % 50 > 25 && S.n % 50 < 42; for (const k of BTNS) hold(I, k, !!on && k === (set!.kind === 'penalty' ? 'shoot' : 'pass')); }
    S.step(I); if (s.phase === 'goal' && s.phaseT > 0.6) s.afterGoal(s.lastGoal === 0 ? 1 : 0); if (s.phase === 'half') s.nextHalf();
  }
  return S.nods;
}
async function matches(seeds: number[]) {
  const rows: { seed: number; q: Nod }[] = []; await Promise.all(Array.from({ length: Math.max(1, Math.min(8, availableParallelism() - 2, seeds.length)) }, () => new Promise<void>((done, fail) => {
    const w = new Worker(new URL(import.meta.url)); let seed = 0; const go = () => { const next = seeds.shift(); if (next === undefined) { void w.terminate(); done(); } else w.postMessage((seed = next)); }; w.on('error', fail); w.on('message', (L: Nod[]) => { rows.push(...L.map((q) => ({ seed, q }))); go(); }); go();
  }))); return rows.sort((a, c) => a.seed - c.seed || a.q.at - c.q.at);
}

if (!isMainThread) parentPort!.on('message', (seed: number) => parentPort!.postMessage(match(seed)));
else {
  const WAYS = Array.from({ length: 64 }, (_, i) => ({ seed: 100 + i, d: (i % 2 ? 1 : -1) as 1 | -1, w: (i % 4 < 2 ? 1 : -1) as 1 | -1 })), PASSES = ['pass', 'through', 'lob'] as const /* D bu yükseklikte kafaya değil voleye çıkar */, of = (L: Nod[], w: Nod['what']) => L.filter((q) => q.what === w);
  /** real = top gerçekten başına değdi, fresh = kimsenin göremeyeceği kadar yeni yola çıkmıştı */ const real = (q: Nod) => q.gap < LIMIT.gap && q.high > LIMIT.low && q.high < LIMIT.high && q.bent > LIMIT.bent, fresh = (q: Nod) => q.blind < LIMIT.seen;
  const tell = (L: Nod[]) => (L.length ? `${L.length} çarpma, ${span(L.map((q) => q.blind))} kare önce başkasından çıkmış, gövdeye ${span(L.map((q) => q.gap), 2)} m, ${span(L.map((q) => q.high), 2)} m yüksekte, hızı ${span(L.map((q) => q.bent))} m/s değişti` : 'çarpma yok');
  console.log(`1. ÖNÜNDEKİ RAKİPTEN SEKEN ORTA  (tuş toptan ${EARLY} kare önce iner)`); const near = PASSES.flatMap((cmd) => [0.8, 1.1, 1.5].flatMap((far) => { const L = WAYS.map((w) => scene({ ...w, cmd, far, y: CHIN })); console.log(`  ${cmd.padEnd(7)} rakip ${far.toFixed(1)} m önde: ${tally(L.map((r) => r.nod?.what ?? (r.kick ? `kafaya çıkmadan ${r.kick}` : r.hit ? 'çıkmadan çarptı' : 'top ona gelmedi')))}`); return L; }));
  const struck = near.filter((r) => r.nod?.what === 'çarptı'), hits = struck.map((r) => r.nod!), twins = struck.map((r) => ({ r, t: scene({ ...r.c, cmd: null }).hit })); check('sahne doğar', hits.length >= LIMIT.scenes, `${hits.length} çarpma`); check('komut çıkmayan kafada top gerçekten başına değer', hits.every(real), tell(hits)); check('hepsi kimsenin göremeyeceği kadar yeni sekmiş', hits.every(fresh), `sınır ${LIMIT.seen} kare`);
  check('çarpan top pas sayılmaz', struck.every((r) => !r.passes && !r.kick), `${struck.length} sahne`); check('tuşsuz ikizde aynı karede aynı yerden çarpar: komut değil sekme belirler', twins.every(({ r, t }) => t && t.at === r.hit!.at && hyp(t.x - r.hit!.x, t.z - r.hit!.z) < LIMIT.twin), `${twins.length} ikiz`); check('kanıtsız boş kafa yok', near.every((r) => r.nod?.what !== 'boş' || r.nod.why), tally(near.flatMap((r) => (r.nod?.what === 'boş' ? [r.nod.why || 'NEDENİ BİLİNMİYOR'] : []))));
  console.log('\n2. AYNI ORTA, RAKİPSİZ'); for (const cmd of [...PASSES, 'shoot'] as const) for (const [name, y] of [['çene', CHIN], ['alın', BROW]] as const) { const L = WAYS.map((w) => scene({ ...w, cmd, far: null, y })); check(`${name} hizasındaki topta ${cmd} hep oynanır`, L.every((r) => r.kick), tally(L.map((r) => r.kick || 'OYNANMADI'))); }
  console.log(`\n3. GERÇEK MAÇLAR  (${MATCHES} maç)`); const rows = await matches(Array.from({ length: MATCHES }, (_, i) => 2000 + i)), nods = rows.map(({ q }) => q), hit = of(nods, 'çarptı'), miss = of(nods, 'boş'); console.log(`  tuşla çıkılan ${nods.length} kafa: ${tally(nods.map((q) => q.what))}; vurulan top en az ${Math.min(...of(nods, 'vurdu').map((q) => q.blind))} kare önce yola çıkmıştı`);
  for (const { seed, q } of rows) if (q.what !== 'vurdu') console.log(`    maç ${seed}, kare ${q.at}: ${q.what === 'çarptı' ? tell([q]) : `boş, top ${q.gap.toFixed(1)} m ötede: ${q.why || 'NEDENİ BİLİNMİYOR'}`}`);
  check('yeterince kafa', nods.length >= LIMIT.nods, `${nods.length}`); check('komut çıkmayan her değişte top yeni sekmiş ve gerçekten başında', hit.every((q) => real(q) && fresh(q)), tell(hit)); check('boş kafanın hep kanıtlı bir nedeni var', miss.every((q) => q.why), tally(miss.map((q) => q.why || 'NEDENİ BİLİNMİYOR'))); check('kafaların çoğu oynanır', of(nods, 'vurdu').length > LIMIT.played * nods.length, `%${Math.round((100 * of(nods, 'vurdu').length) / nods.length)}`);
  console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
}
