import { readFileSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const dir = fileURLToPath(new URL('.', import.meta.url));
const out = join(dir, '../_site');
const host = 'https://nonamesoccer.com';
const repo = 'https://github.com/hikalkan/noname-soccer';
const read = path => JSON.parse(readFileSync(join(dir, path), 'utf8'));
const { version } = read('../game/package.json');
const teams = read('teams.json');
const langs = ['en', 'tr', 'de', 'es', 'fr', 'it', 'pt-BR'];
const dict = Object.fromEntries(langs.map(l => [l, read(`locales/${l}.json`)]));
const write = (path, data) => {
  mkdirSync(join(out, path, '..'), { recursive: true });
  writeFileSync(join(out, path), data.trim() + '\n');
};
const esc = s => s.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
const paths = {
  go: 'M4 12h15m-6-6 6 6-6 6', back:'M20 12H5m6-6-6 6 6 6',
  play:'M6 4l13 8-13 8z', pause:'M7 5v14M17 5v14',
  left:'M16 5l-7 7 7 7',right:'M8 5l7 7-7 7', down:'M5 8l7 7 7-7',
  open:'M14 4h6v6M4 10V4h6m10 10v6h-6M4 14v6h6',close:'M5 5l14 14M19 5 5 19',
  code:'m7 6-6 6 6 6M17 6l6 6-6 6M14 3l-4 18', audio:'M3 11v2M7 7v10m5-15v20m5-15v10m4-7v4',
  globe:'M2 12a10 10 0 1 0 20 0 10 10 0 0 0-20 0M2 12h20M12 2q-9 10 0 20 9-10 0-20',
  menu:'M3 6h18M3 12h18M3 18h18',
};
const icon = k => `<svg aria-hidden="true" viewBox="0 0 24 24" class="ico i-${k}"><path d="${paths[k]}"/></svg>`;
const image = (src, alt, cls='') => `<img class="${cls}" loading="lazy" decoding="async" src="/media/${src}.webp" alt="${esc(alt)}" width="1280" height="720">`;
const menu = (l, page) => `<details class="languages"><summary aria-label="${dict[l].ui[0]}">${icon('globe')}${l.split('-')[0].toUpperCase()}${icon('down')}</summary>
  <div>${langs.map(k=>`<a lang="${k}" data-language="${k}" href="/${k}/${page}" ${l===k?'aria-current="page"':''}>${dict[k].native}</a>`).join('')}</div></details>`;
function layout(l, body, page='', label='', isRoot=false) {
  const c = dict[l], url = `${host}/${l}/${page}`, title = label ? `${label} · Noname Soccer` : `Noname Soccer — ${c.genre}`;
  const logo = `<a class="wordmark" href="/${l}/" aria-label="Noname Soccer · ${c.ui[5]}"><img width="1600" height="704" src="/media/logo.png" alt="Noname Soccer"></a>`;
  const game = {
    '@context':'https://schema.org', '@type':'VideoGame', name:'Noname Soccer', url,
    description:c.lead, image:host+'/media/share.jpg', gamePlatform:'Web browser', softwareVersion:version,
    genre:'Arcade football', inLanguage:['en','tr'], isAccessibleForFree:true,
    author:{'@type':'Person',name:'Halil İbrahim Kalkan'},
  };
  return `<!doctype html>
<html lang="${l}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(label?c[page.slice(0,-1)][0]:c.lead)}">
<meta name="theme-color" content="#09101d">
<link rel="canonical" href="${url}">
${langs.map(k=>`<link rel="alternate" hreflang="${k}" href="${host}/${k}/${page}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${host}/${page?'en/'+page:''}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(c.lead)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${host}/media/share.jpg">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="${host}/media/share.jpg">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
${isRoot?'<script src="/choose.js"></script>':''}
<link rel="preload" href="/fonts/anton-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/site.css">
<script src="/site.js" defer></script>
<script src="/analytics.js" defer></script>
${page?'':`<script type="application/ld+json">${JSON.stringify(game)}</script>`}
</head>
<body id="top">
<header><div class="wrap topbar">
${logo}
<nav id="nav"><a href="/${l}/#modes">${c.nav[0]}</a><a href="/${l}/#controls">${c.nav[1]}</a><a href="/${l}/#source">${c.nav[2]}</a></nav>
${menu(l,page)}
<a class="btn gold small" data-game href="/play/"><span>${c.play} ${icon('go')}</span></a>
<button class="mobile" aria-controls="nav" aria-expanded="false" aria-label="${c.ui[8]}">${icon('menu')}</button>
</div></header>
<main>${body}</main>
<footer><div class="wrap foot">
${logo}<span><b class="game-version">v${esc(version)}</b>© 2027 Halil İbrahim Kalkan</span>
<div class="foot-links">
<a href="/${l}/privacy/">${c.extras[0]}</a><a href="/${l}/terms/">${c.extras[1]}</a><a href="${repo}/issues">${c.extras[5]}</a>
<a class="git" href="${repo}">${icon('code')} GitHub</a>
</div>
</div></footer>
</body></html>`;
}

const modes = ['quick','cup','local','online','train'];
const keys = ['↑ ↓ ← →','E','S','W','D','A','Q','Q','D','A','Esc'];
function home(l) {
  const c = dict[l], voice=l==='tr'?'tr':'en';
  const play = `<a class="btn gold" data-game href="/play/"><span>${c.play} ${icon('go')}</span></a>`;
  const trailer = `<button class="btn watch" data-trailer><span>${icon('play')} ${c.trailer}<b>1:00</b></span></button>`;
  const shots = ['hero','save','snow','champ'];
  const panels = ['run-'+voice, 'menu-'+voice, 'menucoop-'+voice, 'menuonline-'+voice, 'menutrain-'+voice];
  const pad = [c.padTable[3],'RT','A','A · '+c.padTable[4],'X / B','Y','LB','LB','A','X / B','START'];
  return `
<section class="hero">
<div class="film">
<video id="reel" loop muted playsinline poster="/media/hero.webp" preload="none" aria-hidden="true"></video></div>
<div class="wrap hero-inner">
<div class="pitch">
<div class="eyebrow">${c.genre}</div>
<h1><span>${c.line1}</span> <em>${c.line2}</em></h1>
<p>${c.lead}</p>
<div class="buttons">${play}${trailer}</div>
<small>${c.device}</small>
</div>
<button class="toggle-reel round" aria-label="${c.ui[2]}" data-play="${c.ui[3]}" data-pause="${c.ui[2]}">${icon('pause')}${icon('play')}</button>
</div>
</section>
<div class="clubs"><div class="wrap">${teams.map(({name,city},i)=>`<div><img width="40" height="48" src="/media/club-${i}.svg" alt=""><span>${name}<small>${city}</small></span></div>`).join('')}</div></div>
<section class="section modes" id="modes">
<div class="wrap">
<div class="lead"><h2>${c.title}</h2><p>${c.intro}</p></div>
<div class="choose">
<div class="options">${modes.map((k,i)=>`<div class="option">
  <h3><button data-mode="${i}" aria-controls="mode-${i}" aria-expanded="${!i}"><b>0${i+1}</b> ${c[k][0]} ${icon('go')}</button></h3>
  <p id="mode-${i}" ${i?'hidden':''}>${c[k][1]}</p>
</div>`).join('\n')}</div>
<div class="panel">${panels.map((src,i)=>`<button class="shot" data-shot="${i}" aria-label="${c.ui[4]} · ${c[modes[i]][0]}" ${i?'hidden':''}>${image(src,c[modes[i]][0])}${icon('open')}</button>`).join('')}</div>
</div>
</div>
</section>
<section class="calls"><div class="wrap">
<div class="comment"><div class="eyebrow">${icon('audio')} Noname Soccer</div>
<h2>${c.sound}</h2><p>${c.listen}</p>
<div class="samples">${[voice,voice==='tr'?'en':'tr'].map(k=>`<button data-call="${k}" aria-pressed="false" data-stop="${c.ui[7]}" data-listen="${c.ui[6]}" aria-label="${c.ui[6]} · ${dict[k].native}">${icon('play')}${icon('pause')} <span lang="${k}">${dict[k].native}</span><span class="wave" aria-hidden="true"></span></button>`).join('')}</div>
</div>
</div></section>
<section id="controls" class="section wrap controls">
<div class="guide"><div class="eyebrow">${c.nav[1]}</div><h2>${c.guide}</h2><p>${c.remap}</p>
<div class="switch">${c.padTable.slice(0,2).map((p,i)=>`<button aria-pressed="${!i}" data-keys="${i}">${p}</button>`).join('')}</div>
</div>
<dl class="keys">${c.buttons.map((b,i)=>`<div><dt>${b}</dt><dd><kbd>${keys[i]}</kbd><kbd hidden>${pad[i]}</kbd></dd></div>`).join('')}</dl>
</section>
<section class="section gallery"><div class="wrap">
<div class="lead"><h2>${c.extras[6]}</h2>${trailer}</div>
<div class="frames">${shots.map((s,i)=>`<button class="shot" data-photo="${i}" aria-label="${c.photo[i]}">${image(s,c.photo[i])}${icon('open')}</button>`).join('')}</div>
</div></section>
<section id="source" class="source"><div class="wrap">
<div><h2>${c.source}</h2><p>${c.sourceLead} <a href="${repo}/blob/main/LICENSE">LICENSE</a> · <a href="${repo}/blob/main/CONTRIBUTING.md">CONTRIBUTING.md</a></p></div>
<a class="btn dark" href="${repo}"><span>${icon('code')} GitHub ${icon('go')}</span></a></div>
</section>
<dialog id="player" aria-label="${c.trailer}">
  <button class="close round" aria-label="${c.ui[1]}">${icon('close')}</button>
  <video controls preload="none" playsinline poster="/media/hero.webp" data-film="${voice}" aria-label="Noname Soccer · ${c.trailer}">
    <track kind="captions" srclang="${voice}" label="${dict[voice].native}" data-path="/media/trailer-${voice}.vtt">
  </video>
</dialog>
<dialog id="viewer" aria-label="${c.extras[7]}">
  <button class="close round" aria-label="${c.ui[1]}">${icon('close')}</button>
  <button class="prev round" aria-label="${c.extras[8]}">${icon('left')}</button>
  <img alt=""><p></p>
  <button class="next round" aria-label="${c.extras[9]}">${icon('right')}</button>
</dialog>`;
}

mkdirSync(out, {recursive:true});
for (const path of ['media','fonts','favicon.svg','CNAME','.nojekyll','site.css','site.js','choose.js','analytics.js']) {
  cpSync(join(dir, path), join(out,path), {recursive:true});
}
// Keep previously shared preview links pointing to the localized home page.
const previewRedirect = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<title>Noname Soccer</title>
<link rel="canonical" href="${host}/">
<meta property="og:title" content="Noname Soccer">
<meta property="og:image" content="${host}/media/share.jpg">
<meta property="og:url" content="${host}/">
<script>location.replace('/')</script>
<meta http-equiv="refresh" content="0;url=/">
</head><body><a href="/">Noname Soccer</a></body></html>`;
write('v2-preview.html', previewRedirect);
write('v2-preview/index.html', previewRedirect);
const urls=[host+'/'];
for (const l of langs) {
  const c = dict[l];
  const landing = home(l);
  write(`${l}/index.html`,layout(l,landing));
  if(l==='en')write('index.html',layout(l,landing,'','',true));
  urls.push(`${host}/${l}/`);
  for (const [i,key] of ['privacy','terms'].entries()) {
    const label = c.extras[i];
    const toggle = `<label class="consent"><input type="checkbox" id="analytics"> ${c.extras[2]}</label>`;
    const content = `<article class="wrap section"><a class="back" href="/${l}/">${icon('back')} ${c.ui[5]}</a><h1>${label}</h1>
      ${c[key].map((t,i)=>`<p>${t}</p>${key==='privacy'&&i===1?toggle:''}`).join('\n')}
      <a href="${repo}/blob/main/LICENSE">LICENSE</a> · <a href="${repo}/blob/main/ASSETS.md">ASSETS.md</a> · <a href="${repo}">GitHub</a></article>`;
    write(`${l}/${key}/index.html`,layout(l,content,key+'/',label));
    urls.push(`${host}/${l}/${key}/`);
  }
}
write('sitemap.xml',`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[...urls, host+'/play/'].map(u=>'<url><loc>'+u+'</loc></url>').join('\n')}
</urlset>`);
write('robots.txt',`User-agent: *\nAllow: /\nSitemap: ${host}/sitemap.xml`);
write('404.html',`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>404 · Noname Soccer</title><link rel="stylesheet" href="/site.css"><main class="wrap section"><h1>404</h1><a class="btn gold" href="/"><span>Noname Soccer ${icon('go')}</span></a></main></html>`);
console.log('Built '+langs.length+' languages in '+out);
