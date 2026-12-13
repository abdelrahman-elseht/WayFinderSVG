# Owns: option B arithmetic for the zoom-options study (camera maths from FloorMap.tsx, GF plane 31 x 15.5 world units).
# Screen px per raster texel = Z * (plane world size / texture size) * |screen projection of that texel step| ; dpr scales device px.
import json, os
import numpy as np
EV = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
off = np.array([5.0, 30.0, 22.0]); zc = off / np.linalg.norm(off)
R = np.cross([0, 1.0, 0], zc); R /= np.linalg.norm(R); U = np.cross(zc, R); U /= np.linalg.norm(U)
W, D = 3100 / 100, 1550 / 100          # plane size, world units (GF viewBox / SCALE)
def per_texel(tex_w, tex_h):
    # screen (CSS px) displacement per texel step along u (x) and v (z), for Z = 1 CSS px per world unit
    du = np.array([R[0] * W / tex_w, U[0] * W / tex_w])
    dv = np.array([R[2] * D / tex_h, U[2] * D / tex_h])
    return np.linalg.norm(du), np.linalg.norm(dv)
out = {'plane_world': [W, D], 'camera_R': R.tolist(), 'camera_U': U.tolist(), 'textures': {}}
for name, (tw, th) in {'2048': (2048, 1024), '3072': (3072, 1536), '4096': (4096, 2048)}.items():
    su, sv = per_texel(tw, th)
    px_per_texel_per_Z = max(su, sv)
    out['textures'][name] = {
        'css_px_per_texel_per_unitZ_max': round(px_per_texel_per_Z, 5),
        'Z_limit_dpr1': round(1 / px_per_texel_per_Z, 2),
        'Z_limit_dpr1.25': round(1 / (1.25 * px_per_texel_per_Z), 2),
        'ratio_at_Z160_dpr1': round(160 * px_per_texel_per_Z, 3),
        'ratio_at_Z160_dpr1.25': round(1.25 * 160 * px_per_texel_per_Z, 3),
        'texel_axes_px_per_Z': [round(su, 5), round(sv, 5)],
    }
# Button path: zoom prop max 3 x base fit scale. base = min(cw / frameW, ch / frameH), frame = plane*1.13 x plane*1.26 (no route)
# or route frame (min 4 world units). Canvas size is an assumption: .map-canvas inset 115/110 top/bottom and 22 side (globals.css)
# with the 350 px directory panel (globals.css), so the canvas is (vw - 350 - 44) x (vh - 225).
def base(cw, ch, fw, fh):
    return min(cw / fw, ch / fh)
cases = {
    '1080p_canvas_1526x855_noroute': (1526, 855, W * 1.13, D * 1.26),
    '4K_canvas_3446x1935_noroute': (3446, 1935, W * 1.13, D * 1.26),
    '1080p_canvas_1526x855_route4': (1526, 855, 4, 4),
    '1080p_canvas_1526x855_route12': (1526, 855, 12, 12),
}
out['button_path'] = {}
for name, (cw, ch, fw, fh) in cases.items():
    b = base(cw, ch, fw, fh)
    out['button_path'][name] = {'base_Z': round(b, 2), 'max_Z_button': round(3 * b, 2), 'ratio_2048_dpr1': round(3 * b * 0.015001, 3)}
print(json.dumps(out, indent=2))
with open(os.path.join(EV, 'raw', 'zoom-limits.json'), 'w') as fh:
    json.dump(out, fh, indent=2)
