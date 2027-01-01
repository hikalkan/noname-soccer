# python tools/clipsheet.py dir [cols] - puts every clip_*.png of a folder on one sheet
import sys,glob
from PIL import Image, ImageDraw
d=sys.argv[1]; c=int(sys.argv[2]) if len(sys.argv)>2 else 2; fs=sorted(glob.glob(d+'/clip_*.png')); ims=[Image.open(f).convert('RGB').crop((130,60,1070,280)) for f in fs]; w,h=ims[0].size; W=Image.new('RGB',(w*c,h*((len(ims)+c-1)//c)))
for i,(f,im) in enumerate(zip(fs,ims)): ImageDraw.Draw(im).text((8,6),f.split('clip_')[1][:-4],fill=(255,255,0)); W.paste(im,((i%c)*w,(i//c)*h))
W.save(d+'/sheet.jpg',quality=88); print(W.size)
