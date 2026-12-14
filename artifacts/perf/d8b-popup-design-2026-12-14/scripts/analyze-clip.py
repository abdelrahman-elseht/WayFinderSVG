"""Cut the growth clip from the raw recording and count distinct frames with ffmpeg.
Usage: python analyze-clip.py NAME  (reads video/NAME.raw.mp4 and video/NAME.timeline.json)"""
import json, subprocess, sys, re, pathlib
name = sys.argv[1]
root = pathlib.Path(__file__).resolve().parent.parent
vid = root / 'video'
raw = vid / f'{name}.raw.mp4'
tl = json.loads((vid / f'{name}.timeline.json').read_text())
rows = tl['tl']; click = tl['clickAt']
# The morph only: from the last frame where the card plate is still invisible (label stage) to the first frame where the body is fully in.
# columns: t, plate, label, scale, content. (The click moment and the 2 s label hold before it are not part of the morph.)
start_i = max(i for i, r in enumerate(rows) if r[1] < 0.02)
end_i = next(i for i in range(start_i, len(rows)) if rows[i][4] >= 0.99)
grow = rows[start_i:end_i + 1]
t_start = (grow[0][0] - click) / 1000; t_end = (grow[-1][0] - click) / 1000
print('growth in page time since click: %.2f .. %.2f s' % (t_start, t_end))
def run(args):
    return subprocess.run(args, capture_output=True, text=True)
probe = run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=nb_frames,r_frame_rate,duration', '-of', 'json', str(raw)])
print(probe.stdout.strip())
json.dump({'grow_start_s_after_click': t_start, 'grow_end_s_after_click': t_end}, open(vid / f'{name}.growth.json', 'w'))

# Click moment in the video: first scene change (the card starts to shrink / route appears) after the static idle at the start.
scene = run(['ffmpeg', '-v', 'info', '-i', str(raw), '-vf', "select='gt(scene,0.003)',metadata=print:file=-", '-an', '-f', 'null', '-'])
times = [float(m.group(1)) for m in re.finditer(r'pts_time:([0-9.]+)', scene.stdout + scene.stderr)]
t_click_video = times[0] if times else 0.0
print('first scene change in video at %.2f s' % t_click_video)
vs = t_click_video + t_start; ve = t_click_video + t_end
clip_start = max(0, vs - 1.5); clip_len = (ve - vs) + 3.5
clip = vid / f'{name}-growth-clip.mp4'
run(['ffmpeg', '-y', '-ss', f'{clip_start:.3f}', '-t', f'{clip_len:.3f}', '-i', str(raw), '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '60', str(clip)])

def distinct(path, ss=None, t=None, hi=None, lo=None, frac=None):
    args = ['ffmpeg', '-v', 'info']
    if ss is not None: args += ['-ss', f'{ss:.3f}']
    if t is not None: args += ['-t', f'{t:.3f}']
    args += ['-i', str(path), '-vf', f'mpdecimate=hi={hi}:lo={lo}:frac={frac},showinfo', '-an', '-f', 'null', '-']
    out = run(args); text = out.stdout + out.stderr
    return len(re.findall(r'Parsed_showinfo.*n:\s*\d+', text))
def total(path, ss=None, t=None):
    args = ['ffmpeg', '-v', 'info']
    if ss is not None: args += ['-ss', f'{ss:.3f}']
    if t is not None: args += ['-t', f'{t:.3f}']
    args += ['-i', str(path), '-vf', 'showinfo', '-an', '-f', 'null', '-']
    out = run(args); return len(re.findall(r'Parsed_showinfo.*n:\s*\d+', out.stdout + out.stderr))
stats = {}
for label, ss, t in (('morph window (label to full card)', vs, ve - vs), ('whole clip', clip_start, clip_len)):
    n_total = total(raw, ss, t)
    # strict: drops only frames identical to the previous kept frame (hi=lo=1 on 8x8 block SAD); default: ffmpeg's own thresholds.
    n_strict = distinct(raw, ss, t, 1, 1, 0.0001)
    n_default = distinct(raw, ss, t, 768, 320, 0.33)
    stats[label] = {'seconds': round(t, 3), 'captured_frames': n_total, 'distinct_strict': n_strict, 'distinct_default_mpdecimate': n_default,
                    'captured_fps': round(n_total / t, 1), 'distinct_fps_strict': round(n_strict / t, 1), 'distinct_fps_default': round(n_default / t, 1)}
json.dump(stats, open(vid / f'{name}.frames.json', 'w'), indent=1)
print(json.dumps(stats, indent=1))
