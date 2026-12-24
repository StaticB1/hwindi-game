#!/usr/bin/env python3
"""Cuts the takes made by record.mjs into media/hwindi-demo.mp4. Usage: OUT=<takes folder> python3 scripts/film/cut.py"""
import json, os, pathlib, subprocess
from concurrent.futures import ThreadPoolExecutor

out = pathlib.Path(os.environ.get('OUT', '/tmp/hwindi-film'))
media = pathlib.Path(__file__).resolve().parents[2] / 'media'


def marks(name):
    m = {}
    for x in json.loads((out / f'{name}.json').read_text()):
        m.setdefault(x['scene'], {})[x['edge']] = x['at']
    return m


def zero(name):
    """The film's time 0: the first frame after the magenta sync card."""
    raw = subprocess.run(['ffmpeg', '-loglevel', 'error', '-t', '8', '-i', str(out / f'{name}.mkv'), '-vf', 'scale=1:1,format=rgb24', '-f', 'rawvideo', '-'],
                         capture_output=True, check=True).stdout
    px = [raw[i:i + 3] for i in range(0, len(raw), 3)]
    card = [i for i, (r, g, b) in enumerate(px) if r > 200 and g < 60 and b > 200]
    return (card[-1] + 1) / 30


S, P = marks('shift'), marks('phones')
change = next(v for k, v in S.items() if k.startswith('change') and 'out' in v)
# plain driving: the longest stretch with no argument and no change
busy = sorted((v['in'], v['out']) for k, v in S.items() if k.startswith(('cheat', 'change', 'quick')) and 'out' in v)
gaps = [(b[0] - a[1], a[1], b[0]) for a, b in zip([(0, S['drive']['in'])] + busy, busy + [(S['evening']['in'], 0)])]
_, free, until = max(gaps)
dusk = max([S['evening']['in'], S['evening']['out'] - 16] + [b for a, b in busy if a >= S['evening']['in']])
cuts = [
    ('shift', 0, S['title']['out']),
    ('shift', S['start']['in'], S['start']['out']),
    ('shift', free + 1, min(free + 13, until)),
    ('shift', change['in'], change['out']),
    ('shift', S['cheat']['in'], S['cheat']['out']),
    ('shift', dusk, S['evening']['out']),
    ('shift', S['again']['in'], S['again']['out']),
    ('phones', P['phones']['in'], P['phones']['out']),
    ('phones', P['made']['in'], P['made']['out']),
    ('phones', P['link']['in'], P['link']['out']),
]
offset = {n: zero(n) for n in ('shift', 'phones')}
print('sync', offset)


def piece(job):
    i, (name, a, b) = job
    long = b - a
    fade = f'afade=t=in:d=0.12,afade=t=out:st={long - 0.25:.3f}:d=0.25'
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', f'{a + offset[name]:.3f}', '-t', f'{long:.3f}', '-i', str(out / f'{name}.mkv'),
                    '-ss', f'{a:.3f}', '-t', f'{long:.3f}', '-i', str(out / f'{name}.webm'), '-filter_complex',
                    f'[0:v]fps=30,format=yuv420p[v];[1:a]aresample=48000,apad=whole_dur={long:.3f},{fade}[a]', '-map', '[v]', '-map', '[a]',
                    '-c:v', 'libx264', '-preset', 'fast', '-crf', '18', '-threads', '3', '-c:a', 'pcm_s16le', '-ac', '2', str(out / f'cut{i:02d}.mkv')], check=True)
    return f'{i}: {name} {a:.1f}-{b:.1f}'


with ThreadPoolExecutor(2) as pool:
    print('\n'.join(pool.map(piece, enumerate(cuts))))
(out / 'cuts.txt').write_text(''.join(f"file 'cut{i:02d}.mkv'\n" for i in range(len(cuts))))
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', str(out / 'cuts.txt'), '-c:v', 'copy',
                '-af', 'loudnorm=I=-16:TP=-1.5', '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', str(media / 'hwindi-demo.mp4')], check=True)
