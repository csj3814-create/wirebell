'use strict';
// 판정용 빠른 확인: R2/R3 게이트 간격을 좁혔을 때 생성·창·도킹 전 도착 비율·안전봇 완주율
const P = require('./proto.js');
const { RUNS, buildCourse, slotY, arriveD, releaseOutcome, runBot, mulberry32, HX, RIDE_D } = P;
const variant = process.argv[2] || 'final';
if (variant === 'final') {
  Object.assign(RUNS[0], { dx0: 610, dx1: 575 });
  Object.assign(RUNS[1], { dx0: +(process.env.R2A||560), dx1: +(process.env.R2B||480) });
  Object.assign(RUNS[2], { dx0: +(process.env.R3A||520), dx1: +(process.env.R3B||420) });
} else {
  Object.assign(RUNS[0], { dx0: 610, dx1: 575 });
  Object.assign(RUNS[1], { dx0: 610, dx1: 575 });
}
const days = +(process.env.DAYS || 120);
const q = (a, f) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(f * (s.length - 1))]; };
const wins = [[], [], []], fbs = [0, 0, 0], nG = [0, 0, 0], late = [0, 0, 0], predock = [[0, 0], [0, 0], [0, 0]];
const clr = {}; const sig = [0, 0.06, 0.08, 0.11];
let fail = 0;
for (let d = 0; d < days; d++) {
  const date = new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10);
  for (let ri = 0; ri < 3; ri++) {
    let c; try { c = buildCourse(date, ri, 12); } catch (e) { fail++; continue; }
    fbs[ri] += c.stats.fallbacks; nG[ri] += c.list.length;
    for (let i = 0; i < c.list.length - 1; i++) {
      const g = c.list[i], gn = c.list[i + 1];
      late[ri] = Math.max(late[ri], gn.lateMax);
      if (g.win) wins[ri].push(g.win.w / g.v);
      // 도킹 전 도착: 깨끗한 놓기 중 도착 D > D0_n 인 비율
      if (g.win) for (let D = g.win.s; D <= g.win.e; D += 2) { predock[ri][1]++; if (arriveD(g, D, gn) > gn.D0 + 0.5) predock[ri][0]++; }
    }
    for (const s of sig) {
      const rng = mulberry32(d * 7 + ri * 101 + Math.round(s * 1000));
      for (let t = 0; t < 4; t++) { const r = runBot(c, RUNS[ri], 'safe', s, rng); const k = ri + ':' + s; clr[k] = clr[k] || [0, 0]; clr[k][1]++; if (!r.dead) clr[k][0]++; }
    }
  }
}
console.log('variant', variant, 'days', days, 'unsolvable', fail);
for (let ri = 0; ri < 3; ri++) console.log(RUNS[ri].key, 'lateMax', late[ri].toFixed(0), 'win s min/p10/p50', q(wins[ri], 0).toFixed(3), q(wins[ri], 0.1).toFixed(3), q(wins[ri], 0.5).toFixed(3), 'fallback%', (100 * fbs[ri] / nG[ri]).toFixed(2), 'predock% of clean releases', (100 * predock[ri][0] / predock[ri][1]).toFixed(1), 'safe clear% σ', sig.map(s => (100 * clr[ri + ':' + s][0] / clr[ri + ':' + s][1]).toFixed(0)).join('/'));
