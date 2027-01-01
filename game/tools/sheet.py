# python tools/sheet.py out.png cols width img1 img2 ... - contact sheet of captures
import sys
from PIL import Image
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); ims = [Image.open(n).convert('RGB') for n in sys.argv[4:]]
h = int(w * ims[0].height / ims[0].width); s = Image.new('RGB', (w * cols, h * ((len(ims) + cols - 1) // cols)))
for i, im in enumerate(ims): s.paste(im.resize((w, h), Image.LANCZOS), ((i % cols) * w, (i // cols) * h))
s.save(out)
