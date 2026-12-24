#!/bin/sh
# Juftlik yig'ish (game/ papkasida, bittadan): sh scripts/juft.sh m|f [model] [yuz] [qol] [kiyim] [chiqar]      S=1024 — tez sinov
g=$1; shift; W="${*:-model yuz qol kiyim chiqar}"; P="$(cygpath -m "$PWD")"; B="/c/Program Files/Blender Foundation/Blender 4.5"; PY="$B/4.5/python/bin/python.exe"
n=$([ "$g" = m ] && echo Male_Adult_02 || echo Female_Adult_17); T="$P/assets-src/rocketbox/Assets/Avatars/Adults/$n/Textures"; J="$P/assets-src/juft"
[ -f "$J/rasm/39-copper-hair.raw" ] || node scripts/blender/juft/rasm.mjs "$J/rasm"
[ -f "assets-src/rb/$g/xom.blend" ] || XOM=1 sh scripts/blender/rocketbox.sh "$g" "$n"
for w in $W; do case $w in
  model) "$B/blender.exe" -b --factory-startup "assets-src/rb/$g/xom.blend" --python scripts/blender/juft/qur.py -- "$g" "$J/$g" 2>&1 | grep -E "^(JUFT|BOSH|sirt|TANA|Trace|  File|[A-Za-z]*Error)";;
  kiyim) "$B/blender.exe" -b --factory-startup "$J/$g/odam.blend" --python scripts/blender/juft/libos.py -- "$g" "$J/kiyim" 2>&1 | grep -E "LIBOS|Error|  File" | cut -c1-90
    [ -f "$J/mato/charm.raw" ] || "$PY" scripts/blender/juft/matolar.py "$J/mato"; node scripts/juft.mjs kiyim "$g";;
  chiqar) node scripts/juft.mjs "$g";;
  *) "$PY" "scripts/blender/juft/$w.py" "$g" "$J" "$T";;
esac; done
