import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";

const CRC_TABLE = (() => {
  const t = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePNG(size, px) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    px.copy(raw, row + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function inRoundRect(x, y, x0, y0, x1, y1, r) {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = Math.max(x0 + r, Math.min(x, x1 - r));
  const cy = Math.max(y0 + r, Math.min(y, y1 - r));
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function drawIcon(size, maskable) {
  const s = size / 512;
  const px = Buffer.alloc(size * size * 4);
  const set = (x, y, [r, g, b]) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    px[i] = r; px[i + 1] = g; px[i + 2] = b; px[i + 3] = 255;
  };
  const bg = [250, 245, 236];
  const dark = [42, 37, 64];
  const white = [255, 255, 255];
  const red = [229, 72, 77];
  const grey = [190, 184, 168];
  const grey2 = [213, 208, 194];
  const inset = maskable ? 118 : 78;
  const card = { x0: inset * s, y0: 104 * s, x1: (512 - inset) * s, y1: 408 * s, r: 44 * s };
  const border = 15 * s;
  const barX0 = card.x0 + 58 * s;
  const barX1 = card.x1 - 58 * s;
  const barsY = [198, 264, 330].map((v) => v * s);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let col = bg;
      const outer = inRoundRect(x, y, card.x0, card.y0, card.x1, card.y1, card.r);
      const inner = inRoundRect(x, y, card.x0 + border, card.y0 + border, card.x1 - border, card.y1 - border, Math.max(4, card.r - border));
      if (outer && !inner) col = dark;
      else if (inner) {
        col = white;
        const inBar = (yy, h) => y > yy && y < yy + h;
        if (inBar(barsY[0], 30 * s) && x > barX0 && x < barX1) col = grey;
        else if (inBar(barsY[1], 30 * s) && x > barX0 && x < barX0 + (barX1 - barX0) * 0.72) col = grey2;
        else if (inBar(barsY[2], 30 * s) && x > barX0 && x < barX0 + (barX1 - barX0) * 0.5) col = grey;
      }
      const pcx = 256 * s;
      const pcy = card.y0 + 4 * s;
      const dx = x - pcx;
      const dy = y - pcy;
      if (dx * dx + dy * dy <= (42 * s) * (42 * s)) col = red;
      const hx = x - (pcx - 13 * s);
      const hy = y - (pcy - 13 * s);
      if (hx * hx + hy * hy <= (11 * s) * (11 * s)) col = white;
      set(x, y, col);
    }
  }
  return encodePNG(size, px);
}

const jobs = [
  ["public/icon-192.png", 192, false],
  ["public/icon-256.png", 256, false],
  ["public/icon-512.png", 512, false],
  ["public/icon-maskable-512.png", 512, true],
  ["public/apple-touch-icon.png", 180, false],
];
for (const [path, size, maskable] of jobs) {
  writeFileSync(path, drawIcon(size, maskable));
  console.log("wrote", path);
}
