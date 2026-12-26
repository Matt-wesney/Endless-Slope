#!/usr/bin/env bash
# The two typefaces the game ships, cut down to the characters it uses, with their licences:
# Ranchers for names and numbers, National Park for everything that is read. Both SIL Open Font License.
# Ranchers is changed (its word gap is too narrow for small planks), so it goes by another name: Lodge Sign.
set -e
pip install -q fonttools brotli
npm install --no-save --no-audit --no-fund --package-lock=false --silent @fontsource/ranchers @fontsource-variable/national-park
mkdir -p artifacts/workshop; o=artifacts/workshop; u='U+0020-007E,U+00A0,U+00B7,U+00D7,U+2013,U+2014,U+2018,U+2019,U+201C,U+201D,U+2026,U+2212'
ls node_modules/@fontsource/ranchers node_modules/@fontsource-variable/national-park node_modules/@fontsource-variable/national-park/files
pyftsubset node_modules/@fontsource/ranchers/files/ranchers-latin-400-normal.woff2 --unicodes="$u" --layout-features='*' --flavor=woff2 --output-file=$o/lodge-sign.woff2
pyftsubset node_modules/@fontsource-variable/national-park/files/national-park-latin-wght-normal.woff2 --unicodes="$u" --layout-features='*' --flavor=woff2 --output-file=$o/national-park.woff2
cp node_modules/@fontsource/ranchers/LICENSE $o/ranchers-license.txt; cp node_modules/@fontsource-variable/national-park/LICENSE $o/national-park-license.txt
python3 - <<'PY' | tee $o/faces.txt
from fontTools.ttLib import TTFont
p='artifacts/workshop/lodge-sign.woff2';t=TTFont(p)
for g in ('space','uni00A0'):t['hmtx'][g]=(215,0)
for r in t['name'].names:
    new={1:'Lodge Sign',3:'Lodge Sign 1.0',4:'Lodge Sign Regular',6:'LodgeSign-Regular'}.get(r.nameID)
    if new:r.string=new.encode(r.getEncoding())
t.save(p)
for n in ('lodge-sign','national-park'):
    t=TTFont(f'artifacts/workshop/{n}.woff2');c=t.getBestCmap();h=t['hmtx'];print(n,'upm',t['head'].unitsPerEm,'ascent',t['hhea'].ascent,'descent',t['hhea'].descent,'gap',t['hhea'].lineGap,'typo',t['OS/2'].sTypoAscender,t['OS/2'].sTypoDescender,'cap',getattr(t['OS/2'],'sCapHeight',0),'x',getattr(t['OS/2'],'sxHeight',0))
    print(' digits',[h[c[ord(d)]][0] for d in '0123456789'],'missing',[hex(k) for k in (0xd7,0x2212,0x2013,0x2014,0x2019,0x2026,0xb7,0xa0) if k not in c]);print(' features',sorted({f.FeatureTag for k in ('GSUB','GPOS') if k in t for f in t[k].table.FeatureList.FeatureRecord}));print(' axes',[(a.axisTag,a.minValue,a.maxValue) for a in t['fvar'].axes] if 'fvar' in t else None)
PY
ls -la $o
