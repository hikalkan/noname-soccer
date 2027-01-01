// node tools/simmath.ts   Is src/core/simmath.ts right, the same everywhere, fast enough, and is there nothing else in a match that two engines could work out differently?
//
// Everything but the look into the source files runs in a browser as well (esbuild --bundle --format=iife --global-name=Same):
//   Same.wrong()     functions that do not give the bits written down in SIGNS on this engine: must be []
//   Same.signs()     the checksums themselves, safe to send as JSON
//   Same.check()     the whole report, in the console
import { Rng } from '../src/core/math.ts';
import * as Own from '../src/core/simmath.ts';

type Sums = Pick<typeof Math, 'sin' | 'cos' | 'tan' | 'atan' | 'atan2' | 'asin' | 'acos' | 'exp' | 'log' | 'pow' | 'hypot'>;
const OWN: Sums = Own as unknown as Sums;

// ------------------------------------------------------------------ the truth: whole numbers of 2^-320, longer than anything a double can tell
const P = 320n, ONE = 1n << P, F64 = new Float64Array(1), U32 = new Uint32Array(F64.buffer);
const parts = (x: number) => { F64[0] = x; const e = (U32[1] >>> 20) & 2047, m = (BigInt(U32[1] & 0xfffff) << 32n) | BigInt(U32[0]); return { m: e ? m | (1n << 52n) : m, at: P + BigInt(e || 1) - 1075n }; };
const shift = (v: bigint, n: bigint) => (n >= 0n ? v << n : v >> -n);
/** a double as it is, not as it is printed */
const fix = (x: number) => { const { m, at } = parts(x), v = shift(m, at); return x < 0 ? -v : v; };
const mul = (a: bigint, b: bigint) => (a * b) >> P, div = (a: bigint, b: bigint) => (a << P) / b, size = (a: bigint) => (a < 0n ? -a : a), bits = (a: bigint) => BigInt(a.toString(2).length);
/** the double nearest to it */
function near(v: bigint): number { if (!v) return 0; const a = size(v), n = bits(a) - 60n, x = Number(shift(a, -n)); let y = x; for (let i = n - P; i < 0n; i++) y /= 2; for (let i = n - P; i > 0n; i--) y *= 2; return v < 0n ? -y : y; }
const root = (v: bigint) => { if (!v) return 0n; const n = v << P; let r = 1n << (bits(n) / 2n + 1n); for (;;) { const q = (r + n / r) >> 1n; if (q >= r) return r; r = q; } };
/** t + s t^3 / 3 + t^5 / 5 .., s = -1 or 1 */
const odd = (t: bigint, s: bigint) => { const z = mul(t, t) * s; let sum = 0n, p = t; for (let n = 1n; p; n += 2n) { sum += p / n; p = mul(p, z); if (size(p) < 2n) break; } return sum; };
const PI = 16n * odd(ONE / 5n, -1n) - 4n * odd(ONE / 239n, -1n), LN2 = 2n * odd(ONE / 3n, 1n);
/** 1 + r + r^2 / 2! .. with every second sign turned round, from r on */
const sine = (x: bigint) => { let r = x % (2n * PI); if (r > PI) r -= 2n * PI; if (r < -PI) r += 2n * PI; const z = mul(r, r); let sum = 0n, p = r; for (let n = 1n; size(p) > 1n; n += 2n) { sum += p; p = -mul(p, z) / ((n + 1n) * (n + 2n)); } return sum; };
const cosine = (x: bigint) => sine(x + PI / 2n);
const angle = (y: bigint, x: bigint): bigint => {
  const a = size(y), b = size(x), steep = a > b; let t = steep ? div(b, a) : div(a, b); for (let i = 0; i < 4; i++) t = div(t, ONE + root(ONE + mul(t, t)));
  let r = 16n * odd(t, -1n); if (steep) r = PI / 2n - r; if (x < 0n) r = PI - r; return y < 0n ? -r : r;
};
const expo = (x: bigint) => { const k = (2n * x + LN2) / (2n * LN2) - (2n * x + LN2 < 0n ? 1n : 0n), r = x - k * LN2; let sum = 0n, p = ONE; for (let n = 1n; size(p) > 1n; n++) { sum += p; p = mul(p, r) / n; } return shift(sum, k); };
const loga = (v: bigint) => { const k = bits(v) - 1n - P, m = shift(v, -k); return k * LN2 + 2n * odd(div(m - ONE, m + ONE), 1n); };
/** how far y is from the truth, in units of its last place */
const ulps = (y: number, truth: bigint) => Number((size(fix(y) - truth) << 20n) / shift(1n, parts(y).at)) / 1048576;

