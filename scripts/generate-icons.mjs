// Genera le icone delle due app: stesso lupo che ulula, cielo blu per Lupus e rosso per Narratore.
// Uso: npm run icons  (i file generati sono versionati, quindi il deploy non ne ha bisogno)
// Cambiando il disegno conviene cambiare anche i nomi dei file: è così che i telefoni si accorgono della novità.
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const dir = fileURLToPath(new URL('../public/icons/', import.meta.url));

const APPS = {
  lupus: { top: '#24398a', bottom: '#070d26', halo: '#8ea6ff', wolf: '#070c22' },
  narratore: { top: '#b32d36', bottom: '#2a0812', halo: '#ff9a62', wolf: '#16060c' },
};

// Muso, gola e petto, poi criniera e orecchio. Continua sotto il bordo: serve quando il disegno si rimpicciolisce.
const WOLF = `M376 94 C386 94 395 112 395 129 C395 146 385 160 366 182 L403 164 C413 170 415 184 410 195
  C404 207 385 218 373 231 C364 243 362 259 364 276 C367 296 375 312 388 328 C379 328 372 326 366 322
  C371 345 381 365 397 384 C386 384 377 381 369 375 C373 402 383 426 400 448 C388 447 377 443 368 436
  C371 480 380 540 390 600 L50 600 C72 560 86 510 92 466 C84 472 74 476 62 478 C79 459 95 433 104 402
  C96 408 86 412 75 414 C92 396 108 372 118 344 C111 349 103 352 93 353 C111 336 126 316 136 294
  C130 298 123 300 114 301 C135 289 155 274 172 256 C154 247 144 231 138 212 C164 214 200 208 222 192
  C246 164 264 151 294 148 C312 148 318 143 332 126 C344 107 360 94 376 94 Z`;

/** Con `scale` minore di 1 il cielo resta pieno e il disegno sta nella zona che Android non ritaglia. */
const draw = ({ top, bottom, halo, wolf }, scale = 1) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${top}"/>
      <stop offset="1" stop-color="${bottom}"/>
    </linearGradient>
    <radialGradient id="moon" cx=".45" cy=".4">
      <stop offset="0" stop-color="#fff3cc"/>
      <stop offset="1" stop-color="#f0c25a"/>
    </radialGradient>
    <radialGradient id="halo">
      <stop offset=".68" stop-color="${halo}" stop-opacity=".5"/>
      <stop offset="1" stop-color="${halo}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="512" height="512" fill="url(#sky)"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    <circle cx="262" cy="238" r="290" fill="url(#halo)"/>
    <circle cx="262" cy="238" r="200" fill="url(#moon)"/>
    <g fill="#d9a63f" opacity=".32">
      <circle cx="168" cy="160" r="20"/><circle cx="222" cy="104" r="11"/><circle cx="418" cy="282" r="24"/>
    </g>
    <path fill="${wolf}" d="${WOLF}"/>
  </g>
</svg>
`;

for (const [app, colors] of Object.entries(APPS)) {
  await writeFile(`${dir}${app}.svg`, draw(colors));
  for (const [name, size, scale] of [['192', 192], ['512', 512], ['apple', 180], ['maskable', 512, 0.88]]) {
    await sharp(Buffer.from(draw(colors, scale)), { density: 144 })
      .resize(size, size)
      .removeAlpha()
      .png({ compressionLevel: 9 })
      .toFile(`${dir}${app}-${name}.png`);
  }
  console.log(`create le icone di ${app}`);
}
