#!/bin/sh
# Rocketbox modellarini bittadan: sh scripts/blender/rocketbox.sh m Male_Adult_08
cd "$(dirname "$0")/../.." || exit 1
BL="${BLENDER:-/c/Program Files/Blender Foundation/Blender 4.5/blender.exe}"
P=$(cygpath -m "$PWD")
sh ../tests/sim/xotira.sh || exit 1
mkdir -p "assets-src/rb/$1"
"$BL" --background --factory-startup --threads 4 --python scripts/blender/rocketbox.py -- "$P/assets-src/rocketbox" "$P/assets-src/rb/$1" "$2" "$1" > "assets-src/rb/$1/log.txt" 2>&1
grep -hE "^RB|Error|Traceback|rocketbox.py\", line" "assets-src/rb/$1/log.txt"
