# Owns: zoom-options crop study: camera-to-plan mapping (same orthographic camera as FloorMap.tsx), bilinear GPU-style
# sampling of each raster, and side-by-side comparison PNGs. Stage 1 (--params) writes raw/crop-params.json; stage 2 (default)
# reads the PNGs that crops-render.mjs wrote and composes crops/. Writes only into the evidence folder.
# Camera facts from FloorMap.tsx: CAMERA_OFFSET (5,30,22), orthographic zoom Z = CSS px per world unit, SCALE = 100 drawing units
# per world unit, GF viewBox [650,500,3100,1550], texture 2048x1024 stretched over the plane, LinearFilter magnification.
import json, math, sys, os
import numpy as np
from PIL import Image, ImageDraw, ImageFont

EV = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
RAW = os.path.join(EV, 'raw'); CROPS = os.path.join(EV, 'crops')
os.makedirs(CROPS, exist_ok=True)

Z = 160.0                 # max zoom through the wheel/pinch dolly (OrbitControls maxZoom); see zoom-report in options.md
CW, CH = 480, 270         # crop size in device px (1 device px per CSS px at 1920x1080 dpr 1)
CX, CY = 1217.954, 1276.332  # centroid of room B03-GF-G-03 'Corridor 2' in drawing units (data/buildings/B03/GF.json)
VB = (650.0, 500.0, 3100.0, 1550.0)
BG = np.array([246, 247, 242], dtype=np.float64)  # map-workspace background (globals.css #f6f7f2)

off = np.array([5.0, 30.0, 22.0]); zc = off / np.linalg.norm(off)
R = np.cross(np.array([0.0, 1.0, 0.0]), zc); R /= np.linalg.norm(R)   # screen right (three.js lookAt)
U = np.cross(zc, R); U /= np.linalg.norm(U)                          # screen up
Rx, Rz = R[0], R[2]; Ux, Uz = U[0], U[2]

def affine_drawing_to_screen():
    # col = a*x + c*y + e ; row = b*x + d*y + f  (drawing units -> CSS/device px, dpr 1)
    k = Z / 100.0
    a, c = k * Rx, k * Rz
    e = CW / 2 - k * (Rx * CX + Rz * CY)
    b, d = -k * Ux, -k * Uz
    f = CH / 2 + k * (Ux * CX + Uz * CY)
    return [a, b, c, d, e, f]

def screen_to_drawing(i, j):
    # pixel centres -> drawing units (inverse of the affine above)
    rc = (i + 0.5 - CW / 2) / Z
    up = -(j + 0.5 - CH / 2) / Z
    M = np.array([[Rx, Rz], [Ux, Uz]])
    inv = np.linalg.inv(M)
    dx, dz = inv[0, 0] * rc + inv[0, 1] * up, inv[1, 0] * rc + inv[1, 1] * up
    return CX + 100 * dx, CY + 100 * dz

def sample_bilinear(rgba, plane_w, plane_h):
    """GPU-style LinearFilter magnification: texel centres at k+0.5, straight alpha, clamp at edges."""
    H, W = rgba.shape[:2]
    jj, ii = np.mgrid[0:CH, 0:CW]
    x, y = screen_to_drawing(ii, jj)
    u = (x - VB[0]) / VB[2] * W      # texel coords
    v = (y - VB[1]) / VB[3] * H
    fu, fv = u - 0.5, v - 0.5
    x0, y0 = np.floor(fu).astype(int), np.floor(fv).astype(int)
    wx, wy = fu - x0, fv - y0
    def tex(xi, yi):
        return rgba[np.clip(yi, 0, H - 1), np.clip(xi, 0, W - 1)]
    c00, c10 = tex(x0, y0), tex(x0 + 1, y0)
    c01, c11 = tex(x0, y0 + 1), tex(x0 + 1, y0 + 1)
    wx, wy = wx[..., None], wy[..., None]
    out = (c00 * (1 - wx) * (1 - wy) + c10 * wx * (1 - wy) + c01 * (1 - wx) * wy + c11 * wx * wy)
    alpha = out[..., 3:4] / 255.0
    rgb = out[..., :3]
    comp = rgb * alpha + BG * (1 - alpha)
    return np.clip(comp, 0, 255).astype(np.uint8)

def composite_png(path):
    im = np.asarray(Image.open(path).convert('RGBA')).astype(np.float64)
    alpha = im[..., 3:4] / 255.0
    return np.clip(im[..., :3] * alpha + BG * (1 - alpha), 0, 255).astype(np.uint8)

