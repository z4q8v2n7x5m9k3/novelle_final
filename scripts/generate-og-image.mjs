/**
 * node scripts/generate-og-image.mjs
 *
 * Builds the static default social image public/og/default.png (1200×630, S-03): the gold
 * logomark and wordmark on the site's dark brown, with a cream hairline frame and the tagline.
 * Run once; the PNG is committed. Re-run only if the brand assets change.
 */
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel));
const W = 1200;
const H = 630;

const wordmarkSvg = read('public/logos/wordmark_ gold1.svg').toString();

const wordmark = await sharp(Buffer.from(wordmarkSvg), { density: 300 }).resize({ width: 640 }).png().toBuffer();
const logomark = await sharp(read('public/logos/gold 1_logomark.svg'), { density: 300 }).resize({ height: 150 }).png().toBuffer();
const wmMeta = await sharp(wordmark).metadata();
const lmMeta = await sharp(logomark).metadata();

const background = Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <radialGradient id="g" cx="50%" cy="42%" r="75%">
      <stop offset="0%" stop-color="#4a2e22"/>
      <stop offset="100%" stop-color="#22150f"/>
    </radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#g)"/>
  <rect x="28" y="28" width="${W - 56}" height="${H - 56}" fill="none" stroke="#f7ecdf" stroke-opacity="0.35" stroke-width="1.5" rx="18"/>
  <line x1="${W / 2 - 90}" y1="452" x2="${W / 2 + 90}" y2="452" stroke="#d3a13f" stroke-opacity="0.7" stroke-width="1.5"/>
  <text x="${W / 2}" y="505" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="34" fill="#fdf7ef" letter-spacing="1">Aesthetic Training Academy · Abu Dhabi</text>
</svg>`);

const top = 110;
await sharp(background)
  .composite([
    { input: logomark, top, left: Math.round((W - lmMeta.width) / 2) },
    { input: wordmark, top: top + lmMeta.height + 36, left: Math.round((W - wmMeta.width) / 2) },
  ])
  .png({ compressionLevel: 9 })
  .toFile(path.join(root, 'public/og/default.png'));

process.stdout.write('public/og/default.png written (1200x630)\n');
