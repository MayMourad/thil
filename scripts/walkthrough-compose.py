"""Composite the THIL walkthrough: title card, real screen recording (edited only by cutting
loading waits), timed captions, end card. Encodes 1920x1080 H.264 at 30 fps.
python compose.py <rawDir> <out.mp4>"""
import json, sys, bisect, subprocess, os
from PIL import Image
RAW, OUT = sys.argv[1], sys.argv[2]
HERE = os.path.dirname(os.path.abspath(__file__))
OV = os.path.join(HERE, 'overlays')
FPS, W, H = 30, 1920, 1080
FF = r"C:/Users/aaa/AppData/Roaming/Python/Python314/site-packages/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-v9.0.2.exe"
frames = json.load(open(os.path.join(RAW, 'frames.json')))
marks = json.load(open(os.path.join(RAW, 'markers.json')))
ft = [f['t'] for f in frames]
start = next(m['t'] for m in marks if m['type'] == 'start')
end = next(m['t'] for m in marks if m['type'] == 'end')
# kept source intervals
kept, cur = [], start
for m in marks:
    if m['type'] == 'cut': kept.append((cur, m['t'])); cur = None
    elif m['type'] == 'uncut': cur = m['t']
kept.append((cur, end))
kept = [(a, b) for a, b in kept if b > a]
offs, acc = [], 0.0
for a, b in kept: offs.append(acc); acc += b - a
D = acc
def to_out(s):
    for (a, b), o in zip(kept, offs):
        if s < a: return o
        if s <= b: return o + s - a
    return D
def to_src(o):
    for (a, b), oo in zip(kept, offs):
        if o <= oo + (b - a): return a + (o - oo)
    return end
# captions
POS_OVERRIDE = {'c1b': 'left'}
DELAY = {'c1b': 1.6, 'c6b': 2.6, 'c7c': 1.5, 'c8b': 1.6}
evs = [m for m in marks if m['type'] in ('cap', 'capoff', 'end')]
starts = []
for m in evs:
    t = to_out(m['t']) + (DELAY.get(m.get('id'), 0) if m['type'] == 'cap' else 0)
    starts.append((t, m))
caps = []
for i, (t, m) in enumerate(starts):
    if m['type'] != 'cap': continue
    nxt = starts[i + 1][0] if i + 1 < len(starts) else D
    caps.append((m['id'], POS_OVERRIDE.get(m['id'], m.get('pos', 'bottom')), t, nxt))
meta = json.load(open(os.path.join(OV, 'meta.json')))
capimg = {k: Image.open(os.path.join(OV, k + '.png')).convert('RGBA') for k in meta}
title = Image.open(os.path.join(OV, 'title.png')).convert('RGB')
endc = Image.open(os.path.join(OV, 'end.png')).convert('RGB')
TT, XF, ET = 5.0, 0.6, 7.0
total = TT + D + ET - XF
print(f'recording {D:.1f}s kept of {end-start:.1f}s; total {total:.1f}s; captions {len(caps)}')
for c in caps: print(f'  {c[0]:4s} {c[2]+TT:6.1f} - {c[3]+TT:6.1f}  ({c[3]-c[2]:.1f}s)')
cache = {}
def frame_at(s):
    i = max(0, bisect.bisect_right(ft, s) - 1)
    if i not in cache:
        cache.clear(); cache[i] = Image.open(os.path.join(RAW, 'frames', frames[i]['f'])).convert('RGB')
        if cache[i].size != (W, H): cache[i] = cache[i].resize((W, H), Image.LANCZOS)
    return cache[i]
mask_cache = {}
def cap_layer(cid, a):
    key = (cid, round(a * 20))
    if key not in mask_cache:
        im = capimg[cid]; al = im.getchannel('A').point(lambda v: int(v * key[1] / 20))
        mask_cache[key] = (im.convert('RGB'), al)
    return mask_cache[key]
def rec_frame(o):
    img = frame_at(to_src(o)).copy()
    for cid, p, a, b in caps:
        if a - 0.01 <= o < b:
            f = min(1, (o - a) / 0.3, (b - o) / 0.3)
            if f <= 0: continue
            rgb, al = cap_layer(cid, f)
            if p == 'canvas': x, y = 770 - rgb.width // 2, 786 - rgb.height
            elif p == 'right': x, y = 1872 - rgb.width, 1030 - rgb.height
            elif p == 'left': x, y = 48, 1030 - rgb.height
            else: x, y = (W - rgb.width) // 2, H - 56 - rgb.height
            img.paste(rgb, (x, y), al)
    return img
proc = subprocess.Popen([FF, '-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-tune', 'animation',
    '-movflags', '+faststart', '-metadata', 'title=THIL | ظل – Prototype walkthrough', OUT], stdin=subprocess.PIPE)
n = int(round(total * FPS))
for k in range(n):
    t = k / FPS
    if t < TT - XF: img = title
    elif t < TT:
        img = Image.blend(title, rec_frame(0), (t - (TT - XF)) / XF)
    elif t < TT + D - XF: img = rec_frame(t - TT)
    elif t < TT + D: img = Image.blend(rec_frame(t - TT), endc, (t - (TT + D - XF)) / XF)
    else: img = endc
    proc.stdin.write(img.tobytes())
    if k % 300 == 0: print('frame', k, '/', n, flush=True)
proc.stdin.close(); proc.wait()
print('wrote', OUT, os.path.getsize(OUT))
