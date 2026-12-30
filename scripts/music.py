#!/usr/bin/env python3
"""Cuts the game's music into loops with no seam and splits the driving tracks into three bands.
The tracks were composed by Google Lyria from our own written briefs (see README). In the game the kombi's radio opens up with the
vibe: band 1 is a tinny dashboard speaker, band 2 brings the bass, band 3 the bright top. Needs numpy and ffmpeg.
  python3 scripts/music.py <folder with drive-a.mp3 drive-b.mp3 title-b.mp3>"""
import json, os, subprocess, sys
import numpy as np
SR = 44100; PAD = 0.25
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../web/public/audio/music')
def load(f): return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, np.float32).reshape(-1, 2)
def features(x, hop=441):
    m = x.mean(1); n = 2048; k = (len(m) - n) // hop
    f = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(m, n)[::hop][:k] * np.hanning(n), axis=1))
    edges = np.unique(np.geomspace(3, 700, 41).astype(int)); b = np.log1p(np.add.reduceat(f, edges, axis=1)[:, :-1])
    d = np.maximum(0, np.diff(b, axis=0, prepend=b[:1])); return np.hstack([(b - b.mean(0)) / (b.std(0) + 1e-6), 1.5 * (d - d.mean(0)) / (d.std(0) + 1e-6)])
def seam(x, lo, hi, want):
    """Best (start, end) in seconds: the two seconds after each sound most alike, so jumping from end to start is not heard."""
    F = features(x); F /= np.linalg.norm(F, axis=1, keepdims=True); W = 200; best = (-1,)
    for L in range(int(want[0] * 100), int(want[1] * 100)):
        a, b = int(lo * 100), min(int(hi * 100) - L, len(F) - L - W)
        if b <= a: continue
        c = np.concatenate([[0], np.cumsum((F[a:b + W] * F[a + L:b + L + W]).sum(1))]); s = (c[W:] - c[:-W]) / W; i = int(s.argmax())
        if s[i] > best[0]: best = (float(s[i]), a + i, L)
    s, i, L = best; st, Ls = i * 441, L * 441; m = x.mean(1); w = m[st:st + 22050]; off = range(-660, 661)
    d = max(off, key=lambda o: float(np.dot(w, m[st + Ls + o:st + Ls + o + 22050]))); return st, Ls + d, s
def cut(name, f, lo, hi, want, bands):
    x = load(f); st, L, s = seam(x, lo, hi, want); p, X = int(PAD * SR), int(0.06 * SR); y = x[st - p:st + L + p + X].copy()
    r = np.linspace(0, 1, X)[:, None]; e = p + L  # a short cross-fade into the start, baked in just before the loop point
    y[e - X:e] = y[e - X:e] * np.sqrt(1 - r) + x[st - X:st] * np.sqrt(r); y[e:e + p] = y[p:2 * p]; y[:p] = y[e - p:e]; y = y[:e + p]
    out = []
    for tag, fx, rate in bands:
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', fx, '-b:a', rate, f'{OUT}/{name}{tag}.mp3'], input=y.astype(np.float32).tobytes(), check=True)
        out.append({'file': f'{name}{tag}.mp3', 'loopStart': PAD, 'loopEnd': round(PAD + L / SR, 5)})
    print(name, 'from', round(st / SR, 2), 'length', round(L / SR, 2), 'likeness', round(s, 3)); return out
if __name__ == '__main__':
    d = sys.argv[1]; os.makedirs(OUT, exist_ok=True)
    B = [('-1-radio', 'highpass=f=260:p=2,lowpass=f=3400:p=2,volume=0.85', '64k'), ('-2-bass', 'lowpass=f=260:p=2,volume=0.9', '48k'), ('-3-bright', 'highpass=f=3400:p=2,volume=0.9', '80k')]
    m = {'title': cut('title', d + '/title-b.mp3', 6, 75, (24, 50), [('', 'volume=0.85', '112k')])[0], 'drive': cut('drive', d + '/drive-a.mp3', 28, 82, (32, 52), B), 'derby': cut('derby', d + '/drive-b.mp3', 12, 67, (32, 52), B),
         'about': 'drive and derby are each one recording split in three bands of equal length that start together: 1 always (the dashboard radio), 2 as the vibe passes about 30, 3 past about 60. derby is for Friday and Saturday.'}
    json.dump(m, open(OUT + '/manifest.json', 'w'), indent=1)
