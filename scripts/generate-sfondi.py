"""Genera gli sfondi del gioco online (paesaggio notturno, alba, notte di sangue).

Uso: python3 scripts/generate-sfondi.py   (richiede numpy e Pillow)
Scrive src/online/client/sfondi/<tema>-<largo|alto>.webp
"""
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

OUT = Path(__file__).resolve().parent.parent / 'src/online/client/sfondi'

MOODS = {
    'notte': dict(top=(6, 12, 34), low=(44, 66, 116), haze=(66, 92, 146), orb=(238, 243, 255), glow=(120, 150, 215),
                  cloud=(150, 172, 220), dark=(5, 8, 20), win=(255, 186, 92), winp=.8, stars=1, orbr=.062, rim=(120, 150, 210)),
    'giorno': dict(top=(108, 140, 178), low=(255, 206, 142), haze=(244, 198, 152), orb=(255, 250, 226), glow=(255, 214, 140),
                   cloud=(255, 236, 208), dark=(74, 50, 48), win=(255, 224, 160), winp=.15, stars=0, orbr=.05, rim=(255, 214, 160)),
    'sangue': dict(top=(20, 3, 8), low=(112, 26, 22), haze=(120, 34, 28), orb=(255, 120, 84), glow=(200, 50, 32),
                   cloud=(190, 70, 54), dark=(14, 2, 5), win=(255, 96, 50), winp=.35, stars=.4, orbr=.085, rim=(220, 80, 60)),
}


def fbm(rng, w, h, sx, sy, octaves=6):
    out = np.zeros((h, w), np.float32)
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        gw, gh = max(2, int(sx * 2**o)) + 3, max(2, int(sy * 2**o)) + 3
        g = Image.fromarray(rng.random((gh, gw), dtype=np.float32))
        out += amp * np.asarray(g.resize((w, h), Image.BICUBIC))
        tot += amp
        amp *= 0.5
    out /= tot
    return (out - out.min()) / (out.max() - out.min())


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(img, color, mask):
    return img + (np.array(color, np.float32) - img) * mask[..., None]


def conifer(d, x, base, h, rng):
    w = h * rng.uniform(.30, .42)
    n = max(6, int(h / 9))
    left, right = [], []
    for i in range(n):
        t = i / n
        y = base - h + h * .95 * t
        half = w / 2 * (t**.85)
        left += [(x - half * rng.uniform(.82, 1.12), y + h / n * .9), (x - half * .55, y + h / n * .75)]
        right += [(x + half * rng.uniform(.82, 1.12), y + h / n * .9), (x + half * .55, y + h / n * .75)]
    d.polygon([(x, base - h)] + right + [(x + w * .05, base + 4), (x - w * .05, base + 4)] + left[::-1], fill=255)


