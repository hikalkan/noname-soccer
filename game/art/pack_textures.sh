#!/bin/bash
# packs baked maps: normal.webp + mask.webp (R=AO G=brow B=lips) + mask2.webp (R=beard G=scalp)
cd "$(dirname "$0")/cache"
for t in player keeper; do (
  magick ${t}_normal.png -define webp:lossless=false -quality 93 ../../public/assets/${t}_normal.webp
  magick \( ${t}_ao.png -colorspace gray \) \( ${t}_paint.png -channel G -separate \) \( ${t}_paint.png -channel R -separate \) -combine -set colorspace sRGB -quality 92 ../../public/assets/${t}_mask.webp
  magick \( ${t}_paint.png -channel B -separate \) \( ${t}_scalp.png -channel R -separate \) \( -size 2048x2048 xc:black \) -combine -set colorspace sRGB -resize 1024x1024 -quality 90 ../../public/assets/${t}_mask2.webp ) & done; wait
