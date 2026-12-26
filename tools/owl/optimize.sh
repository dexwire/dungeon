#!/bin/sh
# optimize.sh <raw.glb> <assets dir>: fewer triangles, WebP textures, meshopt geometry. Desktop and phone builds.
set -e
GT="${GLTF_TRANSFORM:-npx --yes @gltf-transform/cli}"
W=$(mktemp -d)
pack() {   # texture size, share of triangles kept, allowed error, out
  $GT resize "$W/r.glb" "$W/a$1.glb" --width "$1" --height "$1" >/dev/null
  $GT simplify "$W/a$1.glb" "$W/s$1.glb" --ratio "$2" --error "$3" >/dev/null
  $GT webp "$W/s$1.glb" "$W/b$1.glb" --slots "{baseColor,emissive}*" --quality 86 >/dev/null
  $GT webp "$W/b$1.glb" "$W/c$1.glb" --slots "{normal,metallicRoughness,occlusion}*" --quality 88 >/dev/null
  $GT meshopt "$W/c$1.glb" "$4" --level high >/dev/null
}
$GT prune "$1" "$W/p.glb" >/dev/null
$GT dedup "$W/p.glb" "$W/d.glb" >/dev/null
$GT weld "$W/d.glb" "$W/w.glb" >/dev/null
$GT resample "$W/w.glb" "$W/r.glb" >/dev/null
pack 2048 0.6 0.0008 "$2/owl.glb" &
pack 1024 0.35 0.003 "$2/owl-lite.glb" &
wait
ls -l "$2"
