"""Adds new sentences to the two commentators: their takes as mp3 -> the end of voice.* (Turkish) and voice-en.* (English)

  python art/extend_commentary.py <source dir> [--out <out dir>]        standard Python, needs an ffmpeg with libopus

Nothing is generated here. <source dir> is not in git and holds
  lines.json                  the sentences: [{"id": "tr001", "lang": "tr", "kind": "tip_save", "text": "...", "prompt": "[excited] ..."}, ...]
  tr001-0.mp3, tr001-1.mp3    two takes of every sentence, the better one goes in
  tr001-0.json                how a take was made. Not needed, only copied into the log
  overrides.json              {"tr001": 1, "tr028": null}: somebody has listened and wants this take, or none of them: then the
                              sentence stays out. Not needed either
and gets back extension.json, the log of what was measured and taken. Ids, prompts and file names stay in there: the game only
gets a place, a length and the words.

The clips that art/pack_commentary.py has made are read from public/assets and stay what and where they are, byte for byte:
src/audio/voice.ts knows some of them by their place. The new ones go behind them, at the level the old ones of that language
really have. What an earlier run has added is replaced, so it can be run again with other takes. A take that is broken, far too
long or has a hole in it does not go in, and as long as a sentence has no good one nothing is written at all."""
import os, re, sys, json, math, wave, hashlib, argparse, subprocess, tempfile
from array import array
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from operator import mul
from statistics import median
from pack_commentary import NAMES, PEAK, opus, seconds

HERE = os.path.dirname(os.path.abspath(__file__)); ASSETS = os.path.join(HERE, '..', 'public', 'assets'); LOG = 'extension.json'
BASE = {'tr': (933, 10706839), 'en': (947, 10114771)}      # clips and bytes of the packs as art/pack_commentary.py makes them
MORE, TAKES = 95, (0, 1)      # sentences per language, those that stay out included, and the takes there are of each
FRESH = ('give_go', 'double_save', 'wood_again')      # lines the old packs do not have: both languages need them
ROW = {'id', 'lang', 'kind', 'text', 'prompt'}; PROMPT = re.compile(r'\[(?:excited|shouting|calm)\] (.+)')

R, FRAME = 48000, 480      # samples a second, and those of the 10 ms in which everything is measured
QUIET, GATE, SILENT = 40, 25, -45      # dB below the loudest moment from where on it is silence, and up to where it counts for the loudness; dB at which there is nothing on a recording
GAP, SPECK = 18, 9      # frames: a shorter gap lies within a word; a shorter sound beyond such a gap, at either end, is a click or the beginning of another sentence
LEAD, TAIL, FADE = 720, 1680, 240      # samples that stay before and behind the words: 15 and 35 ms, the commentator leaves a pause himself. And those of the fade at both ends, within them
AIR = 1440, 3840      # the same as it was when the limits below were set. A take is still judged with this much around it, so a closer cut never changes which one goes in
# doubts: seconds a sentence of n letters may take (a + b * n) and the least it takes, the longest hole in it, the share of samples at full scale, dB it may stay below the old clips
LONGEST, LEAST, HOLE, CLIPPED, FAINT = (.9, .09), .033, .6, .001, 6
BRISK, PAUSE, SLOW = (.45, .06), .25, 4      # between two good takes: a brisk reading (a + b * n), a pause nobody notices, and what a second beyond them costs, in dB below the old clips

@dataclass
class Take:
    file: str
    broken: str = ''      # it cannot be used at all
    doubts: list = field(default_factory=list)      # it only goes in if somebody has listened to it (overrides.json)
    sound: array = None      # trimmed, at the level it came with
    gain: float = 0      # dB
    cost: float = 0
    facts: dict = field(default_factory=dict)      # for the log

# ---- sound
def samples(data):
    """a recording as 48 kHz, mono, 16 bit, and what ffmpeg has to say against it: nothing, if it is sound"""
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', 'pipe:0', '-map', '0:a:0', '-ac', '1', '-ar', str(R), '-f', 's16le', 'pipe:1'], input=data, capture_output=True)
    x = array('h')
    if not p.returncode: x.frombytes(p.stdout)
    return x, ' '.join(p.stderr.decode('utf-8', 'replace').split())[:160]

