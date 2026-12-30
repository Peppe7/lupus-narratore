"""Registra la voce del narratore con ElevenLabs e la pubblica al posto di quella attuale.

  python scripts/generate-voce-elevenlabs.py stima                                      niente rete
  python scripts/generate-voce-elevenlabs.py verifica                                   legge voce, modelli e saldo: non genera
  python scripts/generate-voce-elevenlabs.py prova --conferma                           confronto, al massimo 150 crediti
  python scripts/generate-voce-elevenlabs.py genera --max-crediti 7300 --conferma       le frasi del narratore
  python scripts/generate-voce-elevenlabs.py genera --solo nomi --nomi "Marco, Giulia" --max-crediti 50 --conferma
  python scripts/generate-voce-elevenlabs.py genera --solo nomi --max-crediti 2500 --conferma
  python scripts/generate-voce-elevenlabs.py controlla                                  cosa manca, cosa riascoltare
  python scripts/generate-voce-elevenlabs.py pubblica --conferma                        copia di sicurezza e sostituzione
  python scripts/generate-voce-elevenlabs.py ripristina --conferma                      torna alla voce di prima

La chiave si legge solo da ELEVENLABS_API_KEY. Senza --conferma `prova` e `genera` mostrano il piano e non spendono.
Ogni registrazione pagata resta in .voce-elevenlabs (fuori da git) e non si paga due volte: si rifà solo se cambiano
testo, voce, modello o impostazioni. Servono numpy e FFmpeg (nel PATH o da imageio-ffmpeg); Node per l'elenco dei testi.
"""
import argparse
import contextlib
import hashlib
import html
import json
import math
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import zipfile
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, wait
from pathlib import Path

RATE = 24000
API = 'https://api.elevenlabs.io'
SAMPLE_LIMIT = 150
# Volume delle registrazioni di prima, su cui è tarata la musica, e picchi che non distorcono nemmeno insieme (scripts/qa/mix.mjs).
LOUDNESS, CEILING = -19.5, 0.63
# Da aumentare se cambia `master`: gli M4A si rifanno dalle registrazioni già pagate.
TREATMENT = f'2 {LOUDNESS} {CEILING}'
# Con il piano gratuito ElevenLabs va citato nel titolo: sta in ogni file, come nel menu audio (VOICE_TITLE in sounds.ts).
TITLE = 'Voce del narratore · elevenlabs.io'
NUMBERS = 'zero uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici'.split()
# Quattro frasi e cinque nomi; la frase con «bugia» anche con v4. L'equipaggio e Nicole si ascoltano montati, come in partita.
SAMPLE = ['Ripensate all’ultima bugia che avete sentito oggi.',
          'Le ultime luci di Azkaban si spengono da sole. Chiudete gli occhi.',
          'Buonanotte Cupido.', 'L’equipaggio ha eliminato…',
          'nome:nicole', 'nome:aicha', 'nome:jacopo', 'nome:hassan', 'nome:jasmine']
COMPARED = SAMPLE[:1]
# Come JOIN e JOINED_LEVEL in src/online/voice-text.ts.
MOUNTED = ('L’equipaggio ha eliminato…', 'nome:nicole', .03, .56)


class Stop(Exception):
    """Un motivo per fermarsi, da mostrare senza traccia."""


def clip_id(text):
    h = 0x811C9DC5
    for c in text:
        h = ((h ^ ord(c)) * 0x01000193) & 0xFFFFFFFF
    return f'{h:08x}'


def is_name(key):
    return key.startswith('nome:')


def read_json(path):
    return json.loads(path.read_text(encoding='utf8'))


def write_text(path, text):
    """Scrive tutto o niente, con gli stessi a capo su ogni sistema."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.name + '.tmp')
    temp.write_bytes(text.encode('utf8'))
    os.replace(temp, path)


# ---------------- Progetto e testi ----------------


class Project:
    def __init__(self, root, state=None):
        self.root = Path(root).resolve()
        self.voices = self.root / 'online/voce'
        self.index = self.root / 'src/online/client/voce.json'
        self.durations = self.root / 'src/online/durations.json'
        self.version = self.root / 'src/online/voce-versione.json'
        self.names = self.root / 'scripts/voce-nomi.txt'
        self.state = Path(state).resolve() if state else self.root / '.voce-elevenlabs'
        self.raw = self.state / 'grezzi'
        self.ready = self.state / 'm4a'
        self.log = self.state / 'registro.jsonl'
        self.texts = self.state / 'testi.json'
        self.config = read_json(self.root / 'scripts/voce-elevenlabs.json')
        self.spelling = read_json(self.root / 'scripts/voce-pronunce-elevenlabs.json')

    def export_texts(self):
        """L'elenco lo scrive il test `voce`, dalle stesse funzioni che compongono le frasi in partita."""
        npx = shutil.which('npx')
        if not npx or not (self.root / 'node_modules').exists():
            raise Stop('Per l’elenco dei testi servono Node e `npm ci`.')
        self.state.mkdir(parents=True, exist_ok=True)
        done = subprocess.run([npx, 'vitest', 'run', 'src/online/__tests__/voce.test.ts'], cwd=self.root,
                              env={k: v for k, v in os.environ.items() if k != 'ELEVENLABS_API_KEY'} | {'VOCE': str(self.texts)},
                              capture_output=True, text=True, encoding='utf8', errors='replace')
        if done.returncode:
            raise Stop('L’elenco dei testi non è riuscito:\n' + done.stdout[-1500:])

    def name_keys(self):
        return list(dict.fromkeys('nome:' + n.lower().replace('|', ' ') for n in self.names.read_text(encoding='utf8').split()))

    def catalog(self, refresh=True):
        """Prima tutte le frasi, poi i nomi: è anche l'ordine in cui si registrano."""
        if refresh:
            self.export_texts()
        keys = list(dict.fromkeys(read_json(self.texts) + self.name_keys()))
        if len({clip_id(k) for k in keys}) != len(keys):
            raise Stop('Due testi con lo stesso id.')
        return keys

    def spoken(self, key):
        """Il testo da inviare. Un pezzo che continua con un nome resta senza punto, così l'intonazione non si chiude."""
        texts = {k.lower(): v for k, v in self.spelling['testi'].items()}
        if key.lower() in texts:
            return texts[key.lower()]
        text = key.removeprefix('nome:')
        if is_name(key):
            text = re.sub(r'(^|[ -])(\w)', lambda m: m[1] + m[2].upper(), text)
        text = re.sub(r'\b(giocatore) (\d+)', lambda m: f'{m[1]} {NUMBERS[int(m[2])]}' if int(m[2]) < len(NUMBERS) else m[0], text, flags=re.I)
        for word, fix in self.spelling['parole'].items():
            text = re.sub(rf'(?<!\w){re.escape(word)}(?!\w)', lambda _: fix, text, flags=re.I)
        if text.endswith('…'):
            return text[:-1].rstrip(' :,')
        return text if text[-1] in '?!.' else text + '.'

    def context(self, key):
        """Quello che in partita viene prima o dopo: guida l'intonazione e non si sente."""
        if not self.config['contesto']:
            return {}
        if is_name(key):
            return {'previous_text': 'Il villaggio ha eliminato'}
        around = {}
        if key.endswith('…'):
            around['next_text'] = ' Marco.'
        if key[0].islower():
            around['previous_text'] = 'Marco e Giulia:' if key in ('stessa fazione.', 'fazioni diverse.') else 'Marco,'
        return around

    def request(self, key, model, take=0):
        body = {'text': self.spoken(key), 'model_id': model, 'seed': (int(clip_id(key), 16) + take) % 2 ** 32} | self.context(key)
        if model != 'eleven_multilingual_v2':
            body['language_code'] = self.config['lingua']
        if self.config['voice_settings']:
            body['voice_settings'] = self.config['voice_settings']
        return body

    def fingerprint(self, body):
        source = json.dumps([self.config['voice_id'], f'pcm_{RATE}', body], sort_keys=True, ensure_ascii=False)
        return hashlib.sha256(source.encode('utf8')).hexdigest()[:32]


