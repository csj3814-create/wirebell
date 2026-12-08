'use strict';
// 점수 봇 — 메달 기준선 보정용. 'liner'는 풀린 채 통과(THREAD/STRAIGHT)도 노린다.
const P = require('./proto.js');
const { RUNS, buildCourse, slotY, arriveD, mulberry32, HX, EX, SNAP_D, RIDE_D } = P;
const SHIP_R = 10, SNAG = 36, STAR_R = 22;
const SC = { GATE: 6, THREAD: 18, STRAIGHT: 10, HOT: 30, LAST: 12, STAR: 10, FIN: 1000 };
const CH = { SKILL: 2, STAR: 1, PLAIN: +(process.env.PLAIN || 0), SNAG: -1, EJECT: -2 };
const LAST_X = +(process.env.LASTX || 120), HOT_D = +(process.env.HOTD || 0.15); const ROWCH = process.env.ROWCH === '1';
function multOf(c) { return 1 + Math.min(9, (c / 3) | 0); }
function lit(g, D) { const L = g.laser; if (!L) return false; const t = D - L.Don; const m = t - L.P * Math.floor(t / L.P); return m < L.on; }
function slotH(g, D) { return g.pA ? g.h0 * (1 + g.pA * Math.sin(g.pw * (D - g.D0) + g.psi)) : g.h0; }
function slotVn(g, D) { return Math.abs(Math.cos(g.w * (D - g.D0) + g.phi)); }   // |cos| (THREAD 판정)
function gauss(rng) { let u = 0; while (u === 0) u = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307 * rng()); }
// contact: 0 crash, 1 snag-latch, 2 clean (latch or pass)
function contact(g, y, Da, armed) {
  if (lit(g, Da)) return 0;
  const e = Math.abs(y - slotY(g, Da)), h = slotH(g, Da);
  if (e <= h - SHIP_R) return 2;
  if (armed && e <= h + SNAG) return 1;
  return 0;
}
// 릴리스 D에서 시작해 gate j..까지 풀린 채 가는 계획의 가치 (lookahead)
function planValue(L, i, Dr, y, maxUnl, stars) {
  // returns best {pts, unl} where unl = number of unlatched gates before latching
  let best = { pts: -1, unl: 0 };
  let pts = 0;
  for (let k = 1; k <= maxUnl + 1 && i + k < L.length; k++) {
    const gj = L[i + k], Da = arriveD(L[i], Dr, gj);
    // latch here?
    const cl = contact(gj, y, Da, true);
    if (cl > 0) { const v = pts + (cl === 2 ? 0 : -8); if (v > best.pts) best = { pts: v, unl: k - 1 }; }
    // pass unlatched here and continue?
    if (contact(gj, y, Da, false) !== 2) break;
    pts += SC.GATE + (slotVn(gj, Da) >= 0.5 ? SC.THREAD : 0) + (k >= 2 ? SC.STRAIGHT * k : 0) + 6;
    for (const s of gj.stars) if (Math.abs(s.y - y) < STAR_R) pts += SC.STAR;
  }
  return best;
}
function runBot(course, R, opt, rng) {
  const L = course.list, sigma = opt.sigma;
  let chain = 0, score = 0, mult = 1, maxM = 1, ev = { snag: 0, eject: 0, last: 0, hot: 0, star: 0, thread: 0, straight: 0, gates: 0 };
  let i = 0, entryD = L[0].D0;
  const add = (pts, dch) => { score += pts * multOf(chain); chain = Math.max(0, chain + dch); maxM = Math.max(maxM, multOf(chain)); };
  while (i < R.len - 1) {
    const gi = L[i];
    const lo = entryD + SNAP_D, hi = gi.D0 + RIDE_D - 4;
    let target = gi.win ? (gi.win.s + gi.win.e) / 2 : gi.gold, best = -1, plan = 0;
    if (opt.mode !== 'safe') {
      const m = Math.max(1, Math.round(sigma * gi.v));
      for (let D = Math.ceil(lo); D <= hi; D++) {
        const y = slotY(gi, D);
        if (gi.laser && D + m >= gi.laser.Don) continue;
        // robust: both ends land at least snag at next gate
        const n1 = L[i + 1];
        if (contact(n1, slotY(gi, D - m), arriveD(gi, D - m, n1), true) === 0) continue;
        if (contact(n1, slotY(gi, D + m), arriveD(gi, D + m, n1), true) === 0) continue;
        let pts = 0;
        for (const s of gi.stars) if (Math.abs(s.y - y) < STAR_R) pts += SC.STAR + 1;
        if (gi.G - D <= LAST_X) pts += SC.LAST + 2;
        if (gi.laser && gi.laser.Don - D <= HOT_D * gi.v) pts += SC.HOT + 2;
        const pv = planValue(L, i, D, y, opt.mode === 'liner' ? 3 : 0, gi.stars);
        if (pv.pts < 0) continue;
        pts += pv.pts * (opt.mode === 'liner' ? 1 : 0);
        pts -= Math.abs(D - (lo + hi) / 2) * 0.002;
        if (pts > best) { best = pts; target = D; plan = pv.unl; }
      }
    }
    let Dr = target + gauss(rng) * sigma * gi.v;
    Dr = Math.max(entryD + 8, Math.min(gi.D0 + RIDE_D, Dr));
    if (Dr >= gi.D0 + RIDE_D) { ev.eject++; add(0, CH.EJECT); }
    else {
      if (gi.G - Dr <= LAST_X) { ev.last++; add(SC.LAST, CH.SKILL); }
      if (gi.laser && Dr < gi.laser.Don && gi.laser.Don - Dr <= HOT_D * gi.v) { ev.hot++; add(SC.HOT, CH.SKILL); }
    }
    if (gi.laser && Dr >= gi.laser.Don) return { score, dead: true, at: i + 1, maxM, ev };
    const y = slotY(gi, Dr);
    { let got = 0; for (const s of gi.stars) if (Math.abs(s.y - y) < STAR_R) { ev.star++; got++; add(SC.STAR, ROWCH ? 0 : CH.STAR); } if (ROWCH && got && got === gi.stars.length) { ev.row = (ev.row || 0) + 1; add(0, CH.STAR); } }
    // fly through `plan` unlatched gates then latch
    let k = 1, streak = 0;
    for (;;) {
      const gj = L[i + k]; if (!gj) break;
      const Da = arriveD(gi, Dr, gj);
      const armed = k > plan;
      const c = contact(gj, y, Da, armed);
      if (c === 0) return { score, dead: true, at: i + k + 1, maxM, ev };
      ev.gates++;
      if (armed) {
        if (c === 1) { ev.snag++; add(SC.GATE, CH.SNAG); } else add(SC.GATE, CH.PLAIN);
        entryD = Da; i = i + k; break;
      }
      streak++;
      let pts = SC.GATE, dch = 0;
      if (slotVn(gj, Da) >= 0.5) { pts += SC.THREAD; dch += CH.SKILL; ev.thread++; }
      if (streak >= 2) { pts += SC.STRAIGHT * streak; dch += CH.SKILL; ev.straight++; }
      add(pts, dch);
      { let got = 0; for (const s of gj.stars) if (Math.abs(s.y - y) < STAR_R) { ev.star++; got++; add(SC.STAR, ROWCH ? 0 : CH.STAR); } if (ROWCH && got && got === gj.stars.length) { ev.row = (ev.row || 0) + 1; add(0, CH.STAR); } }
      if (i + k >= R.len - 1) { i = i + k; break; }
      k++;
    }
  }
  score += SC.FIN;
  return { score, dead: false, maxM, ev };
}
// 이론 상한 (메달 분모): 게이트마다 가장 비싼 단일 선택 + 체인이 최대로 오른다고 가정
function estimateMax(course, R) {
  const L = course.list; let c = 0, total = 0;
  for (let i = 0; i < R.len - 1; i++) {
    const gi = L[i], n1 = L[i + 1];
    const lo = gi.D0 + gi.lateMax + SNAP_D, hi = gi.D0 + RIDE_D - 4;
    let bestPts = 0, bestCh = 0;
    for (let D = Math.ceil(lo); D <= hi; D++) {
      const y = slotY(gi, D), Da = arriveD(gi, D, n1);
      if (gi.laser && D >= gi.laser.Don) continue;
      const cn = contact(n1, y, Da, true); if (cn === 0) continue;
      let pts = SC.GATE, ch = 0;
      { let got = 0; for (const s of gi.stars) if (Math.abs(s.y - y) < STAR_R) { pts += SC.STAR; got++; } ch += ROWCH ? (got && got === gi.stars.length ? 1 : 0) : got; }
      if (gi.G - D <= LAST_X) { pts += SC.LAST; ch += 2; }
      if (gi.laser && gi.laser.Don - D <= HOT_D * gi.v) { pts += SC.HOT; ch += 2; }
      if (cn === 2 && slotVn(n1, Da) >= 0.5) { pts += SC.THREAD; ch += 2; }
      if (pts > bestPts) { bestPts = pts; bestCh = ch; }
    }
    total += bestPts * multOf(c); c += bestCh;
  }
  return total + SC.FIN;
}
module.exports = { runBot, estimateMax };
if (require.main === module) {
  const days = +(process.env.DAYS || 15);
  const bots = [
    { name: 'safe .06', mode: 'safe', sigma: 0.06 },
    { name: 'greedy .06', mode: 'greedy', sigma: 0.06 },
    { name: 'liner .06', mode: 'liner', sigma: 0.06 },
    { name: 'liner .03', mode: 'liner', sigma: 0.03 },
    { name: 'liner 0', mode: 'liner', sigma: 0.0 },
  ];
  const rows = bots.map(() => ({ frac: [], clears: 0, n: 0, runs: [[], [], []], maxM: [], ev: {} }));
  for (let d = 0; d < days; d++) {
    const date = new Date(Date.UTC(2026, 11, 1 + d)).toISOString().slice(0, 10);
    const day = [0, 1, 2].map(ri => buildCourse(date, ri, 0));
    const maxes = day.map((c, ri) => estimateMax(c, RUNS[ri]));
    const dayMax = maxes[0] + maxes[1] + maxes[2];
    bots.forEach((b, bi) => {
      const rng = mulberry32(1000 + d * 7 + bi);
      // 하루 최고: 런마다 5번 시도해 최고점 (완주한 것만)
      let tot = 0, allClear = true;
      for (let ri = 0; ri < 3; ri++) {
        let best = 0, cleared = false;
        for (let t = 0; t < 4; t++) {
          const o = runBot(day[ri], RUNS[ri], b, rng);
          rows[bi].n++; if (!o.dead) { rows[bi].clears++; cleared = true; best = Math.max(best, o.score); }
          rows[bi].maxM.push(o.maxM);
          for (const k in o.ev) rows[bi].ev[k] = (rows[bi].ev[k] || 0) + o.ev[k];
        }
        rows[bi].runs[ri].push(best / maxes[ri]);
        tot += best; if (!cleared) allClear = false;
      }
      if (allClear) rows[bi].frac.push(tot / dayMax);
    });
  }
  const avg = a => a.length ? (a.reduce((x, y) => x + y, 0) / a.length) : 0;
  const mn = a => a.length ? Math.min(...a) : 0, mx = a => a.length ? Math.max(...a) : 0;
  bots.forEach((b, bi) => {
    const r = rows[bi];
    console.log(b.name.padEnd(11), 'day/max avg', (100 * avg(r.frac)).toFixed(1) + '%', '(' + (100 * mn(r.frac)).toFixed(1) + '..' + (100 * mx(r.frac)).toFixed(1) + ')',
      'runs', r.runs.map(x => (100 * avg(x)).toFixed(0) + '%').join('/'), 'clear/attempt', (100 * r.clears / r.n).toFixed(0) + '%',
      'maxM avg', avg(r.maxM).toFixed(1), JSON.stringify(Object.fromEntries(Object.entries(r.ev).map(([k, v]) => [k, +(v / r.n).toFixed(1)]))));
  });
}
