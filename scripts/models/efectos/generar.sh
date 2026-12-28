#!/bin/sh
# Uso: sh generar.sh <rocas de Poly Haven> <texturas de hormigón> <salida.glb> [vista.png]
# Rocas (CC0, glTF 1k): boulder_01 rock_09 stone_01 namaqualand_boulder_04
# Necesita python con bpy 5.3 y @gltf-transform/cli
set -e
python3 "$(dirname "$0")/construir_efectos.py" "$1" "$2" /tmp/efectos_crudo.glb $4
npx --yes @gltf-transform/cli webp /tmp/efectos_crudo.glb "$3" --quality 88
