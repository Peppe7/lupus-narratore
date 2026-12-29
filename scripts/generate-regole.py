"""Genera il promemoria delle regole concordate, scaricabile dalle regole dell'app.

Uso: python3 scripts/generate-regole.py   (richiede reportlab e i font DejaVu)
Scrive public/regole-lupus.pdf
"""
from pathlib import Path

from reportlab.lib.colors import HexColor, white
from reportlab.lib.utils import simpleSplit
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas

OUT = Path(__file__).resolve().parent.parent / 'public/regole-lupus.pdf'
FONTS = Path('/usr/share/fonts/truetype/dejavu')
W, HEADER, LEFT, TEXT, RIGHT = 510, 103, 21, 61, 486
NIGHT, MOON, RUST, INK, LINE = map(HexColor, ('#15243b', '#ffcc81', '#a44223', '#26384f', '#d6dde5'))

RULES = [
    ('Guaritrice e trasformazioni',
     'Chi risorge riprende il ruolo della sua carta. Fanno eccezione il Lupetto e il Mitomane, che tornano con il ruolo '
     'che avevano alla morte. Chi era Lupo resta Lupo. Il Mitomane conserva la prima scelta, anche se è diventato '
     'Veggente o è rimasto senza poteri.'),
    ('Chi diventa Fantasma',
     'Nessuno è Fantasma all’inizio. Lo diventano i primi tre che escono dal gioco, di notte o al voto, e agiscono dalla '
     'notte dopo. Conservano carta e fazione. Se un Fantasma torna in vita, il suo posto va a chi esce dopo, non a chi '
     'era già fuori.'),
    ('Fantasma e voto finale',
     'Se all’alba restano tre giocatori o meno, lo spavento è sospeso. Tutti i vivi possono votare, anche al ballottaggio.'),
    ('Lupi morti online',
     'Con Narratore Remoto o Automatico, un Lupo morto vede sulla sua carta tutti i Lupi, anche quelli che si '
     'trasformano dopo la sua morte. Non partecipa alla caccia.'),
    ('Gufo e Truccavoti',
     'Se la persona indicata dal Gufo non ottiene la maggioranza, va al ballottaggio anche se un altro l’ha raggiunta. '
     'Il Truccavoti scambia i voti solo se entrambi i prescelti sono al ballottaggio.'),
    ('Scudo, Criceto e Cupido',
     'Lo Scudo blocca il morso e impedisce la trasformazione del Lupetto. Non salva il Criceto dallo sguardo del '
     'Veggente né chi muore per il legame di Cupido.'),
    ('Mitomane veggente e falsa traccia',
     'Il Mitomane diventato Veggente ha gli stessi privilegi del Veggente originale. Una falsa traccia piazzata su uno '
     'dei due si consuma senza effetto.'),
    ('Fantasma e monete',
     'In modalità Party, chi è spaventato vota sul potere da acquistare e su chi lo riceve. Salta il voto per '
     'l’eliminazione e il ballottaggio.'),
    ('Partita in stallo',
     'Al terzo giorno consecutivo senza morti né risurrezioni, il primo voto richiede ancora la maggioranza. Se nessuno '
     'o una sola persona riceve voti, vanno al ballottaggio tutti i vivi. Se il Gufo ha indicato un altro vivo, contro '
     'l’unica persona votata si sfidano solo in due. Se l’unico nome è quello del Gufo, va da solo ed esce. Al '
     'ballottaggio esce il più votato dopo gli scambi. In parità si sorteggia tra i primi, anche a zero voti. Le '
     'trasformazioni segrete non interrompono il conto.'),
]

for name in ('DejaVuSans', 'DejaVuSans-Bold', 'DejaVuSerif-Bold'):
    pdfmetrics.registerFont(TTFont(name, str(FONTS / f'{name}.ttf')))

blocks = [(title, simpleSplit(text, 'DejaVuSans', 14, RIGHT - TEXT)) for title, text in RULES]
height = HEADER + 22 + sum(45 + 19 * len(lines) for _, lines in blocks)

# invariant: stesso testo, stesso file.
c = Canvas(str(OUT), pagesize=(W, height), invariant=True, lang='it')
c.setTitle(f'Lupus | Le {len(RULES)} regole concordate')


def write(x, y, text, font, size, color):
    c.setFillColor(color)
    c.setFont(font, size)
    c.drawString(x, y, text)


c.setFillColor(NIGHT)
c.rect(0, height - HEADER, W, HEADER, stroke=0, fill=1)
write(23, height - 27, 'L U P U S    /    T U T T I   I   R U O L I', 'DejaVuSans-Bold', 11, MOON)
write(22, height - 61, f'Le {len(RULES)} regole concordate', 'DejaVuSerif-Bold', 25, white)
write(23, height - 85, 'Promemoria per il gruppo e per chi narra', 'DejaVuSans', 14, white)
for x, y, color in ((464, 50, MOON), (474, 43, NIGHT)):
    c.setFillColor(color)
    c.circle(x, height - y, 21, stroke=0, fill=1)

y = height - 134
for i, (title, lines) in enumerate(blocks, 1):
    write(LEFT, y, f'{i:02}', 'DejaVuSans-Bold', 15, RUST)
    write(TEXT, y, title, 'DejaVuSans-Bold', 16, NIGHT)
    for line in lines:
        y -= 19
        write(TEXT, y, line, 'DejaVuSans', 14, INK)
    if i < len(blocks):
        c.setStrokeColor(LINE)
        c.line(LEFT, y - 15, RIGHT, y - 15)
    y -= 45
c.save()
