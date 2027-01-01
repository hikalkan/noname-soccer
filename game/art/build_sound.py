"""Cuts, levels, loops and packs the match sounds: raw clips -> public/assets/sound.*

  python art/build_sound.py [raw dir] [out dir]        needs numpy and an ffmpeg with libopus

The raw clips are ElevenLabs sound effects, generated for this game and kept in art/cache/ses/ham, which is not in git. Every
clip is mono: the engine spreads different takes left and right. Variants of one sound get the same loudness here, so the gains
in src/audio/audio.ts are all that sets the mix. The commentators are packed by art/pack_commentary.py."""
import os, sys, json, subprocess, numpy as np
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__)); RAW = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, 'cache', 'ses', 'ham'); OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', 'public', 'assets')
R = 48000

# ---- hits: name -> (equaliser, pitch, snap of the first milliseconds, drive, length, loudness, [clip@time of the blow/own length])
# every kind has its own place, otherwise a match is one long row of the same thump: touch = light tap, pass = crisp tock, long = round and deep, shot = boom and crack, header = hollow knock, bounce = dull pat, glove = slap, hit = weight and cloth
HITS = {
    'touch':  ('highpass=f=420,highpass=f=300,equalizer=f=1900:t=q:w=0.6:g=6,lowpass=f=8000', 1.14, .4, 1, .065, -17.5, 'touch1@1.27 touch1@3.47 touch1@6.44 touch2@.94 touch2@1.80 touch2@3.15 touch2@4.76 touch2@7.21'),
    'pass':   ('highpass=f=190,highpass=f=120,equalizer=f=700:t=q:w=1:g=5,equalizer=f=3000:t=q:w=0.9:g=6', 1.06, 1.2, 1, .13, -15, 'pas1@3.79 pas1@4.62 pas1@5.88 pas2@2.11 pas2@2.58 pass1@.82 long2@4.59 long2@5.52'),
    'long':   ('highpass=f=86,equalizer=f=200:t=q:w=1:g=3,equalizer=f=900:t=q:w=0.8:g=-3', .9, .4, 1.3, .34, -13, 'long1@1.52 long1@4.19 long2@1.94 long2@2.69 long2@3.86'),
    'shot':   ('highpass=f=42,equalizer=f=80:t=q:w=1.1:g=3,equalizer=f=420:t=q:w=0.7:g=-7,equalizer=f=2300:t=q:w=0.5:g=9,lowpass=f=8000', .96, .3, 2, .5, -11, 'shot1@.13 shot2@.14 shot3@.18 shot4@.08'),
    'storm':  ('highpass=f=46,equalizer=f=78:t=q:w=1:g=1,equalizer=f=420:t=q:w=0.8:g=-3,equalizer=f=2300:t=q:w=0.6:g=7,lowpass=f=8000', .9, .4, 1.6, .7, -10.5, 'storm1@.18 storm2@.04 storm3@.28'),
    'header': ('highpass=f=270,highpass=f=200,equalizer=f=640:t=q:w=2.4:g=11,equalizer=f=1250:t=q:w=3:g=5,lowpass=f=2400,lowpass=f=3200', 1.02, 0, 1, .12, -14, 'head1@.56 head2@.26 head3@.57 head4@.42'),
    'bounce': ('highpass=f=170,equalizer=f=330:t=q:w=1.2:g=5,equalizer=f=1200:t=q:w=0.8:g=2,lowpass=f=4200', .96, .1, 1, .2, -15.5, 'bounce1@2.79 bounce1@3.27 bounce1@3.69 bounce1@4.03 bounce2@2.15 bounce2@3.46 bounce2@4.79'),
    'glove':  ('highpass=f=260,highpass=f=180,equalizer=f=1300:t=q:w=1:g=4,equalizer=f=4300:t=q:w=0.7:g=9', 1.1, 1.4, 1.4, .2, -13, 'glove1@.92 glove1@4.69 glove1@5.08 glove2@.29 glove2@1.09 glove2@2.47 glove2@2.96 glove2@4.74'),
    'post':   ('highpass=f=90,bass=f=140:g=-4,equalizer=f=1100:t=q:w=1.2:g=4', 1, 0, 1, 1.5, -12, 'dir1@.06 dir4@.07 post3@.09/.47'),
    'net':    ('highpass=f=200,equalizer=f=4200:t=q:w=0.7:g=6', 1, 0, 1, .85, -15, 'net1@.18 net3@.21'),
    'slide':  ('highpass=f=160,equalizer=f=3400:t=q:w=0.7:g=5', 1, 0, 1, .75, -15, 'slide1@.21 slide2@.33 slide3@.29'),
    'hit':    ('highpass=f=78,equalizer=f=170:t=q:w=1.1:g=4,equalizer=f=800:t=q:w=0.8:g=-4,equalizer=f=2700:t=q:w=0.8:g=6', .82, .5, 2.4, .32, -12.5, 'hit1@.39 hit1@1.07 hit1@1.73 hit1@2.70 hit1@3.57 hit1@4.20 hit2@.46 hit2@2.45 hit2@4.88'),
    'fall':   ('highpass=f=60,bass=f=130:g=-2,equalizer=f=1900:t=q:w=0.8:g=3', .92, 0, 1.8, .55, -14, 'fall1@.70 fall2@.63'),
    'boom':   ('highpass=f=40', 1, 0, 1, 2.2, -15, 'boom1@.04 boom2@.03'),
}
# ---- stretches: name -> (equaliser, loudness, fade out, [clip@from-to])
CUTS = {
    'grunt':   ('highpass=f=120', -17, .05, 'grunt1@.63-.82 grunt1@2.45-2.62 grunt1@4.45-4.64 grunt1@6.08-6.24 grunt2@1.12-1.36 grunt2@2.97-3.16 grunt2@4.07-4.36 grunt2@6.16-6.38'),
    'whistle': ('highpass=f=500', -16, .05, 'whl1@.09-.98 whl4@.11-.94 whl2@.25-1.02'),
    'short':   ('highpass=f=500', -16, .035, 'whs1@.45-.94 whl3@.01-.42 whl4@.11-.46'),
    'half':    ('highpass=f=500', -16, .06, 'whe2@.35-2.2'),
    'full':    ('highpass=f=500', -16, .06, 'whs2@1.00-3.5'),
}
# ---- the stands: name -> (loudness, seconds, fade out, [clips]); each starts where the crowd really breaks out
CROWD = {
    'goal':  (-15, 8.6, 4.2, 'goal1 goal2 goal3 goal4'), 'win': (-15, 11.0, 5.0, 'win1@2.2 win2@1.7'), 'miss': (-15, 3.7, 1.9, 'miss1 miss2 miss3 miss4'), 'clap': (-17, 4.2, 2.2, 'clap1 clap2 clap3'),
    'boo':   (-16, 4.2, 2.0, 'boo1 boo2 jeer2 jeer4'), 'hush': (-16, 6.0, 3.4, 'away1 away2 away3'), 'gasp': (-16, 2.1, .9, 'ohb1 ohb2 ohb3 ohb4'), 'ole': (-15, 2.1, 1.1, 'olb1 olb2 olb3 olb4'),
    'chant': (-19, 11.0, 1.6, 'chant2 chant3 hey1 hey2'),
}
AIR = 'highpass=f=70,treble=f=3600:g=3.5'
# ---- endless beds, joined from the quiet stretches of several takes: name -> (loudness, [clip@from-to])
LOOPS = {'calm': (-20, 'bed2@.3-10.7 bed4@.2-8.0 bed1@.2-4.9 bed3@.2-5.0'), 'hot': (-18, 'hot4@12.3-23.6 hot2@16.3-23.3 bed4@15.0-22.4')}

