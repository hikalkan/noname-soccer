import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packager } from '@electron/packager';
import { FuseVersion, FuseV1Options as F, flipFuses } from '@electron/fuses';
import sharp from 'sharp';
import { prepareSteam } from './steam/depot.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const repo = dirname(here);
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const { version } = json(join(repo, 'game/package.json'));
const electronVersion = json(join(here, 'node_modules/electron/package.json')).version;
const mode = process.argv[2];
const out = join(repo, 'artifacts', mode === 'steam' ? 'steam' : 'desktop', version);
const input = join(out, 'app');
const windows = join(here, 'windows');
const name = 'Noname Soccer';
if (!/^\d+\.\d+\.\d+$/.test(version) || !['dev', 'stage', 'windows', 'msix', 'steam'].includes(mode)) throw Error('Expected dev, stage, windows, steam or msix and a numeric game version');
function run(cmd, args, cwd = repo) {
  const child = spawnSync(cmd, args, { cwd, stdio: 'inherit', windowsHide: true });
  if (child.status !== 0) throw child.error || new Error(cmd + ' exited with ' + child.status);
}

// Always start from sources. Never package _site, website media, tests, credentials or the old Godot files.
if (process.env.VITE_ROOMS_URL) throw Error('Remove VITE_ROOMS_URL before packaging the official game');
run(process.execPath, [join(repo, 'game/node_modules/typescript/bin/tsc'), '-p', 'game', '--noEmit']);
run(process.execPath, [join(repo, 'game/node_modules/vite/bin/vite.js'), 'build'], join(repo, 'game'));
rmSync(input, { recursive: true, force: true });
mkdirSync(input, { recursive: true });
cpSync(join(repo, 'game/dist'), join(input, 'play'), { recursive: true });
cpSync(join(repo, 'game/src/net/online.json'), join(input, 'online.json'));
cpSync(join(here, 'shell/main.cjs'), join(input, 'main.cjs'));
writeFileSync(join(input, 'package.json'), JSON.stringify({
  name: 'noname-soccer', productName: name, version, main: 'main.cjs',
  description: 'Noname Soccer desktop game', author: 'Halil İbrahim Kalkan', private: true,
}));
const logo = join(repo, 'game/public/assets/brand/logo.png');
const svg = join(repo, 'game/public/favicon.svg');
const icon = px => sharp(svg, { density: 576 }).resize(px, px).png();
await icon(256).toFile(join(input, 'icon.png'));
if (mode === 'dev') {
  const { default: electron } = await import('electron');
  run(electron, [input]);
} else if (mode !== 'stage') {
  if (process.platform !== 'win32') throw Error('Build the Windows package on Windows');
  // PNG entries in an ICO give Explorer a native-size icon at each display scale.
  const sizes = [16, 20, 24, 32, 40, 48, 64, 128, 256];
  const icons = await Promise.all(sizes.map(px => icon(px).toBuffer()));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  icons.forEach((png, i) => {
    const j = 6 + i * 16;
    header[j] = header[j + 1] = sizes[i] % 256;
    header.writeUInt16LE(1, j + 4);
    header.writeUInt16LE(32, j + 6);
    header.writeUInt32LE(png.length, j + 8);
    header.writeUInt32LE(offset, j + 12);
    offset += png.length;
  });
  const ico = join(out, 'NonameSoccer.ico');
  writeFileSync(ico, Buffer.concat([header, ...icons]));
  const [folder] = await packager({
    dir: input, name: 'NonameSoccer', executableName: 'NonameSoccer', out,
    platform: 'win32', arch: 'x64', electronVersion, appVersion: version, buildVersion: version + '.0',
    overwrite: true, prune: false, asar: true, icon: ico, appCopyright: 'Copyright Halil İbrahim Kalkan',
    win32metadata: { CompanyName: 'Volosoft Bilisim A.S.', ProductName: name, FileDescription: name },
  });
  const app = resolve(folder);
  await flipFuses(join(app, 'NonameSoccer.exe'), {
    version: FuseVersion.V1, [F.RunAsNode]: false, [F.EnableNodeOptionsEnvironmentVariable]: false,
    [F.EnableNodeCliInspectArguments]: false, [F.OnlyLoadAppFromAsar]: true,
    [F.EnableEmbeddedAsarIntegrityValidation]: true, [F.GrantFileProtocolExtraPrivileges]: false,
  });
  const profile = mkdtempSync(join(tmpdir(), 'noname-soccer-check-'));
  try {
    run(join(app, 'NonameSoccer.exe'), ['--user-data-dir=' + profile, '--self-test']);
    console.log('Packaged startup and WebGL2 passed');
  } finally {
    rmSync(profile, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
  }
  for (const file of ['LICENSE', 'ASSETS.md']) cpSync(join(repo, file), join(app, 'NonameSoccer-' + file));
  cpSync(join(repo, 'game/public/third-party'), join(app, 'third-party'), { recursive: true });
  cpSync(join(repo, 'game/public/assets/voice-credits.txt'), join(app, 'third-party/voice-credits.txt'));
  if (mode === 'steam') {
    cpSync(join(here, 'steam/PLAY.txt'), join(app, 'PLAY.txt'));
    prepareSteam(out, app, version);
  } else {
    cpSync(join(windows, 'PLAY.txt'), join(app, 'PLAY.txt'));
    const zip = join(out, 'NonameSoccer-' + version + '-windows-x64.zip');
    run('tar.exe', ['-a', '-cf', zip, '-C', app, '.']);
    const deliverables = [zip];
    console.log(zip);
    if (mode === 'msix') {
      const art = join(out, 'StoreAssets');
      mkdirSync(art, { recursive: true });
      for (const size of [44, 71, 150, 310]) await icon(size).toFile(join(art, 'Square' + size + 'x' + size + 'Logo.png'));
      await icon(50).toFile(join(art, 'StoreLogo.png'));
      for (const [width, height, file] of [[310, 150, 'Wide310x150Logo'], [620, 300, 'SplashScreen']]) {
        await sharp(logo).resize(width, height, { fit: 'contain', background: '#080d1c' }).png().toFile(join(art, file + '.png'));
      }
      run('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', join(windows, 'msix.ps1'), '-Folder', app, '-Version', version]);
      deliverables.push(join(out, 'NonameSoccer_' + version + '.0_x64.msix'));
    }
    const lines = [];
    for (const file of deliverables) {
      const hash = createHash('sha256');
      for await (const chunk of createReadStream(file)) hash.update(chunk);
      lines.push(hash.digest('hex') + '  ' + basename(file));
    }
    writeFileSync(join(out, 'SHA256SUMS.txt'), lines.join('\n') + '\n');
  }
}