def frames(x):
    """the power of every 10 ms"""
    return [sum(map(mul, f, f)) / FRAME for f in (x[i:i + FRAME] for i in range(0, len(x) - FRAME + 1, FRAME))]

def db(power): return 10 * math.log10(max(power, 1) / 32768 ** 2)

def loudness(E):
    """how loud the words are, whatever silence there is around and between them. Old and new clips go through this same meter"""
    gate = max(E) / 10 ** (GATE / 10); loud = [e for e in E if e >= gate]; return db(sum(loud) / len(loud))

def stretches(E):
    """where there is sound, [from, to) in frames, without the specks at both ends, and how many of those there were"""
    floor = max(E) / 10 ** (QUIET / 10); S = []
    for i, e in enumerate(E):
        if e < floor: continue
        if S and i - S[-1][1] < GAP: S[-1][1] = i + 1
        else: S.append([i, i + 1])
    speck = lambda s: s[1] - s[0] < SPECK; n = len(S)
    while len(S) > 1 and speck(S[-1]): S.pop()
    while len(S) > 1 and speck(S[0]): S.pop(0)
    return S, n - len(S)

def trim(x, first, last):
    """the words with a little air around them, and no click where it is cut"""
    y = x[max(0, first * FRAME - LEAD):last * FRAME + TAIL]
    for i in range(FADE): y[i] = int(y[i] * i / FADE); y[-1 - i] = int(y[-1 - i] * i / FADE)
    return y

def study(path, text, level):
    """measures one take. level = that of the old clips"""
    t = Take(os.path.basename(path)); side = os.path.splitext(path)[0] + '.json'
    try:
        with open(path, 'rb') as f: data = f.read()
    except OSError: t.broken = 'missing'; return t
    if os.path.exists(side):
        try: t.facts['made'] = load(side)
        except ValueError: t.facts['made'] = 'unreadable'
    t.facts['sha256'] = hashlib.sha256(data).hexdigest(); x, fault = samples(data); E = frames(x)
    if not E: t.broken = f'cannot be decoded {fault}'.strip(); return t
    if db(max(E)) < SILENT: t.broken = 'silent'; return t
    S, specks = stretches(E); first, last = S[0][0], S[-1][1]; y = t.sound = trim(x, first, last)
    d, n = (min(len(x), last * FRAME + AIR[1]) - max(0, first * FRAME - AIR[0])) / R, len(text); hole = max((b[0] - a[1] for a, b in zip(S, S[1:])), default=0) * FRAME / R
    loud = loudness(E[first:last]); t.gain = min(level - loud, PEAK - db(max(max(y), -min(y)) ** 2)); faint = level - loud - t.gain; clipped = (y.count(32767) + y.count(-32768)) / (d * R)
    t.doubts = [what for what, so in (
        (f'ffmpeg: {fault}', fault), (f'too long, {d:.2f} s', d > LONGEST[0] + LONGEST[1] * n), (f'too short for its words, {d:.2f} s', d < LEAST * n), (f'a hole of {hole:.2f} s', hole > HOLE),
        (f'clipped, {clipped:.2%} of it', clipped > CLIPPED), (f'{faint:.1f} dB below the old clips', faint > FAINT)) if so]
    t.cost = faint + SLOW * (max(0, d - BRISK[0] - BRISK[1] * n) + max(0, hole - PAUSE))
    t.facts.update(seconds=round(len(y) / R, 3), cut_front=round(max(0, first * FRAME - LEAD) / R, 3), specks=specks, hole=round(hole, 2), level=round(loud, 1), gain=round(t.gain, 2), faint=round(faint, 1), cost=round(t.cost, 2)); return t

