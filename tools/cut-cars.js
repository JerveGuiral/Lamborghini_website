// Cuts the four studio car photos in source/ out of their white backgrounds and writes
// assets/car-N.webp (1340 x 512 transparent crops) plus assets/cars.js (the same images as data URIs,
// so index.html also works when opened straight from disk).
// Usage: npm i sharp && node tools/cut-cars.js [--debug]
const sharp = require('sharp');
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '../source/');
const OUT = path.join(__dirname, '../assets/');
const DEBUG = process.argv.includes('--debug');
const DBG = path.join(__dirname, '../debug/');
fs.mkdirSync(OUT, { recursive: true });
if (DEBUG) fs.mkdirSync(DBG, { recursive: true });

const CROP = { x: 50, y: 190, w: 1340, h: 512 };

// Hand-measured from the photos (source pixels).
const CARS = [
  { file: '1.jpg', sill: 589, ground: 630, wheels: [[308, 524, 107], [1087, 525, 104]], capR: 7.5, marks: [] },
  { file: '2.jpg', sill: 591, ground: 630, wheels: [[308, 524, 107], [1087, 525, 104]], capR: 7.5,
    marks: [[446, 553.2, 491, 554.6, 3.2]] },
  { file: '3.jpg', sill: 592, ground: 630, wheels: [[308, 524, 107], [1087, 525, 104]], capR: 7.5, marks: [] },
  { file: '4.jpg', sill: [573, 584], ground: 642, wheels: [[329, 539, 103], [1113, 539, 103]], capR: 8.5, marks: [] },
];

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

