// node tools/packs.ts - model paketleri: gerçekleri eksiksiz yüklenir; kompakt statın paketi gelmez, yarım gelir ya da tanımına uymazsa bu yüklenirken anlaşılır ve oyun büyük statta sürer
import { registerHooks, stripTypeScriptTypes } from 'node:module';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';

const G = globalThis as any, ROOT = fileURLToPath(new URL('..', import.meta.url)); let bad = 0; const check = (name: string, ok: boolean, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info ? '  ' + info : ''}`); };
registerHooks({ load(url, ctx, next) {
  if (/\/src\/.*\.json$/.test(url)) return { format: 'module', shortCircuit: true, source: 'export default ' + readFileSync(fileURLToPath(url), 'utf8') };
  if (!/\/src\/.*\.ts$/.test(url)) return next(url, ctx); return { format: 'module', shortCircuit: true, source: stripTypeScriptTypes(readFileSync(fileURLToPath(url), 'utf8'), { mode: 'transform' }).replaceAll('import.meta.env.BASE_URL', '"/"') };
} });
{ const pen: any = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 700 }) : () => {}), set: () => true }); G.document = { createElement: () => ({ width: 0, height: 0, getContext: () => pen }) }; }
const { loadPack, packGeometry } = await import('../src/core/assets.ts'), { Stadium } = await import('../src/render/stadium.ts'), { airU } = await import('../src/render/daylight.ts');

// ------------------------------------------------------------------ a server with the real files, but for those in `swap`
type Swap = Record<string, () => Response>;
const raw = (f: string) => readFileSync(`${ROOT}public/assets/${f}`), index = (name: string) => JSON.parse(raw(name + '.json').toString()), reply = (body: any, status = 200) => new Response(body, { status });
const serve = (swap: Swap = {}) => { G.fetch = async (u: string) => { const f = u.split('/').pop()!; return swap[f] ? swap[f]() : reply(raw(f)); }; };
/** what came of it, null = loaded */
const failure = async (work: () => Promise<unknown>) => { try { await work(); return null; } catch (e: any) { return String(e?.message ?? e); } };
const build = async () => { const s: any = new Stadium(); await s.init(new THREE.Scene()); return s; };
const PARTS = ['bowl', 'glass', 'ribbon', 'roof', 'steel', 'dark'], JSON_ = 'stadium-compact.json', BIN = 'stadium-compact.bin', PAGE = '<!doctype html><title>Noname Soccer</title>';
/** six parts with triangles in them, at place k */
const stands = (s: any, k: number) => s.halls[k].all.slice(0, 6).every((m: THREE.Mesh) => m.visible && m.geometry.index!.count > 0 && ['position', 'normal', 'color', 'uv'].every((a) => m.geometry.attributes[a].count === m.geometry.attributes.position.count));

console.log('\n1. GERÇEK PAKETLER');
{
  const plain = async (u: string) => { const b = raw(u.split('/').pop()!); return { json: async () => JSON.parse(b.toString()), arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length) }; };      // what the other tools hand over: no status at all
  for (const [how, set] of [['tarayıcıdaki gibi', () => serve()], ['öbür araçların durumsuz dosyalarıyla', () => { G.fetch = plain; }]] as [string, () => void][]) {
    set(); let n = 0; const wrong: string[] = [];
    for (const name of ['player', 'keeper', 'hair', 'stadium', 'stadium-compact']) {
      const { bones = [], ...meta } = index(name), p = await loadPack(name).catch((e: Error) => { wrong.push(e.message); return null; }); if (!p) continue; if (p.bones.length !== bones.length || Object.keys(p.meta).length !== Object.keys(meta).length) wrong.push(name);
      for (const part of new Set(Object.keys(meta).map((k) => k.split('.')[0]))) { const g = packGeometry(p, part); n++; if (g.index!.count !== meta[part + '.index'].n || g.attributes.position.count !== meta[part + '.position'].n || Object.keys(g.attributes).length + 1 !== Object.keys(meta).filter((k) => k.startsWith(part + '.')).length) wrong.push(`${name} ${part}`); }
    }
    check(`oyuncu, kaleci, saç ve iki stat eksiksiz, ${how}`, !wrong.length && n === 32, wrong.join(', ') || `${n} parça`);
  }
  serve(); const s = await build(); check('iki stat da kurulur, geçiş çalışır', s.halls.length === 2 && stands(s, 0) && s.show(1) && s.ground === 1 && stands(s, 1) && s.show(0));
}

console.log('\n2. KOMPAKT PAKET BOZUKSA BÜYÜK STAT');
{
  /** the real index with something changed in it; the real blob with something changed in it */
  const meta = (f: (m: any) => void): Swap => ({ [JSON_]: () => { const m = index('stadium-compact'); f(m); return reply(JSON.stringify(m)); } }), blob = (f: (b: Buffer) => Uint8Array): Swap => ({ [BIN]: () => reply(f(raw(BIN))) }), dead = () => { throw new TypeError('Failed to fetch'); };
  const M = index('stadium-compact'), size = Math.max(...Object.values<any>(M).map((e) => e.o + e.n * e.c * ({ float32: 4, uint32: 4, int16: 2, uint8: 1 } as Record<string, number>)[e.t]));
  const CASES: [string, Swap][] = [
    ['iki dosya da 404', { [JSON_]: () => reply(PAGE, 404), [BIN]: () => reply(PAGE, 404) }], ['tanım 404', { [JSON_]: () => reply(PAGE, 404) }], ['ikili 404', { [BIN]: () => reply('', 404) }], ['ikili 500, gövdesi sağlam', { [BIN]: () => reply(raw(BIN), 500) }], ['tanım 404, gövdesi sağlam', { [JSON_]: () => reply(raw(JSON_), 404) }],
    ['ağ yok', { [JSON_]: dead, [BIN]: dead }], ['ikili yolda koptu', { [BIN]: dead }], ['tanım yerine sayfa, 200', { [JSON_]: () => reply(PAGE) }], ['ikili yerine sayfa, 200', { [BIN]: () => reply(PAGE) }], ['tanımın yarısı', { [JSON_]: () => reply(raw(JSON_).subarray(0, 900)) }],
    ['ikili 4 bayt', blob((b) => b.subarray(0, 4))], ['ikili boş', blob((b) => b.subarray(0, 0))], ['ikilinin yarısı', blob((b) => b.subarray(0, b.length >> 1))], ['ikili bir bayt kısa', blob((b) => b.subarray(0, size - 1))],
    ...['{}', '[]', 'null', '7', '"x"', '{"bones":[]}'].map((t): [string, Swap] => [`tanım ${t}`, { [JSON_]: () => reply(t) }]),
    ['bir parça yok', meta((m) => { for (const k in m) if (k.startsWith('dark.')) delete m[k]; })], ['uv yok', meta((m) => { delete m['roof.uv']; })], ['üçgenler yok', meta((m) => { delete m['bowl.index']; })], ['köşeler yok', meta((m) => { delete m['steel.position']; })], ['girdi null', meta((m) => { m['glass.color'] = null; })], ['girdi {}', meta((m) => { m['glass.color'] = {}; })],
    ['bilinmeyen tür', meta((m) => { m['bowl.uv'].t = 'float64'; })], ['tür constructor', meta((m) => { m['bowl.uv'].t = 'constructor'; })], ['aynı boyda başka tür', meta((m) => { m['bowl.position'].t = 'uint32'; })], ['başka bileşen sayısı', meta((m) => { m['bowl.normal'].c = 3; })], ['norm yok', meta((m) => { delete m['bowl.normal'].norm; })],
    ['kaymış başlangıç', meta((m) => { m['bowl.uv'].o += 2; })], ['eksi başlangıç', meta((m) => { m['bowl.uv'].o = -4; })], ['taşan başlangıç', meta((m) => { m['dark.index'].o += 4; })], ['başlangıç yok', meta((m) => { delete m['bowl.uv'].o; })],
    ['sıfır köşe', meta((m) => { for (const k of ['position', 'normal', 'color', 'uv']) m['dark.' + k].n = 0; })], ['kesirli sayı', meta((m) => { m['dark.uv'].n = 59.5; })], ['yazıyla sayı', meta((m) => { m['dark.uv'].n = '60'; })], ['dev sayı', meta((m) => { m['dark.uv'].n = 1e300; })], ['köşelerden az renk', meta((m) => { m['dark.color'].n = 59; })], ['yarım üçgen', meta((m) => { m['dark.index'].n = 89; })],
    ['olmayan köşeye üçgen', blob((b) => { b.writeUInt32LE(M['dark.position'].n, M['dark.index'].o); return b; })], ['başka paketin tanımı', { [JSON_]: () => reply(raw('stadium.json')) }], ['başka paketin ikilisi', { [BIN]: () => reply(raw('stadium.bin')) }],
  ];
  const warn = console.warn;
  for (const [name, swap] of CASES) {
    serve(swap); const said: string[] = []; console.warn = (...a: unknown[]) => { said.push(a.join(' ')); }; let s: any = null; const why = await failure(async () => { s = await build(); }); console.warn = warn;
    const well = !why && s.halls.length === 1 && stands(s, 0) && !s.show(1) && s.ground === 0 && airU.uShade.value[5] === 0 && s.beams.visible && s.flareRows(1).length === 16; check(name, well && said.length === 1 && /^stadium-compact okunamadı/.test(said[0]), why ?? (said.length === 1 ? said[0].replace('stadium-compact okunamadı ', '').slice(0, 90) : `${said.length} uyarı`));
  }
  serve(); const s = await build(); check('paket düzelince kompakt stat yine var', s.halls.length === 2 && s.show(1) && stands(s, 1));
}

console.log('\n3. VAZGEÇİLMEZ PAKETLER');
{
  // nothing stands in for these: loading ends with a reason the page can show, and not in an empty ground
  const why = async (swap: Swap, work: () => Promise<unknown>) => { serve(swap); return (await failure(work)) ?? 'yüklendi'; };
  const gone = await why({ 'hair.bin': () => reply(PAGE, 404) }, () => loadPack('hair')), half = await why({ 'player.bin': () => reply(raw('player.bin').subarray(0, 4)) }, () => loadPack('player')); check('404 ve kesik dosya yüklenirken bildirilir', gone === 'hair.bin: 404' && half.startsWith('player: lod0.'), `${gone}; ${half}`);
  const big = [await why({ 'stadium.json': () => reply('{}') }, build), await why({ 'stadium.bin': () => reply(PAGE, 404) }, build)]; check('büyük stat yoksa boş stat açılmaz', big[0] === `stadium: ${PARTS[0]}.position` && big[1] === 'stadium.bin: 404', big.join('; '));
}
console.log(`\n${bad ? bad + ' HATA' : 'hepsi doğru'}`); process.exitCode = bad ? 1 : 0;
