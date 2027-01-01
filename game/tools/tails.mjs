// node tools/tails.mjs [outDir] - how the goal videos begin and end, in a real Chrome with real encoders and the real recordings of both commentators: the sentence that was heard cut in two, said again at the same moments, and goals he tells in his own words. BASE = address of the game, ONLY=tr or en. outDir gets every film to listen to, a sheet of pictures of each and tails.json. The rules and the rare moments without a browser: tools/tails.ts
//   In films called yalniz_ pitch and stands are switched off, so that a sentence can be measured against its recording: it is there from the first word to the last, or there is nothing of it. The others are the mix as it is
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from 'playwright-core';
import { read } from './webm.mjs';
const out = process.argv[2], only = process.env.ONLY?.split(','), BASE = process.env.BASE ?? 'http://localhost:5180/', b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'] }), films = []; let bad = 0; if (out) mkdirSync(out, { recursive: true });
const check = (name, ok, info = '') => { if (!ok) bad++; console.log(`  ${ok ? '✓' : '✗ HATA'} ${name}${info === '' ? '' : `  (${info})`}`); }, near = (a, b, d) => Math.abs(a - b) <= d, f2 = (x) => (x ?? NaN).toFixed(2);

/** What was heard, seconds after the goal: with these words, or the first take of the line in the other language. The old film ended in the middle of the second one */
const HEARD = [[0.76, 'goal', 'Gol, gol, gol!'], [2.86, 'goal_header', 'Harika bir kafa vuruşu!'], [5.16, 'extends_lead', 'Farkı açtılar!']];

// ------------------------------------------------------------------ in the page, beside the game
/** From the beginning on: every sentence he says, how loud the loudspeakers are meanwhile, and where the recorder has put it. __seen.said = those the film of the goal had to do with */
const hear = () => {
  const G = __game, V = G.video, s = G.snd, ear = s.c.createAnalyser(), pcm = new Float32Array(ear.fftSize), o = (window.__seen = { live: [], said: [], goal: NaN, replay: NaN, big: false, todo: null }); s.out.connect(ear);
  s.onPlay = (k, i, at, d) => { if (k === 'cut') { const q = o.live.at(-1); if (q) q.end = Math.min(q.end, at); } else if (k.startsWith('v_')) o.live.push({ kind: k.slice(2), text: s.tape.index[k.slice(2)][i].t, rec: s.tape.kept.get(k.slice(2) + i), at, end: at + d, peak: 0, said: null }); };
  const step = () => {
    requestAnimationFrame(step); const t = s.c.currentTime, g = V.goal, now = V.cam?.now; if (now) { const q = o.live.findLast((q) => q.at === now.talk.at); if (q) q.said = now.said; }
    ear.getFloatTimeDomainData(pcm); let p = 0; for (const x of pcm) p = Math.max(p, Math.abs(x)); for (const q of o.live) if (t > q.at + 0.1 && t < q.end) q.peak = Math.max(q.peak, p);
    if (!o.todo) return; if (G.seq && Number.isNaN(o.goal)) { o.goal = t; o.big = G.seq.show.big; } if (G.rp > 0 && Number.isNaN(o.replay)) o.replay = t - o.goal; while (o.todo.length && t >= o.goal + o.todo[0].t) s.speak(o.todo.shift().line);
    if (g && !Number.isNaN(g.at) && V.cam) o.said = o.live.flatMap((q, i) => (q.said && V.cam.said.includes(q.said) ? [{ i, kind: q.kind, text: q.text, from: q.said.from - g.at, to: q.said.to - g.at, cry: q.said.cry }] : []));
  }; step();
};
/** the next goal is the one. With a script he says that and nothing else */
const ready = (script) => { const s = __game.snd; __seen.todo = (script ?? []).map(([t, kind, text]) => ({ t, line: { kind, i: Math.max(0, s.tape.index[kind].findIndex((e) => e.t === text)) } })); for (const q of __seen.todo) s.tape.fetch(q.line); if (script) { s.caller.say = () => false; s.caller.plan = []; } };
/** the keeper is out of the way and the ball is rolling: it crosses the line a moment later. The first goal in the last minute is a big one, its celebration goes on for two seconds more */
const rolling = (big) => { const S = __game.S, d = S.dir[0], x = S.goalX(0), b = S.ball, k = S.gk(1); S.score[0] = S.score[1] = 0; S.lastMinute = big; k.x = x - d * 2; k.z = 9; b.owner = null; b.shot = null; b.last = S.ps[9]; b.x = x - d * 7; b.y = 0.6; b.z = 0; b.vx = d * 24; b.vy = 1; b.vz = 0; };

