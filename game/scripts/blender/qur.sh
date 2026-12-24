#!/bin/sh
# Modellarni BITTADAN yig'ish (noutbuk qotmasin): sh scripts/blender/qur.sh m|f|mf [qism ...]
cd "$(dirname "$0")/../.." || exit 1
BL="${BLENDER:-/c/Program Files/Blender Foundation/Blender 4.5/blender.exe}"
P=$(cygpath -m "$PWD")
gs=$(echo "${1:-mf}" | sed 's/./& /g'); [ $# -gt 0 ] && shift
for g in $gs; do
  sh ../tests/sim/xotira.sh || exit 1
  "$BL" --background --threads 4 --python scripts/blender/odam.py -- "$P/assets-src/makehuman" "$P/assets-src/odam" "$g" "$@" > "assets-src/odam/$g.log" 2>&1
  grep -hE "^ODAM|^OGOH|Error|Traceback|odam.py\", line" "assets-src/odam/$g.log" | cut -c1-1800
done
