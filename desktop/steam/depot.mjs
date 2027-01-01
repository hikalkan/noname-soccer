import { mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';

const appId = '5825080';
const depotId = '5825081';

// SteamPipe reads paths relative to the VDF. Only the freshly packaged app
// belongs in this depot. Scripts, store art, build logs and accounts stay outside.
export function prepareSteam(out, content, version) {
  if (relative(out, content) !== 'NonameSoccer-win32-x64') throw Error('Unexpected Steam content root');
  for (const item of ['NonameSoccer.exe', 'resources/app.asar', 'locales/en-US.pak', 'locales/tr.pak', 'ffmpeg.dll']) {
    if (!statSync(join(content, item)).size) throw Error('Empty Steam file ' + item);
  }
  const files = readdirSync(content, { recursive: true, withFileTypes: true });
  for (const f of files) {
    if (f.isSymbolicLink() || /^(?:\.env.*|\.git|steam_appid\.txt|steamcmd.*|node_modules|.*\.(?:vdf|pdb|pem|pfx|key|map|zip|msix))$/i.test(f.name)) {
      throw Error('Unexpected Steam payload ' + f.name);
    }
  }
  mkdirSync(join(out, 'output'), { recursive: true });
  for (const preview of [true, false]) {
    const file = join(out, (preview ? 'preview_' : 'app_build_') + appId + '.vdf');
    // Neither file sets a branch live. Assign the returned BuildID in Steamworks.
    const vdf = [
      '"AppBuild"', '{',
      '  "AppID" "' + appId + '"',
      '  "Desc" "Noname Soccer ' + version + ' Windows x64"',
      '  "ContentRoot" "' + basename(content) + '"',
      '  "BuildOutput" "output"',
      ...(preview ? ['  "Preview" "1"'] : []),
      '  "Depots"', '  {', '    "' + depotId + '"', '    {',
      '      "FileMapping"', '      {',
      '        "LocalPath" "*"','        "DepotPath" "."','        "Recursive" "1"',
      '      }', '    }', '  }', '}', '',
    ].join('\r\n');
    writeFileSync(file, vdf);
    console.log(file);
  }
  console.log('Steam depot ready:', files.filter(f => f.isFile()).length, 'files');
}
