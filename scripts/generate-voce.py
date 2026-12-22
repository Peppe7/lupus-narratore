"""Registra la voce del narratore: online/voce/<id>.m4a e l'elenco src/online/client/voce.json.

1. VOCE=/percorso/testi.json npx vitest run voce      (scrive i testi da registrare)
2. python3 scripts/generate-voce.py /percorso/testi.json /percorso/kokoro-multi-lang-v1_0

Modello: Kokoro-82M (Apache 2.0), voce italiana «im_nicola», nella versione ONNX di sherpa-onnx.
Servono: espeak-ng, ffmpeg; pip: onnxruntime numpy scipy phonemizer-fork espeakng-loader misaki.
Per aggiungere un nome basta scriverlo in scripts/voce-nomi.txt e rilanciare: i file già fatti restano.
"""
import glob
import json
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import espeakng_loader
import numpy as np
import onnxruntime as ort
from scipy.signal import resample_poly

espeakng_loader.get_library_path = lambda: glob.glob('/usr/lib/*/libespeak-ng.so.1')[0]
espeakng_loader.get_data_path = lambda: glob.glob('/usr/lib/*/espeak-ng-data')[0]
from misaki import espeak  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'online/voce'
LIST = ROOT / 'src/online/client/voce.json'
RATE = 24000
SPEAKER = 36  # im_nicola
SPEED = 0.94  # il resto della lentezza viene dall'abbassamento del tono
DEEPER = (100, 89)  # due semitoni sotto, come un nastro rallentato: più grave e più cupa

# Pronunce che il fonetizzatore sbaglia: testo scritto come va letto.
SAY_AS: dict[str, str] = json.loads((ROOT / 'scripts/voce-pronunce.json').read_text())

testi, modello = json.loads(Path(sys.argv[1]).read_text()), Path(sys.argv[2])
nomi = [n.replace('|', ' ') for n in (ROOT / 'scripts/voce-nomi.txt').read_text().split()]
g2p = espeak.EspeakG2P(language='it')
vocab = {}
for line in (modello / 'tokens.txt').read_text(encoding='utf8').splitlines():
    t, i = line.rsplit(' ', 1)
    vocab[t or ' '] = int(i)
styles = np.fromfile(modello / 'voices.bin', dtype=np.float32).reshape(-1, 510, 1, 256)[SPEAKER]
opts = ort.SessionOptions()
opts.intra_op_num_threads = 1
session = ort.InferenceSession(str(modello / 'model.onnx'), opts, providers=['CPUExecutionProvider'])


def clip_id(text: str) -> str:
    h = 0x811C9DC5
    for c in text:
        h = ((h ^ ord(c)) * 0x01000193) & 0xFFFFFFFF
    return f'{h:08x}'


def spoken(key: str) -> str:
    s = key.removeprefix('nome:')
    for a, b in SAY_AS.items():
        s = s.replace(a, b)
    s = s[0].upper() + s[1:]
    if key.startswith('nome:'):
        return s + '.'
    return s[:-1] + ',' if s.endswith(':') else s


# Da soli i testi brevi escono impastati: si fanno dire dopo una frase, che poi si taglia.
LEAD = 'La notte ascolta.'
SHORT = 34
FRAME = 600  # campioni per ogni unità di durata del modello


def record(job: tuple[str, str]):
    key, phonemes = job
    ids = [vocab[c] for c in phonemes if c in vocab]
    audio, frames = session.run(None, {
        'tokens': np.array([[0, *ids, 0]], np.int64),
        'style': styles[min(len(ids), 509)],
        'speed': np.array([SPEED], np.float32),
    })[:2]
    audio, frames = audio.reshape(-1), np.asarray(frames).reshape(-1)
    if phonemes.startswith(LEAD_PH):
        n = 1 + sum(c in vocab for c in LEAD_PH)
        audio = audio[int((frames[:n].sum() + frames[n] / 2) * FRAME):]
    loud = np.flatnonzero(np.abs(audio) > 0.012)
    audio = audio[max(0, loud[0] - 480): loud[-1] + 1900]
    audio = resample_poly(audio, *DEEPER).astype(np.float32)
    n = 240
    audio[:n] *= np.linspace(0, 1, n)
    audio[-1200:] *= np.linspace(1, 0, 1200)
    audio *= 0.1 / np.sqrt(np.mean(audio[np.abs(audio) > 0.01] ** 2))
    audio = np.clip(audio, -0.97, 0.97)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                    '-af', 'equalizer=f=140:t=q:w=0.9:g=3,highshelf=f=5500:g=-4', '-c:a', 'aac', '-b:a', '40k',
                    '-movflags', '+faststart', str(OUT / f'{clip_id(key)}.m4a')], input=audio.tobytes(), check=True)


keys = [*testi, *dict.fromkeys(f'nome:{n.lower()}' for n in nomi)]
ids = {clip_id(k): k for k in keys}
assert len(ids) == len(keys), 'due testi con lo stesso id'
OUT.mkdir(parents=True, exist_ok=True)
for f in OUT.glob('*.m4a'):
    if f.stem not in ids:
        f.unlink()
todo = [k for i, k in ids.items() if '--tutti' in sys.argv or ('--brevi' in sys.argv and (len(k) < 40 or k.startswith('nome:'))) or not (OUT / f'{i}.m4a').exists()]


def phonemes_of(text: str) -> str:
    p = g2p(text)
    return p[0] if isinstance(p, tuple) else p


LEAD_PH = phonemes_of(LEAD)
jobs = []
for k in todo:
    p = phonemes_of(spoken(k))
    jobs.append((k, f'{LEAD_PH} {p}' if len(p) < SHORT else p))
with ThreadPoolExecutor(4) as pool:
    for n, _ in enumerate(pool.map(record, jobs), 1):
        if n % 100 == 0:
            print(n, '/', len(jobs), flush=True)
LIST.write_text(json.dumps(sorted(ids)) + '\n')
print(len(ids), 'registrazioni,', sum(f.stat().st_size for f in OUT.glob('*.m4a')) // 1024, 'KB')