def ff(args, data=None):
    p = subprocess.run(['ffmpeg', '-v', 'error', *args], input=data, capture_output=True)
    if p.returncode: raise RuntimeError(p.stderr.decode('utf-8', 'replace'))
    return p.stdout
def raw(name):
    for e in ('flac', 'wav', 'mp3'):
        f = os.path.join(RAW, f'{name}.{e}')
        if os.path.exists(f): return np.frombuffer(ff(['-i', f, '-f', 'f32le', '-ac', '1', '-ar', str(R), '-']), np.float32).astype(np.float64)
    raise FileNotFoundError(name)
def af(x, chain): return np.frombuffer(ff(['-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-af', chain, '-f', 'f32le', '-'], x.astype(np.float32).tobytes()), np.float32).astype(np.float64)
def box(p, n): c = np.cumsum(np.concatenate([[0], p])); i = np.arange(len(p)); a, b = np.maximum(0, i - n // 2), np.minimum(len(p), i + n - n // 2); return (c[b] - c[a]) / (b - a)
def loud(x, win):
    """loudest `win` seconds the way an ear weighs them (K weighting), in dB"""
    k = af(np.concatenate([x, np.zeros(R // 4)]), 'highshelf=f=1500:g=4:t=q:w=0.7,highpass=f=60')[:len(x)]; n = max(1, min(len(x), int(win * R))); c = np.cumsum(np.concatenate([[0], k * k])); return 10 * np.log10(max(1e-12, ((c[n:] - c[:-n]) / n).max()))
def cap(x, top=.89):
    """soft ceiling: nothing below 70 % of it is touched"""
    k = top * .7; a = np.abs(x); return np.where(a <= k, x, np.sign(x) * (k + (top - k) * np.tanh((a - k) / (top - k))))
def level(x, db, win, top=.89):
    for _ in range(3): x = cap(x * 10 ** ((db - loud(x, win)) / 20), top)
    return x
def fades(x, i, o):
    x = x.copy(); a, b = min(len(x), max(1, int(i * R))), min(len(x), max(1, int(o * R))); x[:a] *= .5 - .5 * np.cos(np.linspace(0, np.pi, a)); x[-b:] *= .5 + .5 * np.cos(np.linspace(0, np.pi, b)); return x

def hit(clip, t, eq, pitch, snap, drive, n, db, name):
    x = raw(clip); x = af(np.interp(np.arange(0, len(x) - 1, pitch), np.arange(len(x)), x), eq); c = int(t / pitch * R); a, b = max(0, c - int(.07 * R)), min(len(x), c + int(.09 * R)); e = np.abs(x[a:b]); p = a + int(e.argmax()); s = p; th = np.abs(x[p]) * 10 ** (-30 / 20)
    # walk back to where the blow begins, never more than 30 ms: some have a scuff of the boot first, some lie in the rustle of the grass
    q = max(0, p - int(.03 * R)); run = np.array([np.abs(x[i:i + 48]).max() for i in range(q, p, 48)]); th = max(th, np.abs(x[max(0, p - int(.12 * R)):max(1, p - int(.04 * R))]).max() * 1.4); quiet = np.where(run < th)[0]; s = q + (int(quiet[-1]) + 1) * 48 if len(quiet) else q
    y = x[max(0, s - int(.0015 * R)):s + int(n * R)]; i = np.arange(len(y)) / R; y = y * (1 + snap * np.exp(-np.maximum(0, i - (p - s) / R) / .005)); y = np.tanh(y / np.abs(y).max() * drive) if drive > 1 else y
    if name == 'post': y = y * (1 + np.clip((i - .02) / .12, 0, 1) * 7.0) * np.exp(-np.maximum(0, i - .35) * 2.4)   # let the frame ring: the tail comes up as the blow dies away
    return level(fades(y, .0012, n * .55), db, .05)
def stretch(clip, a, b, eq, db, out): x = af(raw(clip), eq); return level(fades(x[int(a * R):int(b * R)], .004, out), db, .25)
def stand(spec, db, n, out):
    clip, _, at = spec.partition('@'); x = af(raw(clip), AIR); e = np.sqrt(box(x * x, int(.05 * R))); s = int(float(at) * R) if at else 0; th = e[s:].max() * 10 ** (-11 / 20); s += int(np.argmax(e[s:] > th)); s = max(0, s - int(.05 * R)); y = x[s:s + int(n * R)]
    return level(fades(y, .05, min(out, len(y) / R * .6)), db, .4)
def loop(db, parts, x=1.3, edge=.25):
    """equal-power joins, a slow leveller so that no roar comes round again and again, then the join of end and start"""
    n = int(x * R); w = np.sin(np.linspace(0, np.pi / 2, n)); out = None
    for p in parts.split():
        clip, _, r = p.partition('@'); a, b = map(float, r.split('-')); y = af(raw(clip), AIR)[int(a * R):int(b * R)]; g = np.sqrt(box(box(y * y, int(1.4 * R)), int(1.0 * R))); y = y / g ** .85
        y = y / np.sqrt((y * y).mean()); out = y if out is None else np.concatenate([out[:-n], out[-n:] * w[::-1] + y[:n] * w, y[n:]])
    out = np.concatenate([out[-n:] * w[::-1] + out[:n] * w, out[n:-n]]); k = int(edge * R); out = level(np.concatenate([out, out, out]), db, 3)[len(out):2 * len(out)]   # three rounds, so that the leveller sees no edge
    return np.concatenate([out[-k:], out, out[:k]]), edge / 1, edge + len(out) / R
def opus(x, kbps, cut): return ff(['-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'on', '-compression_level', '10', '-application', 'audio', '-cutoff', str(cut), '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', '-'], x.astype(np.float32).tobytes())

def pack(name, items):
    """items: (kind, extra, samples, kbps, cutoff); one blob of small Ogg Opus files and an index into it"""
    with ThreadPoolExecutor(os.cpu_count() or 4) as ex: enc = list(ex.map(lambda i: opus(i[2], i[3], i[4]), items))
    idx, blob = {}, b''
    for (kind, extra, x, _, _), d in zip(items, enc): idx.setdefault(kind, []).append({'o': len(blob), 'n': len(d), 'd': round(len(x) / R, 3), **extra}); blob += d
    os.makedirs(OUT, exist_ok=True); open(os.path.join(OUT, name + '.bin'), 'wb').write(blob); open(os.path.join(OUT, name + '.json'), 'w', encoding='utf-8', newline='\n').write(json.dumps(idx, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{name}: {len(items)} clips, {sum(len(i[2]) for i in items) / R:.1f} s, {len(blob) / 1024:.0f} KB')

def build():
    job = []
    for k, (eq, *how, n, db, src) in HITS.items(): job += [(k, lambda c=s.split('@')[0], t=(s.split('@')[1] + f'/{n}').split('/'), eq=eq, how=how, db=db, k=k: (hit(c, float(t[0]), eq, *how, float(t[1]), db, k), {}), 64, 20000) for s in src.split()]
    for k, (eq, db, out, src) in CUTS.items():
        for s in src.split(): c, r = s.split('@'); a, b = map(float, r.split('-')); job.append((k, lambda c=c, a=a, b=b, eq=eq, db=db, out=out: (stretch(c, a, b, eq, db, out), {}), 64, 20000))
    for k, (db, n, out, src) in CROWD.items(): job += [(k, lambda s=s, db=db, n=n, out=out: (stand(s, db, n, out), {}), 48, 12000) for s in src.split()]
    for k, (db, src) in LOOPS.items(): job.append((k, lambda db=db, src=src: (lambda r: (r[0], {'a': round(r[1], 5), 'b': round(r[2], 5)}))(loop(db, src)), 56, 12000))
    with ThreadPoolExecutor(os.cpu_count() or 4) as ex: done = list(ex.map(lambda j: j[1](), job))
    return [(j[0], d[1], d[0], j[2], j[3]) for j, d in zip(job, done)]
if __name__ == '__main__': pack('sound', build())