class Ledger:
    """Il registro delle registrazioni pagate: una riga ciascuna, solo in aggiunta, così un'interruzione non perde niente."""

    def __init__(self, project):
        self.p = project
        self.lock = threading.Lock()
        self.lines = [json.loads(line) for line in project.log.read_text(encoding='utf8').splitlines() if line.strip()] if project.log.exists() else []
        self.paid = {line['impronta']: line for line in self.lines if line['tipo'] == 'clip'}

    def add(self, line):
        with self.lock:
            self.p.state.mkdir(parents=True, exist_ok=True)
            with self.p.log.open('a', encoding='utf8', newline='\n') as f:
                f.write(json.dumps(line, ensure_ascii=False) + '\n')
                f.flush()
                os.fsync(f.fileno())
            self.lines.append(line)
            if line['tipo'] == 'clip':
                self.paid[line['impronta']] = line

    def used(self, seen):
        """I crediti usati davvero: il saldo si aggiorna in ritardo, e può non contare ancora l'ultima mezz'ora."""
        recent, best = time.time() - 1800, seen
        for i, line in enumerate(self.lines):
            if line['tipo'] == 'saldo' and line['ora'] > recent:
                best = max(best, line['usati'] + sum(float(x.get('costo_dichiarato') or 0) for x in self.lines[i:] if x['tipo'] == 'clip'))
        return best

    def pcm(self, mark):
        return self.p.raw / f'{mark}.pcm'

    def has(self, mark):
        return mark in self.paid and self.pcm(mark).exists() and self.pcm(mark).stat().st_size == self.paid[mark]['byte']

    def take(self, key, model):
        """La versione scelta di una frase: l'ultima rifatta, o quella indicata con `scegli`."""
        code, take = clip_id(key), 0
        for line in self.lines:
            if line.get('id') == code and line.get('modello') == model:
                take = line['versione']
        return take

    def next_take(self, key, model):
        code = clip_id(key)
        return 1 + max((x['versione'] for x in self.lines if x.get('id') == code and x.get('modello') == model), default=-1)

    def current(self, key, model):
        """L'impronta della registrazione da usare, se è stata pagata ed è ancora sul disco."""
        mark = self.p.fingerprint(self.p.request(key, model, self.take(key, model)))
        return mark if self.has(mark) else None


# ---------------- ElevenLabs ----------------


class Lost(Stop):
    """Due risposte perse per strada: possono essere state pagate lo stesso."""


class ApiError(Stop):
    def __init__(self, status, detail):
        super().__init__(f'ElevenLabs risponde {status}: {detail}')
        self.status = status


class NoRedirect(urllib.request.HTTPRedirectHandler):
    """La chiave non segue mai un rinvio a un altro indirizzo."""

    def redirect_request(self, *_):
        return None