/** Takes the film apart: how long it is, how its sound begins and ends, pictures of its end, and for each sentence how much it is like its recording (1 = the same rise and fall) and the loudest sample at its place */
const take = async ({ b64, pre }) => {
  const RATE = 48000, raw = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), a = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(raw.buffer.slice(0)), L = a.getChannelData(0), R = a.getChannelData(1);
  const peak = (x, z) => { let m = 0; for (let i = Math.max(0, Math.round(x * RATE)); i < Math.min(L.length, Math.round(z * RATE)); i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i])); return m; };
  const wave = (D, rate, x, secs) => { const o = [], k = Math.round(rate * 0.02); for (let t = 0; t + 0.02 <= secs; t += 0.02) { let q = 0; const i0 = Math.round((x + t) * rate); for (let i = i0; i < i0 + k; i++) q += (D[i] ?? 0) ** 2; o.push(Math.sqrt(q / k)); } return o; };
  const like = (p, q) => { const mean = (v) => v.reduce((s, x) => s + x, 0) / v.length, a = mean(p), b = mean(q); let x = 0, y = 0, z = 0; for (let i = 0; i < p.length; i++) { x += (p[i] - a) * (q[i] - b); y += (p[i] - a) ** 2; z += (q[i] - b) ** 2; } return x / (Math.sqrt(y * z) || 1); };
  const rows = __seen.said.map((q) => { const w = __seen.live[q.i], x = pre + q.from, d = q.to - q.from, own = wave(w.rec.getChannelData(0), w.rec.sampleRate, 0, d); let same = -1; for (let s = -0.04; s < 0.045; s += 0.01) same = Math.max(same, like(wave(L, RATE, x + s, d), own)); return { ...q, same, top: peak(x + 0.1, pre + q.to - 0.02), live: w.end - w.at > 0.3 ? w.peak : 1 }; });
  const v = document.createElement('video'), url = URL.createObjectURL(new Blob([raw], { type: 'video/webm' })), on = (e) => new Promise((ok, no) => { v.addEventListener(e, ok, { once: true }); setTimeout(() => no(new Error(`${e} gelmedi`)), 8000); }); v.muted = true; v.src = url; await on('loadeddata');
  const sheet = document.createElement('canvas'), g = sheet.getContext('2d'), secs = v.duration; sheet.width = 1920; sheet.height = 720; g.font = '700 26px sans-serif';
  for (const [i, t] of [0, pre, pre + 2, secs - 1, secs - 0.3, secs - 0.04].entries()) { if (Math.abs(v.currentTime - t) > 1e-3) { const there = on('seeked'); v.currentTime = t; await there; } const x = (i % 3) * 640, y = Math.floor(i / 3) * 360; g.drawImage(v, x, y, 640, 360); g.fillStyle = '#ffd257'; g.fillText(`${(t - pre).toFixed(2)} s`, x + 14, y + 34); } URL.revokeObjectURL(url);
  const Z = a.duration; return { secs, sound: Z, rows, first: peak(0, 0.004), start: peak(0.1, 0.6), late: peak(Z - 1.2, Z - 0.7), last: peak(Z - 0.012, Z), sheet: sheet.toDataURL('image/jpeg', 0.86).split(',')[1] };
};

