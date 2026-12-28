// npm run icons — un'unica identità per il sito e l'assistente installabile.
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const source = fileURLToPath(new URL('./lupus-icon.png', import.meta.url));
for (const [name, size] of [['192', 192], ['512', 512], ['apple', 180], ['favicon', 48], ['maskable', 512]]) {
  const icon = sharp(source).removeAlpha();
  if (name === 'maskable') {
    // Mantiene occhi e muso all'interno del ritaglio circolare di Android.
    icon.resize(432).extend({ top: 40, bottom: 40, left: 40, right: 40, extendWith: 'mirror' });
  } else icon.resize(size);
  await icon.png({ compressionLevel: 9 }).toFile(fileURLToPath(new URL(`../public/icons/cronache-${name}.png`, import.meta.url)));
}
