"""Rigenera le registrazioni italiane e le durate usate dal server e dal lettore.

VOCE=/tmp/testi.json npx vitest run voce
python scripts/generate-voce.py /tmp/testi.json /percorso/supertonic-3

Servono supertonic==1.3.1, numpy, scipy e FFmpeg (nel PATH o da imageio-ffmpeg).
Il modello Supertonic 3 e la voce M5 restano sulla macchina di produzione audio.
"""
import argparse
import json
import re
import shutil
import subprocess
from pathlib import Path

import numpy as np
from scipy import signal
from scipy.interpolate import PchipInterpolator
from supertonic import TTS

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'online/voce'
LIST = ROOT / 'src/online/client/voce.json'
DURATIONS = ROOT / 'src/online/durations.json'
RATE = 24000
NUMBERS = 'zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici'.split()
# Dove il modello sbaglia l'accento lo si scrive qui: l'acuto (parlátene) funziona più spesso del grave.
PRON = json.loads((ROOT / 'scripts/voce-pronunce.json').read_text(encoding='utf8'))
# Il seme di partenza di chi, con quello ricavato dal testo, viene ancora con un accento fuori posto.
SEEDS = json.loads((ROOT / 'scripts/voce-semi.json').read_text(encoding='utf8'))

# Le tre interpretazioni del prologo «La porta».
PROLOGUE = {
    'Chiudete gli occhi. In questo villaggio c’è una regola che nessuno osa infrangere.': (33, 1.065),
    'Se qualcuno bussa alla vostra porta dopo il tramonto, non chiedete mai chi è.': (34, 1.055),
    'Perché a un lupo basta sentirvi parlare una volta sola, per rubarvi la voce.': (38, 1.075),
}

# Una virgola o un accento nella sola lettura evitano finali mangiati e accenti spostati.
READINGS = {
    'Buongiorno lupetto.': (321, 'Buongiorno, lupétto.'),
    'Buonanotte lupetto.': (322, 'Buonanotte, lupétto.'),
    'Buongiorno medium.': (323, 'Buongiorno, mèdium.'),
    'Buonanotte medium.': (324, 'Buonanotte, mèdium.'),
    'Buongiorno mitomane.': (325, 'Buongiorno, mitòmane.'),
    'Buonanotte mitomane.': (326, 'Buonanotte, mitòmane.'),
    'Sono io. Apri.': (327, 'Sono io... Apri.'),
    'Buonanotte lupi.': (328, 'Buonanotte, lupi.'),
    'Buonanotte veggente.': (329, 'Buonanotte, veggente.'),
    'Buonanotte tenente.': (330, 'Buonanotte, tenente.'),
    'Buonanotte gufo.': (331, 'Buonanotte, gufo.'),
    'Buonanotte criceto mannaro.': (332, 'Buonanotte, criceto mannaro.'),
    'Buonanotte indemoniato.': (333, 'Buonanotte, indemoniato.'),
    'Buongiorno criceto mannaro.': (334, 'Buongiorno, criceto mannaro.'),
    'Buonanotte guaritrice.': (335, 'Buonanotte, guaritrice.'),
}


def clip_id(text):
    h = 0x811C9DC5
    for c in text:
        h = ((h ^ ord(c)) * 0x01000193) & 0xFFFFFFFF
    return f'{h:08x}'


def spoken(key):
    text = key.removeprefix('nome:').replace('…', ' ').strip().rstrip(':').strip()
    text = re.sub(r'\bgiocatore (\d+)', lambda m: 'Giocatore ' + NUMBERS[int(m[1])], text)
    for word, fix in PRON.items():
        text = re.sub(rf'\b{re.escape(word)}\b', fix, text, flags=re.I)
    if key in PROLOGUE:
        text = text.replace('’', "'").replace('sola, per', 'sola... per')
    text = re.sub(r'(^|\w[.?!] +)(\w)', lambda m: m[1] + m[2].upper(), text)
    return text if text[-1] in '?!.' else text + '.'


def record(tts, style, key):
    name = key.startswith('nome:')
    seed, speed = PROLOGUE.get(key, (int(clip_id(key), 16), 1.035 if name else 1.07))
    seed = SEEDS.get(key, seed)
    steps = 14 if key in PROLOGUE else 8 if name else 12
    text = spoken(key)
    if key in READINGS:
        seed, text = READINGS[key]
        steps, speed = 13, 1.025
    np.random.seed(seed)
    wav, _ = tts.synthesize(text, voice_style=style, lang='it', total_steps=steps, speed=speed)
    return wav.flatten()


