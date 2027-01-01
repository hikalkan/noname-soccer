"""Packs the two commentators of the old game: its finished WAV clips -> public/assets/voice.* (Turkish) and voice-en.* (English)

  python art/pack_commentary.py <legacy dir> [out dir]        standard Python, needs an ffmpeg with libopus

Nothing is generated here and nothing is cut: every clip of the old game goes in once, as it is, only levelled and compressed.
<legacy dir> holds what the old game shipped: clips/voice/<lang>/*.wav, clips_manifest.json (which take a clip came from, how
loud it is), announcer_script.json (the words of every line) and announcer_takes.json (what was kept). It is not in git.
The words in the index come from the script by way of the manifest, never from a file name, and a clip that does not agree with
all three stops the build. One blob of small Ogg Opus files per language, so a match only ever loads the one it speaks."""
import os, re, sys, json, wave, struct, subprocess
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
NAMES = {'tr': 'voice', 'en': 'voice-en'}
KBPS, LEVEL, PEAK = 48, -15.0, -1.0      # dB: how loud a sentence is, and what no sample may exceed after that
# the game reads the blob as it comes in: what every match needs from its first minute lies in front, a line per team behind the rest
FIRST = 'kickoff goal shoots from_range header_shot volley_shot save save_big tip_save post bar wide over near_miss wide_big over_big miss_big blocked tackle_big great_tackle one_on_one chance counter through cross_in corner_in in_box goal_finish goal_header what_a_goal equaliser go_ahead extends_lead pull_back goal_long late_goal penalty pen_scored pen_missed pen_saved'.split()
SRC = re.compile(r'eleven_announcer/(\w\w)/(\w+)_(\d)([a-z])\.mp3$'); CUE = re.compile(r'\[[^\]]*\]\s*')
CREDITS = """The commentators of Noname Soccer

voice.bin / voice.json         Turkish, {tr} clips
voice-en.bin / voice-en.json   English, {en} clips

All of them are the original recordings of the author's earlier football game, taken over unchanged apart from level and
compression (art/pack_commentary.py). They were made for that game with ElevenLabs eleven_v3 and two voices of its own from
ElevenLabs Voice Design, "{voice_tr}" and
"{voice_en}": synthetic voices, no imitation of a real person. Licence: ElevenLabs
Terms of Service, paid plan (Creator), commercial use of output generated while subscribed. These are static files: the game
does not talk to any speech service.
"""

def words(script):
    """(lang, line) -> its sentences without the stage directions, a line per team spelt out for every team"""
    out = {}
    for line, l in script['lines'].items():
        for lang in NAMES:
            if not l.get('per_team'): out[lang, line] = [CUE.sub('', t) for t in l[lang]]; continue
            for team, forms in script['team_forms'][lang].items(): out[lang, f'{line}_{team}'] = [CUE.sub('', t).format(**forms) for t in l[lang]]
    return out

def opus(path, gain):
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-af', f'volume={gain:.2f}dB', '-ac', '1', '-ar', '48000', '-c:a', 'libopus', '-b:a', f'{KBPS}k', '-vbr', 'on', '-compression_level', '10', '-application', 'audio', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-f', 'ogg', '-'], capture_output=True)
    if p.returncode: raise RuntimeError(f"{path}: {p.stderr.decode('utf-8', 'replace')}")
    return p.stdout
def seconds(ogg):
    """how long an Ogg Opus file plays, from its own books"""
    head, last = ogg.index(b'OpusHead'), ogg.rindex(b'OggS'); return (struct.unpack_from('<q', ogg, last + 6)[0] - struct.unpack_from('<H', ogg, head + 10)[0]) / 48000

def clips(root, lang, text, script, manifest, takes):
    """every clip of a language, line by line: (line, words, seconds, path, gain)"""
    lines = [line for l, line in text if l == lang]; order = {k: (FIRST.index(k) if k in FIRST else len(FIRST) + (k not in script['lines']), i) for i, k in enumerate(lines)}
    folder = os.path.join(root, 'clips', 'voice', lang); here = f'voice/{lang}/'; out = []
    for key, c in manifest.items():
        if not key.startswith(here): continue
        m = SRC.search(c['src']); path = os.path.join(folder, key[len(here):] + '.wav')
        if not m or m[1] != lang or (lang, m[2]) not in text: raise SystemExit(f"{key}: unknown source {c['src']}")
        t = text[lang, m[2]][int(m[3])]; kept = takes[lang].get(os.path.basename(c['src']))
        if not kept or CUE.sub('', kept['text']) != t: raise SystemExit(f'{key}: script says "{t}", the take "{kept and kept["text"]}"')
        with wave.open(path, 'rb') as w: d = w.getnframes() / w.getframerate(); mono = w.getnchannels() == 1
        if not mono or abs(d - c['seconds']) > .01: raise SystemExit(f'{key}: not the clip the manifest knows')
        out.append((order[m[2]], int(m[3]), m[4], m[2], t, d, path, min(LEVEL - c['rms_db'], PEAK - c['peak_db'])))
    out.sort(key=lambda c: c[:3]); wavs = sum(f.endswith('.wav') for f in os.listdir(folder))
    if wavs != len(out): raise SystemExit(f'{lang}: {wavs} files, {len(out)} in the manifest')
    return [c[3:] for c in out]

def pack(root, out):
    load = lambda f: json.load(open(os.path.join(root, f), encoding='utf-8')); script, manifest, takes = load('announcer_script.json'), load('clips_manifest.json')['clips'], load('announcer_takes.json'); text = words(script); count = {}
    os.makedirs(out, exist_ok=True)
    for lang, name in NAMES.items():
        L = clips(root, lang, text, script, manifest, takes); count[lang] = len(L); idx, blob = {}, bytearray()
        with ThreadPoolExecutor(os.cpu_count() or 4) as ex: enc = list(ex.map(lambda c: opus(c[3], c[4]), L))
        for (line, t, d, path, _), o in zip(L, enc):
            if abs(seconds(o) - d) > .01: raise SystemExit(f'{path}: {d:.3f} s went in, {seconds(o):.3f} s came out')
            idx.setdefault(line, []).append({'o': len(blob), 'n': len(o), 'd': round(d, 3), 't': t}); blob += o
        silent = [f'{a} {b}' for a, b in text if a == lang and b not in idx]
        if silent: raise SystemExit(f'no clip for {silent}')
        with open(os.path.join(out, name + '.bin'), 'wb') as f: f.write(blob)
        with open(os.path.join(out, name + '.json'), 'w', encoding='utf-8', newline='\n') as f: f.write('{\n' + ',\n'.join(json.dumps(k) + ':' + json.dumps(v, ensure_ascii=False, separators=(',', ':')) for k, v in idx.items()) + '\n}\n')
        G = [c[4] for c in L]; print(f'{name}: {len(L)} clips, {len(idx)} lines, {sum(c[2] for c in L):.0f} s, {len(blob) / 1024:.0f} KB, level {min(G):+.1f} .. {max(G):+.1f} dB')
    with open(os.path.join(out, 'voice-credits.txt'), 'w', encoding='utf-8', newline='\n') as f: f.write(CREDITS.format(**count, **{'voice_' + k: v['name'].split(' (')[0] for k, v in script['voices'].items()}))

if __name__ == '__main__':
    if len(sys.argv) < 2: raise SystemExit(__doc__)
    pack(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else os.path.join(HERE, '..', 'public', 'assets'))
