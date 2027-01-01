#!/bin/bash
cd "$(dirname "$0")"; mkdir -p cache; B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
("$B" -b -P build_stadium.py > cache/log_stadium.txt 2>&1) & ("$B" -b -P build_grass.py > cache/log_grass.txt 2>&1) & wait
"$B" -b -P build_compact.py > cache/log_compact.txt 2>&1      # reads the measures build_stadium.py has written
grep -hE "Error|Traceback|s\]|line [0-9]+, in" cache/log_stadium.txt cache/log_compact.txt cache/log_grass.txt
cd cache; magick grass_alb.png -evaluate multiply 2.6 -gamma 2.2 -quality 92 ../../public/assets/grass_albedo.webp; magick grass_nrm.png -quality 92 ../../public/assets/grass_normal.webp
