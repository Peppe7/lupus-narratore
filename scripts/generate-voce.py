"""Registra la voce del narratore: online/voce/<id>.m4a e l'elenco src/online/client/voce.json.

1. VOCE=/percorso/testi.json npx vitest run voce      (scrive i testi da registrare)
2. python3 scripts/generate-voce.py testi.json CARTELLA_SUPERTONIC CARTELLA_WHISPER [--tutti]

Voce: Supertonic 3 (Supertone), italiano, voce 9, con sherpa-onnx. Ogni frase viene detta più volte e
riascoltata da Whisper: si tiene la versione più chiara.
Modelli: github.com/k2-fsa/sherpa-onnx/releases, tag tts-models (sherpa-onnx-supertonic-3-tts-int8) e
asr-models (sherpa-onnx-whisper-small). Servono ffmpeg e, da pip: sherpa-onnx numpy scipy.
Per aggiungere un nome basta scriverlo in scripts/voce-nomi.txt e rilanciare: i file già fatti restano.
"""
import difflib
import json
import re
import subprocess
import sys
from multiprocessing import Pool
from pathlib import Path

import numpy as np
import sherpa_onnx as so
from scipy.signal import resample_poly

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'online/voce'
LIST = ROOT / 'src/online/client/voce.json'
RATE = 44100
VOICE, SPEED, STEPS = 9, 0.9, 24
TRIES = 6

# Nomi inventati che il modello legge male: testo scritto come va letto.
SAY_AS: dict[str, str] = json.loads((ROOT / 'scripts/voce-pronunce.json').read_text())


def clip_id(text: str) -> str:
    h = 0x811C9DC5
    for c in text:
        h = ((h ^ ord(c)) * 0x01000193) & 0xFFFFFFFF
    return f'{h:08x}'


def spoken(key: str) -> str:
    if key.startswith('nome:'):
        return SAY_AS.get(key, key.removeprefix('nome:').title()) + '.'
    s = key
    for a, b in SAY_AS.items():
        s = s.replace(a, b)
    return s[0].upper() + s[1:]


def load(tts_dir: str, asr_dir: str):
    global tts, asr
    d, w = Path(tts_dir), Path(asr_dir)
    tts = so.OfflineTts(so.OfflineTtsConfig(model=so.OfflineTtsModelConfig(
        supertonic=so.OfflineTtsSupertonicModelConfig(
            duration_predictor=str(d / 'duration_predictor.int8.onnx'), text_encoder=str(d / 'text_encoder.int8.onnx'),
            vector_estimator=str(d / 'vector_estimator.int8.onnx'), vocoder=str(d / 'vocoder.int8.onnx'),
            tts_json=str(d / 'tts.json'), unicode_indexer=str(d / 'unicode_indexer.bin'), voice_style=str(d / 'voice.bin')),
        num_threads=1)))
    asr = so.OfflineRecognizer.from_whisper(
        encoder=str(w / 'small-encoder.int8.onnx'), decoder=str(w / 'small-decoder.int8.onnx'),
        tokens=str(w / 'small-tokens.txt'), language='it', num_threads=1)


def letters(s: str) -> str:
    return re.sub(r'[^a-z0-9]', '', s.lower().translate(str.maketrans('àèéìòóù', 'aeeioou')))


def say(text: str, seed: int) -> np.ndarray:
    g = so.GenerationConfig()
    g.sid, g.speed, g.num_steps = VOICE, SPEED, STEPS
    g.extra['lang'], g.extra['seed'] = 'it', str(seed)
    return np.array(tts.generate(text, g).samples, np.float32)


def clarity(audio: np.ndarray, text: str) -> tuple[float, str]:
    a = resample_poly(audio, 160, 441).astype(np.float32)
    x = asr.create_stream()
    x.accept_waveform(16000, np.concatenate([np.zeros(6000, np.float32), a, np.zeros(8000, np.float32)]))
    asr.decode_stream(x)
    heard = x.result.text.strip()
    return difflib.SequenceMatcher(None, letters(text), letters(heard)).ratio(), heard


