// Genera le icone PNG della PWA a partire dall'SVG originale public/icons/icon.svg.
// Uso: npm run icons  (le PNG generate sono versionate, quindi il deploy non ne ha bisogno)
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const dir = fileURLToPath(new URL('../public/icons/', import.meta.url));
const svg = await readFile(`${dir}icon.svg`);

const outputs = [
  ['icon-192.png', 192, 0],
  ['icon-512.png', 512, 0],
  ['apple-touch-icon.png', 180, 0],
  // maskable: margine di sicurezza (zona sicura = cerchio dell'80%)
  ['maskable-512.png', 512, 56],
];

for (const [name, size, pad] of outputs) {
  const inner = size - pad * 2;
  const img = await sharp(svg, { density: 384 }).resize(inner, inner).png().toBuffer();
  const out = await sharp({
    create: { width: size, height: size, channels: 4, background: '#070d26' },
  })
    .composite([{ input: img, left: pad, top: pad }])
    .png({ compressionLevel: 9 })
    .toBuffer();
  await writeFile(`${dir}${name}`, out);
  console.log(`creata ${name} (${size}×${size})`);
}
