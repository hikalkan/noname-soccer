const $ = selector => document.querySelector(selector);
const all = selector => Array.from(document.querySelectorAll(selector));
const storage = {
  read(key) { try { return localStorage.getItem(key); } catch { return null; } },
  write(key, value) { try { localStorage.setItem(key, value); } catch {} },
};
const language = document.documentElement.lang;
const locale = language === 'tr' ? 'tr' : 'en';
for (const link of all('[data-language]')) {
  link.addEventListener('click', () => storage.write('ns.site.language', link.dataset.language));
}
for (const link of all('[data-game]')) {
  const update = () => {
    const url = new URL('/play/', location.origin);
    for (const key of ['lang', 'voice']) {
      if (!['en','tr'].includes(storage.read('sd.' + key))) url.searchParams.set(key, locale);
    }
    link.href = url.href;
  };
  update();
  window.addEventListener('pageshow', update);
  window.addEventListener('storage', update);
}
const nav = $('#nav'), drawer = $('.mobile'), languages = $('.languages');
function navigation(open) {
  nav.classList.toggle('active', open);
  drawer.setAttribute('aria-expanded', String(open));
}
drawer.addEventListener('click', () => navigation(!nav.classList.contains('active')));
document.addEventListener('click', e => {
  if (!drawer.contains(e.target)) navigation(false);
  if (!languages.contains(e.target)) languages.open = false;
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    if (languages.open) { languages.open = false; $('summary').focus(); }
    if (nav.classList.contains('active')) { navigation(false); drawer.focus(); }
  }
});

for (const btn of all('[data-keys]')) {
  btn.onclick = () => {
    for (const k of all('[data-keys]')) k.setAttribute('aria-pressed', String(k === btn));
    for (const pair of all('dd')) [...pair.children].forEach((key,i) => key.hidden = i !== Number(btn.dataset.keys));
  };
}
function selectMode(id) {
  all('[data-mode]').forEach((btn, i) => {
    btn.setAttribute('aria-expanded', String(id === i));
    document.getElementById('mode-' + i).hidden = id !== i;
    all('[data-shot]')[i].hidden = id !== i;
  });
}
for (const btn of all('[data-mode]')) btn.onclick = () => selectMode(Number(btn.dataset.mode));

const reel = $('#reel'), motion = $('.toggle-reel');
let playBackground = !matchMedia('(prefers-reduced-motion: reduce)').matches && !navigator.connection?.saveData;
let visible = true;
function updateBackground() {
  if (!reel) return;
  const show = on => {
    motion.classList.toggle('paused', !on);
    motion.setAttribute('aria-label', on ? motion.dataset.pause : motion.dataset.play);
  };
  show(playBackground);
  if (!playBackground || !visible || document.hidden || $('dialog[open]')) { reel.pause(); return; }
  if (!reel.hasAttribute('src')) reel.src = '/media/match.mp4';
  reel.muted = true;
  reel.play().catch(e => {
    if (e.name !== 'AbortError') { playBackground = false; show(false); }
  });
}
if (reel) {
  motion.onclick = () => { playBackground = !playBackground; updateBackground(); };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    updateBackground();
  }).observe(reel);
  document.addEventListener('visibilitychange', updateBackground);
}

let speaker;
function silence() {
  if (speaker) { speaker.pause(); speaker = null; }
  for (const item of all('[data-call]')) {
    item.setAttribute('aria-pressed', 'false');
    item.setAttribute('aria-label', item.dataset.listen + ' · ' + item.textContent.trim());
    for (const bar of item.querySelectorAll('i')) bar.classList.remove('played');
  }
}
for (const item of all('[data-call]')) {
  const bars = Array.from({length:18}, (_,i) => {
    const bar = document.createElement('i');
    bar.style.height = (4 + ((i * 47) % 21)) + 'px';
    item.querySelector('.wave').append(bar);
    return bar;
  });
  item.onclick = () => {
    const active = item.getAttribute('aria-pressed') === 'true';
    silence();
    if (active) return;
    const voice = new Audio('/media/call-' + item.dataset.call + '.mp3');
    speaker = voice;
    item.setAttribute('aria-pressed','true');
    item.setAttribute('aria-label', item.dataset.stop + ' · ' + item.textContent.trim());
    voice.ontimeupdate = () => {
      if (speaker === voice) bars.forEach((b,i) => b.classList.toggle('played', i < voice.currentTime / voice.duration * bars.length));
    };
    voice.onended = () => { if (speaker === voice) silence(); };
    voice.play().catch(() => { if (speaker === voice) silence(); });
  };
}
const film = $('#player video'), player = $('#player'), viewer = $('#viewer');
function openDialog(dialog) {
  silence();
  dialog.showModal();
  updateBackground();
}
for (const button of all('[data-trailer]')) button.onclick = () => {
  openDialog(player);
  if (!film.hasAttribute('src')) {
    const track = film.querySelector('track');
    track.src = track.dataset.path;
    film.src = '/media/trailer-' + film.dataset.film + '.mp4';
  }
  if (film.ended) film.currentTime = 0;
  film.play().catch(() => { /* The player also has native controls. */ });
};
for (const dialog of all('dialog')) {
  dialog.querySelector('.close').onclick = () => dialog.close();
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    if (dialog === player) film.pause();
    updateBackground();
  });
}
if (viewer) {
  let group = [], index = 0;
  function show(offset) {
    index = (index + group.length + offset) % group.length;
    const img = group[index].querySelector('img');
    const target = viewer.querySelector('img');
    target.src = img.src;
    target.alt = img.alt;
    viewer.querySelector('p').textContent = img.alt;
  }
  for (const key of ['shot','photo']) {
    for (const btn of all('[data-' + key + ']')) btn.onclick = () => {
      group = all('[data-' + key + ']');
      index = group.indexOf(btn);
      show(0);
      openDialog(viewer);
    };
  }
  viewer.querySelector('.prev').onclick = () => show(-1);
  viewer.querySelector('.next').onclick = () => show(1);
  viewer.onkeydown = e => {
    if (e.key === 'ArrowLeft') show(-1);
    if (e.key === 'ArrowRight') show(1);
  };
}
window.addEventListener('pagehide', () => { silence(); film?.pause(); });
