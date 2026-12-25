#!/bin/sh
# Teksturalar: sh scripts/blender/yigit/tex.sh yuz|tana   (game papkasidan)
PY="/c/Program Files/Blender Foundation/Blender 4.5/4.5/python/bin/python.exe"
P=$(cygpath -m "$PWD"); D="$P/assets-src/rb/m"; T="$P/assets-src/rocketbox/Assets/Avatars/Adults/Male_Adult_02/Textures"
# portret (asl PNG bo'lmasa — docs/3d/namuna dagi nusxa) 2 marta kattalashtiriladi
[ -f "$D/portret.raw" ] || node -e "
const [a,b,o]=process.argv.slice(1),fs=require('fs');require('sharp')(fs.existsSync(a)?a:b).removeAlpha().resize(3344,1882,{kernel:'lanczos3',fit:'fill'}).sharpen({sigma:1.2,m1:.4,m2:1.2}).raw().toBuffer().then(d=>fs.writeFileSync(o,d))" "$(cygpath -m "$USERPROFILE")/Desktop/A3/Three-View Moustached Man Portrait.png" "$P/docs/3d/namuna/yigit-yuz.jpg" "$D/portret.raw"
"$PY" "scripts/blender/yigit/$1.py" "$D" "$T" "$D/portret.raw" $2
