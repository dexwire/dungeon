#!/bin/sh
# optimize.sh <raw.glb> <assets dir>: WebP textures + meshopt geometry. Full and half-resolution builds.
set -e
GT="${GLTF_TRANSFORM:-npx --yes @gltf-transform/cli}"
W=$(mktemp -d)
pack() {   # size out
  $GT resize "$W/r.glb" "$W/a$1.glb" --width "$1" --height "$1" >/dev/null
  $GT webp "$W/a$1.glb" "$W/b$1.glb" --slots "{baseColor,emissive}*" --quality 84 >/dev/null
  $GT webp "$W/b$1.glb" "$W/c$1.glb" --slots "{normal,metallicRoughness,occlusion}*" --quality 84 >/dev/null
  $GT meshopt "$W/c$1.glb" "$2" --level high >/dev/null
}
$GT prune "$1" "$W/p.glb" >/dev/null
$GT dedup "$W/p.glb" "$W/d.glb" >/dev/null
$GT resample "$W/d.glb" "$W/r.glb" >/dev/null
pack 2048 "$2/gargoyle.glb" &
pack 1024 "$2/gargoyle-lite.glb" &
wait
ls -l "$2"
