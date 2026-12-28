#!/bin/sh
# Uso: sh generar.sh <carpeta de texturas> <salida.glb>   (python con bpy 5.3 y @gltf-transform/cli)
set -e
D=$(dirname "$0"); python3 "$D/ventanas.py" "$1"; python3 "$D/construir_metropolis.py" -- "$1" /tmp/metropolis_crudo.glb "${3:-/tmp/metropolis.blend}"
${GT:-npx @gltf-transform/cli} optimize /tmp/metropolis_crudo.glb "$2" --compress meshopt --texture-compress webp --texture-size 1024 --flatten false --join-named false --instance false --simplify false
