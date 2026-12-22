"""Registra la voce del narratore: online/voce/<id>.m4a e l'elenco src/online/client/voce.json.

1. VOCE=/percorso/testi.json npx vitest run voce      (scrive i testi da registrare)
2. python3 scripts/generate-voce.py /percorso/testi.json /percorso/kokoro-multi-lang-v1_0

Modello: Kokoro-82M (Apache 2.0), voce italiana «im_nicola», nella versione ONNX di sherpa-onnx.
Servono: espeak-ng, ffmpeg; pip: onnx onnxruntime numpy scipy phonemizer-fork espeakng-loader misaki.
Per aggiungere un nome basta scriverlo in scripts/voce-nomi.txt e rilanciare: i file già fatti restano.
"""
import glob
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import espeakng_loader
import numpy as np
import onnx
import onnxruntime as ort
from onnx import TensorProto, helper, numpy_helper
from scipy.signal import resample_poly

espeakng_loader.get_library_path = lambda: glob.glob('/usr/lib/*/libespeak-ng.so.1')[0]
espeakng_loader.get_data_path = lambda: glob.glob('/usr/lib/*/espeak-ng-data')[0]
from misaki import espeak  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'online/voce'
LIST = ROOT / 'src/online/client/voce.json'
RATE = 24000
SPEAKER = 36  # im_nicola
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


def expressive_model() -> str:
    """Copia del modello con due ingressi in più: quanto allargare la melodia (f0_gain) e attorno a che nota (f0_center)."""
    out = modello / 'model-espressivo.onnx'
    if out.exists():
        return str(out)
    m = onnx.load(modello / 'model.onnx')
    g, f0 = m.graph, '/If_output_0'  # il tono come arriva al decodificatore: più a monte passa da un sottografo
    for n in g.node:
        for i, x in enumerate(n.input):
            if x == f0:
                n.input[i] = 'f0_new'
    at = next(i for i, n in enumerate(g.node) if f0 in n.output)
    steps = [
        ('Sub', [f0, 'f0_center'], 'f0_a'), ('Mul', ['f0_a', 'f0_gain'], 'f0_b'), ('Add', ['f0_b', 'f0_center'], 'f0_c'),
        ('Clip', ['f0_c', 'f0_min', 'f0_max'], 'f0_d'),
        # Dove non c'è voce (consonanti sorde, pause) il valore resta quello del modello.
        ('Greater', [f0, 'f0_min'], 'f0_on'), ('Where', ['f0_on', 'f0_d', f0], 'f0_new'),
    ]
    for j, (op, ins, res) in enumerate(steps):
        g.node.insert(at + 1 + j, helper.make_node(op, ins, [res]))
    for name, v in (('f0_min', 45), ('f0_max', 260)):
        g.initializer.append(numpy_helper.from_array(np.array(v, np.float32), name))
    g.input.extend(helper.make_tensor_value_info(n, TensorProto.FLOAT, [1]) for n in ('f0_center', 'f0_gain'))
    onnx.save(m, str(out))
    return str(out)


session = ort.InferenceSession(expressive_model(), opts, providers=['CPUExecutionProvider'])


def clip_id(text: str) -> str:
    h = 0x811C9DC5
    for c in text:
        h = ((h ^ ord(c)) * 0x01000193) & 0xFFFFFFFF
    return f'{h:08x}'


CENTER = 100  # nota media di questa voce (Hz)


def delivery(key: str) -> tuple[float, float, float]:
    """Come dirla: velocità, ampiezza della melodia, nota media. Cambia col tipo di frase e un poco da una all'altra."""
    h = int(clip_id(key), 16)
    a, b, c = ((h >> s & 255) / 255 * 2 - 1 for s in (0, 8, 16))  # da -1 a 1, sempre uguali per lo stesso testo
    if key.startswith('nome:'):
        speed, gain = 0.92, 1.4
    elif key.endswith('?'):
        speed, gain = 0.95, 1.95  # domanda: sale di più
    elif key.endswith('!'):
        speed, gain = 1.0, 2.0
    elif key.endswith('…'):
        speed, gain = 0.86, 1.7  # sospesa, prima di un nome
    elif key.endswith(':'):
        speed, gain = 0.9, 1.7
    else:
        speed, gain = 0.92, 1.75
    return speed + 0.03 * a, gain + 0.15 * b, CENTER * (1 + 0.04 * c)


def spoken(key: str) -> str:
    s = key.removeprefix('nome:')
    for a, b in SAY_AS.items():
        s = re.sub(rf'\b{a}\b', b, s, flags=re.I)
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
    speed, gain, center = delivery(key)
    audio, frames = session.run(None, {
        'tokens': np.array([[0, *ids, 0]], np.int64),
        'style': styles[min(len(ids), 509)],
        'speed': np.array([speed], np.float32),
        'f0_gain': np.array([gain], np.float32),
        'f0_center': np.array([center], np.float32),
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