def encode(name, take, folder):
    """one Ogg Opus file, made by the very encoder of the old clips, and proof that it is what went in"""
    path, d = os.path.join(folder, name + '.wav'), len(take.sound) / R
    with wave.open(path, 'wb') as w: w.setnchannels(1); w.setsampwidth(2); w.setframerate(R); w.writeframes(take.sound.tobytes())
    o = opus(path, take.gain); x, fault = samples(o); off = loudness(frames(x)) - loudness(frames(take.sound)) - take.gain if x else 99
    if fault or abs(seconds(o) - d) > .01 or abs(len(x) / R - d) > .03 or abs(off) > 1.5: raise SystemExit(f'{take.file}: {d:.3f} s went in, {len(x) / R:.3f} s came out, {off:+.1f} dB {fault}')
    return o

# ---- books
def load(path):
    with open(path, encoding='utf-8') as f: return json.load(f)

def written(idx, end):
    """the index the way art/pack_commentary.py writes it"""
    return ('{\n' + ',\n'.join(json.dumps(k) + ':' + json.dumps(v, ensure_ascii=False, separators=(',', ':')) for k, v in idx.items()) + '\n}\n').replace('\n', end).encode('utf-8')

def base(lang):
    """the old clips: index, bytes, and how the lines of the index end. Stops unless they are the ones we know"""
    count, size = BASE[lang]; path = os.path.join(ASSETS, NAMES[lang])
    with open(path + '.json', 'rb') as f: raw = f.read()
    with open(path + '.bin', 'rb') as f: blob = f.read()
    idx, end = json.loads(raw), '\r\n' if b'\r\n' in raw else '\n'; old = {k: [c for c in v if c['o'] < size] for k, v in idx.items()}; old = {k: v for k, v in old.items() if v}
    reach = lambda x: max(c['o'] + c['n'] for v in x.values() for c in v)
    if written(idx, end) != raw: raise SystemExit(f'{path}.json: not written by art/pack_commentary.py, its bytes could not be kept')
    if sum(map(len, old.values())) != count or reach(old) != size or reach(idx) != len(blob): raise SystemExit(f'{path}: not the {count} clips in {size} bytes it should begin with')
    return old, blob[:size], end

plain = lambda t: re.sub(r'\W', '', t.casefold())
def script(source, packs):
    """the new sentences of every language, the takes that somebody wants, and the ids nobody wants to hear. Tells everything that is wrong with them at once, also with those that stay out"""
    rows = load(os.path.join(source, 'lines.json')); path = os.path.join(source, 'overrides.json'); wishes = load(path) if os.path.exists(path) else {}; bad = []; out = {}; unwanted = {k for k, v in wishes.items() if v is None}
    if any(set(r) != ROW or r['lang'] not in NAMES for r in rows): raise SystemExit(f'lines.json: every line needs {sorted(ROW)} and a language of {list(NAMES)}')
    for lang, (old, _, _) in packs.items():
        mine = out[lang] = [r for r in rows if r['lang'] == lang]; said = {plain(c['t']) for v in old.values() for c in v}
        if [r['id'] for r in mine] != [f'{lang}{i:03}' for i in range(1, MORE + 1)]: bad.append(f'{lang}: not {lang}001 .. {lang}{MORE:03} in their order')
        for r in mine:
            m = PROMPT.fullmatch(r['prompt'])
            if not m or m[1] != r['text']: bad.append(f"{r['id']}: the prompt is not one direction and the words")
            if r['kind'] not in old and r['kind'] not in FRESH: bad.append(f"{r['id']}: no line \"{r['kind']}\"")
            if plain(r['text']) in said: bad.append(f"{r['id']}: \"{r['text']}\" is there already")
            said.add(plain(r['text']))
        bad += [f'{lang}: nothing for {k}' for k in FRESH if all(r['kind'] != k or r['id'] in unwanted for r in mine)]
    ids = {r['id'] for r in rows}; bad += [f'overrides.json: {k}: {v}' for k, v in wishes.items() if k not in ids or (v is not None and (type(v) is not int or v not in TAKES))]
    if bad: raise SystemExit('\n'.join(bad))
    return out, {k: v for k, v in wishes.items() if v is not None}, unwanted

