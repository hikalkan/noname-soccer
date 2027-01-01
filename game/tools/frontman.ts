// node --experimental-transform-types tools/frontman.ts [maç] - gol sevincinde kim golcünün önüne giriyor, ne zaman, hangi yandan, ve kamera ona nasıl cevap veriyor: partycam.ts'in maçları ve pencereleri, üstüne kare kare tanı. Kendi eşiği yok, sınavı partycam.ts yapar
import * as THREE from 'three';
import { DEG, hypot, wrapPi } from '../src/core/math.ts';
import { Director } from '../src/game/director.ts';

process.argv[2] ??= '12'; const WINDOWS = 8, WIDE = 3, V3 = THREE.Vector3, ARMS = ['head', 'chest', 'armL', 'armR', 'foreL', 'foreR', 'handL', 'handR'];
/** who, and where he stands: metres from the scorer, degrees beside the line from him to the lens */
type Who = Map<string, string>;
/** One picture: seconds, degrees beside his face; who stands large in the foreground, whose head or arm is less than 25 cm beside the line from the lens to his face, who is left out of the picture because he covers him (app.ts does that, `sight` and `clearLens`); how hard the lens was pushed, cm per frame, and how fast it goes round him, rad/s */
interface Pic { t: number; face: number; front: Who; close: Who; gone: Who; jump: number; spin: number }
interface Run { dt: number; aspect: number; old: boolean; clip: string; pics: Pic[]; pos: THREE.Vector3; step: THREE.Vector3; way: number }
const RUNS: Run[] = [], live = new WeakMap<Director, Run>(), { cut, update } = Director.prototype;

Director.prototype.cut = function (m) { live.delete(this); return cut.call(this, m); };
Director.prototype.update = function (dt, S, time, clock) {
  update.call(this, dt, S, time, clock); if (this.mode !== 'hero') return;
  const { A, w: { cam } } = this as any, P: THREE.Vector3 = cam.position, h = A.a[this.heroId], { x, z } = h.view.root.position, pal = A.party?.friend?.id, joint = (a: any, j: string): THREE.Vector3 => A.joint(a, a.view.rig.idx[j], new V3());
  const dx = x - P.x, dz = z - P.z, l = hypot(dx, dz), way = Math.atan2(-dx, -dz), far = P.distanceTo(joint(h, 'hips')), eye: THREE.Vector3 = A.joint(h, h.view.rig.idx.head, new V3(), 0, 0.08, 0.12).sub(P), reach = eye.length(); eye.normalize();
  let r = live.get(this); if (!r) { live.set(this, (r = { dt, aspect: cam.aspect, old: !A.party, clip: A.party?.clip ?? '', pics: [], pos: P.clone(), step: new V3(), way })); RUNS.push(r); }
  const step = P.clone().sub(r.pos), pic: Pic = { t: r.pics.length * dt, face: wrapPi(way - h.f) / DEG, front: new Map(), close: new Map(), gone: new Map(), jump: r.pics.length > 1 ? step.distanceTo(r.step) * 100 : 0, spin: wrapPi(way - r.way) / dt };
  A.a.forEach((a: any, id: number) => {
    const at = joint(a, 'chest').project(cam); if (a === h || at.z >= 1 || Math.abs(at.x) >= 1.05) return;
    const q = a.view.root.position, ax = q.x - P.x, az = q.z - P.z, on = (ax * dx + az * dz) / l, off = Math.abs(ax * dz - az * dx) / l;
    const who = `${id > 21 ? 'hakem' : id === pal ? 'pasör' : id < 11 === this.heroId < 11 ? 'arkadaş' : 'rakip'} ${id}`, place = `${hypot(q.x - x, q.z - z).toFixed(1)} m ${Math.round(wrapPi(Math.atan2(q.x - x, q.z - z) - way) / DEG)}°`;
    if (hypot(ax, az) < 1.7 || (on > -0.5 && on < l - 0.7 && off < 0.75 + on * 0.05)) { pic.gone.set(who, place); return; }
    if (id !== pal && q.distanceTo(P) < far * 0.62) pic.front.set(who, place);
    if (ARMS.some((j) => { const e = joint(a, j).sub(P), k = e.dot(eye); return k > 0.3 && k < reach - 0.15 && e.addScaledVector(eye, -k).length() < 0.25; })) pic.close.set(who, place);
  });
  r.pics.push(pic); r.pos.copy(P); r.step.copy(step); r.way = way;
};