// ------------------------------------------------------------------ what is asked
interface Case { f(m: Sums, a: number, b: number, c: number): number; truth(a: bigint, b: bigint, c: bigint): bigint; /** what a match asks for, and the places where it is hard */ args(R: Rng, i: number): [number, number?, number?]; /** units in the last place it may be off */ most: number }
/** next to a whole number of quarter turns hardly anything of the angle is left */
const corner = (R: Rng) => (R.int(-900, 900) * Math.PI) / 2 * (1 + R.int(-3, 3) * Number.EPSILON);
const turns = (R: Rng, i: number): [number] => [i % 4 === 0 ? R.range(-2000, 2000) : i % 4 === 1 ? corner(R) : i % 32 === 2 ? R.range(-1e6, 1e6) : i % 32 === 6 ? R.range(-1e-6, 1e-6) : R.range(-7, 7)];
const spot = (R: Rng, i: number): [number, number] => { const k = i % 4 === 0 ? 0.01 : 60; return i % 8 === 1 ? [R.range(-1e-5, 1e-5), R.range(-60, 60)] : i % 8 === 5 ? [R.range(-60, 60), R.range(-1e-5, 1e-5)] : [R.range(-k, k), R.range(-60, 60)]; };
const unit = (R: Rng, i: number): [number] => [i % 4 === 0 ? (1 - R.next() * 1e-6) * (R.chance(0.5) ? 1 : -1) : R.range(-1, 1)];
export const CASES: Record<string, Case> = {
  sin: { f: (m, a) => m.sin(a), truth: sine, args: turns, most: 1 },
  cos: { f: (m, a) => m.cos(a), truth: cosine, args: turns, most: 1 },
  tan: { f: (m, a) => m.tan(a), truth: (a) => div(sine(a), cosine(a)), args: (R) => [R.range(-1.5, 1.5)], most: 2.5 },
  atan: { f: (m, a) => m.atan(a), truth: (a) => angle(a, ONE), args: (R, i) => [i % 2 ? R.range(-40, 40) : R.range(-1.2, 1.2)], most: 1.5 },
  atan2: { f: (m, a, b) => m.atan2(a, b), truth: angle, args: spot, most: 1.5 },
  asin: { f: (m, a) => m.asin(a), truth: (a) => angle(a, root(ONE - mul(a, a))), args: unit, most: 2.5 },
  acos: { f: (m, a) => m.acos(a), truth: (a) => angle(root(ONE - mul(a, a)), a), args: unit, most: 2.5 },
  exp: { f: (m, a) => m.exp(a), truth: expo, args: (R, i) => [i % 4 === 0 ? R.range(-40, 40) : i % 4 === 1 ? R.range(-0.4, 0) : R.range(-6, 3)], most: 1 },
  log: { f: (m, a) => m.log(a), truth: loga, args: (R, i) => [i % 4 === 0 ? 1 + R.range(-1e-3, 1e-3) : i % 4 === 1 ? R.range(1, 90) : i % 32 === 2 ? R.next() * 1e-9 + 1e-12 : 1 - R.next()], most: 1 },
  pow: { f: (m, a, b) => m.pow(a, b), truth: (a, b) => expo(mul(b, loga(a))), args: (R, i) => [R.range(0.01, 4), i % 4 === 0 ? R.int(-3, 6) : R.range(0.2, 2.5)], most: 8 },
  hypot: { f: (m, a, b) => m.hypot(a, b), truth: (a, b) => root(mul(a, a) + mul(b, b)), args: spot, most: 2 },
  hypot3: { f: (m, a, b, c) => m.hypot(a, b, c), truth: (a, b, c) => root(mul(a, a) + mul(b, b) + mul(c, c)), args: (R, i) => [...spot(R, i), R.range(-30, 30)], most: 2 },
};
/** the same questions on every engine: they are made of whole dice, * and + */
const asked = (name: string, n: number) => { const R = new Rng(1907), { args } = CASES[name]; return Array.from({ length: n }, (_, i) => { const [a, b = 0, c = 0] = args(R, i); return [a, b, c] as const; }); };

