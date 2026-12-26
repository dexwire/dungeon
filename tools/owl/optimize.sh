#!/bin/sh
# optimize.sh <raw.glb> <assets dir>: WebP textures + meshopt geometry. Full and half-resolution builds.
set -e
GT="${GLTF_TRANSFORM:-npx --yes @gltf-transform/cli}"
W=$(mktemp -d)
pack() {   # size quality out
  $GT resize "$1" "$W/a$2.glb" --width "$2" --height "$2" >/dev/null
  $GT webp "$W/a$2.glb" "$W/b$2.glb" --slots "{baseColor,emissive}*" --quality 86 >/dev/null
  $GT webp "$W/b$2.glb" "$W/c$2.glb" --slots "{normal,metallicRoughness,occlusion}*" --quality 88 >/dev/null
  $GT meshopt "$W/c$2.glb" "$3" --level high >/dev/null
}
$GT prune "$1" "$W/p.glb" >/dev/null
$GT dedup "$W/p.glb" "$W/d.glb" >/dev/null
$GT resample "$W/d.glb" "$W/r.glb" >/dev/null
pack "$W/r.glb" 4096 "$2/owl.glb" &
pack "$W/r.glb" 2048 "$2/owl-lite.glb" &
wait
ls -l "$2"
