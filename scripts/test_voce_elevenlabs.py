"""Prove dello script ElevenLabs contro un server finto su questo computer: nessuna chiamata vera, nessun credito.

  python -m unittest scripts/test_voce_elevenlabs.py
"""
import contextlib
import importlib.util
import io
import json
import os
import shutil
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('voce', ROOT / 'scripts/generate-voce-elevenlabs.py')
voce = importlib.util.module_from_spec(spec)
spec.loader.exec_module(voce)

KEY = 'chiave-di-prova'
PHRASES = [*[k for k in voce.SAMPLE if not k.startswith('nome:')], 'Qualcuno.', 'Le monete sono sparite.', 'stessa fazione.']
NAMES = ['Nicole', 'Aicha', 'Jacopo', 'Hassan', 'Jasmine', 'Ada', 'Giocatore|2']


def speech(text, seed):
    """Un suono grave con attacchi e pause, lungo quanto il testo."""
    n = int(voce.RATE * (.35 + .06 * len(text)))
    t = np.arange(n) / voce.RATE
    wave = sum(np.sin(2 * np.pi * 95 * k * t + seed % 7) / k for k in range(1, 12)) * (.55 + .45 * np.sin(2 * np.pi * 4 * t)) * .12
    silence = np.zeros(int(.2 * voce.RATE))
    return (np.r_[silence, wave, silence] * 32767).astype('<i2').tobytes()


class Eleven:
    """Quel che serve di ElevenLabs, con i guasti che si vogliono."""

    def __init__(self):
        self.used, self.limit, self.tier = 100, 10000, 'free'
        self.voice = {'name': 'Lupus - Basso profondo', 'category': 'generated', 'is_owner': True}
        self.rates = {'eleven_v4': 1, 'eleven_v4_turbo': .5}
        self.languages = [{'language_id': 'it'}, {'language_id': 'en'}]
        self.real = 1
        # Quello vero aggiorna il saldo in ritardo.
        self.late, self.debt = False, 0
        self.fail = []
        self.asked = []
        fake = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_):
                pass

            def send(self, status, body, kind='application/json', **headers):
                data = body if isinstance(body, bytes) else json.dumps(body).encode()
                self.send_response(status)
                for k, v in ({'content-type': kind, 'content-length': str(len(data))} | headers).items():
                    self.send_header(k, v)
                self.end_headers()
                self.wfile.write(data)

            def do_GET(self):
                if self.headers['xi-api-key'] != KEY:
                    return self.send(401, {'detail': {'status': 'invalid_api_key', 'message': f"chiave {self.headers['xi-api-key']}"}})
                if self.path == '/v1/user/subscription':
                    return self.send(200, {'tier': fake.tier, 'character_count': int(fake.used), 'character_limit': fake.limit})
                if self.path == '/v1/models':
                    return self.send(200, [{'model_id': m, 'can_do_text_to_speech': True, 'languages': fake.languages, 'model_rates': {'character_cost_multiplier': r}} for m, r in fake.rates.items()])
                self.send(200, fake.voice)

            def do_POST(self):
                body = json.loads(self.rfile.read(int(self.headers['content-length'])))
                if fake.fail:
                    status = fake.fail.pop(0)
                    if status == 'persa':
                        self.close_connection = True
                        return self.connection.close()
                    return self.send(status, {'detail': {'status': 'guasto', 'message': KEY}})
                fake.asked.append((self.path, body))
                cost = len(body['text']) * fake.rates[body['model_id']] * fake.real
                fake.debt += cost
                if not fake.late:
                    fake.used, fake.debt = fake.used + fake.debt, 0
                self.send(200, speech(body['text'], body['seed']), 'audio/pcm', **{'character-cost': str(int(cost)), 'request-id': 'r'})

        self.server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.url = f'http://127.0.0.1:{self.server.server_port}'


