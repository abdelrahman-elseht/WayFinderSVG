# Pixel diff before (roof-border/before-*, old drei labels + roof outlines) vs after (pixel-diff/after-*). Usage: python pixel-diff.py
import json, numpy as np
from PIL import Image
try:
    from scipy.ndimage import binary_erosion, binary_dilation
except ImportError:
    binary_erosion = None
def load(p): return np.asarray(Image.open(p).convert('RGB')).astype(int)
def erode(m, r):
    # min filter of radius r (square), numpy only
    out = m.copy()
    for ax in (0, 1):
        acc = out.copy()
        for s in range(1, r + 1):
            acc &= np.roll(out, s, ax) & np.roll(out, -s, ax)
        out = acc
    return out
def dilate(m, r):
    out = m.copy()
    for ax in (0, 1):
        acc = out.copy()
        for s in range(1, r + 1):
            acc |= np.roll(out, s, ax) | np.roll(out, -s, ax)
        out = acc
    return out
res = {}
for lang in ('en', 'ar'):
    for kind in ('idle', 'selected'):
        b = load(f'roof-border/before-{kind}-{lang}.png'); a = load(f'pixel-diff/after-{kind}-{lang}.png')
        d = np.abs(a - b).max(axis=2) > 24
        total = d.size
        # thin structures (roof outlines are 2-4 px wide at 2x): opening with radius 3 removes them, area differences survive
        opened = dilate(erode(d, 3), 3)
        entry = {'raw_diff_pct': round(100 * d.mean(), 4), 'diff_after_removing_thin_lines_pct': round(100 * opened.mean(), 4), 'thin_line_pct': round(100 * (d & ~opened).mean(), 4)}
        Image.fromarray((d * 255).astype('uint8')).save(f'pixel-diff/diff-{kind}-{lang}.png')
        Image.fromarray((opened * 255).astype('uint8')).save(f'pixel-diff/diff-nothin-{kind}-{lang}.png')
        res[f'{kind}-{lang}'] = entry
# determinism baseline: same code, two captures at different times (roof-border/after-* taken earlier)
for lang in ('en', 'ar'):
    b = load(f'roof-border/after-idle-{lang}.png'); a = load(f'pixel-diff/after-idle-{lang}.png')
    res[f'baseline-after-vs-after-idle-{lang}'] = {'raw_diff_pct': round(100 * (np.abs(a - b).max(axis=2) > 24).mean(), 4)}
json.dump(res, open('pixel-diff/diff.json', 'w'), indent=1); print(json.dumps(res, indent=1))