class Client:
    def __init__(self):
        self.base = os.environ.get('ELEVENLABS_API_URL', API).rstrip('/')
        if self.base != API and not re.fullmatch(r'http://(127\.0\.0\.1|localhost):\d+', self.base):
            raise Stop('ELEVENLABS_API_URL serve solo per le prove su questo computer.')
        self.key = os.environ.get('ELEVENLABS_API_KEY', '').strip()
        if not self.key:
            raise Stop('Manca la chiave: imposta la variabile d’ambiente ELEVENLABS_API_KEY.')
        self.opener = urllib.request.build_opener(NoRedirect)

    def call(self, path, body=None):
        data = None if body is None else json.dumps(body, ensure_ascii=False).encode('utf8')
        request = urllib.request.Request(self.base + path, data, {'xi-api-key': self.key, 'content-type': 'application/json', 'user-agent': 'voce-narratore/1'})
        try:
            with self.opener.open(request, timeout=90) as r:
                return r.read(), r.headers
        except urllib.error.HTTPError as e:
            detail = e.read(2000).decode('utf8', 'replace').replace(self.key, '***')
            with contextlib.suppress(ValueError, KeyError, TypeError, AttributeError):
                found = json.loads(detail)['detail']
                detail = found if isinstance(found, str) else f"{found.get('status') or found.get('code', '')} {found.get('message', '')}".strip()
            raise ApiError(e.code, detail) from None

    def get(self, path):
        return json.loads(self.call(path)[0])

    def speak(self, voice, body, tries=5):
        """Riprova solo quello che è passeggero. Se la risposta si perde per strada può essere già stata pagata: una volta sola."""
        lost = 0
        for attempt in range(tries):
            try:
                audio, headers = self.call(f'/v1/text-to-speech/{voice}?output_format=pcm_{RATE}', body)
                if 'json' in headers.get('content-type', '') or len(audio) % 2 or len(audio) < RATE // 5:
                    raise Stop('ElevenLabs non ha mandato un audio valido.')
                return audio, headers, lost
            except ApiError as e:
                if e.status != 429 and e.status < 500 or attempt == tries - 1:
                    raise
            except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
                lost += 1
                if lost > 1 or attempt == tries - 1:
                    raise Lost(f'La rete non risponde: {getattr(e, "reason", e)}') from None
            time.sleep(min(20, 2 ** attempt) * float(os.environ.get('VOCE_ATTESA', 1)))
        raise Stop('Troppi tentativi.')


class Account:
    """Voce, modelli e saldo, letti senza generare niente."""

    def __init__(self, client, config):
        self.client, self.config = client, config
        self.refresh()
        self.models = {m['model_id']: m for m in client.get('/v1/models')}
        self.voice = client.get(f"/v1/voices/{config['voice_id']}")

    def refresh(self):
        s = self.client.get('/v1/user/subscription')
        self.tier, self.used, self.limit = s['tier'], s['character_count'], s['character_limit']
        return self.used

    @property
    def left(self):
        return max(0, self.limit - self.used)

    def rate(self, model):
        rates = self.models.get(model, {}).get('model_rates') or {}
        if rates.get('character_cost_multiplier') is None:
            return self.config['tariffe_previste'].get(model, 1)
        return rates['character_cost_multiplier'] * (rates.get('cost_discount_multiplier') or 1)

    def problems(self, model):
        out = []
        m = self.models.get(model)
        if not m:
            out.append(f'{model} non è fra i modelli di questo account')
        else:
            if m.get('can_do_text_to_speech') is False:
                out.append(f'{model} non fa sintesi vocale')
            languages = [x.get('language_id') for x in m.get('languages') or []]
            if languages and self.config['lingua'] not in languages:
                out.append(f'{model} non elenca l’italiano')
            if m.get('requires_alpha_access'):
                out.append(f'{model} richiede un accesso riservato')
        tiers = self.voice.get('available_for_tiers') or []
        if tiers and self.tier not in tiers:
            out.append(f'la voce non è disponibile per il piano {self.tier}')
        if self.tier == 'free' and (self.voice.get('is_owner') is False or self.voice.get('category') not in ('generated', 'premade')):
            out.append('con il piano gratuito l’API accetta solo voci proprie create con Voice Design')
        return out

    def report(self, models):
        v = self.voice
        print(f"Voce      {v.get('name')} · categoria {v.get('category')} · tua: {({True: 'sì', False: 'no'}).get(v.get('is_owner'), 'non dichiarato')}")
        if v.get('name') != self.config['nome']:
            print(f"          attenzione: mi aspettavo «{self.config['nome']}»")
        if v.get('settings'):
            print('          impostazioni salvate:', ', '.join(f'{k}={x}' for k, x in v['settings'].items() if x is not None))
        print(f'Saldo     {self.left} crediti su {self.limit} · piano {self.tier}')
        for model in models:
            bad = self.problems(model)
            print(f"{model:17} {'NO: ' + '; '.join(bad) if bad else 'compatibile'} · {self.rate(model):g} crediti per carattere")


# ---------------- Costi e generazione ----------------


def price(text, rate):
    """Prudente: come se ogni richiesta fosse arrotondata per eccesso."""
    return math.ceil(len(text) * rate - 1e-9)


def plan(project, ledger, jobs):
    """Toglie quello che è già stato pagato."""
    out = []
    for key, model, take in jobs:
        body = project.request(key, model, take)
        mark = project.fingerprint(body)
        if not ledger.has(mark):
            out.append({'key': key, 'model': model, 'take': take, 'body': body, 'mark': mark})
    return out


