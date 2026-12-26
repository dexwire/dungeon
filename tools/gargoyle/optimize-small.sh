#!/bin/sh
# optimize-small.sh <raw.glb> <out.glb> <texture size> [share of the triangles to keep]: one light build for the small enemies
set -e
GT="${GLTF_TRANSFORM:-npx --yes @gltf-transform/cli}"
W=$(mktemp -d)
$GT prune "$1" "$W/a.glb" >/dev/null
$GT dedup "$W/a.glb" "$W/b.glb" >/dev/null
$GT resample "$W/b.glb" "$W/c.glb" >/dev/null
$GT weld "$W/c.glb" "$W/d.glb" >/dev/null
if [ -n "$4" ]; then $GT simplify "$W/d.glb" "$W/e.glb" --ratio "$4" --error 0.02 >/dev/null; else cp "$W/d.glb" "$W/e.glb"; fi
$GT resize "$W/e.glb" "$W/f.glb" --width "$3" --height "$3" >/dev/null
$GT webp "$W/f.glb" "$W/g.glb" --quality 84 >/dev/null
$GT meshopt "$W/g.glb" "$2" --level high >/dev/null
ls -l "$2"