def stage_params():
    params = {
        'Z': Z, 'crop': [CW, CH], 'centre_drawing': [CX, CY], 'viewBox': VB,
        'affine_drawing_to_screen': affine_drawing_to_screen(),
        'camera_R': [Rx, 0, Rz], 'camera_U': [Ux, 0, Uz],
        'svg_canvas_GF': [int(round(VB[2] / 100 * Z)), int(round(VB[3] / 100 * Z))],
    }
    with open(os.path.join(RAW, 'crop-params.json'), 'w') as fh:
        json.dump(params, fh, indent=2)
    print(json.dumps(params, indent=2))

def stage_compose():
    sources = [
        ('2048 AVIF (shipped)', os.path.join(RAW, 'decoded-GF-2048.png')),
        ('3072 AVIF (scratch)', os.path.join(RAW, 'decoded-GF-3072.png')),
        ('4096 AVIF (scratch)', os.path.join(RAW, 'decoded-GF-4096.png')),
        ('SVG canvas 4960x2480 (bilinear)', os.path.join(RAW, 'svg-canvas-GF.png')),
    ]
    panels = []
    for label, path in sources:
        img = np.asarray(Image.open(path).convert('RGBA'))
        crop = sample_bilinear(img, None, None)
        name = {'2048': 'avif-2048', '3072': 'avif-3072', '4096': 'avif-4096'}.get(label.split(' ')[0], 'svg-canvas-4960')
        out = os.path.join(CROPS, name + '.png')
        Image.fromarray(crop).save(out)
        panels.append((label, crop, out))
    vec = composite_png(os.path.join(RAW, 'svg-vector-crop.png'))
    Image.fromarray(vec).save(os.path.join(CROPS, 'svg-vector-reference.png'))
    panels.append(('SVG vector direct (reference)', vec, os.path.join(CROPS, 'svg-vector-reference.png')))
    gap, label_h = 12, 26
    width = len(panels) * CW + (len(panels) - 1) * gap
    canvas = Image.new('RGB', (width, CH + label_h), tuple(int(v) for v in BG))
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 14)
    except OSError:
        font = ImageFont.load_default()
    for n, (label, crop, _) in enumerate(panels):
        x = n * (CW + gap)
        canvas.paste(Image.fromarray(crop), (x, label_h))
        draw.text((x + 4, 5), label, fill=(20, 20, 20), font=font)
    canvas.save(os.path.join(CROPS, 'zoom-comparison-160.png'))
    print('wrote', [p[2] for p in panels], os.path.join(CROPS, 'zoom-comparison-160.png'))

if __name__ == '__main__':
    if '--params' in sys.argv:
        stage_params()
    else:
        stage_compose()

def stage_compose_same_quality():
    # Same crop, AVIF at the shipped alpha quality 35 for 3072/4096 (equal encoder settings; resolution is the only change).
    sources = [
        ('2048 AVIF (shipped, q35)', os.path.join(RAW, 'decoded-GF-2048.png')),
        ('3072 AVIF (q35)', os.path.join(RAW, 'decoded-GF-3072-q35.png')),
        ('4096 AVIF (q35)', os.path.join(RAW, 'decoded-GF-4096-q35.png')),
        ('SVG canvas 4960x2480 (bilinear)', os.path.join(RAW, 'svg-canvas-GF.png')),
    ]
    names = ['avif-2048-q35', 'avif-3072-q35', 'avif-4096-q35', 'svg-canvas-4960']
    panels = []
    for (label, path), name in zip(sources, names):
        crop = sample_bilinear(np.asarray(Image.open(path).convert('RGBA')), None, None)
        Image.fromarray(crop).save(os.path.join(CROPS, name + '.png'))
        panels.append((label, crop))
    panels.append(('SVG vector direct (reference)', composite_png(os.path.join(RAW, 'svg-vector-crop.png'))))
    gap, label_h = 12, 26
    canvas = Image.new('RGB', (len(panels) * CW + (len(panels) - 1) * gap, CH + label_h), tuple(int(v) for v in BG))
    draw = ImageDraw.Draw(canvas)
    try:
        font = ImageFont.truetype('C:/Windows/Fonts/segoeui.ttf', 14)
    except OSError:
        font = ImageFont.load_default()
    for n, (label, crop) in enumerate(panels):
        x = n * (CW + gap)
        canvas.paste(Image.fromarray(crop), (x, label_h))
        draw.text((x + 4, 5), label, fill=(20, 20, 20), font=font)
    canvas.save(os.path.join(CROPS, 'zoom-comparison-160-same-quality.png'))
    print('wrote zoom-comparison-160-same-quality.png')

if __name__ == '__main__' and '--same-quality' in sys.argv:
    stage_compose_same_quality()