def generate(project, ledger, account, todo, cap, parallel, rates, command):
    """Registra finché il tetto lo permette. Se ElevenLabs conta più della stima ci si ferma."""
    project.raw.mkdir(parents=True, exist_ok=True)
    start = ledger.used(account.used)
    ledger.add({'tipo': 'saldo', 'usati': start, 'ora': time.time()})
    cap = min(cap, max(0, account.limit - start))
    state = {'spent': 0, 'declared': 0, 'done': 0, 'check': 1}
    guard = threading.Lock()

    def one(job, cost):
        try:
            audio, headers, lost = account.client.speak(project.config['voice_id'], job['body'])
        except Lost:
            ledger.add({'tipo': 'persa', 'chiave': job['key'], 'crediti_stimati': 2 * cost, 'comando': command})
            raise
        temp = ledger.pcm(job['mark']).with_suffix('.tmp')
        temp.write_bytes(audio)
        os.replace(temp, ledger.pcm(job['mark']))
        ledger.add({'tipo': 'clip', 'id': clip_id(job['key']), 'chiave': job['key'], 'testo': job['body']['text'], 'modello': job['model'],
                    'versione': job['take'], 'impronta': job['mark'], 'byte': len(audio), 'sha256': hashlib.sha256(audio).hexdigest(),
                    'crediti_stimati': cost * (1 + lost), 'comando': command, 'costo_dichiarato': headers.get('character-cost'), 'richiesta': headers.get('request-id'),
                    'quando': time.strftime('%Y-%m-%dT%H:%M:%S')})
        with guard:
            state['done'] += 1
            state['spent'] += cost * lost
            with contextlib.suppress(TypeError, ValueError):
                state['declared'] += float(headers.get('character-cost'))
            if state['done'] % 25 == 0:
                print(f"  {state['done']} / {len(todo)}", flush=True)

    def real():
        """Se costa più del previsto ci si ferma. Il saldo si aggiorna in ritardo: conta anche il costo dichiarato in ogni risposta."""
        used = max(account.refresh() - start, state['declared'])
        if used > state['spent'] * 1.05 + 5:
            raise Stop(f"Costa {used:g} crediti invece di {state['spent']}: mi fermo.")
        return used

    queue, running, skipped, error = list(todo), set(), 0, None
    with ThreadPoolExecutor(parallel) as pool:
        while queue or running:
            # La prima da sola: se qualcosa non va, si perde una registrazione e non un gruppo.
            width = 1 if not state['done'] else parallel
            while queue and not error and len(running) < width:
                job = queue.pop(0)
                cost = price(job['body']['text'], rates[job['model']])
                if state['spent'] + cost > cap:
                    skipped += 1
                    continue
                with guard:
                    state['spent'] += cost
                running.add(pool.submit(one, job, cost))
            if not running:
                break
            finished, running = wait(running, return_when=FIRST_COMPLETED)
            for f in finished:
                error = error or f.exception()
            if not error and state['done'] >= state['check']:
                state['check'] = state['done'] + 20
                try:
                    real()
                except Stop as e:
                    error = e
    with contextlib.suppress(Stop):
        account.refresh()
    print(f"Registrate {state['done']} su {len(todo)} · stima {state['spent']} crediti · dichiarati {state['declared']:g} · saldo {account.left} (si aggiorna in ritardo)")
    if skipped and not error:
        print(f'Fermo al tetto: {skipped} registrazioni restano da fare. Rilancia lo stesso comando per continuare.')
    if error:
        raise error if isinstance(error, Stop) else Stop(f'{type(error).__name__}: {error}')


# ---------------- Audio ----------------


def ffmpeg():
    found = shutil.which('ffmpeg')
    if found:
        return found
    try:
        from imageio_ffmpeg import get_ffmpeg_exe
    except ImportError:
        raise Stop('Serve FFmpeg nel PATH, oppure: python -m pip install imageio-ffmpeg') from None
    return get_ffmpeg_exe()


