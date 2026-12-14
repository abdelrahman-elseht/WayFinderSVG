"""Side-by-side pairs: our screenshot crop (left) next to the matching mockup v5 state (right). Output: shots/compare-*.png"""
import json, pathlib
from PIL import Image, ImageDraw
root = pathlib.Path(__file__).resolve().parent.parent
shots = root / 'shots'
H = 620
def fit(img, h=H):
    return img.resize((round(img.width * h / img.height), h), Image.LANCZOS)
def pair(ours, mock, out, label_l, label_r):
    a, b = fit(ours), fit(mock)
    canvas = Image.new('RGB', (a.width + b.width + 30, H + 34), 'white')
    canvas.paste(a, (0, 34)); canvas.paste(b, (a.width + 30, 34))
    d = ImageDraw.Draw(canvas); d.text((8, 10), label_l, fill='black'); d.text((a.width + 38, 10), label_r, fill='black')
    canvas.save(shots / out)
def crop(img, rect, pad):
    l, t, r, b = rect
    return img.crop((max(0, l - pad), max(0, t - pad), min(img.width, r + pad), min(img.height, b + pad)))
normal = json.loads((shots / 'shots-normal.json').read_text())
mock_tap = Image.open(shots / 'mockup-tap-open.png').convert('RGB')
mock_tap = mock_tap.crop((250, 110, 690, 600))
for item in normal:
    name = item['name']
    ours = crop(Image.open(shots / f'{name}.png').convert('RGB'), item['card'], 40)
    pair(ours, mock_tap, f'compare-{name}.png', f'{name} (1920x1080 production build)', 'mockup v5, tap scene, card open')
follow = json.loads((shots / 'shots-follow.json').read_text())
for item in follow:
    name = f"follow-{item['lang']}-{item['name']}"
    ours = crop(Image.open(shots / f'{name}.png').convert('RGB'), item['rect'], 60)
    mock = Image.open(shots / f"mockup-follow-{item['name']}.png").convert('RGB')
    mock = mock.crop((180, 60, 760, 640)) if item['name'] != 'far' else mock.crop((180, 200, 760, 640))
    pair(ours, mock, f'compare-{name}.png', f'{name} scale {item["scale"]}, content {item["content"]}', f'mockup v5, follow scene ({item["name"]})')