const share = (L: Pic[], is: (p: Pic) => boolean) => `${((100 * L.filter(is).length) / (L.length || 1)).toFixed(1)}%`, hardest = (L: Pic[]) => L.reduce((a, b) => (b.jump > a.jump ? b : a)), behind = (p: Pic) => Math.abs(p.face) > 80;
/** how often somebody drops out of the picture from one frame to the next */
const drops = ({ pics }: Run) => pics.reduce((n, p, i) => n + (i ? [...p.gone.keys()].filter((who) => !pics[i - 1].gone.has(who)).length : 0), 0);
/** how often the lens goes round him one way and then back the other, both of them faster than 0.35 rad/s, and the hardest of these: the slower of its two ways, rad/s */
function swings({ pics }: Run) {
  let n = 0, top = 0, was = 0, last = 0;
  for (const { spin } of pics) { if (Math.abs(spin) < 0.35) continue; if (last * spin < 0) { n++; was = Math.abs(last); last = spin; } else if (Math.abs(spin) > Math.abs(last)) last = spin; top = Math.max(top, Math.min(was, Math.abs(last))); }
  return { n, top };
}
/** pasör 18 (1.1-3.1 sn, 123 kare, 1.4 m 20° > 1.1 m 35°), ... */
function spans(L: Pic[], of: (p: Pic) => Who) {
  const all = new Map<string, [number, string][]>(); for (const p of L) for (const [who, place] of of(p)) all.set(who, [...(all.get(who) ?? []), [p.t, place]]);
  return [...all].map(([who, l]) => `${who} (${l[0][0].toFixed(1)}-${l.at(-1)![0].toFixed(1)} sn, ${l.length} kare, ${l[0][1]} > ${l.at(-1)![1]})`).join(', ') || '-';
}

const say = console.log; console.log = (s = '') => { if (/HATA|GEÇTİ|gol, /.test(s)) say(s); }; /* the rest partycam.ts tells by itself */
process.on('exit', () => {
  const runs = RUNS.filter((r) => r.pics.length > 1), odd = runs.findIndex((r) => r.dt !== 1 / 60), main = odd < 0 ? runs : runs.slice(0, odd), of = (w: number) => main.filter((_, i) => i % WINDOWS === w), mean = (L: Run[], f: (r: Run) => number) => (L.reduce((n, r) => n + f(r), 0) / L.length).toFixed(2);
  say('\npencere     önde  yüze yakın  gizlenen  gizlenme/gol  geri dönüş/gol  yüz>80°  itiş cm');
  for (let w = 0; w < WINDOWS; w++) { const L = of(w), p = L.flatMap((r) => r.pics); say(`${(L[0].old ? 'eski ' : '') + L[0].aspect.toFixed(2)}`.padEnd(9), share(p, (x) => !!x.front.size).padStart(6), share(p, (x) => !!x.close.size).padStart(11), share(p, (x) => !!x.gone.size).padStart(9), mean(L, drops).padStart(13), `${mean(L, (r) => swings(r).n)} (${Math.max(...L.map((r) => swings(r).top)).toFixed(1)})`.padStart(15), share(p, behind).padStart(8), hardest(p).jump.toFixed(1).padStart(8)); }
  say('\n16:9, gol gol'); of(WIDE).forEach((r, i) => { const p = r.pics, j = hardest(p), s = swings(r); say(`${String(i + 1).padStart(3)} ${r.clip.padEnd(10)} yüz ${[0, 0.5, 1, 1.5, 2, 3].map((t) => `${Math.round((p[Math.round(t * 60)] ?? p.at(-1)!).face)}°`).join(' ')}  arkadan ${p.filter(behind).length} kare  itiş ${j.jump.toFixed(1)} (${j.t.toFixed(1)} sn)  geri dönüş ${s.n} (${s.top.toFixed(1)} rad/sn)`); for (const k of ['front', 'close', 'gone'] as const) if (p.some((x) => x[k].size)) say(`      ${{ front: 'önde', close: 'yüze yakın', gone: 'gizli' }[k]}: ${spans(p, (x) => x[k])}`); });
  say('\nkare hızı, 16:9, en sert ivme m/s²'); for (const { dt, pics } of runs.slice(main.length)) { const j = hardest(pics); say(`${String(Math.round(1 / dt)).padStart(5)} fps ${(j.jump / 100 / dt ** 2).toFixed(0).padStart(4)} (${j.t.toFixed(2)} sn)`); }
});
await import('./partycam.ts');
