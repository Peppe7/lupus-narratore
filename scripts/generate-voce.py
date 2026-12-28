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
# Ritmo della voce M5: più basso è più lento. I nomi, detti da soli, sono già distesi.
SPEED, NAME_SPEED = 1.0, 1.035
# Il respiro che ogni segno chiede, in secondi: lo stesso di PAUSES in src/online/voice-text.ts.
PAUSES = {',': .32, ';': .45, ':': .45, '.': .6, '!': .6, '?': .7, '…': .75}
NUMBERS = 'zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici'.split()
# Dove il modello sbaglia l'accento lo si scrive qui: l'acuto (parlátene) funziona più spesso del grave.
PRON = json.loads((ROOT / 'scripts/voce-pronunce.json').read_text(encoding='utf8'))
# Il seme di chi, con quello ricavato dal testo, viene ancora con un accento fuori posto; [seme, ritmo] se serve più calma.
SEEDS = json.loads((ROOT / 'scripts/voce-semi.json').read_text(encoding='utf8'))

# Le tre interpretazioni del prologo «La porta».
PROLOGUE = {
    'Chiudete gli occhi. In questo villaggio c’è una regola che nessuno osa infrangere.': (33, 1.0),
    'Se qualcuno bussa alla vostra porta dopo il tramonto, non chiedete mai chi è.': (34, .99),
    'Perché a un lupo basta sentirvi parlare una volta sola, per rubarvi la voce.': (38, 1.0),
}

# Una virgola, un accento o i puntini nella sola lettura evitano finali mangiati, accenti spostati e pause saltate.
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
    'un giro sull’asse, e buon bagno.': (80375, 'Un giro sull’asse... E buon bagno.'),
    'Chi parla troppo è sospetto, e chi tace pure. Discutete, poi si vota.': (91929, 'Chi parla troppo è sospetto... e chi tace pure. Discutete... poi si vota.'),
    'Buongiorno veggente, di chi vuoi sapere?': (84999, 'Buongiórno veggente... di chi vuoi sapére?'),
    'Il villaggio ha deciso: fuori…': (33345, 'Il villaggio ha deciso... fuori.'),
    'Due fazioni, nessun vincitore: parità anche al ballottaggio, oggi restano tutti.': (36335, 'Due fazioni... nessun vincitore... parità anche al ballottaggio... oggi restano tutti.'),
    'Le ultime luci di Azkaban si spengono da sole. Chiudete gli occhi.': (19872, 'Le últime luci di ásscaban si spengono da sole. Chiudéte gli occhi.'),
    'Il castello ha eliminato…': (6909, 'Il castello ha eliminato.'),
    'Il consiglio dei maghi ha deciso: fuori…': (9692, 'Il consiglio dei mághi ha deciso... fuori.'),
    'Spegnete le lanterne: si dorme. Occhi chiusi.': (9350, 'Spegnete le lanterne... si dorme. Occhi chiusi.'),
    'Otto rintocchi di campana. Chiudete gli occhi.': (31434, 'Otto rintocchi di campana. Chiudéte gli occhi.'),
    'Un tonfo in acqua, poi più niente: stanotte ci ha lasciato…': (95648, 'Un tonfo in acqua... poi più niente... stanotte ci ha lasciato.'),
    'Giù il cappello, marinai: stanotte ci ha lasciato…': (97015, 'Giù il cappello... Marinai... Stanotte ci ha lasciato.'),
    'Una razione di rum in più per tutti, purtroppo. Stanotte ci ha lasciato…': (83566, 'Una razione di rum in più per tutti... purtroppo. Stanotte ci ha lasciato.'),
    'Nessun tonfo, nessun urlo, solo qualcuno che russa. Stanotte non ci ha lasciato nessuno.': (32484, 'Nessun tonfo... nessun urlo... solo qualcuno che russa. Stanotte non ci ha lasciato nessuno.'),
    'La legge del mare è chiara: fuori bordo…': (70721, 'La legge del mare è chiara... fuori bordo.'),
    'Il timoniere aveva altri sospetti, ma se li tiene. L’equipaggio ha eliminato…': (8568, 'Il timoniere avéva altri sospetti... ma se li tiene. L’equipaggio ha eliminato.'),
    'La nave cambia rotta, e il tesoro cambia mani.': (43655, 'La nave cambia rotta... e il tesoro cambia mani.'),
    'oggi deve finire ogni frase con eccì.': (1000, 'Oggi deve finire ogni frase con: etcí.'),
    'oggi deve chiamare tutti maestà.': (1003, 'Oggi deve chiamare tutti maestá.'),
    'oggi deve parlare al rallentatore.': (1001, 'Oggi deve parlare al rallentatóre.'),
    'Buongiorno pettegola, di chi vuoi sparlare?': (1002, 'Buongiórno pettegola... di chi vuoi sparláre?'),
    'Buongiorno pettegolo, di chi vuoi sparlare?': (1006, 'Buongiórno pettegolo... di chi vuoi spar-láre?'),
    'Buonanotte pettegolo.': (1000, 'Buonanotte, pettégolo.'),
    'Il pettegolo ha confrontato…': (1000, 'Il pettegolo ha confrontato.'),
    'Due cuori saltano un battito, nello stesso istante.': (2000, 'Due cuori saltano un battito... nello stesso istante.'),
    'Buonanotte Cupido.': (3002, 'Buonanotte, cupído.'),
    'Buonanotte truccavoti.': (1001, 'Buonanotte, truccavóti.'),
}