// ------------------------------------------------------------------ one goal, in a match of its own
const start = async (lang, query) => {
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, acceptDownloads: true }), p = await c.newPage(), err = []; p.on('pageerror', (e) => err.push(e.message)); p.on('console', (m) => (m.type() === 'error' || /gol videosu/.test(m.text())) && err.push(m.text()));
  await p.goto(`${BASE}?seed=3&yagmur=0&intro=0&rakip=1&sure=600&voice=${lang}&${query}`); await p.waitForFunction('window.__ready === true', null, { timeout: 60000 }); await p.keyboard.press('Enter', { delay: 60 }); await p.waitForFunction('__game.snd.ready&&__game.snd.caller&&__game.snd.tape.got===__game.snd.tape.bytes.length', null, { timeout: 60000 }); return { p, err };
};
/** open play, with enough film before it. Kick-offs and restarts are played with S */
const play = async (p) => {
  for (const t = Date.now(); Date.now() - t < 90000; await p.waitForTimeout(120)) { const q = await p.evaluate(() => { const G = __game, S = G.S, V = G.video; return { go: S.phase === 'play' && !G.busy && !G.face && !G.seq && !!V.cam && V.t - V.since > 9.5, set: (S.phase === 'setpiece' || S.phase === 'kickoff') && !!S.set && !!S.who(S.set.taker) }; }); if (q.go) return; if (q.set) await p.keyboard.press('KeyS', { delay: 60 }); }
  throw new Error('dokuz saniyelik oyun toplanmadı');
};
/** `script` = what he says, `alone` = without pitch and stands, `pause` = ESC so many seconds after the goal */
const goal = async (name, lang, { big = false, script = null, alone = false, pause = 0 }) => {
  let page = null; try {
    const { p, err } = (page = await start(lang, 'video=1')); await p.evaluate(hear); if (alone) await p.evaluate("__game.snd.setLevel('crowd',0);__game.snd.setLevel('sfx',0)");
    await play(p); await p.evaluate(ready, script); if (script) await p.waitForFunction('!__game.snd.caller.talking', null, { timeout: 8000 }); for (let i = 0; i < 3 && !(await p.evaluate('!!__game.seq')); i++) { await play(p); await p.evaluate(rolling, big); await p.waitForFunction('!!__game.seq', null, { timeout: 5000 }).catch(() => {}); }
    if (pause) { await p.waitForFunction((t) => __game.snd.c.currentTime >= __seen.goal + t, pause, { timeout: 9000 }); await p.keyboard.press('Escape', { delay: 60 }); await p.waitForFunction('__game.paused', null, { timeout: 3000 }); } await p.waitForFunction('!!__game.video.clip', null, { timeout: 12000 }); if (pause) await p.keyboard.press('Escape', { delay: 60 });
    // the match goes on: what is not in the film is heard there all the same
    await p.waitForFunction('__seen.replay>0&&__game.snd.c.currentTime>__seen.goal+5.8', null, { timeout: 15000 }); const [d] = await Promise.all([p.waitForEvent('download', { timeout: 15000 }), p.evaluate('__game.video.button()[0][2]()')]), file = await d.path(), data = readFileSync(file), m = read(new Uint8Array(data)); if (out) copyFileSync(file, join(out, `${name}.webm`));
    const { pre, replay, great } = await p.evaluate('({pre:__game.video.clip.pre,replay:__seen.replay,great:__seen.big})'), r = await p.evaluate(take, { b64: data.toString('base64'), pre }), post = r.secs - pre; if (out) writeFileSync(join(out, `${name}.jpg`), Buffer.from(r.sheet, 'base64'));
    // alone it is measured what is in it, in the mix it follows from the time
    const rows = r.rows.filter((q) => q.to > -pre && q.from < post), fits = (q) => q.from >= -pre && q.to <= post + 0.02, whole = rows.filter((q) => fits(q) && (!alone || (q.same > 0.8 && q.top > 0.03))), fades = rows.filter((q) => q.cry && q.from >= -pre && !fits(q) && post - q.from > 1), none = rows.filter((q) => !whole.includes(q) && !fades.includes(q));
    const say = (L) => L.map((q) => `“${q.text}” ${f2(q.from)}–${f2(q.to)}${alone ? `, benzerlik ${f2(q.same)}, tepe ${q.top.toFixed(4)}` : ''}`); films.push({ name, lang, big: great, before: +pre.toFixed(2), after: +post.toFixed(2), picture: +r.secs.toFixed(2), sound: +r.sound.toFixed(2), replay: +replay.toFixed(2), whole: say(whole), fades: say(fades), none: say(none) });
    check(`${name}: dosya sağlam, ses görüntü kadar uzun`, !m.fault && near(r.secs, r.sound, 0.12), m.fault || `golden önce ${f2(pre)}, sonra ${f2(post)} sn · görüntü ${f2(r.secs)}, ses ${f2(r.sound)} sn`); check(`${name}: film tekrardan önce biter`, post < replay + 0.05 && post < 6.1, `tekrar ${f2(replay)}. saniyede`);
    console.log(`      içinde: ${say(whole).join(' · ') || 'söz yok'}${fades.length ? ` · sönen: ${say(fades).join(' · ')}` : ''}${none.length ? ` · dışında: ${say(none).join(' · ')}` : ''}`);
    if (alone) { check(`${name}: her söz ya baştan sona var ya hiç yok`, rows.length > 0 && none.every((q) => q.top < 0.004), none.filter((q) => q.top >= 0.004).map((q) => q.text).join(' · ')); check(`${name}: filmde olmayan da oyunda duyuldu`, none.every((q) => q.live > 0.03)); if (!fades.length) check(`${name}: sonu sessiz`, r.last < 0.004, `son 12 ms ${r.last.toFixed(4)}`); }
    else check(`${name}: tribünle girer, sönerek biter`, r.start > 0.01 && r.first < r.start * 0.35 + 0.01 && r.last < r.late * 0.25 + 0.005, `ilk 4 ms ${r.first.toFixed(3)}, ardından ${r.start.toFixed(3)} · sona doğru ${r.late.toFixed(3)}, son 12 ms ${r.last.toFixed(3)}`);
    if (script) { const longer = big && !pause, want = script.slice(0, longer ? 2 : 1).map((q) => q[1]).join(); check(`${name}: ${longer ? 'sevinç sürüyor, film ikinci sözün sonunu bekler' : 'gol sözü tam, sığmayan söz hiç yok, süre dört saniye'}`, great === big && whole.filter((q) => q.from > 0).map((q) => q.kind).join() === want && (longer ? post > 4.2 : near(post, 4, 0.12)), `${f2(post)} sn`); }
    await p.keyboard.press('F7', { delay: 60 }); check(`${name}: kapanınca ikinci miks de gider, sayfada hata yok`, (await p.evaluate('__game.snd.spare===null&&!__game.video.cam')) && !err.length, err.slice(0, 2).join(' | '));
  } catch (e) { check(`${name}: sonuna kadar çalıştı`, false, [String(e.message).split('\n')[0], ...(page?.err ?? []).slice(0, 2)].join(' | ')); } finally { for (const c of b.contexts()) await c.close().catch(() => {}); }
};

