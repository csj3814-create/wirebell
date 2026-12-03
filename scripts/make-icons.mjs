// WIREBELL 아이콘 생성: scripts/icon.html을 헤드리스 크롬으로 그려 PNG로 찍는다.
//
//   node scripts/make-icons.mjs            저장소 루트에 icon-192 / icon-512 / icon-maskable-512,
//                                          android/twa/store_icon.png (지금 파일과 같은 크기로)
//   node scripts/make-icons.mjs --out DIR  같은 파일 이름으로 DIR에만 쓴다 (미리보기용)
//
// 손으로 그리지 않는다 — 그림을 바꾸려면 icon.html을 고치고 이 스크립트를 다시 돌린다.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { inflateSync, deflateSync, crc32 } from 'node:zlib';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openChrome } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const args = process.argv.slice(2);
const outIdx = args.indexOf('--out');
const OUT = outIdx >= 0 ? resolve(args[outIdx + 1]) : null;

// PNG 헤더(IHDR)에서 가로·세로를 읽는다
function pngSize(file) {
  const b = readFileSync(file);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}
// ---------- PNG 읽기·쓰기 (8비트, 인터레이스 없음만) ----------
// 크롬이 찍은 PNG를 RGBA 픽셀로 푼다. 모든 픽셀이 불투명하면 크롬은 알파 없는 24비트(color type 2)로 저장한다.
function decodePNG(png) {
  const w = png.readUInt32BE(16), h = png.readUInt32BE(20), depth = png[24], ct = png[25];
  if (depth !== 8 || (ct !== 2 && ct !== 6) || png[28] !== 0) throw new Error(`예상 밖의 PNG 형식: depth ${depth}, color type ${ct}`);
  const bpp = ct === 6 ? 4 : 3, stride = w * bpp;
  const idat = [];
  for (let o = 8; o < png.length;) {
    const len = png.readUInt32BE(o), type = png.toString('ascii', o + 4, o + 8);
    if (type === 'IDAT') idat.push(png.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const rgba = Buffer.alloc(w * h * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {   // 줄 필터 되돌리기 (PNG 명세 9장)
      const a = i >= bpp ? line[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v = 0;
      if (f === 1) v = a; else if (f === 2) v = b; else if (f === 3) v = (a + b) >> 1;
      else if (f === 4) v = paeth(a, b, c);
      line[i] = (line[i] + v) & 255;
    }
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      line.copy(rgba, o, x * bpp, x * bpp + 3);
      rgba[o + 3] = bpp === 4 ? line[x * bpp + 3] : 255;
    }
    prev = line;
  }
  return { w, h, rgba };
}
function paeth(a, b, c) {
  const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
  return pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
}
const chunk = (type, data) => {
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const b = Buffer.alloc(12 + data.length);
  b.writeUInt32BE(data.length, 0); td.copy(b, 4); b.writeUInt32BE(crc32(td) >>> 0, 8 + data.length);
  return b;
};
// 줄마다 다섯 필터를 다 해 보고 바이트 절댓값 합이 가장 작은 것을 쓴다 (libpng의 기본 휴리스틱)
function filterRows(w, h, bpp, px) {
  const stride = w * bpp, out = Buffer.alloc(h * (1 + stride)), cand = Buffer.alloc(stride);
  for (let y = 0; y < h; y++) {
    const cur = px.subarray(y * stride, (y + 1) * stride), prev = y ? px.subarray((y - 1) * stride, y * stride) : null;
    let bestF = 0, bestS = Infinity;
    for (let f = 0; f < 5; f++) {
      let sum = 0;
      for (let i = 0; i < stride; i++) {
        const a = i >= bpp ? cur[i - bpp] : 0, b = prev ? prev[i] : 0, c = prev && i >= bpp ? prev[i - bpp] : 0;
        const v = f === 0 ? 0 : f === 1 ? a : f === 2 ? b : f === 3 ? (a + b) >> 1 : paeth(a, b, c);
        const d = (cur[i] - v) & 255;
        sum += d < 128 ? d : 256 - d;
      }
      if (sum < bestS) { bestS = sum; bestF = f; }
    }
    const o = y * (1 + stride);
    out[o] = bestF;
    for (let i = 0; i < stride; i++) {
      const a = i >= bpp ? cur[i - bpp] : 0, b = prev ? prev[i] : 0, c = prev && i >= bpp ? prev[i - bpp] : 0;
      const v = bestF === 0 ? 0 : bestF === 1 ? a : bestF === 2 ? b : bestF === 3 ? (a + b) >> 1 : paeth(a, b, c);
      out[o + 1 + i] = (cur[i] - v) & 255;
    }
  }
  return out;
}
// 32비트 RGBA PNG. Play 스토어 아이콘은 32비트(알파 포함)여야 하므로 store_icon은 이 형식으로 쓴다
function encodeRGBA(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(filterRows(w, h, 4, rgba), { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}
// 8비트 팔레트 PNG (PLTE + tRNS). 팔레트 그림은 필터 없이(0) 두는 편이 deflate에 낫다 (PNG 명세 12.8)
function encodePalette(w, h, idx, pal) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 3;
  const plte = Buffer.alloc(pal.length * 3);
  let lastA = -1;
  pal.forEach((c, i) => { plte[i * 3] = c[0]; plte[i * 3 + 1] = c[1]; plte[i * 3 + 2] = c[2]; if (c[3] < 255) lastA = i; });
  const trns = Buffer.from(pal.slice(0, lastA + 1).map((c) => c[3]));
  const raw = Buffer.alloc(h * (1 + w));
  for (let y = 0; y < h; y++) idx.copy(raw, y * (1 + w) + 1, y * w, (y + 1) * w);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('PLTE', plte),
    ...(trns.length ? [chunk('tRNS', trns)] : []), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---------- 256색 줄이기 (median cut) ----------
// 따뜻한 그라데이션·글로우 때문에 원본은 512px 한 장에 색이 1만 개를 넘어 PNG가 270KB를 넘었다
// (서비스 워커가 설치 때 세 장을 다 받는다). 색 상자를 '색 범위 × √픽셀 수'가 가장 큰 것부터 가장 넓은 채널의
// 가중 중앙값에서 둘로 나눠 256개를 만들고, 각 색을 가장 가까운 상자 평균으로 바꾼다.
//  - 픽셀 수를 그대로 곱하면 넓은 어두운 바탕이 색을 다 가져가 금색 노드에 띠가 생기고 파일도 커졌다.
//  - 범위만 보면 가장 작지만(512px 50KB) 글로우 언저리가 얼룩진다. √는 그 사이 (512px 약 86KB, 원본과 구별이 안 된다).
//  - 디더링은 하지 않는다: 점무늬 노이즈는 압축을 다시 망친다. 완전 투명 픽셀은 따로 한 칸을 쓴다.
function quantize(rgba, maxColors = 256) {
  const hist = new Map();
  let hasClear = false;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] === 0) { hasClear = true; continue; }
    const key = ((rgba[i] << 24) | (rgba[i + 1] << 16) | (rgba[i + 2] << 8) | rgba[i + 3]) >>> 0;
    hist.set(key, (hist.get(key) || 0) + 1);
  }
  const cols = [...hist].map(([k, n]) => [k >>> 24, (k >>> 16) & 255, (k >>> 8) & 255, k & 255, n]);
  const stat = (lo, hi) => {
    const mn = [255, 255, 255, 255], mx = [0, 0, 0, 0];
    let n = 0;
    for (let i = lo; i < hi; i++) { const c = cols[i]; n += c[4]; for (let ch = 0; ch < 4; ch++) { if (c[ch] < mn[ch]) mn[ch] = c[ch]; if (c[ch] > mx[ch]) mx[ch] = c[ch]; } }
    let ch = 0;
    for (let k = 1; k < 4; k++) if (mx[k] - mn[k] > mx[ch] - mn[ch]) ch = k;
    return { lo, hi, n, ch, range: mx[ch] - mn[ch] };
  };
  const boxes = [stat(0, cols.length)];
  const slots = maxColors - (hasClear ? 1 : 0);
  while (boxes.length < slots) {
    let bi = -1, best = 0;
    boxes.forEach((b, i) => { const sc = b.hi - b.lo > 1 ? b.range * Math.sqrt(b.n) : 0; if (sc > best) { best = sc; bi = i; } });
    if (bi < 0) break;                                    // 더 나눌 상자가 없다 (색이 256개 이하)
    const b = boxes[bi], ch = b.ch;
    const part = cols.slice(b.lo, b.hi).sort((p, q) => p[ch] - q[ch] || p[0] - q[0] || p[1] - q[1] || p[2] - q[2] || p[3] - q[3]);
    for (let i = 0; i < part.length; i++) cols[b.lo + i] = part[i];
    let acc = 0, cut = b.hi - 1;                         // 두 상자 모두 한 색 이상 남게 [lo+1, hi-1] 안에서 자른다
    for (let i = b.lo; i < b.hi - 1; i++) { acc += cols[i][4]; if (acc * 2 >= b.n) { cut = i + 1; break; } }
    boxes.splice(bi, 1, stat(b.lo, cut), stat(cut, b.hi));
  }
  const pal = hasClear ? [[0, 0, 0, 0]] : [];
  for (const b of boxes) {
    const s = [0, 0, 0, 0];
    for (let i = b.lo; i < b.hi; i++) for (let ch = 0; ch < 4; ch++) s[ch] += cols[i][ch] * cols[i][4];
    pal.push(s.map((v) => Math.round(v / b.n)));
  }
  const near = new Map();
  const idx = Buffer.alloc(rgba.length / 4);
  for (let p = 0, i = 0; i < rgba.length; i += 4, p++) {
    if (rgba[i + 3] === 0) { idx[p] = 0; continue; }
    const key = ((rgba[i] << 24) | (rgba[i + 1] << 16) | (rgba[i + 2] << 8) | rgba[i + 3]) >>> 0;
    let k = near.get(key);
    if (k === undefined) {
      let bd = Infinity;
      for (let j = hasClear ? 1 : 0; j < pal.length; j++) {
        const c = pal[j], d0 = c[0] - rgba[i], d1 = c[1] - rgba[i + 1], d2 = c[2] - rgba[i + 2], d3 = c[3] - rgba[i + 3];
        const d = d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3;
        if (d < bd) { bd = d; k = j; }
      }
      near.set(key, k);
    }
    idx[p] = k;
  }
  return { idx, pal };
}

const storeFile = join(ROOT, 'android', 'twa', 'store_icon.png');
const storeS = existsSync(storeFile) ? pngSize(storeFile)[0] : 512;

// pal: 256색 팔레트 PNG로 줄인다 (웹 아이콘). store_icon은 Play 규격대로 32비트 RGBA로 둔다.
// index.html의 apple-touch-icon은 icon-maskable-512를 쓴다 — iOS는 투명한 모서리를 검게 채운 뒤 제 모양으로
// 깎으므로, 둥근 모서리가 투명한 icon-192를 주면 테두리 안쪽에 검은 쐐기가 남는다.
const TARGETS = [
  { file: 'icon-192.png', s: 192, m: 'any', pal: true },
  { file: 'icon-512.png', s: 512, m: 'any', pal: true },
  { file: 'icon-maskable-512.png', s: 512, m: 'maskable', pal: true },
  { file: 'android/twa/store_icon.png', s: storeS, m: 'store' },
];

const page = pathToFileURL(join(HERE, 'icon.html')).href;
const cr = await openChrome();
try {
  for (const t of TARGETS) {
    await cr.viewport(t.s, t.s, { transparent: t.m === 'any' });
    await cr.navigate(`${page}?s=${t.s}&m=${t.m}`);
    if (!(await cr.ev('window.done === true'))) throw new Error('icon.html이 다 그리지 못했습니다: ' + t.file);
    await cr.frames(2);
    const { w, h, rgba } = decodePNG(await cr.capture(t.s, t.s));
    let png;
    if (t.pal) { const q = quantize(rgba); png = encodePalette(w, h, q.idx, q.pal); }
    else png = encodeRGBA(w, h, rgba);
    const dest = OUT ? join(OUT, t.file) : join(ROOT, t.file);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, png);
    console.log(`생성: ${dest}  (${t.s} x ${t.s}, ${(png.length / 1024).toFixed(0)} KB)`);
  }
  if (cr.problems.length) throw new Error('페이지 오류: ' + cr.problems.join(' | '));
  if (cr.blocked.length) console.log('막은 외부 요청:', cr.blocked.join(', '));
} finally {
  cr.close();
}