def trim_pauses(x):
    """Conserva gli attacchi, le consonanti e i respiri. Accorcia solo i silenzi lunghi."""
    active = np.flatnonzero(abs(x) > .003)
    if not len(active):
        raise ValueError('Registrazione muta')
    frame = RATE // 100
    x = x[max(0, active[0] - 4 * frame):active[-1] + 6 * frame]
    blocks = x[:len(x) // frame * frame].reshape(-1, frame)
    quiet = np.mean(blocks ** 2, axis=1) < .0025 ** 2
    edges = np.flatnonzero(np.diff(np.r_[False, quiet, False]))
    fade = np.linspace(0, 1, frame)
    for start, end in reversed(edges.reshape(-1, 2)):
        if end - start < 29:
            continue
        a, b = (start + 10) * frame, (end - 11) * frame
        joint = x[a:a+frame] * (1 - fade) + x[b:b+frame] * fade
        x = np.r_[x[:a], joint, x[b+frame:]]
    return x


def band(x, lo, hi):
    return signal.sosfilt(signal.butter(2, [lo, hi], fs=RATE, btype='bandpass', output='sos'), x)


def master(raw, key):
    x = trim_pauses(signal.resample_poly(raw, 80, 147))
    # Curva dolce, senza scatti di intonazione sulle singole sillabe.
    rates = [.919, .937, .943, .922, .894]
    if key.startswith('nome:') or key.endswith('…'):
        rates = [.925, .94, .925]
    elif key.endswith('?'):
        rates = [.913, .934, .948, .933, .922]
    elif key == 'Sono io. Apri.':
        rates = [.965, .977, .951, .93]
    speed = PchipInterpolator(np.linspace(0, 1, len(rates)), rates)(np.linspace(0, 1, len(x)))
    times = np.cumsum(1 / speed)
    y = band(np.interp(np.arange(times[-1]), times, x), 49, 10200)
    y += .28 * band(y, 68, 164) - .10 * band(y, 230, 490) + .105 * band(y, 1500, 4400)
    y = np.tanh(y * (.126 * 1.35 / np.sqrt(np.mean(y ** 2)))) / 1.35
    y[:180] *= np.linspace(0, 1, 180)
    y[-360:] *= np.linspace(1, 0, 360)
    if not np.all(np.isfinite(y)):
        raise ValueError(f'Campioni non validi per {key}')
    return y.astype('<f4')


def encode(ffmpeg, audio, path):
    subprocess.run([ffmpeg, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-',
                    '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', str(path)],
                   input=audio.tobytes(), check=True)


def catalog(source):
    names = (ROOT / 'scripts/voce-nomi.txt').read_text(encoding='utf8').split()
    keys = list(dict.fromkeys(json.loads(source.read_text(encoding='utf8')) +
                              ['nome:' + n.lower().replace('|', ' ') for n in names]))
    ids = {clip_id(key): key for key in keys}
    if len(ids) != len(keys):
        raise ValueError('Due testi con lo stesso id')
    return ids


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('texts', type=Path)
    parser.add_argument('model', type=Path)
    parser.add_argument('--tutti', action='store_true', help='Rigenera anche i file già presenti')
    args = parser.parse_args()
    ffmpeg = shutil.which('ffmpeg')
    if not ffmpeg:
        from imageio_ffmpeg import get_ffmpeg_exe
        ffmpeg = get_ffmpeg_exe()
    ids = catalog(args.texts)
    OUT.mkdir(parents=True, exist_ok=True)
    old = json.loads(LIST.read_text()) if LIST.exists() else []
    durations = json.loads(DURATIONS.read_text()) if DURATIONS.exists() else {}
    tts = TTS(model_dir=str(args.model), auto_download=False, intra_op_num_threads=4)
    style = tts.get_voice_style(voice_name='M5')
    for i, (code, key) in enumerate(ids.items(), 1):
        path = OUT / f'{code}.m4a'
        if not args.tutti and code in durations and path.exists():
            continue
        audio = master(record(tts, style, key), key)
        encode(ffmpeg, audio, path)
        durations[code] = round(1000 * len(audio) / RATE)
        if i % 20 == 0:
            print(i, '/', len(ids), flush=True)
    for code in set(old) - ids.keys():
        (OUT / f'{code}.m4a').unlink(missing_ok=True)
    LIST.write_text(json.dumps(sorted(ids)) + '\n')
    DURATIONS.write_text(json.dumps({code: durations[code] for code in sorted(ids)}, indent=2) + '\n')


if __name__ == '__main__':
    main()
