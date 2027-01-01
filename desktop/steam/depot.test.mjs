import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { prepareSteam } from './depot.mjs';

function fixture(t) {
  const out = mkdtempSync(join(tmpdir(), 'noname-steam-'));
  t.after(() => rmSync(out, { recursive: true, force: true }));
  const content = join(out, 'NonameSoccer-win32-x64');
  for (const dir of ['resources', 'locales']) mkdirSync(join(content, dir), { recursive: true });
  for (const file of ['NonameSoccer.exe', 'resources/app.asar', 'locales/en-US.pak', 'locales/tr.pak', 'ffmpeg.dll']) {
    writeFileSync(join(content, file), 'fixture');
  }
  return { out, content };
}

test('preview and upload have the same narrow scope and never set a branch', t => {
  const { out, content } = fixture(t);
  prepareSteam(out, content, '2.1.0');
  const preview = readFileSync(join(out, 'preview_5825080.vdf'), 'utf8');
  const upload = readFileSync(join(out, 'app_build_5825080.vdf'), 'utf8');
  assert.match(preview, /"Preview" "1"/);
  assert.equal(preview.replace('  "Preview" "1"\r\n', ''), upload);
  assert.doesNotMatch(upload, /SetLive|Preview/i);
  assert.match(upload, /"AppID" "5825080"/);
  assert.match(upload, /"5825081"/);
  assert.match(upload, /"ContentRoot" "NonameSoccer-win32-x64"/);
  assert.match(upload, /"Recursive" "1"/);
});

test('rejects a broad root, sensitive files and incomplete packages', t => {
  const { out, content } = fixture(t);
  const build = () => prepareSteam(out, content, '2.1.0');
  assert.throws(() => prepareSteam(out, out, '2.1.0'), /content root/);
  for (const name of ['.env.local', 'steam_appid.txt', 'account.vdf', 'signing.pfx']) {
    const file = join(content, 'resources', name);
    writeFileSync(file, 'fixture');
    assert.throws(build, /Unexpected Steam payload/);
    rmSync(file);
  }
  writeFileSync(join(content, 'resources/app.asar'), '');
  assert.throws(build, /Empty Steam file/);
});
