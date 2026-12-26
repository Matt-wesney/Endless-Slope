#!/usr/bin/env bash
# Open-licensed typefaces from the fontsource packages, as plain TrueType in fonts/.
# Usage: fonts.sh "<package>:<weight>[:<name>]" ...
set -e
mkdir -p fonts; have=()
for spec in "$@"; do IFS=: read -r p w n <<<"$spec"; (npm view "@fontsource/$p" version >/dev/null 2>&1 && echo "$spec" >> /tmp/have.txt || echo "no package: $p") & done; wait
mapfile -t have < /tmp/have.txt; npm install --no-save --no-audit --no-fund --package-lock=false --silent $(for s in "${have[@]}"; do echo "@fontsource/${s%%:*}"; done | sort -u)
python3 - "${have[@]}" <<'PY'
import sys,glob
from fontTools.ttLib import TTFont
for spec in sys.argv[1:]:
    p,w,*n=spec.split(':');f=glob.glob(f'node_modules/@fontsource/{p}/files/{p}-latin-{w}-normal.woff2')
    if not f: print('no weight',spec);continue
    t=TTFont(f[0]);t.flavor=None;t.save('fonts/'+(n[0] if n else f'{p}-{w}')+'.ttf')
PY
ls fonts | wc -l
