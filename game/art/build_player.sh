#!/bin/bash
# full character pipeline: sculpt -> decimate -> unwrap -> bake -> pack
cd "$(dirname "$0")"; mkdir -p cache
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"
for m in ${@:-export keeper hair}; do ("$B" -b -P build_player.py -- $m > cache/log_$m.txt 2>&1) & done; wait
for m in ${@:-export keeper hair}; do grep -E "Error|Traceback|wrote|line [0-9]+, in" cache/log_$m.txt; done
bash pack_textures.sh
