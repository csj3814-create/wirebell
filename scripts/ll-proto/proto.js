'use strict';
// LATCHLINE movement + course construction + solver prototype (calibration only)
const W = 1280, H = 720, HX = 358, EX = 60, DART_K = 1.5, DOCK_D = HX / DART_K;
const RIDE_D = HX - EX;                 // 298
const SNAG = 36, SHIP_R = 10, SNAP_D = 40, MARGIN = 40, STAR_R = 22, MIN_RIDE_D = 8;
const TWO_PI = 6.283185307179586, PI = 3.141592653589793, HALF_PI = 1.5707963267948966;
function sinP(x) {
  x = x - TWO_PI * Math.floor(x / TWO_PI + 0.5);
  if (x > HALF_PI) x = PI - x; else if (x < -HALF_PI) x = -PI - x;
  const x2 = x * x;
  return x * (1 + x2 * (-1 / 6 + x2 * (1 / 120 + x2 * (-1 / 5040 + x2 * (1 / 362880 + x2 * (-1 / 39916800))))));
}
function cosP(x) { return sinP(x + HALF_PI); }
function asinP(r) { let lo = -HALF_PI, hi = HALF_PI; for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (sinP(m) < r) lo = m; else hi = m; } return (lo + hi) / 2; }
function hashStr(s) { let h = 2166136261 >>> 0; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function mulberry32(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

const RUNS = [
  { key: 'r1', len: 20, v0: 250, v1: 350, dx0: 610, dx1: 575, a0: 90, a1: 150, w0: 1.8, w1: 2.3, h0: 70, h1: 58, pulse: 999, laser: 999, stars: 0.5, line: 0.14, wmin: 0.22 },
  { key: 'r2', len: 40, v0: 270, v1: 420, dx0: 610, dx1: 575, a0: 110, a1: 200, w0: 2.0, w1: 2.8, h0: 64, h1: 52, pulse: 10, laser: 8, stars: 0.42, line: 0.12, wmin: 0.15 },
  { key: 'r3', len: 32, v0: 310, v1: 460, dx0: 560, dx1: 450, a0: 140, a1: 220, w0: 2.4, w1: 3.2, h0: 58, h1: 48, pulse: 6, laser: 4, stars: 0.36, line: 0.10, wmin: 0.11 },
];
function lerp(a, b, t) { return a + (b - a) * t; }
function vAt(R, i) { const p = Math.min(1, Math.max(0, (i - 1) / (R.len - 1))); return lerp(R.v0, R.v1, p); }

function slotY(g, D) { return g.base + g.A * sinP(g.w * (D - g.D0) + g.phi); }
function slotV(g, D) { return g.A * g.w * cosP(g.w * (D - g.D0) + g.phi); }   // dy/dD
function slotH(g, D) { return g.pA ? g.h0 * (1 + g.pA * sinP(g.pw * (D - g.D0) + g.psi)) : g.h0; }
function lit(g, D) { const L = g.laser; if (!L) return false; const t = D - L.Don; const m = t - L.P * Math.floor(t / L.P); return m < L.on; }
function lateMaxOf(dx) { return Math.max(0, RIDE_D - dx * (1 - 1 / (1 + DART_K * RIDE_D / HX))); }
function arriveD(gi, Dr, gn) {
  const s = Dr - gi.D0, q = DART_K * s / HX, dx = gn.G - gi.G;
  return dx <= DOCK_D + s ? Dr + dx / (1 + q) : Dr + dx - s;
}
// 릴리스 판정 (clean 또는 snag)
function releaseOutcome(gi, Dr, gn) {
  if (gi.laser && Dr >= gi.laser.Don) return 0;            // 불에 탔다
  const y = slotY(gi, Dr), Da = arriveD(gi, Dr, gn);
  if (lit(gn, Da)) return 0;
  const e = Math.abs(y - slotY(gn, Da)), h = slotH(gn, Da);
  if (e <= h - SHIP_R) return 2;
  if (e <= h + SNAG) return 1;
  return 0;
}
function winRange(g) { return [g.D0 + g.lateMax + SNAP_D, g.D0 + RIDE_D - 4]; }
// 가장 긴 clean 창 (D 폭, 시작, 끝)
function bestWindow(gi, gn, lo, hi, need) {
  let best = 0, bs = 0, be = 0, run = 0, rs = 0;
  for (let D = lo; D <= hi; D += 1) {
    if (releaseOutcome(gi, D, gn) >= need) { if (!run) rs = D; run++; if (run > best) { best = run; bs = rs; be = D; } }
    else run = 0;
  }
  return { w: best, s: bs, e: be };
}

function buildCourse(dateStr, ri, extraGates) {
  const R = RUNS[ri];
  const r = mulberry32(hashStr('LATCHLINE-v1:' + dateStr + ':' + R.key));
  const list = [];
  const n = R.len + (extraGates || 0);
  let stats = { retries: 0, fallbacks: 0 };
  // gate 1
  {
    const G = W + 80, v = vAt(R, 1);
    const g = { i: 1, G, D0: G - HX, v, A: 0, w: 0, phi: 0, base: H / 2, h0: ri === 0 ? 84 : R.h0, pA: 0, laser: null, lateMax: 0, stars: [], line: false, gold: 0 };
    if (ri > 0) { g.A = R.a0 * 0.7; g.w = R.w0 / v; g.base = H / 2 + (r() < 0.5 ? -1 : 1) * g.A * 0.5; const th = asinP((H / 2 - g.base) / g.A); g.phi = th; }
    for (let k = 0; k < 20; k++) r();
    list.push(g);
  }
  for (let i = 2; i <= n; i++) {
    const gi = list[list.length - 1];
    const p = Math.min(1, (i - 1) / (R.len - 1));
    // fixed draw count
    const d = []; for (let k = 0; k < 20; k++) d.push(r());
    const v = vAt(R, Math.min(i, R.len)) + Math.max(0, i - R.len) * 2.4;
    const dx = lerp(R.dx0, R.dx1, p) * (0.94 + 0.12 * d[0]);
    let A = lerp(R.a0, R.a1, p) * (0.85 + 0.3 * d[1]);
    let wt = lerp(R.w0, R.w1, p) * (0.9 + 0.2 * d[2]);
    let h = lerp(R.h0, R.h1, Math.pow(p, 1.2)) * (0.92 + 0.16 * d[3]);
    if (ri === 0 && i === 2) { A = 70; wt = 1.6; h = 76; }
    A = Math.min(A, 2 * (R.h1 * 0.92 - SHIP_R) / (R.wmin * wt));   // VCAP: 정적 표적 폴백이 항상 통과
    const G = gi.G + dx;
    const wantLaserPrev = gi.laserFlag;
    let ok = false, g = null;
    const [lo, hi] = winRange(gi);
    for (let attempt = 0; attempt < 10 && !ok; attempt++) {
      const rr = attempt === 0 ? d : (() => { const sr = mulberry32(hashStr('RETRY:' + dateStr + ':' + R.key + ':' + i + ':' + attempt)); const a = []; for (let k = 0; k < 20; k++) a.push(sr()); return a; })();
      const fb = attempt >= 8;               // fallback
      g = { i, G, D0: G - HX, v, A: fb ? A * (attempt === 8 ? 0.6 : 0) : A, w: wt / v, phi: 0, base: H / 2, h0: fb ? h + 8 : h, pA: 0, pw: 0, psi: 0, laser: null, lateMax: lateMaxOf(dx), stars: [], line: false, laserFlag: false };
      // golden release on gi
      let Dg;
      if (!fb && gi.line && gi.lineRet && gi.lineRet >= lo && gi.lineRet <= hi) Dg = gi.lineRet;
      else if (fb) { // slowest point of gi's window
        const m = Math.ceil(R.wmin * gi.v / 2) + 1;      // 창이 양쪽으로 열리도록 가장자리는 피한다
        let bv = Infinity; Dg = lo + m; for (let D = lo + m; D <= hi - m; D++) { const s = Math.abs(slotV(gi, D)); if (s < bv) { bv = s; Dg = D; } }
      } else Dg = lerp(lo, hi, 0.1 + 0.8 * rr[4]);
      if (gi.laserFlag) { // deadline after golden
        const Don = Math.min(gi.D0 + RIDE_D - 10, Dg + 70 + 80 * rr[10]);
        const offLen = Don - (gi.D0 - 160), on = 0.55 * gi.v;
        gi.laser = { Don, P: offLen + on, on };
      }
      const ys = slotY(gi, Dg);
      const Da = arriveD(gi, Dg, g);
      const hmax = g.h0 * (1 + 0.18);
      // line gate?
      const lineGate = !fb && i > 3 && i < n - 1 && !gi.laserFlag && rr[17] < R.line;
      if (g.A > 0) {
        const lo2 = MARGIN + hmax + g.A, hi2 = H - MARGIN - hmax - g.A;
        if (lo2 > hi2) { g.A = Math.max(0, (H - 2 * MARGIN - 2 * hmax) / 2 - 1); }
        const L2 = MARGIN + hmax + g.A, H2 = H - MARGIN - hmax - g.A;
        let th;
        if (lineGate) {
          const rho = lerp(SNAP_D + 40, RIDE_D - 70, rr[18]);
          const delta = g.w * rho / 2;
          const up = rr[5] < 0.5;
          th = up ? HALF_PI - delta : -(HALF_PI - delta);
          g.base = Math.min(H2, Math.max(L2, ys - g.A * sinP(th)));
          g.line = true; g.lineY = ys; g.lineRet = Da + rho;
        } else {
          const bl = Math.max(L2, ys - 0.9 * g.A), bh = Math.min(H2, ys + 0.9 * g.A);
          g.base = bl <= bh ? lerp(bl, bh, rr[6]) : (ys < H / 2 ? L2 : H2);
          const ratio = Math.max(-1, Math.min(1, (ys - g.base) / g.A));
          th = asinP(ratio); if (rr[5] < 0.5) th = PI - th;
        }
        g.phi = th - g.w * (Da - g.D0);
      } else { g.base = Math.min(H - MARGIN - hmax, Math.max(MARGIN + hmax, ys)); }
      if (!fb && i >= R.pulse && rr[7] < (0.15 + 0.25 * p)) { g.pA = 0.10 + 0.08 * rr[8]; g.pw = (2.2 + rr[9]) / v; g.psi = rr[11] * TWO_PI; }
      if (!fb && i >= R.laser && i < n && rr[12] < (0.12 + 0.25 * p)) g.laserFlag = true;
      const bw = bestWindow(gi, g, lo, hi, 2);
      ok = bw.w >= R.wmin * gi.v;
      if (ok) { gi.win = bw; gi.gold = Dg; if (attempt) stats.retries++; if (fb) stats.fallbacks++; }
      else if (gi.laserFlag && attempt === 7) { gi.laserFlag = false; gi.laser = null; }
      if (ok) {
        // stars: rows on flight gi->g at a clean-landing height
        if (rr[13] < R.stars) {
          const cand = [];
          for (let D = lo; D <= hi; D += 2) if (releaseOutcome(gi, D, g) === 2) cand.push(D);
          if (cand.length) {
            const mid = (bw.s + bw.e) / 2, edge = cand.filter(D => Math.abs(D - mid) >= 0.32 * bw.w);
            const pool = edge.length ? edge : cand;
            const Ds = pool[(rr[14] * pool.length) | 0];
            const y = slotY(gi, Ds), cnt = 3 + ((rr[15] * 2) | 0);
            const span = (cnt - 1) * 46, x0 = gi.G + 80 + (dx - 160 - span) * rr[16];
            for (let k = 0; k < cnt; k++) gi.stars.push({ wx: x0 + k * 46, y });
          }
        }
      }
    }
    if (!ok) throw new Error('unsolvable ' + dateStr + ' ' + R.key + ' ' + i);
    list.push(g);
  }
  return { list, stats };
}

// ---------- 시뮬레이션 봇 ----------
function gauss(rng) { let u = 0, v = 0; while (u === 0) u = rng(); v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TWO_PI * v); }
const SC = { GATE: 6, THREAD: 18, STRAIGHT: 10, HOT: 30, LAST: 12, STAR: 10, FIN: 1000 };
function multOf(c) { return 1 + Math.min(9, (c / 3) | 0); }
// mode: 'safe' aims at window centre; 'greedy' picks best-scoring clean release; sigma in s
function runBot(course, R, mode, sigma, rng) {
  const L = course.list;
  let chain = 0, score = 0, snags = 0, ejects = 0, gates = 0, stars = 0, lasts = 0, hots = 0, maxM = 1;
  let entryD = L[0].D0;  // latched at gate 1 (assume clean)
  for (let i = 0; i < R.len - 1; i++) {
    const gi = L[i], gn = L[i + 1];
    const lo = Math.max(entryD + SNAP_D, gi.D0 + SNAP_D), hi = gi.D0 + RIDE_D - 4;
    let target;
    if (mode === 'safe') { target = gi.win ? (gi.win.s + gi.win.e) / 2 : gi.gold; }
    else {
      let best = -1; target = gi.gold;
      for (let D = lo; D <= hi; D++) {
        if (releaseOutcome(gi, D, gn) !== 2) continue;
        // 실행 오차 감안: ±sigma 안에서도 clean인지 (안전여유)
        const m = Math.max(1, Math.round(sigma * gi.v * 1.0));
        if (releaseOutcome(gi, D - m, gn) < 1 || releaseOutcome(gi, D + m, gn) < 1) continue;
        const y = slotY(gi, D);
        let pts = 0; for (const s of gi.stars) if (Math.abs(s.y - y) < STAR_R) pts += SC.STAR + 0.5;
        if (gi.G - D <= 140) pts += SC.LAST + 1;
        if (gi.laser && gi.laser.Don - D <= 0.25 * gi.v && D < gi.laser.Don) pts += SC.HOT + 1;
        pts -= Math.abs(D - (lo + hi) / 2) * 0.001;
        if (pts > best) { best = pts; target = D; }
      }
    }
    let Dr = target + gauss(rng) * sigma * gi.v;
    Dr = Math.max(entryD + MIN_RIDE_D, Math.min(gi.D0 + RIDE_D, Dr));
    const eject = Dr >= gi.D0 + RIDE_D;
    if (eject) { ejects++; chain = Math.max(0, chain - 2); }
    let m = multOf(chain);
    const y = slotY(gi, Dr);
    // scoring at release
    if (!eject && gi.G - Dr <= 140) { score += SC.LAST * m; chain += 2; lasts++; }
    if (gi.laser && Dr < gi.laser.Don && gi.laser.Don - Dr <= 0.25 * gi.v) { score += SC.HOT * m; chain += 2; hots++; }
    if (gi.laser && Dr >= gi.laser.Don) return { score, gates, dead: true, at: i + 1, snags, ejects, stars, maxM, lasts, hots };
    for (const s of gi.stars) if (Math.abs(s.y - y) < STAR_R) { m = multOf(chain); score += SC.STAR * m; chain += 1; stars++; }
    const out = releaseOutcome(gi, Dr, gn);
    const Da = arriveD(gi, Dr, gn);
    if (out === 0) return { score, gates, dead: true, at: i + 2, snags, ejects, stars, maxM, lasts, hots };
    if (out === 1) { snags++; chain = Math.max(0, chain - 1); }
    m = multOf(chain); maxM = Math.max(maxM, m);
    score += SC.GATE * m; gates++;
    entryD = Da;
  }
  score += SC.FIN;
  return { score, gates, dead: false, snags, ejects, stars, maxM, lasts, hots };
}

module.exports = { RUNS, buildCourse, runBot, bestWindow, winRange, slotY, arriveD, releaseOutcome, mulberry32, hashStr, lateMaxOf, HX, EX, SNAP_D, RIDE_D };

if (require.main === module) {
  const days = 30;
  const t0 = Date.now();
  const agg = RUNS.map(() => ({ wins: [], retries: 0, fb: 0, gates: 0 }));
  const courses = [];
  for (let d = 0; d < days; d++) {
    const date = new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10);
    const day = [];
    for (let ri = 0; ri < 3; ri++) {
      const c = buildCourse(date, ri, 0);
      day.push(c);
      agg[ri].retries += c.stats.retries; agg[ri].fb += c.stats.fallbacks;
      for (const g of c.list) if (g.win) { agg[ri].wins.push(g.win.w / g.v); agg[ri].gates++; }
    }
    courses.push(day);
  }
  console.log('build ms per day', ((Date.now() - t0) / days).toFixed(1));
  for (let ri = 0; ri < 3; ri++) {
    const w = agg[ri].wins.sort((a, b) => a - b);
    const q = f => w[Math.floor(f * (w.length - 1))].toFixed(3);
    console.log(RUNS[ri].key, 'gates', agg[ri].gates, 'clean window s: min', q(0), 'p10', q(0.1), 'p50', q(0.5), 'p90', q(0.9), 'retries', agg[ri].retries, 'fallbacks', agg[ri].fb);
  }
  for (const sigma of [0.03, 0.05, 0.08, 0.11]) {
    const rng = mulberry32(42);
    const res = RUNS.map(() => ({ clear: 0, n: 0, snag: 0, gates: 0 }));
    for (let d = 0; d < days; d++) for (let ri = 0; ri < 3; ri++) for (let rep = 0; rep < 10; rep++) {
      const o = runBot(courses[d][ri], RUNS[ri], 'safe', sigma, rng);
      res[ri].n++; if (!o.dead) res[ri].clear++; res[ri].snag += o.snags; res[ri].gates += o.gates;
    }
    console.log('safe sigma', sigma, res.map((x, ri) => RUNS[ri].key + ' clear ' + (100 * x.clear / x.n).toFixed(0) + '% snag/gate ' + (x.snag / Math.max(1, x.gates)).toFixed(2)).join(' | '));
  }
}
