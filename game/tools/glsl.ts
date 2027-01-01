/**
 * A small GLSL ES 3.00 front end. It is as strict about types as a driver and turns a shader into JavaScript, so that node can check and run
 * the very code the GPU gets. Covers what our own shaders and the chunks of three.js use; vectors are plain arrays and never change in place.
 */
export type Val = any;
export interface Program { /** runs main() */ run(): void; set(name: string, v: Val): void; get(name: string): Val; /** a function of the shader by name */ fn(name: string): (...a: Val[]) => Val; stub(name: string, f: (...a: Val[]) => Val): void; quad: Quad; /** what goes in and out: name, qualifier and type */ io: { n: string; q: string; t: string }[] }
/** derivatives need neighbours: the four pixels of a quad run once to note their values and once more to use them */
export interface Quad { rec: boolean; k: number; notes: Val[][] }

interface Tok { k: 'n' | 'i' | 'o'; s: string; l: number }
interface Ex { t: string; c: string; /** code that stores v here */ set?: (v: string) => string }
interface Fn { name: string; js: string; ret: string; ps: { t: string; q: string; n: string }[] }

const TOK = /(\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/)|(0[xX][\da-fA-F]+[uU]?|(?:\d+\.\d*|\.\d+|\d+)(?:[eE][+-]?\d+)?[fFuU]?)|([A-Za-z_]\w*)|(<<=|>>=|\+\+|--|<=|>=|==|!=|&&|\|\||\^\^|<<|>>|[-+*/%&|^]=|[-+*/%=<>!&|^~?:;,.(){}[\]])/y;
const RESERVED = new Set('attribute varying coherent volatile restrict readonly writeonly resource atomic_uint noperspective patch sample subroutine common partition active asm class union enum typedef template this goto inline noinline public static extern external interface long short double half fixed unsigned superp input output hvec2 hvec3 hvec4 dvec2 dvec3 dvec4 fvec2 fvec3 fvec4 filter sizeof cast namespace using'.split(' '));
const QUAL = new Set(['const', 'in', 'out', 'inout', 'uniform', 'attribute', 'varying', 'flat', 'smooth', 'centroid', 'highp', 'mediump', 'lowp', 'invariant']);
const SCALAR: Record<string, string> = { float: 'vec', int: 'ivec', uint: 'uvec', bool: 'bvec' };

function tokens(src: string, line = 1): Tok[] {
  const out: Tok[] = []; TOK.lastIndex = 0;
  while (TOK.lastIndex < src.length) {
    const at = TOK.lastIndex, m = TOK.exec(src); if (!m) throw new Error(`line ${line}: strange character "${src[at]}"`);
    if (m[2]) out.push({ k: 'n', s: m[2], l: line }); else if (m[3]) out.push({ k: 'i', s: m[3], l: line }); else if (m[4]) out.push({ k: 'o', s: m[4], l: line });
    for (const c of m[0]) if (c === '\n') line++;
  }
  return out;
}

/** #if, #define and friends */
export function preprocess(src: string, defs: Record<string, string | number> = {}): Tok[] {
  const M = new Map<string, { ps: string[] | null; body: Tok[] }>(), out: Tok[] = [], stack: { on: boolean; hit: boolean }[] = []; for (const k in defs) M.set(k, { ps: null, body: tokens(String(defs[k])) });
  const expand = (ts: Tok[], ban: string[] = []): Tok[] => {
    const o: Tok[] = [];
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i], m = t.k === 'i' && !ban.includes(t.s) ? M.get(t.s) : undefined; if (!m || (m.ps && ts[i + 1]?.s !== '(')) { o.push(t); continue; }
      let body = m.body; if (m.ps) { const args: Tok[][] = [[]]; let d = 0; for (i++; i < ts.length; i++) { const s = ts[i].s; if (s === '(' && d++ === 0) continue; if (s === ')' && --d === 0) break; if (s === ',' && d === 1) args.push([]); else args[args.length - 1].push(ts[i]); } const full = args.map((a) => expand(a, ban)); body = body.flatMap((b) => { const j = b.k === 'i' ? m.ps!.indexOf(b.s) : -1; return j < 0 ? [b] : full[j] ?? []; }); }
      o.push(...expand(body.map((b) => ({ ...b, l: t.l })), [...ban, t.s]));
    }
    return o;
  };
  const truth = (s: string) => { const ts = tokens(s.replace(/defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)/g, (_, a, b) => (M.has(a ?? b) ? '1' : '0'))); return !!Function('return ' + (expand(ts).map((t) => (t.k === 'i' ? '0' : t.s)).join(' ') || '0'))(); };
  const lines = src.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).split('\n'); let buf: string[] = [], from = 1; const flush = (n: number) => { if (buf.length) out.push(...expand(tokens(buf.join('\n'), from))); buf = []; from = n; }, live = () => stack.every((s) => s.on);
  lines.forEach((ln, i) => {
    const m = /^\s*#\s*(\w+)\s*(.*?)\s*(?:\/\/.*)?$/.exec(ln); if (!m) { buf.push(live() ? ln : ''); return; } flush(i + 2); const [, d, a] = m, up = stack.slice(0, -1).every((s) => s.on), top = stack[stack.length - 1];
    if (d === 'ifdef' || d === 'ifndef' || d === 'if') { const on = live() && (d === 'if' ? truth(a) : M.has(a) === (d === 'ifdef')); stack.push({ on, hit: on }); }
    else if (d === 'elif') { top.on = up && !top.hit && truth(a); top.hit ||= top.on; } else if (d === 'else') { top.on = up && !top.hit; top.hit = true; } else if (d === 'endif') stack.pop();
    else if (live() && d === 'undef') M.delete(a); else if (live() && d === 'define') { const f = /^(\w+)(\(([^)]*)\))?\s*(.*)$/.exec(a)!; M.set(f[1], { ps: f[2] ? f[3].split(',').map((x) => x.trim()) : null, body: tokens(f[4], i + 1) }); } else if (live() && d === 'error') throw new Error(a);
  });
  flush(0); if (stack.length) throw new Error('#if without #endif'); return out;
}