def save(key: str, audio: np.ndarray):
    loud = np.flatnonzero(np.abs(audio) > 0.01)
    audio = audio[max(0, loud[0] - 900): loud[-1] + 3500].copy()
    audio[:400] *= np.linspace(0, 1, 400)
    audio[-2200:] *= np.linspace(1, 0, 2200)
    audio *= 0.1 / np.sqrt(np.mean(audio[np.abs(audio) > 0.01] ** 2))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                    '-af', 'alimiter=limit=0.95:level=false', '-c:a', 'aac', '-b:a', '56k', '-movflags', '+faststart',
                    str(OUT / f'{clip_id(key)}.m4a')], input=np.clip(audio, -4, 4).tobytes(), check=True)


# Le frasi brevi, dette da sole, prendono un accento straniero: si fanno dire dopo questa, che poi si taglia.
LEAD = 'Nel villaggio tutto tace, e la notte continua. '
SHORT = 45


def after_pause(audio: np.ndarray) -> np.ndarray:
    """Quello che segue la pausa più lunga, cercata dopo il primo secondo e mezzo."""
    step = RATE // 100
    quiet = np.array([np.abs(audio[i:i + step]).max() < 0.02 for i in range(0, len(audio) - step, step)])
    last = np.flatnonzero(~quiet)[-1]
    best, start = (0, 0), None
    for i in range(150, last + 1):
        if quiet[i]:
            start = i if start is None else start
        elif start is not None:
            best, start = max(best, (i - start, (start + i) // 2)), None
    return audio[best[1] * step:]


def attempts(key: str, text: str):
    """Modi di dirla, dal migliore: (testo, con la frase davanti). A volte «chi» esce «ci»: si prova anche con la k."""
    text = text.replace('’', "'")
    k = text.replace('chi', 'ki').replace('Chi', 'Ki')
    if key.startswith('nome:'):
        return [(text, n % 2 == 1) for n in range(TRIES)]
    lead = len(text) < SHORT
    return [(k if n % 2 else text, lead) for n in range(TRIES)]


def record(key: str):
    text = spoken(key)
    best = (-1.0, '', None)
    for seed, (form, lead) in enumerate(attempts(key, text), 1):
        audio = say(LEAD + form if lead else form, seed)
        if lead:
            audio = after_pause(audio)
        score, heard = clarity(audio, text)
        if score > best[0]:
            best = (score, heard, audio)
        # I nomi di paesi inventati non tornano mai perfetti: dopo tre prove basta una versione molto chiara.
        if score > 0.995 or (seed >= 3 and best[0] > 0.965):
            break
    save(key, best[2])
    return key, best[0], best[1]


if __name__ == '__main__':
    texts = json.loads(Path(sys.argv[1]).read_text())
    names = [n.replace('|', ' ').lower() for n in (ROOT / 'scripts/voce-nomi.txt').read_text().split()]
    keys = [*texts, *dict.fromkeys(f'nome:{n}' for n in names)]
    ids = {clip_id(k): k for k in keys}
    assert len(ids) == len(keys), 'due testi con lo stesso id'
    OUT.mkdir(parents=True, exist_ok=True)
    if '--tutti' in sys.argv:
        for f in OUT.glob('*.m4a'):
            f.unlink()
    for f in OUT.glob('*.m4a'):
        if f.stem not in ids:
            f.unlink()
    todo = [k for i, k in ids.items() if not (OUT / f'{i}.m4a').exists()]
    with Pool(4, load, sys.argv[2:4]) as pool:
        for n, (key, score, heard) in enumerate(pool.imap_unordered(record, todo), 1):
            print(f'{n}/{len(todo)} {score:.2f} {key}' + ('' if score > 0.995 else f' => {heard}'), flush=True)
    LIST.write_text(json.dumps(sorted(ids)) + '\n')
    print(len(ids), 'registrazioni,', sum(f.stat().st_size for f in OUT.glob('*.m4a')) // 1024, 'KB')