def clip_id(text):
    h = 0x811C9DC5
    for c in text:
        h = ((h ^ ord(c)) * 0x01000193) & 0xFFFFFFFF
    return f'{h:08x}'


def spoken(key):
    text = key.removeprefix('nome:').rstrip('… :')
    text = re.sub(r'\bgiocatore (\d+)', lambda m: 'Giocatore ' + NUMBERS[int(m[1])], text)
    for word, fix in PRON.items():
        text = re.sub(rf'\b{re.escape(word)}\b', fix, text, flags=re.I)
    if key in PROLOGUE:
        text = text.replace('’', "'").replace('sola, per', 'sola... per')
    text = re.sub(r'(^|\w[.?!] +)(\w)', lambda m: m[1] + m[2].upper(), text)
    return text if text[-1] in '?!.' else text + '.'


def record(tts, style, key, attempt=0):
    name = key.startswith('nome:')
    seed, speed = PROLOGUE.get(key, (int(clip_id(key), 16), NAME_SPEED if name else SPEED))
    seed = SEEDS.get(key, seed)
    if isinstance(seed, list):
        seed, speed = seed
    steps = 14 if key in PROLOGUE else 8 if name else 12
    text = spoken(key)
    if key in READINGS:
        seed, text = READINGS[key]
        steps, speed = 13, .98
    if attempt:
        # Con i puntini il modello si ferma anche dove tirerebbe dritto.
        text = re.sub(r'(?<=\w)[,;:](?=\s)', '...', text)
    np.random.seed((seed + attempt) % 2**32)
    wav, _ = tts.synthesize(text, voice_style=style, lang='it', total_steps=steps, speed=speed)
    return wav.flatten()


class MissingPause(ValueError):
    """La voce ha tirato dritto su un segno di punteggiatura."""


def marks(text):
    """I segni dentro la frase: quanta parte del testo li precede e quale pausa chiedono."""
    letters = [c.isalpha() for c in text]
    return [(sum(letters[:m.start()]) / sum(letters), PAUSES[m[0][-1]])
            for m in re.finditer(r'(?<=\w)[,;:.!?…]+(?=\s)', text)]


def pace(x, text):
    """Porta ogni silenzio alla pausa del suo segno. Attacchi, consonanti e respiri restano com'erano."""
    active = np.flatnonzero(abs(x) > .003)
    if not len(active):
        raise ValueError('Registrazione muta')
    frame = RATE // 100
    x = x[max(0, active[0] - 4 * frame):active[-1] + 6 * frame]
    blocks = x[:len(x) // frame * frame].reshape(-1, frame)
    quiet = np.mean(blocks ** 2, axis=1) < .0025 ** 2
    edges = np.flatnonzero(np.diff(np.r_[False, quiet, False])).reshape(-1, 2)
    runs = [(a, b) for a, b in edges if a > 4 and b < len(blocks) - 6 and b - a >= 4]
    # Ogni segno prende il silenzio più lungo vicino a dove cade nel testo, contando solo il parlato.
    spoken_frames = np.cumsum(~quiet) / max(1, np.sum(~quiet))
    margin = .1 + 2.5 / max(1, sum(c.isalpha() for c in text))
    targets, last = {}, -1
    for share, pause in marks(text):
        near = [r for r in runs if r[0] > last and abs(spoken_frames[r[0]] - share) < margin]
        if not near:
            raise MissingPause(f'{share:.0%} di «{text}»')
        best = max(near, key=lambda r: (r[1] - r[0]) - 150 * abs(spoken_frames[r[0]] - share))
        targets[best], last = pause, best[0]
    fade = np.linspace(0, 1, frame)
    for a, b in reversed(runs):
        # Fuori dai segni si accorciano solo le esitazioni.
        wanted = round(targets[a, b] * 100) if (a, b) in targets else min(b - a, 21)
        middle = (a + b) // 2 * frame
        if wanted >= b - a:
            x = np.r_[x[:middle], np.zeros((wanted - (b - a)) * frame), x[middle:]]
            continue
        half = max(1, wanted // 2)
        i, j = (a + half) * frame, (b - wanted + half - 1) * frame
        x = np.r_[x[:i], x[i:i+frame] * (1 - fade) + x[j:j+frame] * fade, x[j+frame:]]
    return x


def band(x, lo, hi):
    return signal.sosfilt(signal.butter(2, [lo, hi], fs=RATE, btype='bandpass', output='sos'), x)


def master(raw, key):
    x = pace(signal.resample_poly(raw, 80, 147), spoken(key))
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


def render(tts, style, key):
    for attempt in range(8):
        try:
            return master(record(tts, style, key, attempt), key)
        except MissingPause as error:
            print('Riprovo, manca la pausa al', error, flush=True)
    raise MissingPause(key)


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
        audio = render(tts, style, key)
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
