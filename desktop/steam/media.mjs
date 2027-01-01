// Render the store layouts from the approved match captures and original brand files.
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { copyFileSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import sharp from 'sharp';

const root = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
const game = join(root, 'game/package.json');
const { chromium } = createRequire(game)('playwright-core');
const { version } = JSON.parse(readFileSync(game));
const inputs = join(root, 'artifacts');
const release = join(inputs, 'steam', version);
const dest = join(release, 'Store');
const dirs = ['Capsules', 'Library', 'Icons', 'Screenshots', 'Trailers', 'Extras'];
const [store, library, icons, shots, trailers, extras] = dirs.map(name => {
  const p = join(dest, name);
  mkdirSync(p, { recursive: true });
  return p;
});
const art = name => join(inputs, 'Art', name + '.png');
const img = file => 'data:image/png;base64,' + readFileSync(file).toString('base64');
const logo = join(root, 'game/public/assets/brand/logo.png');
const mark = img(logo);
const action = img(art('Overhead'));
const keeper = img(art('Goal'));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage();
  const save = async (dir, name, width, height, content) => {
    await page.setViewportSize({ width, height });
    await page.setContent(`<!doctype html><style>
      body {margin:0;background:#0a1224;overflow:hidden}
      * {box-sizing:border-box} main {position:relative;width:100vw;height:100vh}
      main>* {position:absolute} .fill {inset:0}
      .mesh {background:repeating-linear-gradient(-28deg,#ffffff0d 0 1px,transparent 1px 6px);mask-image:linear-gradient(100deg,#000,transparent 55%)}
      .logo {filter:drop-shadow(0 .45vw .6vw #030819b8)}
      .yellow {background:repeating-linear-gradient(109deg,transparent 0 2px,#ad4e0d38 2px 3px),linear-gradient(109deg,#ffb102,#ffe377,#ffb114)}
      .red {background:#e11138}
    </style><main>${content}</main>`);
    await page.screenshot({ path: join(dir, name + '_' + width + 'x' + height + '.png') });
  };
  const corner = (w, h, mirror = false) => {
    const turn = mirror ? 'transform:rotate(180deg);' : '';
    return `<div class="red fill" style="${turn}clip-path:polygon(0 0,${w * 1.24}% 0,0 ${h * 1.24}%)"></div>
      <div class="fill" style="${turn}background:#081223;clip-path:polygon(0 0,${w * 1.13}% 0,0 ${h * 1.13}%)"></div>
      <div class="yellow fill" style="${turn}clip-path:polygon(0 0,${w}% 0,0 ${h}%)"></div>`;
  };
  const wide = (dir, name, w, h) => {
    const header = w === 920;
    return save(dir, name, w, h, `
      <div class="fill" style="background:url(${action}) right -${header ? 31 : 40}vw top 0 / auto ${header ? 134 : 122}% no-repeat"></div>
      <div class="fill" style="background:linear-gradient(98deg,#111d37 4%,#0a1122 34%,#0a1122de 43%,#03061600 57%),linear-gradient(0deg,#03102cac,transparent 25%)"></div>
      <div class="fill mesh"></div>
      <img class="logo" style="top:50%;left:1%;width:55%;transform:translateY(-50%)" src="${mark}">
      ${corner(5, 28)}${corner(7, 39, true)}`);
  };
  await wide(store, 'header_capsule', 920, 430);
  await wide(store, 'main_capsule', 1232, 706);
  await wide(library, 'library_header', 920, 430);
  await save(store, 'small_capsule', 462, 174, `
    <div class="fill" style="background:radial-gradient(ellipse at 55% 70%,#263455,#091123 88%)"></div>
    <div class="fill mesh"></div><img class="logo" src="${mark}" style="top:51%;width:100%;left:0%;transform:translateY(-50%)">
    ${corner(6, 42)}${corner(10, 72, true)}`);
  const upright = (dir, name, w, h) => save(dir, name, w, h, `
    <div class="fill" style="background:linear-gradient(to bottom,#081327 22.7%,transparent 28%,transparent 66%,#071124 94%),url(${action}) 43% 70% /auto 68% no-repeat"></div>
    <div class="fill" style="background:#ffc537;clip-path:polygon(0 80%,100% 69%,100% 70%,0 81%)"></div>
    <div class="fill" style="background:linear-gradient(165deg,transparent 64%,#060c2266 88%,#081124df),url(${keeper}) 52% ${w === 600 ? 118 : 125}%/100% auto no-repeat;clip-path:polygon(0 80.5%,100% 69.5%,100% 100%,0 100%)"></div>
    <img class="logo" style="width:${w === 600 ? 94 : 83}%;left:${w === 600 ? 2 : 8}%;top:${w === 600 ? 0 : -2}%" src="${mark}">
    ${corner(8, 16)}${corner(15, 30, true)}`);
  await upright(store, 'vertical_capsule', 748, 896);
  await upright(library, 'library_capsule', 600, 900);
  await save(library, 'library_hero', 3840, 1240, `
    <div class="fill" style="background:linear-gradient(96deg,#040a22be 0%,transparent 40%,transparent 78%,#07112170),linear-gradient(0deg,#05112a99,transparent 35%),url(${img(art('Celebration'))}) center 57%/cover"></div>`);
  await save(extras, 'page_background', 1438, 810, `
    <div class="fill" style="background:linear-gradient(#10172f73,#080e22ef),url(${img(art('Bicycle'))}) center/cover"></div>`);
} finally {
  await browser.close();
}
await sharp(logo).trim({ threshold: 3 }).resize(1280, 720, { fit: 'contain', background: '#00000000' })
  .png().toFile(join(library, 'library_logo_1280x720.png'));
await sharp(join(root, 'game/public/favicon.svg'), { density: 400 }).resize(184,184)
  .flatten({ background: '#0a1122' }).jpeg({ quality: 98 }).toFile(join(icons, 'app_icon_184x184.jpg'));
copyFileSync(join(release, 'NonameSoccer.ico'), join(icons, 'shortcut_icon.ico'));

for (const [i, name] of ['Gameplay-EN','Overhead','Save','Tackle','Snow','Goal','Celebration','Bicycle','Cup'].entries()) {
  const file = art(name);
  const info = await sharp(file).metadata();
  if (info.width !== 1920 || info.height !== 1080) throw Error(name + ' must be 1920x1080');
  copyFileSync(file, join(shots, '0' + (i + 1) + '-' + name + '.png'));
}
copyFileSync(art('Gameplay-TR'), join(extras, '01-Gameplay-TR.png'));
for (const code of ['EN','TR']) {
  const source = join(inputs, 'Store', 'Noname-Soccer-' + code + '-1080p60.mp4');
  const video = join(trailers, 'Noname-Soccer-' + code + '.mp4');
  if (statSync(source).size === 0) throw Error('Empty video ' + code);
  copyFileSync(source, video);
  copyFileSync(join(root, 'website/media/trailer-' + code.toLowerCase() + '.vtt'), join(extras, code + '.vtt'));
  execFileSync('ffmpeg', ['-hide_banner','-loglevel','error','-y','-ss','54.68','-i',video,'-frames:v','1',join(extras, code + '-poster.png')], { windowsHide: true });
}
console.log('Store media ready', dest);
