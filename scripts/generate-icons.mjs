// Renders the app icons from the ship pixel art. No image libraries needed.
// Usage: npm run icons
import { mkdirSync, writeFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { expandRows, SPRITES } from '../src/content/sprites.ts';

const OUT = new URL('../public/icons/', import.meta.url);
const COLORS = { '#': [46, 230, 255], '+': [255, 61, 242], o: [244, 252, 255] };

function chunk(type, data) {
  const body = Buffer.concat([Buffer.from(type), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
}

function png(size, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bit RGBA
  const rows = Buffer.alloc(size * (size * 4 + 1));
  for (let y = 0; y < size; y++) {
    pixels.copy(rows, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Synthwave sky with a striped sun, and the ship in front of it. */
function icon(size, shipRatio) {
  const pixels = Buffer.alloc(size * size * 4);
  const put = (x, y, [r, g, b], alpha = 1) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    pixels[i] = Math.round(pixels[i] * (1 - alpha) + r * alpha);
    pixels[i + 1] = Math.round(pixels[i + 1] * (1 - alpha) + g * alpha);
    pixels[i + 2] = Math.round(pixels[i + 2] * (1 - alpha) + b * alpha);
    pixels[i + 3] = 255;
  };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

  const radius = size * 0.33;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      put(x, y, mix([9, 2, 34], [78, 12, 96], y / size));
      const dy = y - size * 0.5;
      const distance = Math.hypot(x - size / 2, dy);
      const t = (dy + radius) / (radius * 2);
      const stripe = t > 0.5 && (y / (size / 24)) % 2 < (t - 0.5) * 2.4;
      if (distance < radius && !stripe) put(x, y, mix([255, 225, 77], [255, 61, 242], t));
    }
  }

  const rows = expandRows(SPRITES.player, 0);
  const scale = Math.floor((size * shipRatio) / rows[0].length) || 1;
  const left = Math.round((size - rows[0].length * scale) / 2);
  const top = Math.round((size - rows.length * scale) / 2 + size * 0.08);
  const paint = (offset, colorOf) => {
    rows.forEach((row, ry) => {
      [...row].forEach((char, rx) => {
        if (!COLORS[char]) return;
        for (let y = 0; y < scale; y++) {
          for (let x = 0; x < scale; x++) {
            put(left + rx * scale + x + offset, top + ry * scale + y + offset, colorOf(char));
          }
        }
      });
    });
  };
  paint(Math.max(1, Math.round(scale * 0.6)), () => [10, 2, 40]);
  paint(0, (char) => COLORS[char]);
  return png(size, pixels);
}

mkdirSync(OUT, { recursive: true });
for (const [name, size, ratio] of [
  ['icon-192.png', 192, 0.72],
  ['icon-512.png', 512, 0.72],
  ['icon-maskable-512.png', 512, 0.55],
  ['apple-touch-icon.png', 180, 0.7],
  ['favicon-32.png', 32, 0.85],
]) {
  writeFileSync(new URL(name, OUT), icon(size, ratio));
}
