// Controlli uguali per ogni schermata, eseguiti dentro la pagina.

/** Sbordi, pulsanti che non si raggiungono o non ricevono il tocco, caratteri piccoli, immagini mancanti, nomi mancanti. */
export const inspect = (page) => page.evaluate(async () => {
  const seen = (el) => {
    const s = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0.05 && el.checkVisibility();
  };
  const out = new Set();
  const label = (el) => `${el.tagName.toLowerCase()}.${String(el.className?.baseVal ?? el.className).split(' ')[0]} «${(el.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 34)}»`;
  const root = document.scrollingElement;
  if (root.scrollWidth > innerWidth + 1) out.add(`pagina più larga dello schermo: ${root.scrollWidth}`);
  const dialog = [...document.querySelectorAll('dialog[open], [role=dialog]')].filter(seen).at(-1);
  const scope = dialog ?? document;
  for (const m of scope.querySelectorAll('.main, dialog')) if (seen(m) && m.scrollWidth > m.clientWidth + 1) out.add(`sborda di lato: ${label(m).slice(0, 40)} ${m.scrollWidth}>${m.clientWidth}`);
  // Le finestre scorrono al loro interno: si riparte da dov'erano.
  const boxes = [...document.querySelectorAll('*')].filter((e) => e.scrollTop || e.scrollLeft).map((e) => [e, e.scrollTop, e.scrollLeft]);
  for (const b of scope.querySelectorAll('button, a[href], input:not([type=file]), select, summary, [role=button]')) {
    if (!seen(b) || b.closest('[aria-hidden=true], [inert]') || (dialog && !dialog.contains(b))) continue;
    if (!(b.getAttribute('aria-label') || b.textContent.trim() || b.labels?.length || b.title || b.placeholder)) out.add(`senza nome: ${label(b)}`);
    b.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    const r = b.getBoundingClientRect();
    if (r.left < -1 || r.right > innerWidth + 1) out.add(`fuori di lato: ${label(b)} ${Math.round(r.left)}–${Math.round(r.right)}`);
    if (r.top < -1 || (r.bottom > innerHeight + 1 && r.height < innerHeight)) out.add(`fuori in altezza: ${label(b)} ${Math.round(r.top)}–${Math.round(r.bottom)}`);
    const hit = document.elementFromPoint(Math.min(innerWidth - 2, Math.max(1, r.left + r.width / 2)), Math.min(innerHeight - 2, Math.max(1, r.top + r.height / 2)));
    if (!hit || !(b.contains(hit) || hit.contains(b) || hit.closest('label')?.contains(b) || b.labels?.[0]?.contains(hit))) out.add(`coperto: ${label(b)} da ${hit ? label(hit) : 'niente'}`);
    if (Math.min(r.width, r.height) < 24 && !['A', 'SUMMARY', 'INPUT'].includes(b.tagName)) out.add(`bersaglio piccolo: ${label(b)} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  for (const [e, top, left] of boxes) Object.assign(e, { scrollTop: top, scrollLeft: left });
  const walk = document.createTreeWalker(scope === document ? document.body : scope, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const el = n.parentElement;
    if (!n.textContent.trim() || !seen(el) || el.closest('script,style,svg,[aria-hidden=true],.sr-only')) continue;
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 11) out.add(`carattere piccolo: ${size}px ${label(el)}`);
    if (/undefined|NaN|\[object|null\b/.test(n.textContent)) out.add(`testo rotto: ${label(el)}`);
  }
  for (const i of document.images) if (i.complete && !i.naturalWidth && seen(i)) out.add(`immagine mancante: ${i.getAttribute('src')}`);
  return [...out];
});

const lum = ([r, g, b]) => [r, g, b].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
export const ratio = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};

/**
 * Contrasto vero, sullo sfondo disegnato (immagini e sfumature comprese): si fotografa la pagina con le scritte trasparenti e si
 * confronta il colore di ogni scritta con quello medio dietro. Soglie WCAG AA: 4,5 per il testo, 3 per quello grande.
 */
export async function contrast(page) {
  const texts = await page.evaluate(() => {
    // Le comparse in corso si danno per finite.
    for (const a of document.getAnimations()) if (Number.isFinite(a.effect?.getComputedTiming().endTime)) a.finish();
    const list = [];
    const done = new Set();
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const rgba = (c) => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); return [...canvas.getImageData(0, 0, 1, 1).data]; };
    const dialog = [...document.querySelectorAll('dialog[open]')].at(-1);
    const walk = document.createTreeWalker(dialog ?? document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const el = n.parentElement;
      if (!n.textContent.trim() || !el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) || el.closest('svg,:disabled,.off,.sr-only')) continue; // Le scelte non disponibili sono attenuate apposta.
      const range = document.createRange();
      range.selectNodeContents(n);
      const r = range.getBoundingClientRect();
      if (r.width < 2 || r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) continue;
      // Tutta in vista: metà sotto la barra in alto darebbe uno sfondo che non è il suo.
      const hits = [r.top + 1, r.top + r.height / 2, r.bottom - 1].map((y) => document.elementFromPoint(r.left + r.width / 2, y));
      if (!hits.every((hit) => hit && (el.contains(hit) || hit.contains(el)))) continue;
      const s = getComputedStyle(el);
      if (s.webkitTextFillColor === 'rgba(0, 0, 0, 0)' || s.backgroundClip === 'text') continue;
      let opacity = 1;
      for (let e = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
      const key = `${el.className}|${el.tagName}|${s.color}|${el.parentElement.className}`;
      if (done.has(key)) continue;
      done.add(key);
      const size = parseFloat(s.fontSize);
      const c = rgba(s.color);
      list.push({ box: [r.left, r.top, r.width, r.height].map(Math.round), color: c.slice(0, 3), alpha: (c[3] / 255) * opacity, big: size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700), what: `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} «${n.textContent.trim().slice(0, 30)}»` });
    }
    return list;
  });
  const style = await page.addStyleTag({ content: '*{-webkit-text-fill-color:transparent!important;text-shadow:none!important;transition:none!important;animation-play-state:paused!important}' });
  const png = (await page.screenshot({ scale: 'css' })).toString('base64');
  await style.evaluate((e) => e.remove());
  const back = await page.evaluate(async ([data, boxes]) => {
    const img = new Image();
    img.src = `data:image/png;base64,${data}`;
    await img.decode();
    const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d', { willReadFrequently: true });
    c.drawImage(img, 0, 0);
    return boxes.map(([x, y, w, h]) => {
      const d = c.getImageData(x, y, Math.max(1, w), Math.max(1, h)).data;
      const sum = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += d[i + k];
      return sum.map((v) => v / (d.length / 4));
    });
  }, [png, texts.map((t) => t.box)]);
  return texts.flatMap((t, i) => {
    const seen = t.color.map((v, k) => v * t.alpha + back[i][k] * (1 - t.alpha));
    const r = ratio(seen, back[i]);
    return r < (t.big ? 3 : 4.5) ? [`contrasto ${r.toFixed(2)} (minimo ${t.big ? 3 : 4.5}): ${t.what}`] : [];
  });
}

/** Una finestra tiene il fuoco al suo interno, si chiude con Esc (se deve) e lo restituisce a chi l'ha aperta. */
export async function modal(page, opener, { esc = true, close } = {}) {
  const wrong = [];
  await opener.focus();
  await page.keyboard.press('Enter');
  const inside = () => page.evaluate(() => { const d = [...document.querySelectorAll('dialog[open]')].at(-1); return !!d && (d.contains(document.activeElement) || document.activeElement === document.body); });
  await page.waitForTimeout(150);
  if (!(await page.locator('dialog[open]').count())) return ['non è una finestra vera: quello che c’è dietro resta raggiungibile'];
  if (!(await inside())) wrong.push('aprendosi non prende il fuoco');
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press(i % 5 === 4 ? 'Shift+Tab' : 'Tab');
    if (!(await inside())) { wrong.push('con Tab si esce dalla finestra'); break; }
  }
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  const open = await page.locator('dialog[open]').count();
  if (esc && open) wrong.push('Esc non la chiude');
  if (!esc) {
    if (!open) wrong.push('Esc la chiude');
    await page.getByRole('button', { name: close }).click();
    await page.waitForTimeout(100);
  }
  if (!(await opener.evaluate((e) => e === document.activeElement))) wrong.push('chiudendosi non restituisce il fuoco');
  return wrong;
}