for (const lang of ['tr', 'en']) {
  if (only && !only.includes(lang)) continue; console.log(`\n${lang}`);
  await goal(`${lang}_duyulan`, lang, { script: HEARD }); await goal(`${lang}_duyulan_buyuk`, lang, { script: HEARD, big: true }); await goal(`${lang}_dogal`, lang, {}); await goal(`${lang}_dogal_buyuk`, lang, { big: true });
  await goal(`yalniz_${lang}_duyulan`, lang, { script: HEARD, alone: true }); await goal(`yalniz_${lang}_duyulan_buyuk`, lang, { script: HEARD, big: true, alone: true }); await goal(`yalniz_${lang}_duraklatma`, lang, { script: HEARD, big: true, alone: true, pause: 4.2 }); await goal(`yalniz_${lang}_dogal_buyuk`, lang, { big: true, alone: true });
}
console.log('\nkayıt kapalı'); try { const { p, err } = await start('tr', 'video=0'); await p.waitForTimeout(3000); check('kamera ve ikinci miks yok', (await p.evaluate('__game.snd.spare===null&&!__game.video.cam')) && !err.length, err.slice(0, 2).join(' | ')); } catch (e) { check('kapalıyken çalıştı', false, String(e.message).split('\n')[0]); }
if (out) writeFileSync(join(out, 'tails.json'), JSON.stringify(films, null, 2)); console.log(bad ? `\n${bad} HATA` : '\nHEPSİ GEÇTİ'); await b.close(); process.exitCode = bad ? 1 : 0;