def loudness(x):
    """Volume percepito integrato in LUFS (BS.1770), anche per un nome solo."""
    import numpy as np
    n = max(len(x), int(.4 * RATE))
    size = 2 ** math.ceil(math.log2(n + RATE // 10))
    z = np.exp(-2j * np.pi * np.fft.rfftfreq(size, 1 / RATE) / 48000)
    shelf = (1.53512485958697 - 2.69169618940638 * z + 1.19839281085285 * z ** 2) / (1 - 1.69065929318241 * z + .73248077421585 * z ** 2)
    high = (1 - 2 * z + z ** 2) / (1 - 1.99004745483398 * z + .99007225036621 * z ** 2)
    y = np.fft.irfft(np.fft.rfft(x, size) * shelf * high, size)[:n]
    step, total = RATE // 10, np.r_[0, np.cumsum(y ** 2)]
    power = np.array([total[i + 4 * step] - total[i] for i in range(0, n - 4 * step + 1, step)]) / (4 * step)
    def db(p):
        return -.691 + 10 * np.log10(np.maximum(p, 1e-12))
    loud = power[db(power) > -70]
    if not len(loud):
        return -120.
    return float(db(np.mean(loud[db(loud) > db(np.mean(loud)) - 10])))


def limit(x):
    """Tiene i picchi sotto il tetto con un guadagno che scende e risale piano, senza tagliare l'onda."""
    import numpy as np
    need = np.minimum(1, CEILING / np.maximum(abs(x), 1e-9))
    if need.min() >= 1:
        return x
    w = RATE // 200
    held = np.lib.stride_tricks.sliding_window_view(np.pad(need, (2 * w, 2 * w), constant_values=1), 2 * w + 1).min(axis=1)
    return x * np.convolve(held, np.ones(2 * w + 1) / (2 * w + 1), 'valid')


def master(pcm):
    """Toglie i silenzi ai bordi, accorcia le pause smisurate e porta il volume a quello di sempre. Intonazione e ritmo non si toccano."""
    import numpy as np
    x = np.frombuffer(pcm, '<i2').astype(np.float64) / 32768
    x -= x.mean()
    frame = RATE // 100
    level = np.sqrt(np.mean(x[:len(x) // frame * frame].reshape(-1, frame) ** 2, axis=1))
    floor = max(np.percentile(level, 95) * 10 ** (-45 / 20), 1e-4)
    active = np.flatnonzero(level > floor)
    if not len(active) or level.max() < 1e-3:
        raise Stop('Registrazione muta')
    notes = []
    if level[-3:].max() > np.percentile(level, 95) * .25:
        notes.append('finale troncato')
    first, last = max(0, active[0] - 4), min(len(level), active[-1] + 9)
    x, level = x[first * frame:last * frame], level[first:last]
    quiet = np.diff(np.r_[0, (level <= floor).astype(int), 0])
    for a, b in reversed(list(zip(np.flatnonzero(quiet == 1), np.flatnonzero(quiet == -1)))):
        if a > 4 and b < len(level) - 9 and b - a > 95:
            notes.append(f'pausa di {(b - a) / 100:.1f} s accorciata')
            i, j = (a + 37) * frame, (b - 37) * frame
            fade = np.linspace(0, 1, frame)
            x = np.r_[x[:i], x[i:i + frame] * (1 - fade) + x[j:j + frame] * fade, x[j + frame:]]
    x = limit(x * 10 ** ((LOUDNESS - loudness(x)) / 20))
    x[:120] *= np.linspace(0, 1, 120)
    x[-360:] *= np.linspace(1, 0, 360)
    return x.astype('<f4'), notes


def encode(tool, x, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_name(path.stem + '.tmp.m4a')
    subprocess.run([tool, '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-i', '-', '-map_metadata', '-1',
                    '-metadata', f'title={TITLE}', '-c:a', 'aac', '-b:a', '64k', '-movflags', '+faststart', str(temp)], input=x.tobytes(), check=True)
    os.replace(temp, path)


def decode(tool, path):
    import numpy as np
    out = subprocess.run([tool, '-v', 'error', '-i', str(path), '-f', 'f32le', '-ar', str(RATE), '-ac', '1', '-'], capture_output=True, check=True)
    return np.frombuffer(out.stdout, '<f4')


def mount(project, ledger, keys, model):
    """Prepara gli M4A dalle registrazioni pagate. La scheda accanto dice da quale impronta vengono: si rifà solo ciò che cambia."""
    tool = ffmpeg()
    card_path = project.ready / 'scheda.json'
    card = read_json(card_path) if card_path.exists() else {}
    fresh = {}

    def one(key):
        mark = ledger.current(key, model)
        code = clip_id(key)
        path = project.ready / f'{code}.m4a'
        old = card.get(code)
        if not mark:
            return
        if old and old['impronta'] == mark and old.get('trattamento') == TREATMENT and path.exists() and hashlib.sha256(path.read_bytes()).hexdigest() == old['sha256']:
            fresh[code] = old
            return
        x, notes = master(ledger.pcm(mark).read_bytes())
        encode(tool, x, path)
        back = decode(tool, path)
        fresh[code] = {'chiave': key, 'impronta': mark, 'trattamento': TREATMENT, 'ms': round(1000 * len(x) / RATE), 'ms_file': round(1000 * len(back) / RATE),
                       'lufs': round(loudness(back), 1), 'picco': round(float(abs(back).max()), 3), 'note': notes,
                       'sha256': hashlib.sha256(path.read_bytes()).hexdigest()}

    with ThreadPoolExecutor(min(4, os.cpu_count() or 1)) as pool:
        list(pool.map(one, keys))
    if fresh:
        write_text(card_path, json.dumps(card | fresh, ensure_ascii=False, indent=1) + '\n')
    return fresh


def doubts(card):
    """Da rifare o riascoltare: i difetti misurabili, e chi parla molto più veloce o lento degli altri."""
    import numpy as np
    bad = {}
    for names in (False, True):
        group = {c: r for c, r in card.items() if is_name(r['chiave']) == names}
        if not group:
            continue
        pace = {c: r['ms'] / (len(r['chiave'].removeprefix('nome:')) + 4) for c, r in group.items()}
        usual = float(np.median(list(pace.values())))
        for c, r in group.items():
            why = list(r['note'])
            if abs(r['ms'] - r['ms_file']) > 60:
                why.append('durata del file diversa')
            if abs(r['lufs'] - LOUDNESS) > 2:
                why.append(f"volume {r['lufs']}")
            if r['picco'] >= .99:
                why.append('picco al limite')
            if not .45 < pace[c] / usual < 2.2:
                why.append(f"dura {r['ms'] / 1000:.1f} s")
            if why:
                bad[c] = why
    return bad


# ---------------- Copia di sicurezza, pubblicazione, ripristino ----------------


def live_files(project):
    out = {f'online/voce/{f.name}': f for f in sorted(project.voices.glob('*.m4a'))}
    return out | {str(f.relative_to(project.root).as_posix()): f for f in (project.index, project.durations, project.version)}


def backup(project):
    """Tutta la voce in uso in un archivio con le impronte dei file, riletto prima di fidarsi."""
    folder = project.state / 'backup'
    folder.mkdir(parents=True, exist_ok=True)
    stamp = time.strftime('%Y%m%d-%H%M%S')
    path = folder / f"voce-{read_json(project.version)['versione']}-{stamp}.zip"
    for n in range(1, 100):
        if not path.exists():
            break
        path = folder / f"voce-{read_json(project.version)['versione']}-{stamp}-{n}.zip"
    files = live_files(project)
    sums = {name: hashlib.sha256(f.read_bytes()).hexdigest() for name, f in files.items()}
    temp = path.with_suffix('.tmp')
    with zipfile.ZipFile(temp, 'w', zipfile.ZIP_STORED) as z:
        for name, f in files.items():
            z.write(f, name)
        z.writestr('impronte.json', json.dumps(sums, indent=1))
    os.replace(temp, path)
    read_backup(path)
    print(f'Copia di sicurezza: {path} ({len(files)} file)')
    return path


def read_backup(path):
    """Il contenuto dell'archivio, solo se è intero e contiene soltanto file della voce."""
    with zipfile.ZipFile(path) as z:
        sums = json.loads(z.read('impronte.json'))
        files = {name: z.read(name) for name in sums}
    allowed = re.compile(r'online/voce/[0-9a-f]{8}\.m4a|src/online/(client/voce|durations|voce-versione)\.json')
    for name, data in files.items():
        if not allowed.fullmatch(name) or hashlib.sha256(data).hexdigest() != sums[name]:
            raise Stop(f'Copia di sicurezza rovinata: {name}')
    return files


def swap(project, sounds, index, durations, version):
    """Sostituisce la voce tutta insieme; se qualcosa va storto rimette quella di prima."""
    fresh, old = project.voices.with_name('voce.nuova'), project.voices.with_name('voce.prima')
    for folder in (fresh, old):
        if folder.exists():
            raise Stop(f'C’è una sostituzione interrotta: controlla {folder} prima di continuare.')
    before = {f: f.read_bytes() for f in (project.index, project.durations, project.version)}
    fresh.mkdir()
    try:
        for code, data in sounds.items():
            (fresh / f'{code}.m4a').write_bytes(data)
        os.replace(project.voices, old)
        os.replace(fresh, project.voices)
        write_text(project.index, json.dumps(sorted(index)) + '\n')
        write_text(project.durations, json.dumps({c: durations[c] for c in sorted(index)}, indent=2) + '\n')
        write_text(project.version, json.dumps({'versione': version})[:-1].replace('{', '{ ') + ' }\n')
    except BaseException:
        if old.exists():
            if project.voices.exists():
                shutil.rmtree(project.voices)
            os.replace(old, project.voices)
        if fresh.exists():
            shutil.rmtree(fresh)
        for f, data in before.items():
            f.write_bytes(data)
        raise
    shutil.rmtree(old)


def next_version(project, sounds):
    """La versione cambia solo se cambia un file che i telefoni possono già avere."""
    version = read_json(project.version)['versione']
    changed = any((f := project.voices / f'{c}.m4a').exists() and f.read_bytes() != data for c, data in sounds.items())
    return version + changed


# ---------------- Comandi ----------------


def choose(project, args, keys):
    """Cosa registrare: le frasi, i nomi indicati prima degli altri, o tutto in quest'ordine."""
    phrases = [k for k in keys if not is_name(k)]
    names = [k for k in keys if is_name(k)]
    listed = [n for n in re.split(r'[,;\n]', args.nomi or '') if n.strip()]
    if args.file_nomi:
        listed += [n for n in Path(args.file_nomi).read_text(encoding='utf-8-sig').splitlines() if n.strip()]
    wanted = list(dict.fromkeys('nome:' + ' '.join(n.lower().split()) for n in listed))
    unknown = [k for k in wanted if k not in names]
    if unknown and not args.aggiungi:
        raise Stop('Nomi non in elenco: ' + ', '.join(k[5:] for k in unknown) + '. Con --aggiungi si scrivono in scripts/voce-nomi.txt.')
    if unknown:
        for k in unknown:
            if not re.fullmatch(r"[^\W_]+(?:['’ -][^\W_]+)*", k[5:]):
                raise Stop(f'Nome non valido: {k[5:]}')
        text = project.names.read_text(encoding='utf8').rstrip('\n')
        if args.conferma:
            write_text(project.names, text + '\n' + ' '.join(k[5:].title().replace(' ', '|') for k in unknown) + '\n')
    if args.rifai:
        found = {clip_id(k): k for k in keys} | {k.lower(): k for k in keys} | {k[5:]: k for k in names}
        missing = [r for r in args.rifai if r not in found and r.lower() not in found]
        if missing:
            raise Stop('Non trovo: ' + ', '.join(missing))
        return [found.get(r) or found[r.lower()] for r in args.rifai]
    if wanted:
        return (phrases if args.solo == 'tutto' else []) + wanted
    return {'frasi': phrases, 'nomi': names, 'tutto': phrases + names}[args.solo]


def show_plan(todo, rates, label):
    cost = sum(price(j['body']['text'], rates[j['model']]) for j in todo)
    chars = sum(len(j['body']['text']) for j in todo)
    print(f'{label}: {len(todo)} registrazioni da fare, {chars} caratteri, al massimo {cost} crediti')
    return cost


def cmd_stima(project, args):
    keys, ledger, rates = project.catalog(not args.testi_pronti), Ledger(project), project.config['tariffe_previste']
    groups = [('Frasi del narratore', [k for k in keys if not is_name(k)]), ('Nomi', [k for k in keys if is_name(k)]), ('Totale', keys)]
    print(f"{'':20} {'clip':>5} {'caratteri':>10}" + ''.join(f'{m:>18}' for m in rates))
    for label, group in groups:
        texts = [project.spoken(k) for k in group]
        print(f'{label:20} {len(group):5} {sum(map(len, texts)):10}' + ''.join(f"{f'{sum(map(len, texts)) * r:g}-{sum(price(t, r) for t in texts)}':>18}" for r in rates.values()))
    model = args.modello or project.config['model_id']
    show_plan(plan(project, ledger, [(k, model, ledger.take(k, model)) for k in keys]), rates, f'Ancora da pagare con {model}')
    print('Tariffe previste: quelle vere le legge `verifica`.')


def cmd_verifica(project, args):
    account = Account(Client(), project.config)
    account.report(project.config['tariffe_previste'])
    bad = account.problems(project.config['model_id'])
    if bad:
        raise Stop('Non si può generare: ' + '; '.join(bad))
    print('Tutto pronto. Nessuna registrazione generata.')


def cmd_prova(project, args):
    model, other = project.config['model_id'], 'eleven_v4'
    ledger = Ledger(project)
    keys = project.catalog(not args.testi_pronti)
    lost = [k for k in SAMPLE if k not in keys]
    if lost:
        raise Stop('Il campione cita testi che non esistono più: ' + ', '.join(lost))
    client = Client() if args.conferma else None
    account = Account(client, project.config) if client else None
    jobs = [(k, model, 0) for k in SAMPLE]
    if account:
        models = [model, other]
        account.report(models)
        if account.problems(model):
            raise Stop('Non si può generare: ' + '; '.join(account.problems(model)))
        rates = {m: account.rate(m) for m in models}
        compare = not account.problems(other)
        if not compare:
            print(f'Confronto con {other} saltato: non compatibile.')
    else:
        rates, compare = project.config['tariffe_previste'], True
    if compare and other != model:
        jobs = [(k, other, 0) for k in COMPARED] + jobs
    todo = plan(project, ledger, jobs)
    cost = show_plan(todo, rates, 'Prova')
    # Il tetto vale per tutte le prove insieme, anche rilanciandole con altre impostazioni.
    already = sum(line['crediti_stimati'] for line in ledger.lines if line.get('comando') == 'prova')
    if cost + already > SAMPLE_LIMIT:
        raise Stop(f'La prova arriverebbe a {cost + already} crediti: il tetto è {SAMPLE_LIMIT}.')
    for j in todo:
        print(f"  {j['model']:17} {j['body']['text']}")
    if not args.conferma:
        print('Niente è stato generato. Per farlo: aggiungi --conferma.')
        return
    if todo:
        generate(project, ledger, account, todo, SAMPLE_LIMIT - already, 1, rates, 'prova')
    page = listen(project, ledger, [(m, [k for k, x, _ in jobs if x == m]) for m in dict.fromkeys(m for _, m, _ in jobs)], 'prova')
    print(f'Da ascoltare: {page}')


def cmd_genera(project, args):
    model = args.modello or project.config['model_id']
    ledger = Ledger(project)
    keys = choose(project, args, project.catalog(not args.testi_pronti))
    jobs = [(k, model, ledger.next_take(k, model) if args.rifai else ledger.take(k, model)) for k in keys]
    todo = plan(project, ledger, jobs)
    if args.max_crediti < 1:
        raise Stop('--max-crediti deve essere almeno 1.')
    if not args.conferma:
        show_plan(todo, project.config['tariffe_previste'] | ({} if model in project.config['tariffe_previste'] else {model: 1}), 'Piano')
        print(f'Tetto {args.max_crediti} crediti. Niente è stato generato. Per farlo: aggiungi --conferma.')
        return
    account = Account(Client(), project.config)
    account.report([model])
    if account.problems(model):
        raise Stop('Non si può generare: ' + '; '.join(account.problems(model)))
    rates = {model: account.rate(model)}
    show_plan(todo, rates, 'Piano')
    if todo:
        generate(project, ledger, account, todo, args.max_crediti, args.paralleli, rates, 'genera')


def cmd_scegli(project, args):
    model = args.modello or project.config['model_id']
    ledger = Ledger(project)
    keys = {clip_id(k): k for k in project.catalog(not args.testi_pronti)}
    if args.id not in keys:
        raise Stop('Id sconosciuto.')
    if not ledger.has(project.fingerprint(project.request(keys[args.id], model, args.versione))):
        raise Stop('Quella versione non è stata registrata.')
    ledger.add({'tipo': 'scelta', 'id': args.id, 'modello': model, 'versione': args.versione})
    print(f'«{keys[args.id]}»: si usa la versione {args.versione}.')


def listen(project, ledger, groups, name):
    """Una pagina locale con le registrazioni nuove accanto a quelle in uso."""
    import numpy as np
    tool, folder, rows = ffmpeg(), project.state / name, []
    hard = set(project.spelling['da_ascoltare'])
    for model, keys in groups:
        rows.append(f'<h2>{html.escape(model)}</h2>')
        sounds = {}
        for key in keys:
            mark = ledger.current(key, model)
            if not mark:
                continue
            x, notes = master(ledger.pcm(mark).read_bytes())
            sounds[key] = x
            code = clip_id(key)
            encode(tool, x, folder / f'{model}-{code}.m4a')
            old = project.voices / f'{code}.m4a'
            before = f'<audio controls preload="none" src="{os.path.relpath(old, folder).replace(os.sep, "/")}"></audio>' if old.exists() else ''
            star = ' *' if any(re.search(rf'(?<!\w){re.escape(w)}(?!\w)', key, re.I) for w in hard) else ''
            rows.append(f'<p><b>{html.escape(key.removeprefix("nome:"))}</b>{star} <small>{code} {html.escape("; ".join(notes))}</small><br>'
                        f'nuova <audio controls preload="none" src="{model}-{code}.m4a"></audio> attuale {before}</p>')
        start, end, overlap, level = MOUNTED
        if name == 'prova' and start in sounds and end in sounds:
            at = len(sounds[start]) - int(overlap * RATE)
            joined = np.zeros(at + len(sounds[end]), '<f4')
            joined[:len(sounds[start])] = sounds[start]
            joined[at:] += sounds[end] * level
            encode(tool, joined, folder / f'{model}-montata.m4a')
            rows.append(f'<p><b>Frase e nome montati, come in partita</b><br><audio controls src="{model}-montata.m4a"></audio></p>')
    write_text(folder / 'ascolto.html', '<!doctype html><html lang="it"><meta charset="utf-8"><title>Voce del narratore</title>'
               '<style>body{font:16px system-ui;max-width:60rem;margin:2rem auto;padding:0 1rem}audio{vertical-align:middle;height:2rem}</style>'
               '<h1>Voce del narratore</h1><p>* pronuncia da controllare</p>' + '\n'.join(rows))
    return folder / 'ascolto.html'


def cmd_ascolto(project, args):
    model, ledger = args.modello or project.config['model_id'], Ledger(project)
    print('Da ascoltare:', listen(project, ledger, [(model, project.catalog(not args.testi_pronti))], 'ascolto'))


def review(project, args):
    model, ledger = args.modello or project.config['model_id'], Ledger(project)
    keys = project.catalog(not args.testi_pronti)
    card = mount(project, ledger, keys, model)
    missing = [k for k in keys if clip_id(k) not in card]
    phrases = [k for k in missing if not is_name(k)]
    print(f'Pronte {len(card)} su {len(keys)} · mancano {len(phrases)} frasi e {len(missing) - len(phrases)} nomi')
    return keys, card, phrases, [k for k in missing if is_name(k)]


def cmd_controlla(project, args):
    _, card, phrases, names = review(project, args)
    for k in phrases[:20]:
        print('  manca', clip_id(k), k)
    if names:
        print('  nomi mancanti:', ', '.join(k[5:] for k in names[:30]) + ('…' if len(names) > 30 else ''))
    for code, why in doubts(card).items():
        print('  da riascoltare', code, card[code]['chiave'], '·', '; '.join(why))


def cmd_pubblica(project, args):
    keys, card, phrases, names = review(project, args)
    if phrases:
        raise Stop('Le frasi devono esserci tutte: due voci diverse nella stessa partita non si pubblicano.')
    if names and not args.nomi_mancanti:
        raise Stop(f'Mancano {len(names)} nomi. Con --nomi-mancanti telefono li legge la voce del telefono, con --nomi-mancanti precedenti resta la voce di prima.')
    broken = [c for c, r in card.items() if abs(r['ms'] - r['ms_file']) > 60 or r['picco'] >= .99]
    if broken:
        raise Stop('Registrazioni difettose: ' + ', '.join(broken))
    sounds = {c: (project.ready / f'{c}.m4a').read_bytes() for c in card}
    durations = {c: r['ms'] for c, r in card.items()}
    if args.nomi_mancanti == 'precedenti':
        known = read_json(project.durations)
        for c in map(clip_id, names):
            if c in known and (project.voices / f'{c}.m4a').exists():
                sounds[c], durations[c] = (project.voices / f'{c}.m4a').read_bytes(), known[c]
    version = next_version(project, sounds)
    print(f"Da pubblicare {len(sounds)} registrazioni, {sum(durations.values()) / 60000:.1f} minuti, versione {read_json(project.version)['versione']} → {version}")
    if not args.conferma:
        print('Niente è stato sostituito. Per farlo: aggiungi --conferma.')
        return
    backup(project)
    swap(project, sounds, list(sounds), durations, version)
    print('Voce sostituita. Adesso: npm test, npm run build, npm run build:online, node scripts/qa/risorse.mjs, node scripts/qa/mix.mjs')


def cmd_backup(project, args):
    backup(project)


def cmd_ripristina(project, args):
    found = sorted((project.state / 'backup').glob('*.zip'), key=lambda f: f.stat().st_mtime_ns)
    path = Path(args.archivio) if args.archivio else found[-1] if found else None
    if not path or not path.exists():
        raise Stop('Nessuna copia di sicurezza.')
    files = read_backup(path)
    sounds = {Path(n).stem: data for n, data in files.items() if n.endswith('.m4a')}
    index = json.loads(files['src/online/client/voce.json'])
    durations = json.loads(files['src/online/durations.json'])
    if set(index) != set(sounds) or not set(index) <= set(durations):
        raise Stop('Copia di sicurezza incompleta.')
    # Mai indietro: un telefono può avere già in memoria i file di quel numero.
    version = next_version(project, sounds)
    print(f'{path.name}: {len(sounds)} registrazioni, versione → {version}')
    if not args.conferma:
        print('Niente è stato sostituito. Per farlo: aggiungi --conferma.')
        return
    backup(project)
    swap(project, sounds, index, durations, version)
    print('Voce di prima ripristinata.')


@contextlib.contextmanager
def only_one(project):
    """Due esecuzioni insieme pagherebbero due volte."""
    project.state.mkdir(parents=True, exist_ok=True)
    path = project.state / 'in-corso'
    try:
        os.close(os.open(path, os.O_CREAT | os.O_EXCL))
    except FileExistsError:
        raise Stop(f'Un’altra esecuzione è in corso. Se non è vero, elimina {path}') from None
    try:
        yield
    finally:
        path.unlink(missing_ok=True)


def main(argv=None):
    for stream in (sys.stdout, sys.stderr):
        with contextlib.suppress(AttributeError, ValueError):
            stream.reconfigure(encoding='utf8')
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--radice', default=Path(__file__).resolve().parents[1], help=argparse.SUPPRESS)
    parser.add_argument('--stato', help='Cartella delle registrazioni pagate (di norma .voce-elevenlabs)')
    parser.add_argument('--testi-pronti', action='store_true', help='Usa l’elenco dei testi già estratto, senza Node')
    commands = parser.add_subparsers(dest='comando', required=True)
    for name, run in (('stima', cmd_stima), ('verifica', cmd_verifica), ('prova', cmd_prova), ('genera', cmd_genera), ('scegli', cmd_scegli),
                      ('ascolto', cmd_ascolto), ('controlla', cmd_controlla), ('backup', cmd_backup), ('pubblica', cmd_pubblica), ('ripristina', cmd_ripristina)):
        c = commands.add_parser(name)
        c.set_defaults(run=run)
        if name in ('prova', 'genera', 'pubblica', 'ripristina'):
            c.add_argument('--conferma', action='store_true')
        if name in ('stima', 'genera', 'scegli', 'ascolto', 'controlla', 'pubblica'):
            c.add_argument('--modello')
        if name == 'genera':
            c.add_argument('--solo', choices=('frasi', 'nomi', 'tutto'), default='frasi')
            c.add_argument('--nomi', help='Solo questi nomi, separati da virgole')
            c.add_argument('--file-nomi', help='Solo i nomi di questo file, uno per riga')
            c.add_argument('--aggiungi', action='store_true', help='Aggiunge all’elenco i nomi che non ci sono')
            c.add_argument('--rifai', nargs='+', metavar='ID', help='Registra un’altra versione di queste frasi')
            c.add_argument('--max-crediti', type=int, required=True)
            c.add_argument('--paralleli', type=int, choices=(1, 2, 3, 4), default=2)
        if name == 'scegli':
            c.add_argument('id')
            c.add_argument('versione', type=int)
        if name == 'pubblica':
            c.add_argument('--nomi-mancanti', choices=('telefono', 'precedenti'))
        if name == 'ripristina':
            c.add_argument('archivio', nargs='?')
    args = parser.parse_args(argv)
    try:
        project = Project(args.radice, args.stato)
        with only_one(project):
            args.run(project, args)
    except Stop as e:
        print(f'Fermo: {e}', file=sys.stderr)
        return 1
    except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
        print(f'Fermo: ElevenLabs non si raggiunge ({getattr(e, "reason", e)})', file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main())
