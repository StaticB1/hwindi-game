#!/bin/bash
# Films every scene, a few side by side. Usage: OUT=<folder> [DRAFT=1] [JOBS=3] scripts/film/all.sh [scene ...]
cd "$(dirname "$0")" && mkdir -p "$OUT"
[ $# = 0 ] && set -- $(node -p "[...new Set(JSON.parse(require('fs').readFileSync('edit.json','utf8')).map(s=>s.scene))].join(' ')")
printf '%s\n' "$@" | xargs -P "${JOBS:-3}" -I{} sh -c 'timeout 1500 node record.mjs {} > "$OUT/{}.log" 2>&1; grep -h -v "err\]" "$OUT/{}.log" | cut -c1-300 | head -12'
