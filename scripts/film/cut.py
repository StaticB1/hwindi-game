#!/usr/bin/env python3
"""Joins the scenes made by record.mjs into media/hwindi-demo.mp4: captions in the game's own type, one piece of music under everything,
dipping when somebody speaks. Usage: OUT=<scenes folder> PLAYWRIGHT=<path> python3 scripts/film/cut.py"""
import json, os, pathlib, subprocess
from concurrent.futures import ThreadPoolExecutor

here = pathlib.Path(__file__).resolve().parent
root = here.parents[1]
out = pathlib.Path(os.environ.get('OUT', '/tmp/hwindi-film'))
music = root / 'web/public/audio/music'
target = pathlib.Path(os.environ.get('FILM', root / 'media/hwindi-demo.mp4'))
W, H = 1920, 1080

# scene, from, to (None = its end), caption, where the caption sits, the music under it
EDIT = json.loads((here / 'edit.json').read_text())


def run(*a):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', *map(str, a)], check=True)


def seconds(f):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(f)], capture_output=True, text=True, check=True).stdout)


subprocess.run(['node', str(here / 'captions.mjs'), str(out)], check=True)
for s in EDIT:
    s['to'] = s.get('to') or seconds(out / f"{s['scene']}.mp4")
    s['long'] = round((s['to'] - s.get('from', 0)) * 30) / 30


def piece(job):
    i, s = job
    long, src = s['long'], out / s['scene']
    if s['scene'] == 'phone':  # the phone stands in front of its own picture, out of focus
        v = f"[0:v]split[a][b];[a]scale={W}:-1,crop={W}:{H},gblur=sigma=40,eq=brightness=-0.12[bg];[b]scale=-2:1000[ph];[bg][ph]overlay=(W-w)/2+{s.get('shift', 330)}:40[x]"
    else:
        v = f'[0:v]scale={W}:{H}[x]'
    args = ['-ss', s.get('from', 0), '-t', long, '-i', f'{src}.mp4', '-f', 's16le', '-ar', 48000, '-ac', 2, '-ss', s.get('from', 0), '-t', long, '-i', f'{src}.raw']
    if s.get('cap'):
        args += ['-loop', 1, '-framerate', 30, '-t', long, '-i', out / f'cap{i:02d}.png']
        a, b = s.get('capFrom', 0.25), min(long - 0.35, s.get('capTo', 99))
        v += f";[2:v]format=rgba,fade=t=in:st={a}:d=0.2:alpha=1,fade=t=out:st={b:.2f}:d=0.2:alpha=1[c];[x][c]overlay=x='-60*pow(max(0,1-(t-{a})/0.3),3)':y=0:shortest=1[x]"
    run(*args, '-filter_complex', f'{v};[x]fps=30,format=yuv420p[v];[1:a]apad=whole_dur={long:.4f},afade=t=in:d=0.04,afade=t=out:st={long - 0.08:.3f}:d=0.08[a]',
        '-map', '[v]', '-map', '[a]', '-t', f'{long:.4f}', '-c:v', 'libx264', '-preset', 'medium', '-crf', 22, '-threads', 2, '-c:a', 'pcm_s16le', out / f'cut{i:02d}.mkv')


with ThreadPoolExecutor(3) as pool:
    list(pool.map(piece, enumerate(EDIT)))
(out / 'cuts.txt').write_text(''.join(f"file 'cut{i:02d}.mkv'\n" for i in range(len(EDIT))))
run('-f', 'concat', '-safe', 0, '-i', out / 'cuts.txt', '-c', 'copy', out / 'joined.mkv')

# the music: one run of each song, joined with a short cross-fade where the edit changes song
runs = []
for s in EDIT:
    if runs and runs[-1][0] == s['music']:
        runs[-1][1] += s['long']
    else:
        runs.append([s['music'], s['long']])
inputs, graph, last, FADE = [], [], None, 0.6
for i, (song, long) in enumerate(runs):
    files = [music / 'title.mp3'] if song == 'title' else sorted(music.glob(f'{song}-*.mp3'))
    first = len(inputs) // 6
    for f in files:
        inputs += ['-stream_loop', -1, '-ss', 0.25, '-i', f]
    total = long + (FADE if i < len(runs) - 1 else 0)
    mix = ''.join(f'[{first + k}:a]' for k in range(len(files)))
    graph.append(f'{mix}amix=inputs={len(files)}:normalize=0,aresample=48000,atrim=0:{total:.3f},asetpts=PTS-STARTPTS[m{i}]')
    if last is None:
        last = f'm{i}'
    else:
        graph.append(f'[{last}][m{i}]acrossfade=d={FADE}:c1=tri:c2=tri[x{i}]')
        last = f'x{i}'
whole = sum(s['long'] for s in EDIT)
n = len(inputs) // 6
graph.append(f'[{last}]volume=0.5,afade=t=out:st={whole - 1.6:.2f}:d=1.6[bed];[{n}:a]asplit[say][key];[bed][key]sidechaincompress=threshold=0.035:ratio=7:attack=30:release=420[low];'
             f'[say][low]amix=inputs=2:normalize=0,alimiter=limit=0.9[out]')
run(*inputs, '-i', out / 'joined.mkv', '-filter_complex', ';'.join(graph), '-map', '[out]', '-t', f'{whole:.3f}', out / 'mix.wav')
target.parent.mkdir(exist_ok=True)
run('-i', out / 'joined.mkv', '-i', out / 'mix.wav', '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', 'loudnorm=I=-15:TP=-1.5', '-ar', 48000, '-c:a', 'aac', '-b:a', '256k', '-movflags', '+faststart', target)
made = seconds(target)
print(f'{target}: {made:.1f} s, planned {whole:.1f} s')
assert abs(made - whole) < 0.6
