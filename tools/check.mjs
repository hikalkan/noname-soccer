// Smoke tests for the release tree. Run after npm run build.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

const root = fileURLToPath(new URL('../', import.meta.url));
const out = join(root, '_site');
const game = join(root, 'game');
const read = p => readFileSync(p, 'utf8');
const files = dir => readdirSync(dir, {withFileTypes:true}).flatMap(e => {
  const path = join(dir,e.name);
  return e.isDirectory() ? files(path) : [path];
});
const { version } = JSON.parse(read(join(game, 'package.json')));
assert.equal(JSON.parse(read(join(game, 'package-lock.json'))).version, version, 'Game version and lockfile disagree');
const preview = read(join(out, 'v2-preview', 'index.html'));
assert.equal(read(join(out, 'v2-preview.html')), preview);
assert(preview.includes("location.replace('/')") && preview.includes('http-equiv="refresh" content="0;url=/"'), 'Preview links must lead to the homepage');
const locales = ['en','tr','de','fr','es','it','pt-BR'];
for (const name of ['.git','game','rooms','tools','website','node_modules','package.json']) {
  assert(!existsSync(join(out,name)), 'Unexpected item in publish directory: '+name);
}
for (const l of locales) {
  for (const part of ['', 'privacy', 'terms']) {
    const path = join(out,l,part,'index.html');
    const html = read(path);
    assert(html.includes('lang="'+l+'"'),path);
    assert(html.includes('<b class="game-version">v'+version+'</b>'), 'Game version missing in '+path);
    assert(!/undefined|Noname Soccer\s+2/i.test(html),path);
    if (!part) assert(html.includes('data-film="'+(l==='tr'?'tr':'en')+'"'),path);
  }
}
for (const f of files(out)) {
  const url = '/' + relative(out, f).split(sep).join('/');
  if (f.endsWith('.html') || f.endsWith('.css')) {
    const text = read(f);
    for (const [,value] of text.matchAll(/(?:\s(?:href|src|poster|data-path)="|url\(["']?)([^"')\s]+)/g)) {
      if (/^(data:|blob:|https?:|#)/i.test(value)) continue;
      const {pathname} = new URL(value, 'https://localhost'+url);
      const asset = join(out, decodeURIComponent(pathname), pathname.endsWith('/')?'index.html':'');
      assert(existsSync(asset), url+' points to missing '+pathname);
    }
  }
  assert(statSync(f).size < 100*1024*1024, 'File too large: '+url);
}
for (const f of files(join(game,'public'))) {
  const rel = relative(join(game,'public'), f);
  assert(readFileSync(f).equals(readFileSync(join(out,'play',rel))), 'Playable asset does not match '+rel);
}
for (const v of ['tr','en']) {
  for (const name of ['call-'+v+'.mp3','trailer-'+v+'.mp4','trailer-'+v+'.vtt','match.mp4']) {
    assert(statSync(join(out,'media',name)).size>0, name);
  }
}
for (const name of ['languages.ts','netmatch.ts','marks.ts','roomtest.mjs','realtimetest.mjs','wireversion.mjs']) {
  const result = spawnSync(process.execPath, ['--experimental-transform-types','tools/'+name], {
    cwd:game, encoding:'utf8', maxBuffer:16*1024*1024, timeout:600000,
  });
  if (result.status !== 0) {
    console.error(result.stdout,result.stderr);
    throw result.error || new Error(name+' failed');
  }
  console.log('Passed '+name);
}
console.log('Release checks passed');