class Prova(unittest.TestCase):
    def setUp(self):
        self.dir = Path(tempfile.mkdtemp(prefix='voce-'))
        self.addCleanup(shutil.rmtree, self.dir)
        for f in ('scripts/voce-elevenlabs.json', 'scripts/voce-pronunce-elevenlabs.json'):
            (self.dir / f).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy(ROOT / f, self.dir / f)
        (self.dir / 'scripts/voce-nomi.txt').write_text(' '.join(NAMES) + '\n', encoding='utf8')
        (self.dir / 'online/voce').mkdir(parents=True)
        (self.dir / 'src/online/client').mkdir(parents=True)
        self.p = voce.Project(self.dir)
        self.p.state.mkdir()
        self.p.texts.write_text(json.dumps(PHRASES), encoding='utf8')
        # La voce di prima: senza una delle frasi, come le tre battute mai registrate.
        self.old = [voce.clip_id(k) for k in self.p.catalog(False) if k != 'Le monete sono sparite.']
        for c in self.old:
            (self.p.voices / f'{c}.m4a').write_bytes(b'prima ' + c.encode())
        self.p.index.write_text(json.dumps(sorted(self.old)) + '\n')
        self.p.durations.write_text(json.dumps({c: 1000 for c in sorted(self.old)}, indent=2) + '\n')
        self.p.version.write_text('{ "versione": 7 }\n')
        self.api = Eleven()
        self.addCleanup(self.api.server.server_close)
        self.addCleanup(self.api.server.shutdown)
        env = {'ELEVENLABS_API_KEY': KEY, 'ELEVENLABS_API_URL': self.api.url, 'VOCE_ATTESA': '0.01', 'NO_PROXY': '127.0.0.1'}
        for k, v in env.items():
            self.addCleanup(os.environ.update if k in os.environ else (lambda d: [os.environ.pop(x, None) for x in d]), {k: os.environ.get(k, '')})
            os.environ[k] = v

    def run_it(self, *args, ok=True):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = voce.main(['--radice', str(self.dir), '--testi-pronti', *map(str, args)])
        self.assertEqual(code == 0, ok, out.getvalue())
        self.assertNotIn(KEY, out.getvalue())
        return out.getvalue()

    def live(self):
        return {f.relative_to(self.dir).as_posix(): f.read_bytes() for f in [*self.p.voices.iterdir(), self.p.index, self.p.durations, self.p.version]}

    def test_senza_conferma_non_si_spende(self):
        before = self.live()
        for args in (['stima'], ['prova'], ['genera', '--max-crediti', 500], ['verifica'], ['controlla']):
            self.run_it(*args)
        self.assertEqual((self.api.asked, self.api.used, self.live()), ([], 100, before))
        del os.environ['ELEVENLABS_API_KEY']
        self.assertIn('ELEVENLABS_API_KEY', self.run_it('verifica', ok=False))

    def test_la_chiave_va_solo_a_elevenlabs(self):
        for url in ('https://example.com', 'http://api.elevenlabs.io', 'http://127.0.0.1.example.com:80'):
            os.environ['ELEVENLABS_API_URL'] = url
            self.run_it('verifica', ok=False)
        os.environ['ELEVENLABS_API_URL'] = self.api.url
        os.environ['ELEVENLABS_API_KEY'] = 'segreto-sbagliato'
        self.assertNotIn('segreto-sbagliato', self.run_it('verifica', ok=False))

    def test_verifica_dice_perche_non_si_puo(self):
        self.api.voice['category'] = 'professional'
        self.assertIn('Voice Design', self.run_it('verifica', ok=False))
        self.api.voice['category'] = 'generated'
        self.api.languages = [{'language_id': 'en'}]
        self.assertIn('italiano', self.run_it('verifica', ok=False))
        del self.api.rates['eleven_v4_turbo']
        self.assertIn('non è fra i modelli', self.run_it('genera', '--max-crediti', 500, '--conferma', ok=False))
        self.assertEqual(self.api.asked, [])

    def test_la_prova_sta_nel_tetto_e_si_riusa(self):
        before = self.live()
        self.run_it('prova', '--conferma')
        self.assertLessEqual(self.api.used - 100, voce.SAMPLE_LIMIT)
        self.assertEqual(len(self.api.asked), 10)
        page = (self.p.state / 'prova/ascolto.html').read_text(encoding='utf8')
        self.assertIn('bugia', page)
        self.assertTrue((self.p.state / 'prova/eleven_v4_turbo-montata.m4a').exists())
        self.run_it('prova', '--conferma')
        self.assertEqual(len(self.api.asked), 10)
        # Altre impostazioni non riaprono il tetto.
        config = json.loads((self.dir / 'scripts/voce-elevenlabs.json').read_text())
        (self.dir / 'scripts/voce-elevenlabs.json').write_text(json.dumps(config | {'voice_settings': {'stability': .4}}))
        self.assertIn('tetto', self.run_it('prova', '--conferma', ok=False))
        (self.dir / 'scripts/voce-elevenlabs.json').write_text(json.dumps(config))
        self.run_it('genera', '--max-crediti', 500, '--conferma')
        texts = [b['text'] for _, b in self.api.asked if b['model_id'] == 'eleven_v4_turbo']
        self.assertEqual(len(texts), len(set(texts)))
        self.assertEqual(self.live(), before)

    def test_prova_senza_v4_e_con_tariffa_piena(self):
        del self.api.rates['eleven_v4']
        self.assertIn('saltato', self.run_it('prova', '--conferma'))
        self.assertEqual({b['model_id'] for _, b in self.api.asked}, {'eleven_v4_turbo'})

    def test_tariffa_piena_ferma_la_prova_prima_di_spendere(self):
        self.api.rates['eleven_v4_turbo'] = 1
        self.assertIn('tetto', self.run_it('prova', '--conferma', ok=False))
        self.assertEqual(self.api.asked, [])

    def test_si_ferma_al_tetto_e_riprende(self):
        self.run_it('genera', '--max-crediti', 60, '--conferma')
        first = len(self.api.asked)
        self.assertLessEqual(self.api.used - 100, 60)
        self.run_it('genera', '--max-crediti', 500, '--conferma')
        self.assertGreater(len(self.api.asked), first)
        texts = [b['text'] for _, b in self.api.asked]
        self.assertEqual(sorted(texts), sorted(self.p.spoken(k) for k in PHRASES))

    def test_saldo_insufficiente(self):
        self.api.limit = 130
        self.run_it('genera', '--max-crediti', 500, '--conferma')
        self.assertLessEqual(self.api.used, 130)

    def test_se_costa_piu_del_previsto_si_ferma_subito(self):
        self.api.real = 4
        self.assertIn('mi fermo', self.run_it('genera', '--max-crediti', 500, '--conferma', ok=False))
        self.assertEqual(len(self.api.asked), 1)

    def test_si_ferma_anche_se_il_saldo_e_in_ritardo(self):
        self.api.real, self.api.late = 4, True
        self.assertIn('mi fermo', self.run_it('genera', '--max-crediti', 500, '--conferma', ok=False))
        self.assertEqual((len(self.api.asked), self.api.used), (1, 100))

    def test_il_ritardo_del_giro_prima_non_sembra_un_rincaro(self):
        self.api.late = True
        self.run_it('genera', '--solo', 'frasi', '--max-crediti', 500, '--conferma')
        self.assertEqual(self.api.used, 100)
        self.api.late = False
        self.run_it('genera', '--solo', 'nomi', '--max-crediti', 500, '--conferma')
        self.assertEqual(len(self.api.asked), len(PHRASES) + len(NAMES))

    def test_guasti(self):
        self.api.fail = [429, 503, 'persa']
        self.run_it('genera', '--max-crediti', 500, '--conferma')
        self.assertEqual(len(self.api.asked), len(PHRASES))
        for status in (400, 401, 402, 422):
            self.api.fail = [status]
            asked = len(self.api.asked)
            self.run_it('genera', '--solo', 'nomi', '--max-crediti', 500, '--conferma', ok=False)
            self.assertEqual(len(self.api.asked), asked)
        self.assertFalse((self.p.state / 'in-corso').exists())

    def test_nomi_scelti_prima_degli_altri(self):
        self.run_it('genera', '--solo', 'nomi', '--nomi', 'jacopo, giocatore 2', '--max-crediti', 50, '--conferma')
        self.assertEqual({b['text'] for _, b in self.api.asked}, {'Jacopo.', 'Giocatore due.'})
        self.assertIn('Tiziana', self.run_it('genera', '--nomi', 'Tiziana', '--max-crediti', 50, ok=False).title())
        self.run_it('genera', '--nomi', 'Tiziana, De Luca', '--aggiungi', '--max-crediti', 50, '--conferma')
        self.assertIn('Tiziana De|Luca', self.p.names.read_text(encoding='utf8'))
        self.run_it('genera', '--solo', 'nomi', '--max-crediti', 500, '--conferma')
        self.assertEqual(len(self.api.asked), len(NAMES) + 2)

    def test_testi_e_contesto(self):
        p = self.p
        self.assertEqual(p.request('L’equipaggio ha eliminato…', 'eleven_v4_turbo')['text'], 'L’equipaggio ha eliminato')
        self.assertTrue(p.request('L’equipaggio ha eliminato…', 'eleven_v4_turbo')['next_text'])
        self.assertTrue(p.request('nome:ada', 'eleven_v4_turbo')['previous_text'])
        self.assertEqual(p.request('nome:ada', 'eleven_v4_turbo')['language_code'], 'it')
        mark = p.fingerprint(p.request('nome:nicole', 'eleven_v4_turbo'))
        p.spelling['parole']['nicole'] = 'Nicòl'
        self.assertEqual(p.spoken('nome:nicole'), 'Nicòl.')
        self.assertNotEqual(mark, p.fingerprint(p.request('nome:nicole', 'eleven_v4_turbo')))
        self.assertEqual(p.spoken('Buonanotte Cupido.'), 'Buonanotte Cupido.')

    def test_rifare_e_scegliere(self):
        self.run_it('genera', '--max-crediti', 500, '--conferma')
        code = voce.clip_id('Qualcuno.')
        self.run_it('genera', '--rifai', code, '--max-crediti', 20, '--conferma')
        ledger = voce.Ledger(self.p)
        self.assertEqual(ledger.take('Qualcuno.', 'eleven_v4_turbo'), 1)
        self.run_it('scegli', code, 0)
        self.assertEqual(voce.Ledger(self.p).take('Qualcuno.', 'eleven_v4_turbo'), 0)
        self.run_it('scegli', code, 5, ok=False)

    def test_audio(self):
        x, notes = voce.master(speech('Una frase di prova abbastanza lunga.', 1))
        self.assertEqual(notes, [])
        self.assertAlmostEqual(voce.loudness(x), voce.LOUDNESS, delta=.5)
        self.assertLessEqual(abs(x).max(), voce.CEILING + 1e-6)
        # Il ritmo non cambia: si tolgono solo i silenzi ai bordi.
        self.assertAlmostEqual(len(x) / voce.RATE, .35 + .06 * 36, delta=.15)
        spiky = np.zeros(voce.RATE)
        spiky[::4000] = 1.6
        self.assertLessEqual(abs(voce.limit(spiky)).max(), voce.CEILING + 1e-6)
        with self.assertRaises(voce.Stop):
            voce.master(bytes(voce.RATE))
        # La frequenza resta la stessa: nessuna alterazione dell'intonazione.
        raw = np.frombuffer(speech('Una frase di prova abbastanza lunga.', 1), '<i2')
        def pitch(y):
            return np.argmax(abs(np.fft.rfft(y, 2 ** 17))) * voce.RATE / 2 ** 17
        self.assertAlmostEqual(pitch(raw), pitch(x), delta=.5)

    def test_pubblica_e_ripristina(self):
        before = self.live()
        self.run_it('pubblica', '--conferma', ok=False)
        self.run_it('genera', '--max-crediti', 500, '--conferma')
        self.assertIn('Mancano 7 nomi', self.run_it('pubblica', '--conferma', ok=False))
        self.run_it('pubblica', '--nomi-mancanti', 'telefono')
        self.assertEqual(self.live(), before)
        self.run_it('genera', '--solo', 'nomi', '--nomi', 'ada', '--max-crediti', 50, '--conferma')
        self.run_it('pubblica', '--nomi-mancanti', 'precedenti', '--conferma')
        index = json.loads(self.p.index.read_text())
        durations = json.loads(self.p.durations.read_text())
        self.assertEqual(set(index), set(durations))
        self.assertEqual(set(index), {f.stem for f in self.p.voices.iterdir()})
        self.assertEqual(len(index), len(PHRASES) + len(NAMES))
        self.assertEqual(self.p.version.read_text(), '{ "versione": 8 }\n')
        jacopo = f"{voce.clip_id('nome:jacopo')}.m4a"
        self.assertTrue((self.p.voices / jacopo).read_bytes().startswith(b'prima'))
        code = voce.clip_id('Qualcuno.')
        real = voce.decode(voce.ffmpeg(), self.p.voices / f'{code}.m4a')
        self.assertAlmostEqual(len(real) / voce.RATE * 1000, durations[code], delta=60)
        self.assertIn(voce.TITLE.encode(), (self.p.voices / f'{code}.m4a').read_bytes())
        # Senza cambiamenti la versione resta quella; tornando indietro va avanti lo stesso.
        self.assertIn('8 → 8', self.run_it('pubblica', '--nomi-mancanti', 'precedenti'))
        first = sorted((self.p.state / 'backup').glob('voce-7-*.zip'))[0]
        self.run_it('ripristina', first, '--conferma')
        after = self.live()
        self.assertEqual(json.loads(after.pop('src/online/voce-versione.json'))['versione'], 9)
        before.pop('src/online/voce-versione.json')
        self.assertEqual(after, before)

    def test_una_sostituzione_interrotta_rimette_tutto(self):
        before = self.live()
        real = voce.write_text
        voce.write_text = lambda path, text: (_ for _ in ()).throw(OSError('disco pieno')) if path == self.p.durations else real(path, text)
        self.addCleanup(setattr, voce, 'write_text', real)
        with self.assertRaises(OSError):
            voce.swap(self.p, {'00000000': b'x'}, ['00000000'], {'00000000': 1}, 8)
        self.assertEqual(self.live(), before)
        self.assertEqual([f.name for f in (self.dir / 'online').iterdir()], ['voce'])

    def test_copia_rovinata(self):
        with contextlib.redirect_stdout(io.StringIO()):
            path = voce.backup(self.p)
        data = path.read_bytes()
        path.write_bytes(data.replace(b'prima ', b'dopo! ', 1))
        self.assertNotEqual(path.read_bytes(), data)
        with contextlib.redirect_stdout(io.StringIO()), self.assertRaises(Exception):
            voce.read_backup(path)


if __name__ == '__main__':
    unittest.main()
