'use strict';
// 최종 상수로 365일 생성 → 보장(G1) 실패 없음 · 창 폭 · 늦은 도착 · 하루 만점 상한
const P = require('./proto.js');
const S = require('./score.js');
const { RUNS, buildCourse, lateMaxOf, slotY } = P;
Object.assign(RUNS[0], { dx0: 610, dx1: 575 });
Object.assign(RUNS[1], { dx0: 610, dx1: 575 });
const days = +(process.env.DAYS || 365);
const t0 = Date.now();
let dayMaxes = [], lateR = [0, 0, 0], late2 = [0, 0, 0], retries = [0, 0, 0], fbs = [0, 0, 0];
const wins = [[], [], []], ampUse = [[], [], []];
for (let d = 0; d < days; d++) {
  const date = new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10);
  let dm = 0;
  for (let ri = 0; ri < 3; ri++) {
    const c = buildCourse(date, ri, 12);         // +12 overdrive gates also solved
    retries[ri] += c.stats.retries; fbs[ri] += c.stats.fallbacks;
    for (const g of c.list) {
      lateR[ri] = Math.max(lateR[ri], g.lateMax);
      if (g.win) wins[ri].push(g.win.w / g.v);
      ampUse[ri].push(g.A);
    }
    dm += S.estimateMax({ list: c.list }, RUNS[ri]);
  }
  dayMaxes.push(dm);
}
const q = (a, f) => { const s = a.slice().sort((x, y) => x - y); return s[Math.floor(f * (s.length - 1))]; };
console.log('days', days, 'ms/day', ((Date.now() - t0) / days).toFixed(1));
for (let ri = 0; ri < 3; ri++) console.log(RUNS[ri].key, 'lateMax px', lateR[ri].toFixed(1), 'win s min/p10/p50', q(wins[ri], 0).toFixed(3), q(wins[ri], 0.1).toFixed(3), q(wins[ri], 0.5).toFixed(3), 'retries', retries[ri], 'fallbacks', fbs[ri], 'A p50', q(ampUse[ri], 0.5).toFixed(0));
console.log('dayMax (analytic upper bound) min/p50/max', q(dayMaxes, 0).toFixed(0), q(dayMaxes, 0.5).toFixed(0), q(dayMaxes, 1).toFixed(0));