// ------------------------------------------------------------------ the same on every engine
/** what every engine must get from `asked`. Whoever changes a number in simmath.ts on purpose writes the new ones down, and knows that every match goes another way from then on */
export const SIGNS: Record<string, string> = { sin: 'ce2d35ce', cos: '59cd8222', tan: '5207da5d', atan: 'be0c2a3a', atan2: 'b139c59d', asin: 'e13c7325', acos: '5d2da5de', exp: '7fc76760', log: 'a70032ac', pow: '6bed48d6', hypot: '4ffcfb0b', hypot3: 'c4969b8b' };
const ASKED = 20000;
export function signs(m: Sums = OWN): Record<string, string> {
  return Object.fromEntries(Object.entries(CASES).map(([name, { f }]) => { let h = 0x811c9dc5; for (const [a, b, c] of asked(name, ASKED)) { F64[0] = f(m, a, b, c); for (const w of U32) { h = Math.imul(h ^ w, 0x01000193); h ^= h >>> 13; } } return [name, (h >>> 0).toString(16).padStart(8, '0')]; }));
}
export const wrong = (): string[] => { const s = signs(); return Object.keys(CASES).filter((k) => s[k] !== SIGNS[k]); };

// ------------------------------------------------------------------ the source files
type Files = { readFileSync(path: string, code: 'utf8'): string };
/** without what is said in it: comments and words in quotes go, `templates` stay for what is worked out in them */
const bare = (s: string) => s.replace(/`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"/g, (t) => (t[0] === '`' ? t : t[0] === '/' ? ' ' : "''"));
/** the functions of Math that every engine must round alike */
const FIXED = new Set(['PI', 'abs', 'ceil', 'floor', 'imul', 'max', 'min', 'round', 'sign', 'sqrt', 'trunc', 'fround', 'clz32']);
/** everything in one file that would not be the same on two machines */
export function loose(source: string): string[] {
  const code = bare(source), own = /import \* as Math from\s*'[^']*core\/simmath\.ts'|import \* as Math from\s*'\.\/simmath\.ts'/.test(source), out: string[] = [];
  if (!own) { for (const [t, name] of code.matchAll(/\bMath\s*\.\s*(\w+)/g)) if (!FIXED.has(name)) out.push(t); if (/\bMath\s*\[|=\s*Math\b(?!\s*\.)/.test(code) && !/export const \{[^}]*\} = Math;/.test(code)) out.push('Math[..]'); }
  for (const [name] of (/export const \{([^}]*)\} = Math;/.exec(code)?.[1] ?? '').matchAll(/\w+/g)) if (!FIXED.has(name)) out.push(name);
  for (const [t] of code.matchAll(/\*\*|\bDate\b|\bperformance\b|\bcrypto\b|\bIntl\b|\blocaleCompare\b|\btoLocale\w+|\bglobalThis\b/g)) out.push(t); return out;
}
/** every file that runs with the simulation, from sim.ts on. What is only a type is not there any more when it runs */
function files(fs: Files, from: string): Map<string, string> {
  const met = new Map<string, string>(), visit = (path: string) => {
    if (met.has(path)) return; const s = fs.readFileSync(path, 'utf8'); met.set(path, s);
    for (const [, what, to] of s.matchAll(/(?:^|;)\s*(?:import|export)\s+([^;']*?)\s*from\s*'(\.[^']+)'/gm)) { if (/^type\b/.test(what) || (/^\{[^}]*\}$/.test(what) && what.slice(1, -1).split(',').every((w) => !w.trim() || /^type\s/.test(w.trim())))) continue; visit(new URL(to, 'file://' + path).pathname.replace(/^\/([A-Za-z]:)/, '$1')); }
  }; visit(from); return met;
}

// ------------------------------------------------------------------ the report
export function check(): boolean {
  let bad = 0; const say = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info && `  (${info})`}`); }, head = (s: string) => console.log('\n' + s), f2 = (x: number) => x.toFixed(2);

  head('1. DOĞRULUK  son basamağın birimiyle en büyük hata, 320 bitlik tam sayı hesabına karşı');
  for (const [name, { f, truth, most }] of Object.entries(CASES)) {
    let own = 0, theirs = 0, at = ''; for (const [a, b, c] of asked(name, 6000)) { const t = truth(fix(a), fix(b), fix(c)), e = ulps(f(OWN, a, b, c), t); if (!(e <= own)) { own = e; at = [a, b, c].slice(0, f.length - 1).join(' '); } theirs = Math.max(theirs, ulps(f(Math, a, b, c), t)); }
    say(name.padEnd(6), own <= most, `${f2(own)}, bu motorunki ${f2(theirs)}, sınır ${most}; en zoru ${at}`);
  }

  head('2. ÖZEL DEĞERLER VE SİMETRİ');
  { const V = [0, -0, 1, -1, 0.5, -0.5, 2, -2, 3, Infinity, -Infinity, NaN, 1e300, 1e-300, 5e-324], off: string[] = []; let n = 0;
    const same = (name: string, x: number, y: number) => { n++; if (!Object.is(x, y) && !(Number.isFinite(y) && y !== 0 && Math.abs(x - y) <= 4e-16 * Math.abs(y))) off.push(`${name} ${x} yerine ${y}`); };
    for (const a of V) { for (const k of ['atan', 'asin', 'acos', 'exp', 'log'] as const) same(`${k}(${a})`, OWN[k](a), Math[k](a)); if (Math.abs(a) < 1e6 || !Number.isFinite(a)) for (const k of ['sin', 'cos', 'tan'] as const) same(`${k}(${a})`, OWN[k](a), Math[k](a));
      for (const b of V) { same(`atan2(${a}, ${b})`, OWN.atan2(a, b), Math.atan2(a, b)); same(`hypot(${a}, ${b})`, OWN.hypot(a, b), Math.hypot(a, b)); same(`hypot(${a}, ${b}, 1)`, OWN.hypot(a, b, 1), Math.hypot(a, b, 1)); if (a !== -Infinity || Number.isInteger(b)) if (!(Math.abs(a) > 1e200 || (a !== 0 && Math.abs(a) < 1e-200)) || !Number.isFinite(a)) same(`pow(${a}, ${b})`, OWN.pow(a, b), Math.pow(a, b)); } }
    say('0, -0, 1, sonsuz ve NaN motorunkiyle aynı', !off.length, off.slice(0, 6).join('; ') || `${n} değer`);
  }
  { let off = 0; for (const [a] of asked('sin', 6000)) if (Own.sin(-a) !== -Own.sin(a) || Own.cos(-a) !== Own.cos(a)) off++; for (const [a, b] of asked('atan2', 6000)) if (Own.atan2(-a, b) !== -Own.atan2(a, b) || Own.hypot(a, b) !== Own.hypot(b, -a)) off++; say('sol ile sağ aynı: sin(-x) = -sin(x), atan2(-y, x) = -atan2(y, x)', !off, off ? `${off} fark` : ''); }
  { let off = 0; for (const [a, b, c] of asked('hypot3', 6000)) if (Own.hypot(a, b) !== Math.hypot(a, b) || Own.hypot(a, b, c) !== Math.hypot(a, b, c)) off++; console.log(`    hypot bu motorun hypot'uyla ${off ? `${off} yerde başka` : 'bit bit aynı'}`); }

  head('3. HER MOTORDA AYNI BİTLER');
  { const now = signs(), theirs = signs(Math), names = Object.keys(CASES); say('imzalar yazılı olanlarla aynı', !wrong().length, names.map((k) => `${k} ${now[k]}`).join(', ')); console.log(`    bu motorun kendi Math'i: ${names.map((k) => `${k} ${theirs[k]}`).join(', ')}`); }

  head('4. HIZ  çağrı başına ns, simmath / Math');
  { const time = (m: Sums, name: string) => { const { f } = CASES[name], L = asked(name, 4096); let sum = 0, best = Infinity; for (let r = 0; r < 8; r++) { const t = performance.now(); for (let k = 0; k < 60; k++) for (const [a, b, c] of L) sum += f(m, a, b, c); best = Math.min(best, performance.now() - t); } return sum === 0.1 ? 0 : (best * 1e6) / 60 / L.length; };
    console.log('    ' + Object.keys(CASES).map((k) => `${k} ${time(OWN, k).toFixed(0)}/${time(Math, k).toFixed(0)}`).join('  ')); }

  const host = (globalThis as { process?: { getBuiltinModule?(name: string): Files } }).process, fs = host?.getBuiltinModule?.('node:fs');
  if (fs) {
    const root = decodeURIComponent(new URL('../src/', import.meta.url).pathname).replace(/^\/([A-Za-z]:)/, '$1'), all = files(fs, root + 'game/sim.ts'), text = all.get(root + 'core/simmath.ts') ?? '';
    head(`5. KAYNAK  sim.ts ile birlikte çalışan ${all.size} dosya`);
    const found = [...all].flatMap(([path, s]) => { const l = loose(s); return l.length ? [`${path.slice(root.length)}: ${[...new Set(l)].join(' ')}`] : []; });
    say('motora bağlı fonksiyon, **, tarih ve rastgele sayı yok', !found.length, found.join('; ') || `${[...all.values()].filter((s) => /import \* as Math from/.test(bare(s))).length} dosya simmath kullanıyor`);
    const seen = [['const a = Math.sin(1);', 1], ['const a = b ** 2;', 1], ["import * as Math from '../core/simmath.ts'; Math.sin(1);", 0], ['/** Math.sin */ Math.max(1, 2) // 2 ** 3', 0], ['const { cos } = Math;', 1], ['Math.random() + Date.now()', 2]] as const; say('bu tarama bir kaçağı görür', seen.every(([s, n]) => loose(s).length === n));
    const digits = Array.from({ length: 8 }, (_, i) => { const v = angle(BigInt(i + 1) * ONE, 8n * ONE), hi = near(v); return [String(hi), String(near(v - fix(hi)))]; }), rest = [near(PI - fix(Math.PI)), near(PI / 2n - fix(Math.PI / 2))].map(String), miss = [...digits.flat(), ...rest].filter((s) => !text.includes(s));
    say('elle yazılmış sabitler doğru', !miss.length, miss.length ? `beklenen: [${digits.map((d) => d[0]).join(', ')}] kalan [${digits.map((d) => d[1]).join(', ')}] pi ${rest.join(' ')}` : `${digits.length * 2 + rest.length} sayı`);
  }
  console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); return !bad;
}

const host = (globalThis as { process?: { argv: string[]; exitCode?: number } }).process;
if (host && /[\\/]simmath\.ts$/.test(host.argv[1] ?? '') && !check()) host.exitCode = 1;
