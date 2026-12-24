// =====================================================================
// OWNERSHIP: Acest fișier este proprietatea exclusivă a lui Vladoi Ionut
// Email: vladoi_ionut@yahoo.com
// BTC Address: bc1q4f7e66z87mdfj56kz0dj5hvcnpmh0qh4wuv22e
// Module: Pure-Node Zero-Dependency Dynamic 1200x630 PNG OG Card Renderer
// =====================================================================
'use strict';

const zlib = require('zlib');

const WIDTH = 1200;
const HEIGHT = 630;
const MAX_CACHE = 96;
const pngCache = new Map();

// 5x7 crisp bitmap font (ASCII uppercase, digits, punctuation)
const FONT_5X7 = {
  ' ': [0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00],
  '!': [0x04, 0x04, 0x04, 0x04, 0x04, 0x00, 0x04],
  '%': [0x19, 0x19, 0x02, 0x04, 0x08, 0x13, 0x13],
  '&': [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  '(': [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ')': [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  '+': [0x00, 0x04, 0x04, 0x1f, 0x04, 0x04, 0x00],
  ',': [0x00, 0x00, 0x00, 0x00, 0x00, 0x04, 0x08],
  '-': [0x00, 0x00, 0x00, 0x1f, 0x00, 0x00, 0x00],
  '.': [0x00, 0x00, 0x00, 0x00, 0x00, 0x0c, 0x0c],
  '/': [0x01, 0x01, 0x02, 0x04, 0x08, 0x10, 0x10],
  ':': [0x00, 0x0c, 0x0c, 0x00, 0x0c, 0x0c, 0x00],
  '|': [0x04, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  '$': [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  '0': [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  '1': [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  '2': [0x0e, 0x11, 0x01, 0x02, 0x04, 0x08, 0x1f],
  '3': [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  '4': [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  '5': [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  '6': [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  '7': [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  '8': [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  '9': [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1c, 0x12, 0x11, 0x11, 0x11, 0x12, 0x1c],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x1b, 0x11],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
};

// Precompute CRC32 table for valid PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbPng(width, height, rgb) {
  const stride = width * 3 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter None
    rgb.copy(raw, y * stride + 1, y * width * 3, (y + 1) * width * 3);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function createCanvas() {
  const buf = Buffer.alloc(WIDTH * HEIGHT * 3);
  // Crisp dark obsidian + violet/cyan ambient gradient background
  for (let y = 0; y < HEIGHT; y++) {
    const ty = y / HEIGHT;
    for (let x = 0; x < WIDTH; x++) {
      const tx = x / WIDTH;
      const idx = (y * WIDTH + x) * 3;
      const r = Math.min(255, Math.round(7 + 16 * (1 - tx) * (1 - ty) + 8 * tx));
      const g = Math.min(255, Math.round(9 + 12 * (1 - ty) + 18 * tx * (1 - ty)));
      const b = Math.min(255, Math.round(22 + 34 * (1 - tx) * (1 - ty) + 28 * tx * ty));
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
    }
  }
  return buf;
}

function fillRect(buf, x0, y0, w, h, rgb) {
  const xStart = Math.max(0, Math.floor(x0));
  const yStart = Math.max(0, Math.floor(y0));
  const xEnd = Math.min(WIDTH, Math.floor(x0 + w));
  const yEnd = Math.min(HEIGHT, Math.floor(y0 + h));
  const [r, g, b] = rgb;
  for (let y = yStart; y < yEnd; y++) {
    let idx = (y * WIDTH + xStart) * 3;
    for (let x = xStart; x < xEnd; x++) {
      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      idx += 3;
    }
  }
}

function strokeRect(buf, x, y, w, h, t, rgb) {
  fillRect(buf, x, y, w, t, rgb);
  fillRect(buf, x, y + h - t, w, t, rgb);
  fillRect(buf, x, y, t, h, rgb);
  fillRect(buf, x + w - t, y, t, h, rgb);
}

function drawText(buf, text, x0, y0, scale, rgb) {
  const str = String(text || '').toUpperCase();
  const s = Math.max(1, Math.floor(scale));
  const stepX = 6 * s;
  let cx = Math.floor(x0);
  for (let i = 0; i < str.length; i++) {
    const glyph = FONT_5X7[str[i]] || FONT_5X7[' '];
    for (let row = 0; row < 7; row++) {
      const bits = glyph[row];
      for (let col = 0; col < 5; col++) {
        if (bits & (1 << (4 - col))) {
          fillRect(buf, cx + col * s, y0 + row * s, s, s, rgb);
        }
      }
    }
    cx += stepX;
    if (cx > WIDTH - 40) break;
  }
}

function scoreColor(score) {
  if (score >= 80) return [0, 255, 163];
  if (score >= 55) return [255, 209, 102];
  return [255, 92, 124];
}

function cacheGet(key) {
  if (!pngCache.has(key)) return null;
  const v = pngCache.get(key);
  pngCache.delete(key);
  pngCache.set(key, v);
  return v;
}

function cacheSet(key, val) {
  if (pngCache.size >= MAX_CACHE) {
    const oldest = pngCache.keys().next().value;
    if (oldest !== undefined) pngCache.delete(oldest);
  }
  pngCache.set(key, val);
  return val;
}

function renderDefaultOgPng() {
  const key = 'default:v1';
  const hit = cacheGet(key);
  if (hit) return hit;
  const buf = createCanvas();
  // Outer card frame + neon accent bar
  fillRect(buf, 48, 44, WIDTH - 96, HEIGHT - 88, [13, 12, 32]);
  strokeRect(buf, 48, 44, WIDTH - 96, HEIGHT - 88, 3, [138, 92, 255]);
  fillRect(buf, 48, 44, WIDTH - 96, 8, [0, 255, 163]);

  // Top badge
  fillRect(buf, 92, 92, 460, 44, [24, 22, 58]);
  strokeRect(buf, 92, 92, 460, 44, 2, [0, 255, 163]);
  drawText(buf, 'ZEUSAI.PRO | SOVEREIGN AI OS', 112, 105, 2.5, [0, 255, 163]);

  // Hero Headline
  drawText(buf, 'AI-READINESS &', 92, 178, 8, [255, 255, 255]);
  drawText(buf, 'LLM COST ROUTER', 92, 258, 8, [125, 211, 252]);

  // Sub-headline
  drawText(buf, 'FREE 12-POINT AI-SEARCH AUDIT  |  LLMS.TXT GENERATOR', 92, 354, 3, [203, 213, 225]);
  drawText(buf, '28 LIVE MCP TOOLS  |  WORLD AI INDEX  |  ED25519 PROOFS', 92, 396, 3, [167, 139, 250]);

  // Bottom stat pills
  const pills = [
    ['FREE TOOLS', [0, 255, 163]],
    ['28 MCP TOOLS', [125, 211, 252]],
    ['BTC -10% / PAYPAL / CARD', [255, 209, 102]],
  ];
  let px = 92;
  for (const [label, col] of pills) {
    const pw = label.length * 15 + 42;
    fillRect(buf, px, 476, pw, 54, [20, 18, 48]);
    strokeRect(buf, px, 476, pw, 54, 2, col);
    drawText(buf, label, px + 20, 494, 2.5, col);
    px += pw + 18;
  }

  return cacheSet(key, encodeRgbPng(WIDTH, HEIGHT, buf));
}

function renderAuditOgPng(opts) {
  const o = opts || {};
  const host = String(o.host || 'zeusai.pro').replace(/[^a-zA-Z0-9.-]/g, '').slice(0, 32) || 'zeusai.pro';
  const score = Math.max(0, Math.min(100, Math.round(Number(o.score || 0))));
  const passed = Math.max(0, Math.min(12, Math.round(Number(o.passedCount || 0))));
  const total = Math.max(1, Math.round(Number(o.checksTotal || 12)));
  const key = `audit:${host}:${score}:${passed}:${total}`;
  const hit = cacheGet(key);
  if (hit) return hit;

  const buf = createCanvas();
  const col = scoreColor(score);
  fillRect(buf, 44, 40, WIDTH - 88, HEIGHT - 80, [13, 12, 32]);
  strokeRect(buf, 44, 40, WIDTH - 88, HEIGHT - 80, 3, col);
  fillRect(buf, 44, 40, WIDTH - 88, 8, col);

  drawText(buf, 'ZEUSAI LIVE AI-READINESS SCORECARD', 88, 84, 3, [148, 163, 184]);
  drawText(buf, host, 88, 144, host.length > 18 ? 5 : 7, [255, 255, 255]);

  // Big Score Box on Right
  fillRect(buf, 830, 126, 286, 224, [18, 16, 44]);
  strokeRect(buf, 830, 126, 286, 224, 3, col);
  const scoreStr = String(score);
  drawText(buf, scoreStr, scoreStr.length === 3 ? 862 : (scoreStr.length === 2 ? 892 : 930), 174, 12, col);
  drawText(buf, 'OUT OF 100', 884, 294, 3, [203, 213, 225]);

  // Progress bar
  fillRect(buf, 88, 250, 680, 28, [26, 24, 58]);
  fillRect(buf, 88, 250, Math.max(12, Math.round(680 * (score / 100))), 28, col);

  const grade = score >= 85 ? 'AI-SEARCH READY' : (score >= 60 ? 'PARTIAL VISIBILITY' : 'NEEDS FIX PACK');
  drawText(buf, `${passed}/${total} LIVE CHECKS PASSED  |  ${grade}`, 88, 308, 3, col);
  drawText(buf, 'LLMS.TXT  |  ROBOTS.TXT AI BOTS  |  SCHEMA  |  HSTS/CSP', 88, 370, 2.5, [186, 200, 226]);

  // Bottom CTA bar
  fillRect(buf, 88, 456, 1028, 76, [20, 18, 48]);
  strokeRect(buf, 88, 456, 1028, 76, 2, [138, 92, 255]);
  drawText(buf, `FULL REPORT: ZEUSAI.PRO/AUDIT/${host.slice(0, 22)}`, 112, 484, 3, [255, 255, 255]);

  return cacheSet(key, encodeRgbPng(WIDTH, HEIGHT, buf));
}

function renderDuelOgPng(opts) {
  const o = opts || {};
  const hostA = String(o.hostA || 'openai.com').replace(/[^a-zA-Z0-9.-]/g, '').slice(0, 22);
  const hostB = String(o.hostB || 'anthropic.com').replace(/[^a-zA-Z0-9.-]/g, '').slice(0, 22);
  const scoreA = Math.max(0, Math.min(100, Math.round(Number(o.scoreA || 0))));
  const scoreB = Math.max(0, Math.min(100, Math.round(Number(o.scoreB || 0))));
  const key = `duel:${hostA}:${scoreA}:${hostB}:${scoreB}`;
  const hit = cacheGet(key);
  if (hit) return hit;

  const buf = createCanvas();
  fillRect(buf, 40, 38, WIDTH - 80, HEIGHT - 76, [13, 12, 32]);
  strokeRect(buf, 40, 38, WIDTH - 80, HEIGHT - 76, 3, [138, 92, 255]);
  fillRect(buf, 40, 38, WIDTH - 80, 8, [56, 189, 248]);

  drawText(buf, 'ZEUSAI LIVE AI-READINESS HEAD-TO-HEAD DUEL', 120, 76, 3.5, [125, 211, 252]);

  // Left card (A)
  const colA = scoreColor(scoreA);
  fillRect(buf, 76, 146, 468, 310, [18, 17, 46]);
  strokeRect(buf, 76, 146, 468, 310, 3, colA);
  drawText(buf, hostA, 102, 180, hostA.length > 14 ? 3 : 4, [255, 255, 255]);
  drawText(buf, `${scoreA}/100`, 122, 260, 9, colA);
  if (scoreA > scoreB) drawText(buf, 'WINNER', 102, 396, 3.5, [0, 255, 163]);

  // VS badge
  fillRect(buf, 560, 266, 80, 68, [138, 92, 255]);
  drawText(buf, 'VS', 575, 286, 4, [255, 255, 255]);

  // Right card (B)
  const colB = scoreColor(scoreB);
  fillRect(buf, 656, 146, 468, 310, [18, 17, 46]);
  strokeRect(buf, 656, 146, 468, 310, 3, colB);
  drawText(buf, hostB, 682, 180, hostB.length > 14 ? 3 : 4, [255, 255, 255]);
  drawText(buf, `${scoreB}/100`, 702, 260, 9, colB);
  if (scoreB > scoreA) drawText(buf, 'WINNER', 682, 396, 3.5, [0, 255, 163]);

  drawText(buf, 'LIVE 12-POINT CHECK  |  ZEUSAI.PRO/INDEX/AI-READINESS', 164, 512, 3, [203, 213, 225]);
  return cacheSet(key, encodeRgbPng(WIDTH, HEIGHT, buf));
}

function renderServiceOgPng(opts) {
  const o = opts || {};
  const title = String(o.title || 'ZeusAI Service').replace(/[^a-zA-Z0-9 &+\/-]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90);
  const category = String(o.category || 'Digital Service').replace(/[^a-zA-Z0-9 &+\/-]/g, ' ').trim().slice(0, 40);
  const price = Number(o.priceUsd);
  const priceStr = Number.isFinite(price) && price > 0 ? `$${price.toFixed(2)} USD` : '';
  const key = `service:${title}:${category}:${priceStr}`;
  const hit = cacheGet(key);
  if (hit) return hit;
  const buf = createCanvas();
  fillRect(buf, 48, 44, WIDTH - 96, HEIGHT - 88, [13, 12, 32]);
  strokeRect(buf, 48, 44, WIDTH - 96, HEIGHT - 88, 3, [138, 92, 255]);
  fillRect(buf, 48, 44, WIDTH - 96, 8, [0, 255, 163]);
  drawText(buf, 'ZEUSAI UNICORN | DIGITAL SERVICE', 92, 92, 3, [0, 255, 163]);
  const words = title.toUpperCase().split(' ');
  const lines = []; let line = '';
  for (const w of words) { if ((line + ' ' + w).trim().length > 24 && line) { lines.push(line); line = w; } else line = (line + ' ' + w).trim(); }
  if (line) lines.push(line);
  lines.slice(0, 4).forEach((l, i) => drawText(buf, l, 92, 170 + i * 78, 6, i === 0 ? [255,255,255] : [125,211,252]));
  drawText(buf, category.toUpperCase(), 92, 500, 3, [203, 213, 225]);
  if (priceStr) drawText(buf, priceStr, 820, 500, 4, [255, 209, 102]);
  return cacheSet(key, encodeRgbPng(WIDTH, HEIGHT, buf));
}

module.exports = {
  WIDTH,
  HEIGHT,
  renderDefaultOgPng,
  renderAuditOgPng,
  renderDuelOgPng,
  renderServiceOgPng,
};
