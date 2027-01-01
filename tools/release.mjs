// Keep the playable export beside its sources. Only the assembled _site goes to Pages.
import { cpSync, lstatSync, readdirSync, existsSync, unlinkSync, rmdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const game = join(root, 'game');
const play = join(root, 'play');
const site = join(root, '_site');
const path = join(game, 'dist');
function empty(folder) {
  if (![play,site].includes(folder) || resolve(folder, '..') !== resolve(root)) throw new Error('Unexpected output directory');
  mkdirSync(folder, { recursive: true });
  function clean(p) {
    if (lstatSync(p).isSymbolicLink()) throw new Error('Unexpected link in output');
    for (const item of readdirSync(p, {withFileTypes: true})) {
      const file = join(p, item.name);
      if (item.isSymbolicLink() || item.name === '.git') throw new Error('Unexpected item in output');
      if (item.isDirectory()) { clean(file); rmdirSync(file); }
      else unlinkSync(file);
    }
  }
  clean(folder);
}
if (!process.argv.includes('--site-only')) {
  const run = spawnSync(process.execPath, [join(game,'node_modules/typescript/bin/tsc'), '--noEmit'], {cwd:game, stdio:'inherit'});
  if (run.status !== 0) throw new Error('Type check failed');
  const bundle = spawnSync(process.execPath, [join(game,'node_modules/vite/bin/vite.js'), 'build'], {cwd:game, stdio:'inherit'});
  if (bundle.status !== 0) throw new Error('Game build failed');
  if (!existsSync(join(path, 'index.html'))) throw new Error('Missing game output');
  empty(play);
  cpSync(path,play,{recursive:true});
}
if (!existsSync(join(play, 'index.html'))) throw new Error('Run npm run build first');
empty(site);
await import('../website/build.mjs');
cpSync(play,join(site, 'play'),{recursive:true});