def render(w, h, mood, seed=11):
    c = MOODS[mood]
    rng = np.random.default_rng(seed)
    wide = w > h
    u = h if wide else w * 1.25          # unità di misura della scena
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    img = np.zeros((h, w, 3), np.float32) + np.array(c['top'], np.float32)
    horizon = h * (.66 if wide else .74)
    img = mix(img, c['low'], smooth(0, horizon, yy) ** 1.5)

    ox, oy = (w * .78, h * .2) if wide else (w * .74, h * .235)
    r = u * c['orbr']
    dist = np.hypot(xx - ox, yy - oy)
    if c['stars']:
        n = int(w * h / 5200)
        st = np.zeros((h, w), np.float32)
        st[rng.integers(0, int(horizon * .8), n), rng.integers(0, w, n)] = rng.random(n) ** 3
        st = np.asarray(Image.fromarray((st * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(.8)), np.float32) / 255 * 4
        img = mix(img, (235, 240, 255), np.clip(st, 0, 1) * c['stars'] * (1 - smooth(0, horizon, yy)))
    img = mix(img, c['glow'], .62 * np.exp(-dist / (u * .16)) + .22 * np.exp(-dist / (u * .5)))
    tex = fbm(rng, w, h, w / r * .9, h / r * .9, 5)
    disc = smooth(r + 1.6, r - 1.6, dist)
    img = mix(img, np.array(c['orb']), disc)
    if mood != 'giorno':
        img = img * (1 - (disc * smooth(.42, .75, tex) * .24)[..., None])

    # nuvole: più luminose vicino alla luna
    cl = fbm(rng, w, h, 3.2 * w / u, 7, 7)
    cl2 = fbm(rng, w, h, 5 * w / u, 13, 6)
    dens = smooth(.46, .82, cl * .7 + cl2 * .3) * smooth(horizon, horizon * .55, yy)
    light = .16 + .84 * np.exp(-dist / (u * .34))
    shade = np.array(c['top'], np.float32) * .8
    edge = np.clip(dens * (1 - dens) * 4, 0, 1)
    img = mix(img, shade, dens * .5)
    img = mix(img, c['cloud'], edge * light * .62)

    # montagne in prospettiva aerea
    x = np.arange(w)
    for i, (base, amp, freq) in enumerate([(.50, .17, 2.6), (.58, .13, 3.6), (.66, .09, 5)]):
        ridge = fbm(rng, w, 1, freq * w / u, 1, 8)[0]
        off = 0 if wide else .09
        top = h * (base + off) - u * amp * (ridge - .35)
        mask = smooth(-1, 1, yy - top[None, :])
        k = .74 - .23 * i
        col = np.array(c['dark'], np.float32) * (1 - k) + np.array(c['haze'], np.float32) * k
        rock = fbm(rng, w, h, 9 * w / u, 16, 6)
        body = np.zeros_like(img) + col * (.78 + .4 * rock[..., None])
        snow = smooth(u * .10, 0, yy - top[None, :]) * smooth(.45, .7, rock) * (.5 - .16 * i)
        body = mix(body, c['rim'], np.clip(snow, 0, 1))
        body = mix(body, c['haze'], smooth(0, u * .26, yy - top[None, :]) * (.72 - .12 * i))
        img += (body - img) * mask[..., None]

    def paint(maskimg, col, blur=.6):
        nonlocal img
        m = np.asarray(maskimg.filter(ImageFilter.GaussianBlur(blur)), np.float32) / 255
        img = mix(img, col, m)
        return m

    def fog(y, height, strength):
        nonlocal img
        f = fbm(rng, w, h, 3 * w / u, 9, 6)
        band = np.exp(-((yy - y) / height) ** 2)
        img = mix(img, c['haze'], np.clip(band * (.35 + .9 * f) * strength, 0, .95))

    dark, haze = np.array(c['dark'], np.float32), np.array(c['haze'], np.float32)
    ground = h * (.735 if wide else .80)

    for depth, k, size, step in [(-.035, .42, .085, .013), (.0, .26, .12, .018)]:
        m = Image.new('L', (w, h))
        d = ImageDraw.Draw(m)
        line = fbm(rng, w, 1, 4 * w / u, 1, 5)[0]
        px = 0.0
        while px < w:
            yb = ground + u * depth + u * .05 * line[int(px)]
            conifer(d, px, yb, u * size * rng.uniform(.6, 1.15), rng)
            px += u * step * rng.uniform(.6, 1.5)
        d.polygon([(0, h)] + [(int(i), float(ground + u * depth + u * .05 * line[i])) for i in range(0, w, 8)] + [(w, h)], fill=255)
        paint(m, dark * (1 - k) + haze * k)
        fog(ground + u * (depth + .03), u * .05, .5)

    # villaggio sulla collina
    m, roofs, wins = (Image.new('L', (w, h)) for _ in range(3))
    d, dr, dw = ImageDraw.Draw(m), ImageDraw.Draw(roofs), ImageDraw.Draw(wins)
    cx = w * .5
    span = u * .95 if wide else w * .72

    def hill(px):
        return ground + u * .075 - u * .075 * np.exp(-((px - cx) / (span * .62)) ** 2)

    def window(x0, y0, ww, hh):
        if rng.random() < c['winp']:
            dw.rectangle([x0, y0, x0 + ww, y0 + hh], fill=int(rng.uniform(150, 255)))

    houses = []
    for row, scale in [(0, .72), (1, 1.0)]:
        px = cx - span * (.42 if row == 0 else .60)
        end = cx + span * (.42 if row == 0 else .60)
        while px < end:
            hw = u * rng.uniform(.04, .066) * scale
            houses.append((px, hw, u * rng.uniform(.035, .06) * scale, u * rng.uniform(.035, .055) * scale, row))
            px += hw * rng.uniform(.86, 1.25)
    for px, hw, hh, rh, row in houses:
        gy = hill(px + hw / 2) - (u * .035 if row == 0 else 0)
        a, b = px, px + hw
        d.rectangle([a, gy - hh, b, gy + u * .08], fill=255)
        ov = hw * .09
        d.polygon([(a - ov, gy - hh + 2), ((a + b) / 2, gy - hh - rh), (b + ov, gy - hh + 2)], fill=255)
        dr.line([((a + b) / 2, gy - hh - rh), (b + ov, gy - hh + 2)], fill=200, width=max(1, int(u / 700)))
        if rng.random() < .6:
            chx = a + hw * .22
            d.rectangle([chx, gy - hh - rh * .95, chx + hw * .11, gy - hh], fill=255)
        s = u * .0062 * (.8 if row == 0 else 1)
        for q in (.24, .62):
            window(a + hw * q, gy - hh * .72, s, s * 1.5)
            window(a + hw * q, gy - hh * .22, s, s * 1.5)
        window((a + b) / 2 - s * .4, gy - hh - rh * .38, s * .8, s * 1.2)
    # campanile
    tx, ty, tw = cx - u * .035, hill(cx), u * .034
    d.rectangle([tx, ty - u * .19, tx + tw, ty], fill=255)
    d.polygon([(tx - tw * .16, ty - u * .188), (tx + tw / 2, ty - u * .285), (tx + tw * 1.16, ty - u * .188)], fill=255)
    d.line([(tx + tw / 2, ty - u * .285), (tx + tw / 2, ty - u * .312)], fill=255, width=max(2, int(u / 480)))
    d.line([(tx + tw / 2 - u * .006, ty - u * .303), (tx + tw / 2 + u * .006, ty - u * .303)], fill=255, width=max(2, int(u / 480)))
    dr.line([(tx + tw / 2, ty - u * .285), (tx + tw * 1.16, ty - u * .188), (tx + tw, ty - u * .1)], fill=210, width=max(1, int(u / 600)))
    dw.rounded_rectangle([tx + tw * .34, ty - u * .172, tx + tw * .66, ty - u * .148], radius=int(u * .005), fill=255)
    d.polygon([(0, h)] + [(int(i), float(hill(i) + u * .02)) for i in range(0, w, 8)] + [(w, h)], fill=255)
    vill = paint(m, dark * .86 + haze * .14, .7)
    paint(roofs, np.array(c['rim'], np.float32) * .7, .7)
    wa = np.asarray(wins, np.float32) / 255
    glow = sum(np.asarray(wins.filter(ImageFilter.GaussianBlur(u * s)), np.float32) / 255 * g for s, g in ((.005, 1.3), (.018, 2.2), (.05, 3)))
    img = img + np.array(c['win'], np.float32) * np.clip(glow, 0, 1)[..., None] * (.5 if mood != 'giorno' else .12)
    img = mix(img, np.array(c['win']) * 1.02, np.clip(wa * 1.1, 0, 1))
    fog(ground + u * .085, u * .045, .62)

    # primo piano: abeti ai lati e terreno
    m = Image.new('L', (w, h))
    d = ImageDraw.Draw(m)
    for side in (0, 1):
        for i in range(9 if wide else 5):
            off = u * (.035 * i + rng.uniform(-.02, .02)) * (1.15 if wide else .6)
            conifer(d, off if side == 0 else w - off, h * 1.02, u * rng.uniform(.34, .56) * (1 - i * (.075 if wide else .11)), rng)
    g = fbm(rng, w, 1, 3 * w / u, 1, 5)[0]
    d.polygon([(0, h)] + [(int(i), float(h * .93 + u * .03 * g[i])) for i in range(0, w, 8)] + [(w, h)], fill=255)
    for _ in range(int(w / 5)):
        gx = rng.uniform(0, w); gy = h * .935 + u * .03 * g[int(gx)]; k = u * rng.uniform(.008, .03)
        d.line([(gx, gy + 4), (gx + rng.uniform(-.5, .5) * k, gy - k)], fill=255, width=2)
    paint(m, dark * .92 + haze * .04, 1.0)

    v = np.hypot((xx - w / 2) / (w * .72), (yy - h / 2) / (h * .78))
    img *= (1 - .32 * smooth(.55, 1.2, v) * (1 if mood != 'giorno' else .5))[..., None]
    img += rng.normal(0, 1.6, (h, w, 1))
    return Image.fromarray(np.clip(img, 0, 255).astype(np.uint8))


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for mood in MOODS:
        for name, (w, h) in {'largo': (2400, 1350), 'alto': (1000, 2000)}.items():
            f = OUT / f'{mood}-{name}.webp'
            render(w, h, mood).save(f, quality=78, method=6)
            print(f.name, f.stat().st_size // 1024, 'KB')
