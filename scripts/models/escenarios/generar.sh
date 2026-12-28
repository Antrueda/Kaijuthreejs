#!/bin/sh
# Uso: sh generar.sh <metropolis|puerto|cumbre|costa|valle|volcan> <carpeta de texturas> <salida.glb> [salida.blend]
# Necesita python con bpy 5.3 y @gltf-transform/cli
set -e
D=$(dirname "$0"); python3 "$D/texturas.py" "$2"; python3 "$D/$1.py" -- "$2" "/tmp/$1_crudo.glb" "${4:-/tmp/$1.blend}"
${GT:-npx @gltf-transform/cli} optimize "/tmp/$1_crudo.glb" "$3" --compress meshopt --texture-compress webp --texture-size 1024 --flatten false --join-named false --instance false --simplify false