def choose(takes, wish):
    """the one that is wanted, whatever the meters say, or the best of those nothing speaks against"""
    if wish is not None: return None if takes[wish].broken else takes[wish]
    return min((t for t in takes if not t.broken and not t.doubts), key=lambda t: t.cost, default=None)

def replace(path, data):
    with open(path + '.new', 'wb') as f: f.write(data)
    os.replace(path + '.new', path)

def extend(source, out):
    packs = {lang: base(lang) for lang in NAMES}; text, wishes, unwanted = script(source, packs); log, files, news, open_ = {}, {}, [], []
    with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(os.cpu_count() or 4) as ex:      # in this order: the folder goes when nobody writes into it any more
        for lang, (old, blob, end) in packs.items():
            level = median(ex.map(lambda c: loudness(frames(samples(blob[c['o']:c['o'] + c['n']])[0])), [c for v in old.values() for c in v]))
            rows, skipped = [r for r in text[lang] if r['id'] not in unwanted], [r for r in text[lang] if r['id'] in unwanted]
            jobs = [[ex.submit(study, os.path.join(source, f"{r['id']}-{k}.mp3"), r['text'], level) for k in TAKES] for r in rows]; picks = []; log[lang] = {'level': round(level, 2), 'left_out': skipped, 'lines': []}
            for r in skipped: print(f"  {r['id']}  \"{r['text']}\"  left out: overrides.json")
            for r, job in zip(rows, jobs):
                takes = [j.result() for j in job]; best = choose(takes, wishes.get(r['id'])); picks.append((r, best)); log[lang]['lines'].append({**r, 'take': best and best.file, 'wanted': r['id'] in wishes, 'takes': [{'file': t.file, 'broken': t.broken, 'doubts': t.doubts, **t.facts} for t in takes]})
                for t in takes:
                    if t.broken or t.doubts: print(f"  {t.file}  \"{r['text']}\"  {t.broken or ', '.join(t.doubts)}{'  (taken all the same: overrides.json)' if t is best else ''}")
                if not best: open_.append(r['id'])
            if open_: continue      # the other language is still looked through: one report for all of it
            idx = {k: list(v) for k, v in old.items()}; more = bytearray()
            for (r, t), entry, o in zip(picks, log[lang]['lines'], ex.map(lambda p: encode(p[0]['id'], p[1], tmp), picks)):
                clip = {'o': len(blob) + len(more), 'n': len(o), 'd': round(len(t.sound) / R, 3), 't': r['text']}; idx.setdefault(r['kind'], []).append(clip); entry['clip'] = clip; more += o
            files[NAMES[lang]] = blob + more, written(idx, end); G = [t.gain for _, t in picks]; second = sum(t.file.endswith('-1.mp3') for _, t in picks); kinds = {r['kind'] for r, _ in picks}
            news.append(f"{NAMES[lang]}: {BASE[lang][0]} + {len(picks)} clips in {len(kinds)} lines, {sum(len(t.sound) for _, t in picks) / R:.0f} s and {len(more) / 1024:.0f} KB more, old level {level:.1f} dB, gain {min(G):+.1f} .. {max(G):+.1f} dB, second take {second} times, wanted {sum(r['id'] in wishes for r, _ in picks)}, left out {len(skipped)}")
    replace(os.path.join(source, LOG), (json.dumps(log, ensure_ascii=False, indent=1) + '\n').encode('utf-8'))
    if open_: raise SystemExit(f"no good take for {len(open_)} sentences, nothing written: {' '.join(open_)}\nevery number is in {os.path.join(source, LOG)}")
    os.makedirs(out, exist_ok=True)
    for name, (blob, idx) in files.items(): replace(os.path.join(out, name + '.bin'), blob); replace(os.path.join(out, name + '.json'), idx)
    print('\n'.join(news))

if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8'); p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('source', help='lines.json, the takes and, if there is one, overrides.json'); p.add_argument('--out', default=ASSETS, help='where the packs go (public/assets)'); a = p.parse_args(); extend(a.source, a.out)
