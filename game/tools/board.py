# python tools/board.py in.json out.jpg [cols] - red = player's team, blue = computer, line = where he is going, ring = has the ball / controlled
import json, sys
from PIL import Image, ImageDraw
F = json.load(open(sys.argv[1])); C = int(sys.argv[3]) if len(sys.argv) > 3 else 3; K = 6; W, H = 100 * K + 24, 64 * K + 34; R = (len(F) + C - 1) // C; im = Image.new('RGB', (W * C, H * R), (18, 60, 30))
for i, f in enumerate(F):
    d = ImageDraw.Draw(im); ox, oy = (i % C) * W + 12, (i // C) * H + 22; P = lambda x, z: (ox + (x + 50) * K, oy + (z + 32) * K); g = (150, 190, 150)
    d.rectangle([*P(-50, -32), *P(50, 32)], outline=g); d.line([*P(0, -32), *P(0, 32)], fill=g); d.ellipse([*P(-9.15, -9.15), *P(9.15, 9.15)], outline=g)
    for s in (-1, 1): a, b = sorted((s * 50, s * 34)); d.rectangle([*P(a, -19.5), *P(b, 19.5)], outline=g); a, b = sorted((s * 50, s * 52)); d.rectangle([*P(a, -4), *P(b, 4)], outline=(255, 255, 255))
    for t in (0, 1): x = f['line'][t]; d.line([*P(x, -32), *P(x, 32)], fill=(200, 90, 90) if t == 0 else (90, 120, 230))
    d.text((ox, oy - 18), f"t={f['t']}  kirmizi hucum yonu {'->' if f['dir'] > 0 else '<-'}", fill=(255, 255, 255))
    for id, x, z, vx, vz, tx, tz, k, idx in f['ps']:
        c = (240, 70, 60) if id < 11 else (80, 130, 255); a = P(x, z); d.line([*a, *P(tx, tz)], fill=tuple(int(v * 0.65) for v in c)); d.line([*a, *P(x + vx * 0.5, z + vz * 0.5)], fill=(255, 255, 255)); r = 6; d.ellipse([a[0] - r, a[1] - r, a[0] + r, a[1] + r], fill=c, outline=(255, 230, 60) if id == f['o'] else ((255, 255, 255) if id == f['c'] else None), width=2); d.text((a[0] - 3, a[1] - 5), str(idx), fill=(255, 255, 255))
        if k: d.text((a[0] + 7, a[1] + 2), k, fill=(230, 230, 180))
    b = P(f['b'][0], f['b'][1]); d.ellipse([b[0] - 3, b[1] - 3, b[0] + 3, b[1] + 3], fill=(255, 255, 255))
im.save(sys.argv[2], quality=88); print(im.size)
