#!/bin/sh
# Yigit: hamma bosqich ketma-ket (bir vaqtda bitta og'ir ish). S=1024 — tez sinov, aks holda 2K.
#   sh scripts/blender/yigit/hammasi.sh [model] [tola] [yuz] [tana]     (game/ papkasida)
B="/c/Program Files/Blender Foundation/Blender 4.5"; R="$(cygpath -m "$PWD")/assets-src/rb/m"; W="${*:-model tola yuz tana}"
for w in $W; do case $w in
  model) "$B/blender.exe" -b --factory-startup assets-src/rb/m/xom.blend --python scripts/blender/yigit/qur.py -- "$R" 2>&1 | grep -E "^(YIGIT|BOSH|Trace|  File)|Error";;
  tola) "$B/4.5/python/bin/python.exe" scripts/blender/yigit/tolalar.py assets-src/rb/m;;
  *) sh scripts/blender/yigit/tex.sh $w;;
esac; done
node scripts/yigit.mjs
