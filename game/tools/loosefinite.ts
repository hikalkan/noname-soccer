// node --experimental-transform-types tools/loosefinite.ts - sahipsiz top, eksik kadro: herkes hep gerçek bir yerde mi, kaleci yine işini yapıyor mu?
// Topun yolu her beşinci adımda okunur. Oyun ortasından kurulan bir sahnede ilk okumaya kadar yol boştur, sahada hiç rakip de olmayabilir
// Gerçek maç (Sim, hep 1/60 s), her zaman aynı sayılar. Kırmızı varsa çıkış kodu 1
import { Rng } from '../src/core/math.ts';
import { F } from '../src/game/field.ts';
import { Sim } from '../src/game/sim.ts';
import { newInput } from '../src/game/types.ts';

const DT = 1 / 60, IDLE = newInput(), /** yol bu kadar adımda bir okunur */ READ = 5; let bad = 0;
const check = (name: string, ok: boolean, info: string) => { if (!ok) bad++; console.log(`  ${ok ? 'ok  ' : 'HATA'} ${name}  (${info})`); };
const ids = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + i);
/** sahadakiler, 0 = topun önüne düştüğü kaleci, 11 = karşı kaleci */
const CASTS: Record<string, number[]> = { 'yalnız kaleci': [0], 'iki kaleci': [0, 11], 'kaleci ve bir rakip': [0, 20], 'rakip takım yok': ids(0, 11), 'yediye yedi': [...ids(0, 7), ...ids(11, 7)], 'tam kadro': ids(0, 22) };

interface Loose { /** kaleci hangi takımdan */ t: 0 | 1; /** kale çizgisinden ve ortadan uzaklığı, m */ far: number; z: number; y?: number; /** kaleye doğru ve yana hızı, m/s */ v?: number; vz?: number; /** son okumadan beri kaç adım geçti */ tick: number; last?: 0 | 1 }
/** Oyunun ortası: herkes yerinde, top sahipsiz, yolunu daha kimse okumadı */
function scene(cast: number[], seed: number, { t, far, z, y = F.BALL, v = 0, vz = 0, tick, last = 0 }: Loose): Sim {
  const S = new Sim({ half: 6000, difficulty: 0.76, seed, human: false }), d = S.dir[t], x = -d * (F.HX - far), on = new Set(cast.map((id) => (id + 11 * t) % 22));
  S.set = null; S.setPhase('play'); S.tick = tick; for (const p of S.ps) { p.off = !on.has(p.id); [p.x, p.z] = S.anchor(p, x, z, p.team !== t); }
  S.putBall(x, z); Object.assign(S.ball, { y, vx: -d * v, vz, lastTeam: last }); return S;
}
/** topta ya da sahadaki bir oyuncuda sayı olmayan ilk alan */
function broken(S: Sim): string {
  for (const o of [S.ball, ...S.ps.filter((p) => !p.off)]) for (const [k, v] of Object.entries(o)) if (typeof v === 'number' && !Number.isFinite(v)) return `${'id' in o ? `oyuncu ${o.id}` : 'top'} ${k} = ${v}`;
  return '';
}
/** oyun sürdükçe en çok n adım; dönen: ilk bozulan şey */
function run(S: Sim, n: number, done = () => false): string {
  try { for (let i = 0; i < n && S.phase === 'play' && !done(); i++) { S.step(DT, IDLE); const f = broken(S); if (f) return `${i + 1}. adım, ${f}`; } } catch (e) { return String(e); } return '';
}

console.log('1. YOLU OKUNMAMIŞ TOP, EKSİK KADROLAR');
for (const [name, cast] of Object.entries(CASTS)) {
  const R = new Rng(7), faults: string[] = [], n = 400;
  for (let i = 0; i < n; i++) { const f = run(scene(cast, 100 + i, { t: (i & 1) as 0 | 1, far: R.range(1, 45), z: R.range(-28, 28), y: R.chance(0.3) ? R.range(0.2, 4) : F.BALL, v: R.range(-8, 24), vz: R.range(-8, 8), tick: i % READ, last: R.chance(0.5) ? 0 : 1 }), 120); if (f) faults.push(f); }
  check(`${name}: iki saniye boyunca her sayı gerçek`, !faults.length, `${n} sahne, bozuk ${faults.length}${faults.length ? ': ' + faults[0] : ''}`);
}

console.log('\n2. KALECİ TEK BAŞINA DA KALECİDİR');
{
  let held = 0, n = 0, slow = 0; const why: string[] = [];
  for (const t of [0, 1] as const) for (let tick = 0; tick < READ; tick++) for (const far of [5, 8, 11]) for (const z of [-7, 0, 7]) {
    const S = scene([0], 40 + n++, { t, far, z, tick, last: t ? 0 : 1 }), g = S.gk(t), f = run(S, 240, () => S.ball.owner === g); if (f) why.push(f); else if (S.ball.owner === g) { held++; slow = Math.max(slow, S.now); }
  }
  check('ceza sahasında duran topu gidip alır', held === n, `${held}/${n}, en geç ${slow.toFixed(1)} s${why.length ? ', ' + why[0] : ''}`);
}

console.log('\n3. SIRADAN MAÇ');
{
  let play = 0, blind = 0; for (let seed = 1; seed <= 3; seed++) { const S = new Sim({ half: 40, difficulty: 0.76, seed, human: false }); S.setPhase('kickoff'); for (let i = 0; i < 2400; i++) { S.step(DT, IDLE); S.events.length = 0; if (S.phase === 'play') { play++; if (!S.pred.length) blind++; } } }
  check('santradan başlayan maçta topun yolu hep bellidir', play > 3000 && !blind, `${play} adım oyun, yolsuz ${blind}`);
}
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); process.exitCode = bad ? 1 : 0;