const dim = (t: string) => (t in SCALAR ? 1 : +(/^[iub]?vec([234])$/.exec(t)?.[1] ?? 0)), mat = (t: string) => +(/^mat([234])$/.exec(t)?.[1] ?? 0), base = (t: string) => (t in SCALAR ? t : t[0] === 'i' ? 'int' : t[0] === 'u' ? 'uint' : t[0] === 'b' ? 'bool' : 'float'), vec = (b: string, n: number) => (n === 1 ? b : SCALAR[b] + n), seq = (n: number, f: (i: number) => string) => Array.from({ length: n }, (_, i) => f(i)).join(',');
const F1: Record<string, string> = { radians: 'x*0.017453292519943295', degrees: 'x*57.29577951308232', sin: 'Math.sin(x)', cos: 'Math.cos(x)', tan: 'Math.tan(x)', asin: 'Math.asin(x)', acos: 'Math.acos(x)', atan: 'Math.atan(x)', exp: 'Math.exp(x)', log: 'Math.log(x)', exp2: 'Math.pow(2,x)', log2: 'Math.log2(x)', sqrt: 'Math.sqrt(x)', inversesqrt: '1/Math.sqrt(x)', abs: 'Math.abs(x)', sign: 'Math.sign(x)', floor: 'Math.floor(x)', ceil: 'Math.ceil(x)', fract: 'x-Math.floor(x)', round: 'Math.round(x)', trunc: 'Math.trunc(x)' };
const F2: Record<string, string> = { pow: 'Math.pow(x,y)', mod: 'x-y*Math.floor(x/y)', min: 'Math.min(x,y)', max: 'Math.max(x,y)', step: '(y<x?0:1)', atan: 'Math.atan2(x,y)' };
const F3: Record<string, string> = { clamp: 'Math.min(Math.max(x,y),z)', mix: 'x*(1-z)+y*z', smoothstep: '((u)=>u*u*(3-2*u))(Math.min(Math.max((z-x)/(y-x),0),1))' };
const REL: Record<string, string> = { lessThan: '<', lessThanEqual: '<=', greaterThan: '>', greaterThanEqual: '>=', equal: '===', notEqual: '!==' };

