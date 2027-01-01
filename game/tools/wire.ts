// Do two players have the same game? Everything that decides a match over the net is hashed here, and the session says the result in its first word (VERSION in src/net/session.ts). The same sources give the same word in the dev server, in a build and on every machine, so nobody has to raise a number by hand.
// It tells versions apart and proves nothing about who somebody is. The browser gets the finished word and nothing of this file.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, posix, relative } from 'node:path';
import type { Plugin } from 'vite';

/** From here on the imports are followed: the session with the simulation and its rules, and the clubs, which the two only call by their place in TEAMS. A new file of the simulation is in it by itself, a screen never is */
const ROOTS = ['src/net/session.ts', 'src/player/kit.ts'];
/** a file of our own that is needed at run time: whatever is only a type leaves nothing behind */
const USES = /(?:^|;)\s*(?:import|export)(?!\s+type\b)[^'";]*?\bfrom\s*['"](\.[^'"]+)|\bimport\s*\(?\s*['"](\.[^'"]+)/gm;
/** what stands in session.ts until the word is known */
const MARK = '__WIRE__';

/** The word, and the files it is made of. Their order follows the imports and their names begin at the root, so neither the folder nor the system matters, and the ends of lines do not either */
export function wire(root: string): { version: string; files: Set<string> } {
  const files = new Set<string>(), hash = createHash('sha256');
  const add = (file: string) => {
    if (files.has(file)) return;
    files.add(file);
    const text = readFileSync(join(root, file), 'utf8').replaceAll('\r\n', '\n');
    hash.update(`${file}\0${text}\0`);
    for (const [, from, bare] of text.matchAll(USES)) add(posix.join(posix.dirname(file), from ?? bare));
  };
  ROOTS.forEach(add);
  return { version: hash.digest('hex').slice(0, 16), files };
}

/** for vite.config.ts: puts the word into session.ts, in the dev server and in a build. The preview serves what the build has written */
export function wireVersion(): Plugin {
  let root = '', session = '', files = new Set<string>();
  return {
    name: 'noname-soccer-wire',
    configResolved(config) { root = config.root; },
    transform: {
      filter: { id: /\/src\/net\/session\.ts$/ },
      handler(code, id) {
        if (!code.includes(MARK)) this.error(`${MARK} is missing: two versions could not be told apart`);
        const now = wire(root); files = now.files; session = id;
        return { code: code.replace(MARK, now.version), map: null };
      },
    },
    /** Vite would keep session.ts as it is when only something behind it has changed, and with it the old word */
    hotUpdate({ file, modules }) {
      const own = files.has(relative(root, file).replaceAll('\\', '/')) && this.environment.moduleGraph.getModuleById(session);
      if (own) return [...modules, own];
    },
  };
}
