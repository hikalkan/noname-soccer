// node tools/wireversion.mjs   Two versions of the game must not play each other, and the same one always may (tools/wire.ts): which files count, what changes the word and what does not, and two real sessions that say it to each other.
//
// No Vite is started: its plugin is called the way Vite calls it, over real files. Copies of the sources lie in a folder of their own meanwhile, which goes away at the end.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { wire, wireVersion } from './wire.ts';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), SRC = pathToFileURL(join(ROOT, 'src')).href + '/', ENTRY = 'src/net/session.ts', SIM = 'src/game/sim.ts';
let bad = 0; const say = (name, ok, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info && `  (${info})`}`); }, head = (s) => console.log('\n' + s);

/** every file of ours that Node has really loaded, and session.ts as somebody else has it: `?as=` one of these */
const loaded = new Set(), as = new Map();
registerHooks({
  resolve: (s, c, next) => (s.endsWith('.css') ? { url: 'data:text/javascript,', shortCircuit: true } : next(s, c)),
  load: (url, c, next) => {
    const r = next(url, c), [file, who] = url.split('?as='); if (who) return { ...r, source: as.get(who)(String(r.source)) };
    if (file.startsWith(SRC)) loaded.add('src/' + file.slice(SRC.length)); return r;
  },
});

/** the plugin as Vite has it for the project in `root`; put() = what becomes of session.ts */
function vite(root) {
  const plugin = wireVersion(), id = join(root, ENTRY).replaceAll('\\', '/'), own = { id }, graph = { getModuleById: (x) => (x === id ? own : undefined) }; plugin.configResolved({ root: root.replaceAll('\\', '/') });
  const put = (code) => plugin.transform.handler.call({ error: (m) => { throw Error(m); } }, code, id).code;
  return { plugin, id, own, put, word: () => /VERSION: string = '(.*?)'/.exec(put(readFileSync(join(root, ENTRY), 'utf8')))[1], changed: (file, modules = []) => plugin.hotUpdate.call({ environment: { moduleGraph: graph } }, { file: join(root, file).replaceAll('\\', '/'), modules }) };
}

const { version, files } = wire(ROOT), text = new Map([...files].map((f) => [f, readFileSync(join(ROOT, f), 'utf8').replaceAll('\r\n', '\n')])), box = mkdtempSync(join(ROOT, '.wire-'));
const write = (root, file, s) => { mkdirSync(dirname(join(root, file)), { recursive: true }); writeFileSync(join(root, file), s); };
/** the same sources in another place */
const copy = (name, change = (s) => s) => { const root = join(box, name); for (const [f, s] of text) write(root, f, change(s)); return root; };

try {
  head('1. HANGİ DOSYALAR');
  { await import('../src/net/session.ts'); await import('../src/player/kit.ts'); const less = [...loaded].filter((f) => !files.has(f)), more = [...files].filter((f) => !loaded.has(f));
    say('Node ne yüklüyorsa o, ne eksik ne fazla', loaded.size > 20 && !less.length && !more.length, [...less.map((f) => `eksik ${f}`), ...more.map((f) => `fazla ${f}`)].join(' ') || `${files.size} dosya, ${(([...text.values()].join('').length) / 1024).toFixed(0)} KB`); }
  { const need = [ENTRY, SIM, ...['net/pact', 'net/frames', 'net/lockstep', 'net/flow', 'game/ai', 'game/keeper', 'game/rules', 'game/strike', 'game/ability', 'game/identity', 'core/math', 'core/simmath', 'match', 'formations', 'player/kit'].map((f) => `src/${f}.ts`)].filter((f) => !files.has(f)); say('çekirdek, kurallar, maç ayarları ve protokol içinde', !need.length, need.join(' ')); }
  { const odd = [...files].filter((f) => /^src\/(ui|render|audio|video|marks|training)\/|^src\/(app|main|dev|preferences|guides|presentation)\.ts$|\/(words|table|rooms|binds|input|lang)\.ts$/.test(f)); say('ekranlar, ses, dil ve kişisel tercihler dışında', !odd.length, odd.join(' ')); }

  head('2. AYNI KAYNAK, AYNI SÜRÜM');
  say('kısa ve düz', /^[0-9a-f]{16}$/.test(version), version); say('yeniden hesaplanınca aynı', wire(ROOT).version === version);
  const far = copy('başka yer/ev'), crlf = copy('crlf', (s) => s.replaceAll('\n', '\r\n')); say('başka klasörde aynı', wire(far).version === version); say('CRLF ve LF aynı', wire(crlf).version === version && readFileSync(join(crlf, SIM), 'utf8').includes('\r\n'));
  write(far, 'src/app.ts', 'export {};\n'); say('ilgisiz bir dosya değiştirmez', wire(far).version === version);

  head('3. BAŞKA KAYNAK, BAŞKA SÜRÜM');
  { const words = new Set([version]), same = []; for (const [f, s] of text) { write(far, f, s + '\n// x\n'); const w = wire(far).version; if (words.has(w)) same.push(f); words.add(w); write(far, f, s); } say('dosyaların her biri tek başına değiştirir', !same.length && words.size === files.size + 1, same.join(' ') || `${files.size} dosya`); say('geri alınınca eski sürüm döner', wire(far).version === version); }
  { write(far, SIM, "import { NEW } from './brandnew.ts';\n" + text.get(SIM)); write(far, 'src/game/brandnew.ts', 'export const NEW = 1;\n'); const one = wire(far); write(far, 'src/game/brandnew.ts', 'export const NEW = 2;\n'); say('simülasyona eklenen yeni dosya kendiliğinden sayılır', one.files.has('src/game/brandnew.ts') && one.version !== wire(far).version); write(far, SIM, text.get(SIM)); }

  head('4. VITE EKLENTİSİ');
  { const config = (await import('../vite.config.ts')).default, own = config.plugins.flat().filter((p) => p.name === 'noname-soccer-wire'), { filter } = own[0]?.transform ?? {}; say('vite.config.ts içinde, bir kez', own.length === 1);
    say('yalnız net/session.ts dosyasına dokunur', filter.id.test(vite(ROOT).id) && !['src/training/session.ts', 'src/net/pact.ts', 'src/app.ts'].some((f) => filter.id.test(`D:/x/${f}`))); }
  { const v = vite(ROOT), was = text.get(ENTRY), now = v.put(was); say('yalnız sürüm yazılır, dosyanın geri kalanı aynı', now === was.replace('__WIRE__', version) && now !== was && now.split('\n').length === was.split('\n').length); say('iki sunucu ve iki klasör aynı sürümü yazar', v.word() === version && vite(crlf).word() === version && vite(far).word() === version);
    let told = ''; try { v.put('export const VERSION = 1;'); } catch (e) { told = e.message; } say('yeri bulunamazsa derleme durur', /__WIRE__/.test(told)); }
  { const v = vite(far), sim = { id: 'sim' }; say('daha kimse sayfayı açmadan değişiklik', v.changed(SIM, [sim]) === undefined); const was = v.word(); write(far, SIM, text.get(SIM) + '\n// x\n'); const list = v.changed(SIM, [sim]) ?? []; say('açıkken simülasyon değişir: session.ts de yenilenir, yeni sürüm yazılır', list.includes(v.own) && list.includes(sim) && v.word() !== was); say('ekran değişir: sürüm yerinde kalır', v.changed('src/app.ts') === undefined); write(far, SIM, text.get(SIM)); v.changed(SIM); say('geri alınır: ilk sürüm', v.word() === was); }

  head('5. İKİ GERÇEK OTURUM');
  const other = copy('yeni kural'); write(other, SIM, text.get(SIM) + '\n// x\n');
  for (const [who, f] of [['bir', vite(ROOT).put], ['iki', vite(crlf).put], ['yeni', vite(other).put], ['eski', (s) => s.replace("'__WIRE__'", '1 as any')], ['node', (s) => s]]) as.set(who, f);
  const game = Object.fromEntries(await Promise.all([...as.keys()].map(async (who) => [who, (await import(`../src/net/session.ts?as=${who}`)).Session])));
  const CHOICE = { home: 0, away: 3, lines: ['4-4-2', '4-3-3'], half: 60, sky: 1, time: 'evening', draw: 'pens' };
  /** as far as the card, or to the end before it: 16 ms a picture, 16 ms the way there */
  const meet = (host, guest) => {
    let now = 0, mail = []; const stages = [[], []], s = [host, guest].map((who, i) => new game[who]({ host: !i, send: (t) => mail.push([1 - i, t]), close() {} }, { choice: () => CHOICE, auto: () => true, clock: () => now, changed: (g) => stages[i].push(g) }));
    while (now < 20_000 && !s.every((x) => x.stage === 'card' || x.stage === 'end')) { now += 16; const come = mail; mail = []; for (const [to, t] of come) s[to].receive(t); for (const x of s) x.tick(true); } return { s, stages: stages.map(String), now };
  };
  for (const [name, a, b] of [['aynı sürüm, biri CRLF', 'bir', 'iki'], ['Vite olmadan ikisi de yalın', 'node', 'node']]) { const { s, stages, now } = meet(a, b); say(`${name}: ön deneme tutar, kart gelir`, stages.every((x) => x === 'trial,card'), `${stages.join(' / ')}, ${now} ms`); s[0].leave(); }
  for (const [name, a, b] of [['kuran eski, katılan yeni kural', 'bir', 'yeni'], ['kuran yeni, katılan eski kural', 'yeni', 'bir'], ['bundan önceki VERSION = 1 ile', 'bir', 'eski'], ['yalın Node ile', 'node', 'bir']]) { const { s, stages, now } = meet(a, b); say(`${name}: ikisi de version der, deneme ve kart hiç gelmez`, s.every((x) => x.why === 'version' && !x.terms && !x.S) && stages.every((x) => x === 'end'), `${s.map((x) => x.why).join('/')}, ${now} ms`); }
} finally { rmSync(box, { recursive: true, force: true }); }
console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); if (bad) process.exitCode = 1;