class Compiler {
  i = 0; scopes: Map<string, { t: string; ro: boolean }>[] = [new Map()]; fns = new Map<string, Fn[]>(); structs = new Map<string, { t: string; n: string }[]>(); helpers = new Map<string, string>(); io: { n: string; q: string; t: string }[] = []; head: string[] = []; init: string[] = []; body: string[] = []; temps = 0; cur: Fn | null = null; ts: Tok[];
  constructor(ts: Tok[]) { this.ts = ts; }
  // ---- tokens
  get s() { return this.ts[this.i]?.s ?? '<end>'; }
  fail(m: string): never { const a = Math.max(0, this.i - 14); throw new Error(`GLSL line ${this.ts[Math.min(this.i, this.ts.length - 1)]?.l}: ${m}\n   near: ${this.ts.slice(a, this.i).map((t) => t.s).join(' ')} >>> ${this.ts.slice(this.i, this.i + 8).map((t) => t.s).join(' ')}`); }
  eat(s: string) { if (this.s !== s) this.fail(`expected "${s}"`); this.i++; }
  opt(s: string) { if (this.s !== s) return false; this.i++; return true; }
  ident() { const t = this.ts[this.i]; if (t?.k !== 'i') this.fail('expected a name'); this.i++; return t.s; }
  isType(s = this.s) { return s in SCALAR || s === 'void' || dim(s) > 0 || mat(s) > 0 || /^[iu]?sampler/.test(s) || this.structs.has(s); }
  need(n: string, code: string) { if (!this.helpers.has(n)) this.helpers.set(n, code); return n; }
  declare(n: string, t: string, ro = false) { if (RESERVED.has(n) || n.includes('__') || n.startsWith('gl_')) this.fail(`"${n}" is a reserved word`); const m = this.scopes[this.scopes.length - 1]; if (m.has(n)) this.fail(`"${n}" is declared twice`); m.set(n, { t, ro }); }
  find(n: string) { for (let i = this.scopes.length - 1; i >= 0; i--) { const v = this.scopes[i].get(n); if (v) return v; } return null; }
  zero(t: string): string { const a = /^(.*)\[(\d+)\]$/.exec(t); if (a) return `[${seq(+a[2], () => this.zero(a[1]))}]`; if (this.structs.has(t)) return `{${this.structs.get(t)!.map((f) => `${f.n}:${this.zero(f.t)}`).join(',')}}`; if (mat(t)) return `[${seq(mat(t) ** 2, () => '0')}]`; const z = base(t) === 'bool' ? 'false' : '0'; return dim(t) > 1 ? `[${seq(dim(t), () => z)}]` : z; }
  byRef(t: string) { return this.structs.has(t) || t.endsWith(']'); }
  // ---- expressions
  arith(op: string, a: Ex, b: Ex): Ex {
    const A = mat(a.t), B = mat(b.t), bad = () => this.fail(`${a.t} ${op} ${b.t}`);
    if (A || B) {
      if (op === '*' && A && B) { if (A !== B) bad(); return { t: a.t, c: `${this.need('$mm' + A, `(a,b)=>[${seq(A * A, (i) => seq(A, (k) => `a[${k * A + (i % A)}]*b[${Math.floor(i / A) * A + k}]`).replaceAll(',', '+'))}]`)}(${a.c},${b.c})` }; }
      if (op === '*' && A && dim(b.t) === A) return { t: vec('float', A), c: `${this.need('$mv' + A, `(a,b)=>[${seq(A, (i) => seq(A, (k) => `a[${k * A + i}]*b[${k}]`).replaceAll(',', '+'))}]`)}(${a.c},${b.c})` };
      if (op === '*' && B && dim(a.t) === B) return { t: vec('float', B), c: `${this.need('$vm' + B, `(a,b)=>[${seq(B, (i) => seq(B, (k) => `a[${k}]*b[${i * B + k}]`).replaceAll(',', '+'))}]`)}(${a.c},${b.c})` };
      const n = (A || B) ** 2; if (a.t !== b.t && a.t !== 'float' && b.t !== 'float') bad(); return { t: A ? a.t : b.t, c: this.wise(op, n, a, b, !A, !B) };
    }
    const n = dim(a.t), m = dim(b.t), k = base(a.t); if (!n || !m || k !== base(b.t) || k === 'bool' || (n !== m && n !== 1 && m !== 1)) bad(); if (op === '%' && k === 'float') bad();
    if (n === 1 && m === 1) { const c = `(${a.c}${op}${b.c})`; return { t: a.t, c: k === 'float' ? c : k === 'int' ? `(${c}|0)` : `(${c}>>>0)` }; }
    const t = n > m ? a.t : b.t; return { t, c: this.wise(op, dim(t), a, b, n === 1, m === 1, k) };
  }
  private wise(op: string, n: number, a: Ex, b: Ex, sa: boolean, sb: boolean, k = 'float') { const o = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div', '%': 'rem' }[op]!, w = (x: string) => (k === 'float' ? x : `(${x})|0`); return `${this.need(`$${o}${n}${sa ? 'l' : ''}${sb ? 'r' : ''}${k === 'float' ? '' : 'i'}`, `(a,b)=>[${seq(n, (i) => w(`a${sa ? '' : `[${i}]`}${op}b${sb ? '' : `[${i}]`}`))}]`)}(${a.c},${b.c})`; }
  swizzle(e: Ex, f: string): Ex {
    const n = dim(e.t), ix = [...f].map((c) => Math.max('xyzw'.indexOf(c), 'rgba'.indexOf(c), 'stpq'.indexOf(c))); if (n < 2 || f.length > 4 || ix.some((i) => i < 0 || i >= n)) this.fail(`no field .${f} in ${e.t}`); const t = vec(base(e.t), ix.length);
    const c = ix.length === 1 ? `${e.c}[${ix[0]}]` : `${this.need('$S' + ix.join(''), `v=>[${ix.map((i) => `v[${i}]`).join(',')}]`)}(${e.c})`;
    const set = e.set && ((v: string) => e.set!(`${this.need(`$P${n}_${ix.join('')}`, `(a,v)=>[${seq(n, (i) => (ix.includes(i) ? (ix.length === 1 ? 'v' : `v[${ix.indexOf(i)}]`) : `a[${i}]`))}]`)}(${e.c},${v})`)); return { t, c, set };
  }
  call(name: string, a: Ex[]): Ex {
    const own = this.fns.get(name), sig = a.map((x) => x.t).join(', '); if (own) {
      const f = own.find((q) => q.ps.length === a.length && q.ps.every((p, i) => p.t === a[i].t)); if (!f) this.fail(`${name}(${sig}) does not fit ${own.map((q) => `${name}(${q.ps.map((p) => p.t).join(', ')})`).join(' or ')}`);
      const outs = f.ps.map((p, i) => ({ p, x: a[i] })).filter(({ p }) => p.q !== 'in' && !this.byRef(p.t)); for (const { p, x } of f.ps.map((p, i) => ({ p, x: a[i] }))) if (p.q !== 'in' && !x.set) this.fail(`${name}: "${p.n}" needs a variable`); const c = `${f.js}(${a.map((x) => x.c).join(',')})`; if (!outs.length) return { t: f.ret, c };
      const t = `$t${this.temps++}`; return { t: f.ret, c: `(${t}=${c},${outs.map(({ x }, i) => x.set!(`${t}[${i + 1}]`)).join(',')},${t}[0])` };
    }
    const bad = (): never => this.fail(`no function ${name}(${sig})`), n = dim(a[0]?.t ?? ''), k = base(a[0]?.t ?? ''), args = a.map((x) => x.c).join(','), F = (x: Ex) => base(x.t) === 'float' && dim(x.t) > 0;
    const gen = (src: string, sc: boolean[], t: string, size: number) => { const v = ['x', 'y', 'z'], id = `$${name}${size}${sc.map((s) => (s ? 's' : 'v')).join('')}`; return { t, c: `${this.need(id, size === 1 ? `(${v.slice(0, sc.length)})=>${src}` : `(${sc.map((_, i) => 'abc'[i]).join(',')})=>{const f=(${v.slice(0, sc.length)})=>${src};return [${seq(size, (i) => `f(${sc.map((s, j) => 'abc'[j] + (s ? '' : `[${i}]`)).join(',')})`)}]}`)}(${args})` }; };
    if (a.length === 1 && name in F1) { if (!n || (k !== 'float' && name !== 'abs' && name !== 'sign')) bad(); return gen(F1[name], [false], a[0].t, n); }
    if (a.length === 2 && name in F2) { const m = dim(a[1].t); if (!n || !m || base(a[1].t) !== k || (k !== 'float' && name !== 'min' && name !== 'max')) bad(); if (n !== m && !(m === 1 && ['mod', 'min', 'max'].includes(name)) && !(n === 1 && name === 'step')) bad(); return gen(F2[name], [n === 1, m === 1], n > m ? a[0].t : a[1].t, Math.max(n, m)); }
    if (a.length === 3 && name in F3) { const d = a.map((x) => dim(x.t)), big = name === 'smoothstep' ? 2 : 0; if (name === 'mix' && base(a[2].t) === 'bool') return { t: a[0].t, c: n === 1 ? `(${a[2].c}?${a[1].c}:${a[0].c})` : `${this.need('$sel' + n, `(a,b,c)=>[${seq(n, (i) => `c[${i}]?b[${i}]:a[${i}]`)}]`)}(${args})` }; if (d.includes(0) || a.some((x) => base(x.t) !== k) || (k !== 'float' && name !== 'clamp')) bad(); if (name === 'mix' ? d[0] !== d[1] || (d[2] !== 1 && d[2] !== d[0]) : d.some((x, i) => i !== big && x !== 1 && x !== d[big]) || (name === 'clamp' ? d[1] !== d[2] : d[0] !== d[1])) bad(); return gen(F3[name], d.map((x) => x === 1), a[big].t, d[big]); }
    if (name in REL && a.length === 2) { if (n < 2 || a[0].t !== a[1].t) bad(); return { t: 'bvec' + n, c: `${this.need(`$${name}${n}`, `(a,b)=>[${seq(n, (i) => `a[${i}]${REL[name]}b[${i}]`)}]`)}(${args})` }; }
    switch (name) {
      case 'dFdx': case 'dFdy': case 'fwidth': if (a.length !== 1 || !F(a[0])) bad(); return { t: a[0].t, c: `$${name}(${args},${n})` };
      case 'length': if (a.length !== 1 || !F(a[0])) bad(); return { t: 'float', c: n === 1 ? `Math.abs(${args})` : `${this.need('$len' + n, `a=>Math.sqrt(${seq(n, (i) => `a[${i}]*a[${i}]`).replaceAll(',', '+')})`)}(${args})` };
      case 'dot': case 'distance': if (a.length !== 2 || !F(a[0]) || a[0].t !== a[1].t) bad(); return { t: 'float', c: n === 1 ? (name === 'dot' ? `(${a[0].c}*${a[1].c})` : `Math.abs(${a[0].c}-${a[1].c})`) : `${this.need(`$${name}${n}`, name === 'dot' ? `(a,b)=>${seq(n, (i) => `a[${i}]*b[${i}]`).replaceAll(',', '+')}` : `(a,b)=>Math.sqrt(${seq(n, (i) => `(a[${i}]-b[${i}])**2`).replaceAll(',', '+')})`)}(${args})` };
      case 'normalize': if (a.length !== 1 || !F(a[0])) bad(); return { t: a[0].t, c: n === 1 ? `Math.sign(${args})` : `${this.need('$nrm' + n, `a=>{const l=1/Math.sqrt(${seq(n, (i) => `a[${i}]*a[${i}]`).replaceAll(',', '+')});return [${seq(n, (i) => `a[${i}]*l`)}]}`)}(${args})` };
      case 'cross': if (a.length !== 2 || a[0].t !== 'vec3' || a[1].t !== 'vec3') bad(); return { t: 'vec3', c: `${this.need('$cross', '(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]]')}(${args})` };
      case 'reflect': if (a.length !== 2 || a[0].t !== a[1].t || !F(a[0])) bad(); return { t: a[0].t, c: `${this.need('$refl' + n, `(a,b)=>{const d=2*(${seq(n, (i) => `a[${i}]*b[${i}]`).replaceAll(',', '+')});return [${seq(n, (i) => `a[${i}]-d*b[${i}]`)}]}`)}(${args})` };
      case 'transpose': { const m = mat(a[0].t); if (!m) bad(); return { t: a[0].t, c: `${this.need('$tr' + m, `a=>[${seq(m * m, (i) => `a[${(i % m) * m + Math.floor(i / m)}]`)}]`)}(${args})` }; }
      case 'any': case 'all': if (k !== 'bool' || n < 2) bad(); return { t: 'bool', c: `(${args}).${name === 'any' ? 'some' : 'every'}(Boolean)` };
      case 'not': if (k !== 'bool' || n < 2) bad(); return { t: a[0].t, c: `(${args}).map(x=>!x)` };
      case 'isnan': case 'isinf': if (!F(a[0]) || n !== 1) bad(); return { t: 'bool', c: name === 'isnan' ? `Number.isNaN(${args})` : `!Number.isFinite(${args})` };
      case 'texture': case 'textureLod': if (!/sampler/.test(a[0].t) || a[1]?.t !== (a[0].t === 'samplerCube' ? 'vec3' : 'vec2') || (a[2] && a[2].t !== 'float') || (name === 'textureLod' && !a[2])) bad(); return { t: 'vec4', c: `${a[0].c}(${args.slice(a[0].c.length + 1)})` };
      case 'texelFetch': if (a[1]?.t !== 'ivec2' || a[2]?.t !== 'int') bad(); return { t: 'vec4', c: `${a[0].c}(${a[1].c},-1)` };
      case 'textureSize': if (a[1]?.t !== 'int') bad(); return { t: 'ivec2', c: `${a[0].c}.size` };
    }
    return bad();
  }
  construct(t: string, a: Ex[]): Ex {
    if (this.structs.has(t)) { const f = this.structs.get(t)!; if (f.length !== a.length || f.some((x, i) => x.t !== a[i].t)) this.fail(`${t}(${a.map((x) => x.t).join(', ')})`); return { t, c: `({${f.map((x, i) => `${x.n}:${a[i].c}`).join(',')}})` }; }
    const M = mat(t), want = M ? M * M : dim(t), b = M ? 'float' : base(t), bad = () => this.fail(`${t}(${a.map((x) => x.t).join(', ')})`), conv = (x: string, from: string) => (from === b ? x : b === 'float' ? `Number(${x})` : b === 'bool' ? `Boolean(${x})` : b === 'int' ? `Math.trunc(${x})` : `(Math.trunc(${x})>>>0)`);
    if (!a.length || a.some((x) => !dim(x.t) && !mat(x.t))) bad();
    if (a.length === 1) {
      const s = a[0], m = mat(s.t); if (m) { if (!M) bad(); return { t, c: `(m=>[${seq(want, (i) => { const c = Math.floor(i / M), r = i % M; return c < m && r < m ? `m[${c * m + r}]` : c === r ? '1' : '0'; })}])(${s.c})` }; }
      if (dim(s.t) === 1) { const c = conv(s.c, base(s.t)); if (want === 1) return { t, c }; return { t, c: M ? `(s=>[${seq(want, (i) => (Math.floor(i / M) === i % M ? 's' : '0'))}])(${c})` : `(s=>[${seq(want, () => 's')}])(${c})` }; }
      if (dim(s.t) < want || M) bad(); return want === 1 ? { t, c: conv(`${s.c}[0]`, base(s.t)) } : { t, c: `(v=>[${seq(want, (i) => conv(`v[${i}]`, base(s.t)))}])(${s.c})` };
    }
    let n = 0; const parts = a.map((x) => { if (n >= want || mat(x.t)) bad(); const d = dim(x.t); n += d; return d === 1 ? conv(x.c, base(x.t)) : base(x.t) === b ? `...${x.c}` : `...${x.c}.map(x=>${conv('x', base(x.t))})`; }); if (n < want || (M && n > want)) bad(); return { t, c: n > want ? `[${parts.join(',')}].slice(0,${want})` : `[${parts.join(',')}]` };
  }
  args(): Ex[] { const a: Ex[] = []; this.eat('('); if (this.s === 'void') this.i++; while (this.s !== ')') { a.push(this.assign()); if (!this.opt(',')) break; } this.eat(')'); return a; }
  primary(): Ex {
    const t = this.ts[this.i]; if (!t) this.fail('unexpected end'); if (t.k === 'n') { this.i++; const u = /[uU]$/.test(t.s), f = !/^0[xX]/.test(t.s) && /[.eEfF]/.test(t.s); return { t: f ? 'float' : u ? 'uint' : 'int', c: String(Number(t.s.replace(/[fFuU]$/, ''))) }; }
    if (this.opt('(')) { const e = this.expr(); this.eat(')'); return { t: e.t, c: `(${e.c})`, set: e.set }; } if (t.k !== 'i') this.fail(`unexpected "${t.s}"`); this.i++;
    if (t.s === 'true' || t.s === 'false') return { t: 'bool', c: t.s };
    if (this.isType(t.s)) { if (this.opt('[')) { const n = this.s === ']' ? 0 : this.size(); this.eat(']'); const a = this.args(); if ((n && a.length !== n) || a.some((x) => x.t !== t.s)) this.fail('array constructor'); return { t: `${t.s}[${a.length}]`, c: `[${a.map((x) => x.c).join(',')}]` }; } return this.construct(t.s, this.args()); }
    if (this.s === '(') return this.call(t.s, this.args());
    const v = this.find(t.s); if (!v) this.fail(`"${t.s}" is unknown`); return { t: v.t, c: t.s.replace(/^gl_/, '$gl_') + '_', set: v.ro ? undefined : (x) => `${t.s.replace(/^gl_/, '$gl_')}_=${x}` };
  }
  postfix(): Ex {
    let e = this.primary(); for (;;) {
      if (this.opt('.')) { const f = this.ident(), st = this.structs.get(e.t), b = e; if (st) { const m = st.find((x) => x.n === f); if (!m) this.fail(`no field .${f} in ${e.t}`); e = { t: m.t, c: `${b.c}.${f}`, set: b.set && ((v) => `${b.c}.${f}=${v}`) }; } else if (e.t.endsWith(']') && f === 'length') { this.eat('('); this.eat(')'); e = { t: 'int', c: `${e.c}.length` }; } else e = this.swizzle(e, f); }
      else if (this.opt('[')) { const i = this.expr(); this.eat(']'); if (base(i.t) === 'float' || dim(i.t) !== 1) this.fail('index must be an int'); const b = e, arr = /^(.*)\[\d+\]$/.exec(e.t), m = mat(e.t); if (arr) e = { t: arr[1], c: `${b.c}[${i.c}]`, set: b.set && ((v) => `${b.c}[${i.c}]=${v}`) }; else if (m) e = { t: vec('float', m), c: `${this.need('$col' + m, `(a,i)=>a.slice(i*${m},i*${m}+${m})`)}(${b.c},${i.c})`, set: b.set && ((v) => b.set!(`${this.need('$pcol' + m, `(a,i,v)=>a.map((x,j)=>Math.floor(j/${m})===i?v[j%${m}]:x)`)}(${b.c},${i.c},${v})`)) }; else if (dim(e.t) > 1) e = { t: base(e.t), c: `${b.c}[${i.c}]`, set: b.set && ((v) => b.set!(`${b.c}.map((x,j)=>j===${i.c}?${v}:x)`)) }; else this.fail(`${e.t} has no elements`); }
      else if (this.s === '++' || this.s === '--') { const op = this.s[0]; this.i++; if (!e.set) this.fail('not a variable'); const one = { t: e.t, c: '1' }; e = { t: e.t, c: `(${e.set(this.arith(op, e, one).c)})` }; } else return e;
    }
  }
  unary(): Ex {
    if (this.opt('+')) return this.unary(); if (this.opt('-')) { const e = this.unary(); if (base(e.t) === 'bool') this.fail('-' + e.t); const n = mat(e.t) ** 2 || dim(e.t); return { t: e.t, c: n === 1 ? `(-${e.c})` : `${this.need('$neg' + n, `a=>[${seq(n, (i) => `-a[${i}]`)}]`)}(${e.c})` }; }
    if (this.opt('!')) { const e = this.unary(); if (e.t !== 'bool') this.fail('!' + e.t); return { t: 'bool', c: `(!${e.c})` }; } if (this.opt('~')) { const e = this.unary(); return { t: e.t, c: `(~${e.c})` }; }
    if (this.s === '++' || this.s === '--') { const op = this.s[0]; this.i++; const e = this.unary(); if (!e.set) this.fail('not a variable'); return { t: e.t, c: `(${e.set(this.arith(op, e, { t: e.t, c: '1' }).c)})` }; } return this.postfix();
  }
  binary(l = 0): Ex {
    const L = [['||'], ['^^'], ['&&'], ['|'], ['^'], ['&'], ['==', '!='], ['<', '>', '<=', '>='], ['<<', '>>'], ['+', '-'], ['*', '/', '%']]; if (l === L.length) return this.unary(); let a = this.binary(l + 1);
    while (L[l].includes(this.s)) {
      const op = this.s; this.i++; const b = this.binary(l + 1);
      if (l > 8) a = this.arith(op, a, b); else if (l < 3) { if (a.t !== 'bool' || b.t !== 'bool') this.fail(`${a.t} ${op} ${b.t}`); a = { t: 'bool', c: op === '^^' ? `(${a.c}!==${b.c})` : `(${a.c}${op}${b.c})` }; }
      else if (l === 6) { if (a.t !== b.t) this.fail(`${a.t} ${op} ${b.t}`); a = { t: 'bool', c: dim(a.t) === 1 ? `(${a.c}${op}=${b.c})` : `(${op === '!=' ? '!' : ''}((a,b)=>a.every((x,i)=>x===b[i]))(${a.c},${b.c}))` }; } else if (l === 7) { if (a.t !== b.t || dim(a.t) !== 1 || a.t === 'bool') this.fail(`${a.t} ${op} ${b.t}`); a = { t: 'bool', c: `(${a.c}${op}${b.c})` }; }
      else { if (base(a.t) === 'float' || base(a.t) === 'bool' || dim(a.t) !== 1) this.fail(`${a.t} ${op} ${b.t}`); a = { t: a.t, c: base(a.t) === 'uint' ? `((${a.c}${op === '>>' ? '>>>' : op}${b.c})>>>0)` : `(${a.c}${op}${b.c})` }; }
    }
    return a;
  }
  assign(): Ex {
    const c = this.binary(); if (this.opt('?')) { if (c.t !== 'bool') this.fail(`${c.t} ? :`); const a = this.assign(); this.eat(':'); const b = this.assign(); if (a.t !== b.t) this.fail(`? ${a.t} : ${b.t}`); return { t: a.t, c: `(${c.c}?${a.c}:${b.c})` }; }
    const m = /^([-+*/%&|^]|<<|>>)?=$/.exec(this.s); if (!m) return c; this.i++; const r = this.assign(); if (!c.set) this.fail('this cannot be assigned to'); const v = m[1] ? this.arith(m[1], c, r) : r; if (v.t !== c.t) this.fail(`${c.t} = ${v.t}`); return { t: c.t, c: `(${c.set(this.byRef(v.t) ? `$copy(${v.c})` : v.c)})` };
  }
  expr(): Ex { let e = this.assign(); while (this.opt(',')) { const b = this.assign(); e = { t: b.t, c: `(${e.c},${b.c})` }; } return e; }
  size() { const e = this.binary(), n = Number(Function('return ' + e.c.replace(/\b(\w+)_\b/g, (_, k) => String(this.consts.get(k))))()); if (!(n > 0)) this.fail('array size'); return n; }
  consts = new Map<string, number>();
  // ---- statements
  decl(q: string[], global: boolean): string {
    let t = this.ident(), out = ''; if (!this.isType(t) || t === 'void') this.fail(`"${t}" is no type`); if (this.opt('[')) { t += `[${this.size()}]`; this.eat(']'); }
    do {
      const n = this.ident(); let ty = t; if (this.opt('[')) { ty = `${t}[${this.size()}]`; this.eat(']'); } const io = q.find((x) => ['uniform', 'attribute', 'varying', 'in', 'out'].includes(x)), ro = q.includes('const') || io === 'uniform' || io === 'attribute' || io === 'in'; let v = this.zero(ty);
      if (this.opt('=')) { const e = this.assign(); if (e.t !== ty) this.fail(`${ty} ${n} = ${e.t}`); v = this.byRef(ty) ? `$copy(${e.c})` : e.c; if (q.includes('const') && e.t === 'int') { try { this.consts.set(n, Number(Function('return ' + e.c)())); } catch { /* not a plain number */ } } } else if (q.includes('const')) this.fail(`const ${n} without a value`); else if (/sampler/.test(ty)) v = 'null';
      this.declare(n, ty, ro); if (!global) out += `let ${n}_=${v};`; else { this.head.push(`let ${n}_=${io ? (/sampler/.test(ty) ? 'null' : v) : 'undefined'};`); if (io) this.io.push({ n, q: io, t: ty }); else this.init.push(`${n}_=${v};`); }
    } while (this.opt(',')); this.eat(';'); return out;
  }
  block(own = true): string { this.eat('{'); if (own) this.scopes.push(new Map()); let c = '{'; while (this.s !== '}') c += this.stmt(); this.i++; if (own) this.scopes.pop(); return c + '}'; }
  cond() { this.eat('('); const e = this.expr(); this.eat(')'); if (e.t !== 'bool') this.fail(`condition is ${e.t}`); return e.c; }
  sub() { this.scopes.push(new Map()); const c = this.s === '{' ? this.block(false) : `{${this.stmt()}}`; this.scopes.pop(); return c; }
  stmt(): string {
    const s = this.s; if (s === '{') return this.block(); if (this.opt(';')) return ''; if (this.opt('if')) { const c = this.cond(), a = this.sub(); return `if(${c})${a}` + (this.opt('else') ? `else ${this.sub()}` : ''); }
    if (this.opt('for')) { this.eat('('); this.scopes.push(new Map()); const a = this.stmt(), c = this.s === ';' ? 'true' : this.expr().c; this.eat(';'); const n = this.s === ')' ? '' : this.expr().c; this.eat(')'); const b = this.sub(); this.scopes.pop(); return `{${a}for(;${c};${n})${b}}`; }
    if (this.opt('while')) return `while(${this.cond()})${this.sub()}`; if (this.opt('discard')) { this.eat(';'); return 'throw $discard;'; } if (this.opt('break')) { this.eat(';'); return 'break;'; } if (this.opt('continue')) { this.eat(';'); return 'continue;'; }
    if (this.opt('return')) { const f = this.cur!, o = f.ps.filter((p) => p.q !== 'in' && !this.byRef(p.t)).map((p) => p.n + '_'), e = this.s === ';' ? null : this.expr(); this.eat(';'); if ((e?.t ?? 'void') !== f.ret) this.fail(`${f.ret} ${f.name}() returns ${e?.t ?? 'nothing'}`); return o.length ? `return [${e?.c ?? 'undefined'},${o}];` : `return ${e?.c ?? ''};`; }
    const q: string[] = []; while (QUAL.has(this.s)) { q.push(this.s); this.i++; } const nx = this.ts[this.i + 1]; if (q.length || (this.isType() && (nx?.k === 'i' || nx?.s === '['))) return this.decl(q, false); const e = this.expr(); this.eat(';'); return e.c + ';';
  }
  func(ret: string, name: string) {
    const ps: Fn['ps'] = []; this.eat('('); if (this.s === 'void') this.i++; while (this.s !== ')') { let q = 'in', ro = false; while (QUAL.has(this.s)) { if (this.s === 'const') ro = true; else if (/^(in|out|inout)$/.test(this.s)) q = this.s; this.i++; } let t = this.ident(); if (!this.isType(t)) this.fail(`"${t}" is no type`); const n = this.s === ',' || this.s === ')' ? `$${ps.length}` : this.ident(); if (this.opt('[')) { t += `[${this.size()}]`; this.eat(']'); } ps.push({ t, q: ro && q === 'in' ? 'in' : q, n }); if (!this.opt(',')) break; } this.eat(')');
    const all = this.fns.get(name) ?? [], js = `${name}$${ps.map((p) => p.t.replace(/[[\]]/g, '_')).join('$')}`; let f = all.find((x) => x.js === js); if (f?.ret !== undefined && f.ret !== ret) this.fail(`${name}() has two return types`); if (!f) { f = { name, js, ret, ps }; this.fns.set(name, [...all, f]); } if (this.opt(';')) return; f.ps = ps;
    this.cur = f; const t0 = this.temps; this.scopes.push(new Map()); for (const p of ps) if (!p.n.startsWith('$')) this.declare(p.n, p.t); const b = this.block(), o = ps.filter((p) => p.q !== 'in' && !this.byRef(p.t)).map((p) => p.n + '_'); this.scopes.pop(); this.cur = null; if (ret !== 'void' && !b.includes('return')) this.fail(`${name}() returns nothing`);
    this.body.push(`let ${js}=function(${ps.map((p) => p.n + '_').join(',')}){${this.temps > t0 ? `let ${seq(this.temps - t0, (i) => `$t${t0 + i}`)};` : ''}${b}${o.length ? `return [undefined,${o}];` : ''}};`);
  }
  unit() {
    while (this.i < this.ts.length) {
      if (this.opt(';')) continue; if (this.opt('precision')) { while (!this.opt(';')) this.i++; continue; } if (this.opt('layout')) { this.eat('('); while (!this.opt(')')) this.i++; }
      if (this.opt('struct')) { const n = this.ident(), f: { t: string; n: string }[] = []; this.eat('{'); while (!this.opt('}')) { while (QUAL.has(this.s)) this.i++; const t = this.ident(); if (!this.isType(t)) this.fail(`"${t}" is no type`); do { const m = this.ident(); let ty = t; if (this.opt('[')) { ty = `${t}[${this.size()}]`; this.eat(']'); } f.push({ t: ty, n: m }); } while (this.opt(',')); this.eat(';'); } this.structs.set(n, f); this.eat(';'); continue; }
      const q: string[] = []; while (QUAL.has(this.s)) { q.push(this.s); this.i++; } if (this.ts[this.i + 2]?.s === '(' && this.isType()) { const t = this.ident(); this.func(t, this.ident()); } else this.decl(q, true);
    }
  }
}

const RUNTIME = `
const $discard={discard:true},$Q={rec:false,k:0,notes:[[],[],[],[]]},$copy=(v)=>Array.isArray(v)?v.slice():{...v};let $n=0;
const $note=(v)=>{const i=$n++;if($Q.rec)$Q.notes[$Q.k][i]=v;return i},$sub=(a,b,n)=>a===undefined||b===undefined?(n===1?0:Array(n).fill(0)):n===1?a-b:a.map((x,i)=>x-b[i]),$abs=(v,n)=>n===1?Math.abs(v):v.map(Math.abs);
const dFdxAt=(i,n)=>$sub($Q.notes[$Q.k|1][i],$Q.notes[$Q.k&2][i],n),dFdyAt=(i,n)=>$sub($Q.notes[$Q.k|2][i],$Q.notes[$Q.k&1][i],n);
const $dFdx=(v,n)=>{const i=$note(v);return $Q.rec?$sub(undefined,undefined,n):dFdxAt(i,n)},$dFdy=(v,n)=>{const i=$note(v);return $Q.rec?$sub(undefined,undefined,n):dFdyAt(i,n)};
const $fwidth=(v,n)=>{const i=$note(v);if($Q.rec)return $sub(undefined,undefined,n);const a=$abs(dFdxAt(i,n),n),b=$abs(dFdyAt(i,n),n);return n===1?a+b:a.map((x,j)=>x+b[j])};
`;

/** checks a shader and makes it runnable; `defs` are #defines */
export function compile(src: string, defs: Record<string, string | number> = {}, kind: 'vertex' | 'fragment' = 'fragment'): Program {
  const c = new Compiler(preprocess(src, { texture2D: 'texture', textureCube: 'texture', texture2DLodEXT: 'textureLod', ...defs })), out = kind === 'vertex' ? [['gl_Position', 'vec4']] : [['gl_FragColor', 'vec4'], ['gl_FragCoord', 'vec4'], ['gl_FrontFacing', 'bool']]; for (const [n, t] of out) { c.scopes[0].set(n, { t, ro: false }); c.head.push(`let $${n}_=${n === 'gl_FrontFacing' ? 'true' : '[0,0,0,1]'};`); c.io.push({ n: '$' + n, q: 'gl', t }); }
  c.unit(); if (!c.fns.has('main')) throw new Error('no main()'); const fns = [...c.fns.values()].flat().filter((f) => c.body.some((b) => b.startsWith(`let ${f.js}=`)));
  const js = `${RUNTIME}${[...c.helpers].map(([k, v]) => `const ${k}=${v};`).join('\n')}\n${c.head.join('\n')}\n${c.body.join('\n')}\nreturn {quad:$Q,run(){$n=0;${c.init.join('')}main$();},set(k,v){switch(k){${c.io.map(({ n }) => `case ${JSON.stringify(n.replace('$', ''))}:${n}_=v;break;`).join('')}}},get(k){switch(k){${c.io.map(({ n }) => `case ${JSON.stringify(n.replace('$', ''))}:return ${n}_;`).join('')}}},fn(k){return {${fns.map((f) => `${JSON.stringify(f.name)}:${f.js}`).join(',')}}[k]},stub(k,f){${fns.map((f) => `if(k===${JSON.stringify(f.name)})${f.js}=f;`).join('')}}};`;
  return Object.assign(Function(js)(), { io: c.io });
}

/** three.js: resolves #include and unrolls the marked loops, like WebGLProgram does */
export function assemble(src: string, chunks: Record<string, string>, nums: Record<string, number>): string {
  const inc = (s: string): string => s.replace(/^[ \t]*#include +<([\w\d./]+)>/gm, (_, n) => { if (!(n in chunks)) throw new Error('no chunk ' + n); return inc(chunks[n]); }); let s = inc(src); for (const k in nums) s = s.replace(new RegExp(`\\b${k}\\b`, 'g'), String(nums[k]));
  return s.replace(/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g, (_, a, b, body) => { let r = ''; for (let i = +a; i < +b; i++) r += body.replace(/\[\s*i\s*\]/g, `[ ${i} ]`).replace(/UNROLLED_LOOP_INDEX/g, String(i)); return r; });
}