async function processCar(car, idx) {
  const { data, info } = await sharp(SRC + car.file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  const px = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) px[i] = data[i];
  const Lum = (i) => (px[i * 3] + px[i * 3 + 1] + px[i * 3 + 2]) / 3;

  // ---- 1. Paint out the logo centre caps (fill disc with the dark hub colour around it).
  for (const [cx, cy] of car.wheels) {
    const r = car.capR, ring = [];
    for (let y = Math.floor(cy - r - 6); y <= cy + r + 6; y++)
      for (let x = Math.floor(cx - r - 6); x <= cx + r + 6; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > r + 1.5 && d < r + 4.5) { const i = y * W + x; ring.push([Lum(i), px[i * 3], px[i * 3 + 1], px[i * 3 + 2]]); }
      }
    ring.sort((a, b) => a[0] - b[0]);
    const pick = ring.slice(0, Math.max(1, Math.floor(ring.length * 0.45)));
    const fill = [0, 1, 2].map((c) => pick.reduce((s, p) => s + p[c + 1], 0) / pick.length);
    for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++)
      for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) {
        const d = Math.hypot(x - cx, y - cy);
        const w = clamp((r + 1 - d) / 1.5, 0, 1);
        if (w <= 0) continue;
        // a faint radial sheen so it reads as a plain cap, not a hole
        const sheen = 1 + 0.18 * clamp(1 - Math.hypot(x - cx + r * 0.3, y - cy + r * 0.35) / r, 0, 1);
        const i = y * W + x;
        for (let c = 0; c < 3; c++) px[i * 3 + c] = px[i * 3 + c] * (1 - w) + fill[c] * sheen * w;
      }
  }

  // ---- 2. Paint out badge marks (same method as the spec's tank marks).
  const orig = Float32Array.from(px);
  const bil = (x, y, c) => {
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const g = (xx, yy) => orig[(clamp(yy, 0, H - 1) * W + clamp(xx, 0, W - 1)) * 3 + c];
    return g(x0, y0) * (1 - fx) * (1 - fy) + g(x0 + 1, y0) * fx * (1 - fy) + g(x0, y0 + 1) * (1 - fx) * fy + g(x0 + 1, y0 + 1) * fx * fy;
  };
  for (const [x0, y0, x1, y1, half] of car.marks) {
    const len = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / len, uy = (y1 - y0) / len, nx = -uy, ny = ux;
    for (let y = Math.floor(Math.min(y0, y1) - 18); y <= Math.max(y0, y1) + 18; y++)
      for (let x = Math.floor(Math.min(x0, x1) - 18); x <= Math.max(x0, x1) + 18; x++) {
        const dx = x - x0, dy = y - y0, along = dx * ux + dy * uy, n = dx * nx + dy * ny;
        const out = Math.max(-3 - along, along - len - 3, 0);
        const w = clamp((half + 1.5 - Math.abs(n)) / 2.5, 0, 1) * Math.max(0, 1 - out / 4);
        if (w <= 0) continue;
        const cx = x0 + ux * along, cy = y0 + uy * along, i = y * W + x;
        const t = clamp((n + half) / (2 * half), 0, 1);
        for (let c = 0; c < 3; c++) {
          let up = 0, dn = 0;
          for (const k of [-3, 0, 3]) {
            up += bil(cx - nx * (half + 2) + ux * k, cy - ny * (half + 2) + uy * k, c);
            dn += bil(cx + nx * (half + 2) + ux * k, cy + ny * (half + 2) + uy * k, c);
          }
          const f = (up / 3) * (1 - t) + (dn / 3) * t;
          px[i * 3 + c] = px[i * 3 + c] * (1 - w) + f * w;
        }
      }
  }

  // ---- 3. Segment: BG (studio, flood from border), SHADOW (below sill, outside tyres), CAR.
  const BG = 1, SH = 2, CAR = 0;
  const lab = new Uint8Array(N);
  const neutralLight = (i) => {
    const r = px[i * 3], g = px[i * 3 + 1], b = px[i * 3 + 2];
    return Math.max(r, g, b) - Math.min(r, g, b) < 18 && (r + g + b) / 3 > 185;
  };
  const stack = [];
  for (let x = 0; x < W; x++) { stack.push(x, (H - 1) * W + x); }
  for (let y = 0; y < H; y++) { stack.push(y * W, y * W + W - 1); }
  while (stack.length) {
    const i = stack.pop();
    if (lab[i] === BG || !neutralLight(i)) continue;
    lab[i] = BG;
    const x = i % W, y = (i / W) | 0;
    if (x > 0) stack.push(i - 1); if (x < W - 1) stack.push(i + 1);
    if (y > 0) stack.push(i - W); if (y < H - 1) stack.push(i + W);
  }

  // sill per column
  const sill = new Float32Array(W);
  if (Array.isArray(car.sill)) {
    const [smin, smax] = car.sill;
    const low = new Float32Array(W).fill(smax);
    for (let x = 0; x < W; x++) for (let y = 700; y > 450; y--) if (Lum(y * W + x) < 45) { low[x] = y; break; }
    const xa = car.wheels[0][0] + car.wheels[0][2], xb = car.wheels[1][0] - car.wheels[1][2];
    for (let x = 0; x < W; x++) {
      if (x < xa || x > xb) { sill[x] = smax; continue; }
      const win = [];
      for (let k = -15; k <= 15; k++) win.push(low[clamp(x + k, 0, W - 1)]);
      win.sort((a, b) => a - b);
      sill[x] = clamp(win[15], smin, smax);
    }
  } else sill.fill(car.sill);

  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (lab[i] === BG || y <= sill[x]) continue;
    let inWheel = false;
    for (const [cx, cy, R] of car.wheels) if (Math.hypot(x - cx, y - cy) < R + 1) inWheel = true;
    if (!inWheel) lab[i] = SH;
  }

  // relaxed flood near the sill: tinted floor reflections just under the bumpers
  {
    const st = [];
    for (let i = 0; i < N; i++) if (lab[i] !== CAR) st.push(i);
    const ok = (j) => {
      const x = j % W, y = (j / W) | 0;
      if (lab[j] !== CAR || y <= sill[x] - 34) return false;
      const r = px[j * 3], g = px[j * 3 + 1], b = px[j * 3 + 2];
      return Math.max(r, g, b) - Math.min(r, g, b) < 62 && (r + g + b) / 3 > 120;
    };
    while (st.length) {
      const i = st.pop(), x = i % W, y = (i / W) | 0;
      const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
      for (const j of nb) if (j >= 0 && ok(j)) { lab[j] = SH; st.push(j); }
    }
  }

  // drop small CAR specks
  const comp = new Int32Array(N).fill(-1); const sizes = [];
  for (let s = 0; s < N; s++) {
    if (lab[s] !== CAR || comp[s] >= 0) continue;
    const id = sizes.length; let n = 0; const st = [s]; comp[s] = id;
    while (st.length) {
      const i = st.pop(); n++;
      const x = i % W, y = (i / W) | 0;
      const nb = [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1];
      for (const j of nb) if (j >= 0 && lab[j] === CAR && comp[j] < 0) { comp[j] = id; st.push(j); }
    }
    sizes.push(n);
  }
  for (let i = 0; i < N; i++) if (lab[i] === CAR && sizes[comp[i]] < 2500) lab[i] = SH;

  // ---- 4. Alpha + colour.
  const out = new Float32Array(N * 4);
  // distance (chessboard, up to 3) from BG for matting
  const dist = new Uint8Array(N).fill(9);
  for (let i = 0; i < N; i++) if (lab[i] === BG) dist[i] = 0;
  for (let pass = 1; pass <= 3; pass++)
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x; if (dist[i] < 9) continue;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) if (dist[i + dy * W + dx] === pass - 1) dist[i] = pass;
    }

  const shadowA = (L) => clamp(((252 - L) / 252 - 0.025) / 0.975, 0, 1);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, o = i * 4;
    if (lab[i] !== CAR) {
      out[o] = 10; out[o + 1] = 7; out[o + 2] = 10; out[o + 3] = shadowA(Lum(i));
      continue;
    }
    let r = px[i * 3], g = px[i * 3 + 1], b = px[i * 3 + 2], a = 1;
    if (dist[i] <= 2) {
      // foreground reference: interior car pixels nearby; background reference: nearby BG pixels
      let F = [0, 0, 0], fn = 0, B = [0, 0, 0], bn = 0;
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
        const j = yy * W + xx;
        if (lab[j] === CAR && dist[j] >= 3) { F[0] += px[j * 3]; F[1] += px[j * 3 + 1]; F[2] += px[j * 3 + 2]; fn++; }
        else if (lab[j] === BG && Math.abs(dx) <= 2 && Math.abs(dy) <= 2) { B[0] += px[j * 3]; B[1] += px[j * 3 + 1]; B[2] += px[j * 3 + 2]; bn++; }
      }
      if (fn && bn) {
        F = F.map((v) => v / fn); B = B.map((v) => v / bn);
        const fb = [F[0] - B[0], F[1] - B[1], F[2] - B[2]];
        const den = fb[0] ** 2 + fb[1] ** 2 + fb[2] ** 2;
        if (den > 900) {
          a = clamp(((r - B[0]) * fb[0] + (g - B[1]) * fb[1] + (b - B[2]) * fb[2]) / den, 0, 1);
          if (a > 0.08) { r = (r - (1 - a) * B[0]) / a; g = (g - (1 - a) * B[1]) / a; b = (b - (1 - a) * B[2]) / a; }
          else { r = F[0]; g = F[1]; b = F[2]; }
        }
      }
    }
    out[o] = clamp(r, 0, 255); out[o + 1] = clamp(g, 0, 255); out[o + 2] = clamp(b, 0, 255); out[o + 3] = a;
  }

  // ---- 5. Crop + edge fade of the shadow alpha so nothing ends in a hard line.
  const cw = CROP.w, ch = CROP.h, buf = Buffer.alloc(cw * ch * 4);
  for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
    const sx = x + CROP.x, sy = y + CROP.y, i = sy * W + sx, o = i * 4, d = (y * cw + x) * 4;
    let a = out[o + 3];
    if (lab[i] !== CAR) {
      const e = Math.min(x, cw - 1 - x, y, ch - 1 - y);
      a *= clamp(e / 28, 0, 1);
    }
    buf[d] = Math.round(out[o]); buf[d + 1] = Math.round(out[o + 1]); buf[d + 2] = Math.round(out[o + 2]);
    buf[d + 3] = Math.round(a * 255);
  }

  const name = 'car-' + idx;
  await sharp(buf, { raw: { width: cw, height: ch, channels: 4 } }).webp({ quality: 90, alphaQuality: 100, effort: 6, smartSubsample: true }).toFile(OUT + name + '.webp');
  if (DEBUG) {
  // preview on a coloured floor
  const bgc = [[143, 61, 15], [138, 26, 26], [47, 107, 31], [134, 100, 0]][idx];
  const pv = Buffer.alloc(cw * ch * 3);
  for (let y = 0; y < ch; y++) {
    const mix = 0.15 + 0.7 * (y / ch);
    const base = bgc.map((c) => c + (255 - c) * mix);
    for (let x = 0; x < cw; x++) {
      const d = (y * cw + x) * 4, a = buf[d + 3] / 255;
      for (let c = 0; c < 3; c++) pv[(y * cw + x) * 3 + c] = Math.round(buf[d + c] * a + base[c] * (1 - a));
    }
  }
  await sharp(pv, { raw: { width: cw, height: ch, channels: 3 } }).png().toFile(DBG + name + '-preview.png');
  }

  return {
    ground: car.ground - CROP.y,
    wheels: car.wheels.map(([x]) => x - CROP.x),
    size: fs.statSync(OUT + name + '.webp').size,
  };
}

(async () => {
  const meta = [];
  for (let i = 0; i < CARS.length; i++) meta.push(await processCar(CARS[i], i));
  fs.writeFileSync(OUT + 'meta.json', JSON.stringify({ crop: CROP, cars: meta }, null, 1));
  const uris = CARS.map((_, i) => 'data:image/webp;base64,' + fs.readFileSync(OUT + 'car-' + i + '.webp').toString('base64'));
  fs.writeFileSync(OUT + 'cars.js', '/* generated by tools/cut-cars.js */\nwindow.CAR_IMAGES = ' + JSON.stringify(uris) + ';\n');
  console.log(JSON.stringify(meta));
})();
