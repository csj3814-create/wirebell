#!/usr/bin/env node
// LATCHLINE 봇 플레이테스트 (명세 17.3 · 17.4) — REF · HOLD · TAP · SAFE(σ) · GREEDY(σ) · LINER(σ) 봇,
// A3 프레임 불변성, SHIELD(방패 뒤 G1 · ×5 · GATE 배율), BURN(연소 방패 뒤 유예로 다음 게이트 생존), 조작 로그 거르기(15.1),
// A4 합격 표, 메달 컷 보정.
// index.html 안의 <script id="ll-core"> 바이트를 vm에서 그대로 돌린다 (ll-check.mjs의 loadCore).
//
//   node scripts/ll-bots.mjs                       # 2026-12-01부터 60일 × 3런, 모든 dt 프로필 + A4 + 메달 보정
//   node scripts/ll-bots.mjs --dates 10 --from 2027-03-01
//
// 봇은 실제 게임과 같은 경로(LLCore.frameStep)로 돈다. 입력은 D 공간에서 정해지고, 프레임마다
// (이전 D, D1] 안에 든 입력만 그 프레임의 이벤트 큐로 넘긴다 — 프레임 경계가 어디든 결과가 같아야 한다.
// REF·HOLD·TAP·GREEDY(0)은 dt 프로필 10개 전부로(A3), 점수 봇(SAFE·GREEDY·LINER)은 60Hz에서 런마다 4번 시도한다
// (σ > 0이면 시도마다 다른 잡음 씨앗, σ = 0이면 결정론이라 한 번). 마지막에 ll-core에 붙여 넣을 MEDAL_CUT 줄을 찍는다.
// 실패하면 종료 코드 1.
import { loadCore, dateAdd } from './ll-check.mjs';

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? def : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true);
}
const FROM = arg('from', '2026-12-01');
const DATES = +arg('dates', 60);

const { L } = loadCore();
const fails = [];
const fail = (msg) => { if (fails.length < 40) fails.push(msg); else if (fails.length === 40) fails.push('…'); };

// ---------- dt 프로필 (17.3): 고정 50/60/90/120/144Hz, ±20% 흔들림 + 가끔 두 배 프레임, 0.35 슬로모션 구간, 히트스톱 ----------
const HITSTOP_FX = new Map([[L.FX_LAST, 0.05], [L.FX_HOT, 0.05], [L.FX_MAX, 0.08], [L.FX_SHIELD, 0.08], [L.FX_FINISH, 0.12], [L.FX_CRASH, 0.12], [L.FX_BURN, 0.12]]);
function makeProfile(name, base, opt = {}) {
  return {
    name, base, opt, rng: null, f: 0, stop: 0,
    reset() { this.rng = L.mulberry32(L.hashStr('prof:' + name)); this.f = 0; this.stop = 0; },
    // 다음 프레임의 [dt(초), timeScale]
    next(out) {
      this.f++;
      let dt = this.base, ts = 1;
      if (this.opt.jitter) { dt *= 1 + 0.2 * (2 * this.rng() - 1); if (this.rng() < 0.04) dt *= 2; }
      if (this.opt.slowmo && (this.f % 150) >= 90) ts = 0.35;
      if (this.opt.hitstop) {
        if (this.stop > 0) { this.stop -= dt; ts = 0; }
        else if (this.f % 97 === 0) { this.stop = 0.05; ts = 0; }
      }
      out[0] = dt; out[1] = ts;
    },
    onFx(t) { if (this.opt.hitstop && HITSTOP_FX.has(t)) this.stop = Math.max(this.stop, HITSTOP_FX.get(t)); },
  };
}
const PROFILES = [
  makeProfile('60Hz', 1 / 60),                                     // 기준
  makeProfile('50Hz', 1 / 50), makeProfile('90Hz', 1 / 90), makeProfile('120Hz', 1 / 120), makeProfile('144Hz', 1 / 144),
  makeProfile('jitter60', 1 / 60, { jitter: true }),
  makeProfile('slowmo60', 1 / 60, { slowmo: true }),
  makeProfile('hitstop120', 1 / 120, { hitstop: true }),
  makeProfile('mixed144', 1 / 144, { jitter: true, slowmo: true, hitstop: true }),
  makeProfile('mixed50', 1 / 50, { jitter: true, slowmo: true, hitstop: true }),
];

// ---------- 입력 예약 (D 공간, D 순으로 정렬 삽입 · 같은 D는 넣은 순서) ----------
class Sched {
  constructor() { this.d = []; this.k = []; this.h = 0; }
  clear() { this.d.length = 0; this.k.length = 0; this.h = 0; }
  push(D, kind) {
    let i = this.d.length;
    while (i > this.h && this.d[i - 1] > D) i--;
    this.d.splice(i, 0, D); this.k.splice(i, 0, kind);
  }
  get n() { return this.d.length - this.h; }
}

// ---------- 봇 ----------
// REF: 접촉마다 누르고 있고, 정확히 gold에서 뗀다 (G1: 100% 완주해야 한다)
const REF = {
  name: 'REF',
  reset(S, C, q) { this.k = -1; this.late = 0; q.push(L.START_D + 1, 1); },
  observe(S, C, q) {
    if (S.mode !== L.LATCH || this.k === S.k) return;
    this.k = S.k;
    const g = C.list[S.k];
    if (!(g.gold === g.gold)) return;                     // 마지막 게이트엔 gold가 없다
    let d = g.gold;
    if (d <= S.D) { this.late++; d = S.D; }
    q.push(d, 0); q.push(d + 1, 1);
  },
};
// HOLD: 처음부터 끝까지 누르고만 있다 (매번 사출)
const HOLD = {
  name: 'HOLD',
  reset(S, C, q) { this.late = 0; q.push(L.START_D + 1, 1); },
  observe() {},
};
// TAP: 접촉 직전(0.12 s 앞)에 짧게 톡 — 탭 버퍼로 잡히고 곧바로 놓인다 (매 게이트 탭 통과)
const TAP = {
  name: 'TAP',
  reset(S, C, q) { this.k = -1; this.late = 0; },
  observe(S, C, q) {
    if ((S.mode !== L.CRUISE && S.mode !== L.DART) || this.k === S.k) return;
    this.k = S.k;
    const g = C.list[S.k];
    let d = L.contactD(S, C) - 0.12 * g.v;
    if (d <= S.D) { this.late++; d = S.D; }
    q.push(d, 1); q.push(d + 2, 0);
  },
};
// ---------- 점수 봇 (17.3): SAFE(σ) · GREEDY(σ) · LINER(σ) ----------
// 공통: 잡힌 순간 정확한 Dl만 보고 놓기 목표 D를 정한 뒤 실행 오차 N(0, σ·g.v)를 더해 예약한다.
// 다시 누르기(다음 게이트 무장)도 그때 함께 예약한다. 결정에 프레임의 S.D를 쓰지 않으므로 GREEDY(0)은 A3에서 프레임 불변이어야 한다.
//  SAFE   — 실제 잡은 D부터 쓸 수 있는 가장 긴 깨끗한 창(bestWindow: 정수 D · GEN_PAD)의 가운데에서 뗀다
//  GREEDY — ±σ·v 안의 정수 D가 전부 깨끗한 놓기 중에서 바로 얻는 점수(LAST CALL · HOT SLOT · ROW)가 가장 큰 곳.
//           σ > 0이면 D−m · D · D+m (1:2:1) 평균 점수로 고른다. 같으면 SAFE 가운데에 가까운 쪽
//  LINER  — 놓기는 GREEDY와 같다. 접촉마다 실제 착지 눈금(놓는 순간 정해지는 정확한 도착 높이)으로 풀고 지날지 정한다:
//           깨끗한 통과 여유가 6px 이상이고, 지난 뒤 만날 다음 게이트가 충돌(스내그 띠 밖)로 예측되지 않을 때만 통과
const RXN_D = 24;                                       // 잡자마자는 못 뗀다 (가장 이른 놓기 = Dl + 24, 50Hz 두 배 프레임보다 길다)
const MASK = new Uint8Array(400), PSUM = new Int32Array(401), WIN = new Float64Array(2);
function gauss(rng) { let u = 0; while (u === 0) u = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng()); }
// 놓기 한 번으로 바로 얻는 점수 (배율 전): 코어 onRelease·onStar와 같은 조건
function relPts(g, Dq) {
  let p = 0;
  if (g.G - Dq <= L.LAST_X) p += L.SC.LAST;
  if (g.las && g.Don - Dq >= 0 && g.Don - Dq <= L.HOT_T * g.v) p += L.SC.HOT;
  if (g.star && Math.abs(L.slotY(g, Dq) - g.star.y) < L.STAR_R) p += L.SC.STAR * g.star.n;
  return p;
}
// 실제 놓기 D (코어 release·setRelease와 같은 식): 사출선에 닿으면 사출 D, 아니면 max(D, Dl+8)의 1/16 격자 내림
function actualRel(g, Dl, Dr) {
  const ej = g.G - L.EX;
  if (Dr >= ej) return ej;
  const d = L.q16(g, Math.max(Dr, Dl + L.MIN_RIDE_D));
  return d >= ej ? ej : d;
}
function safeTarget(g, gn, Dl) {
  const len = L.bestWindow(g, gn, Dl + L.SNAP_D, g.D0 + L.RIDE_D - 4, WIN);
  return len >= 0 ? (WIN[0] + WIN[1]) / 2 : g.gold;
}
function greedyTarget(g, gn, Dl, sigma) {
  const c = safeTarget(g, gn, Dl);
  const a = Math.ceil(Dl + L.MIN_RIDE_D);
  let b = Math.floor(g.D0 + L.RIDE_D - 4);
  if (g.las && g.Don - 1 < b) b = Math.floor(g.Don - 1);
  if (b < a) return c;
  PSUM[0] = 0;
  for (let i = 0; i <= b - a; i++) { MASK[i] = L.releaseOutcome(g, a + i, gn, L.GEN_PAD) === 2 ? 1 : 0; PSUM[i + 1] = PSUM[i] + MASK[i]; }
  const m = Math.ceil(sigma * g.v);
  let best = -1, bestD = c;
  for (let D = Math.max(a + m, Math.ceil(Dl + L.SNAP_D)); D + m <= b; D++) {
    const i = D - a;
    if (PSUM[i + m + 1] - PSUM[i - m] !== 2 * m + 1) continue;          // ±σ·v 전부 깨끗
    const v = m ? (relPts(g, L.q16(g, D - m)) + 2 * relPts(g, L.q16(g, D)) + relPts(g, L.q16(g, D + m))) / 4 : relPts(g, L.q16(g, D));
    const s = v - 1e-6 * Math.abs(D - c);
    if (s > best) { best = s; bestD = D; }
  }
  return bestD;                                         // 튼튼한 후보가 없으면 SAFE 가운데
}
// 지금 비행(다트·순항)으로 게이트 j에 닿는 D — 코어 contactD와 같은 닫힌 해, 아무 게이트나
function flyArrive(S, C, j) {
  const g = C.list[j];
  if (S.mode === L.DART) { const hit = S.Dr + (g.G - S.Dr - S.x0) / (1 + S.q); if (hit <= S.Dr + L.DOCK_D) return hit; }
  return g.D0;
}
// LINER: 높이 y로 게이트 j에 Daj에 닿고, 풀고 지나면 게이트 j+1에 Daj1에 닿는다 — 풀고 지날까?
function linerPass(C, j, y, Daj, Daj1) {
  if (j >= C.N - 1) return false;                       // 배열 마지막 게이트(런 끝)는 아무래도 같다
  const g = C.list[j];
  if (Math.abs(y - L.slotY(g, Daj)) > L.slotH(g, Daj) - L.SHIP_R - 6) return false;
  if (j + 1 >= C.N - 1) return true;
  const g1 = C.list[j + 1];
  return Math.abs(y - L.slotY(g1, Daj1)) <= L.slotH(g1, Daj1) + L.SNAG;
}
function makeScorer(kind, sigma, seed) {
  const liner = kind === 'LINER', greedy = kind !== 'SAFE';
  return {
    name: sigma ? `${kind}${sigma}` : `${kind}0`, kind, sigma,
    reset(S, C, q) { this.kLat = -1; this.kFly = -1; this.late = 0; if (!liner) q.push(L.START_D + 1, 1); },
    observe(S, C, q) {
      if (S.mode === L.LATCH) {
        if (this.kLat === S.k) return;
        const k = this.kLat = S.k, g = C.list[k], gn = C.list[k + 1];
        if (!gn) return;
        const Dl = S.Dl, ej = g.G - L.EX;
        let D = greedy ? greedyTarget(g, gn, Dl, sigma) : safeTarget(g, gn, Dl);
        if (sigma > 0) D += gauss(L.mulberry32(L.hashStr(kind + ':' + sigma + ':' + seed + ':' + k))) * sigma * g.v;
        if (D < Dl + RXN_D) D = Dl + RXN_D;
        if (D > ej + 1) D = ej + 1;                      // 그보다 늦은 뗌은 사출과 같다
        if (D <= S.D) { this.late++; D = S.D; }
        q.push(D, 0);
        this.kFly = k + 1;
        let pass = false;
        if (liner) {
          const Dq = actualRel(g, Dl, D), y = L.slotY(g, Dq);
          pass = linerPass(C, k + 1, y, L.arriveD(g, Dq, gn), k + 2 < C.N ? L.arriveD(g, Dq, C.list[k + 2]) : 0);
        }
        if (!pass) q.push(D + 1, 1);                     // 다음 게이트 무장 (날면서 누르고 있기)
        return;
      }
      // LINER: 출발(순항)이나 풀린 통과 뒤 — 다음 접촉을 같은 규칙으로 정하고, 잡을 거면 접촉 40D 전에 누른다
      if (liner && (S.mode === L.CRUISE || S.mode === L.DART) && this.kFly !== S.k) {
        const j = this.kFly = S.k, cD = L.contactD(S, C);
        if (!linerPass(C, j, S.y, cD, j + 1 < C.N ? flyArrive(S, C, j + 1) : 0)) {
          let d = cD - 40;
          if (d <= S.D) { this.late++; d = S.D; }
          q.push(d, 1);
        }
      }
    },
  };
}
const GREEDY0 = makeScorer('GREEDY', 0, 'a3');
const BOTS = [REF, HOLD, TAP, GREEDY0];
// FUZZ (A3 전용, 점수 기준 없음): 게이트마다 무작위 계획 — 누르고 있기·탭·탭 뒤 다시 쥐기·늦은 누름(코요테)·안 누름,
// 놓기는 gold ± 잡음 · LAST CALL/사출 근처 · 연소선 근처. 계획은 그 게이트로 날기 시작한 순간의 정확한 D 값(접촉 D, gold)만으로
// 정하므로 프레임과 무관하다. 코요테·방패(벽·연소)·튜토리얼 끈끈한 무장·재잡기 경로까지 프레임 불변성과 리플레이를 덮는다.
// lateK: 그 게이트 번호(0부터) 전까지는 GREEDY0처럼 완벽하게 (×10까지 쌓아 방패를 쓰게 — gold 놓기만으로는 LAST CALL이 드물어
// ×10에 잘 못 닿는다), burn: 레이저 게이트에서 연소선 너머로 놓을 확률
function makeFuzz(seed, chaos, tut, lateK = 0, burn = 0.15) {
  const gauss = (u, v) => Math.sqrt(-2 * Math.log(u || 1e-12)) * Math.cos(2 * Math.PI * v);
  return {
    name: 'FUZZ', seed, chaos, tut, lateK, burn,
    rnd(k, salt) { return L.mulberry32(L.hashStr('fuzz:' + seed + ':' + k + ':' + salt))(); },
    reset(S, C, q) { this.kFly = -1; this.late = 0; },
    observe(S, C, q) {
      if ((S.mode !== L.CRUISE && S.mode !== L.DART) || this.kFly === S.k) return;
      const k = this.kFly = S.k, g = C.list[k], c = L.contactD(S, C), u = this.rnd(k, 1), a = this.rnd(k, 2), v = g.v;
      let rel = true;
      const perfect = k < this.lateK;
      if (this.tut && k === 0) { const p = c - 0.5 * v; q.push(p, 1); q.push(p + 2, 0); rel = false; }   // 튜토리얼: 탭 버퍼 밖의 탭 → 끈끈한 무장으로만 잡힌다
      else if (perfect || a >= this.chaos) q.push(c - 60 - 40 * u, 1);              // 누르고 있기
      else {
        const b = a / this.chaos;
        if (b < 0.25) { const p = c - (0.05 + 0.15 * u) * v; q.push(p, 1); q.push(p + 2, 0); rel = false; }   // 탭 통과
        else if (b < 0.45) { q.push(c - 20, 1); q.push(c - 18, 0); q.push(c + 4, 1); }                    // 탭 → 다시 쥐기
        else if (b < 0.75) q.push(c + u * 0.12 * v, 1);                                                    // 늦은 누름 (코요테 안팎)
        else rel = false;                                                                                  // 안 누름
      }
      if (!rel || !(g.gold === g.gold)) return;
      const r = this.rnd(k, 3);
      let D;
      if (perfect) D = greedyTarget(g, C.list[k + 1], c, 0);                         // GREEDY0처럼: 체인을 ×10까지 쌓는다 (잡은 D = 접촉 D)
      else if (g.las && r < this.burn) D = g.Don + (0.05 - 0.2 * this.rnd(k, 7)) * v;   // HOT SLOT·연소 근처
      else if (r < 0.75) D = g.gold + gauss(this.rnd(k, 4), this.rnd(k, 5)) * 0.06 * v;
      else D = g.G - (40 + 120 * this.rnd(k, 6));                                      // LAST CALL·사출 근처
      q.push(Math.max(D, c + 10), 0);
    },
  };
}

// ---------- 프레임 드라이버 (메인 게임의 frame()과 같은 순서) ----------
const evD = new Float64Array(16), evK = new Uint8Array(16), dts = new Float64Array(2);
const S = L.newState(true), R = L.newState(false), rbuf = new Uint8Array(512);
const q = new Sched();
function runLive(C, bot, prof) {
  L.resetState(S, C, !!bot.tut);
  q.clear(); bot.reset(S, C, q); prof.reset();
  const events = [];
  let fxR = 0, frames = 0, overflow = 0, late = 0;
  while (S.mode < L.DEAD && frames < 4e6) {
    prof.next(dts);
    const D1 = S.D + L.camV(C, S.D) * dts[0] * dts[1];
    let n = 0;
    while (q.n && q.d[q.h] <= D1 && n < 16) {
      if (q.d[q.h] < S.D) late++;                      // 이미 지난 D의 입력 = 프레임에 따라 결과가 달라질 수 있다
      evD[n] = q.d[q.h]; evK[n] = q.k[q.h]; n++; q.h++;
    }
    L.frameStep(S, C, D1, evD, evK, n);
    if (S.fxW - fxR > L.FX_N) overflow++;
    for (; fxR < S.fxW; fxR++) {
      const i = fxR & (L.FX_N - 1);
      events.push(S.fxT[i], S.fxA[i], S.fxB[i], S.fxX[i], S.fxY[i]);
      prof.onFx(S.fxT[i]);
    }
    bot.observe(S, C, q);
    frames++;
  }
  return { ...snap(S), events, frames, overflow, late: bot.late + late, log: L.encodeRun(S) };
}
function snap(X) {
  let survived = 0;
  for (let i = 0; i < X.cfN; i++) if (X.cf[i] !== L.CF_CRASH) survived++;
  return { score: X.score, official: X.official, finished: X.finished, mode: X.mode, k: X.k, crashKind: X.crashKind, D: X.D,
    nLatch: X.nLatch, nFree: X.nFree, nThread: X.nThread, nLast: X.nLast, nHot: X.nHot, nSnag: X.nSnag, nEject: X.nEject,
    nRow: X.nRow, nShield: X.nShield, maxMult: X.maxMult, bestStraight: X.bestStraight, chain: X.chain, logN: X.logN, survived,
    logBytes: Array.from(X.log.subarray(0, X.logN)).join(',') };
}
const FIELDS = ['score', 'official', 'finished', 'mode', 'k', 'crashKind', 'D', 'nLatch', 'nFree', 'nThread', 'nLast', 'nHot', 'nSnag', 'nEject', 'nRow', 'nShield', 'maxMult', 'bestStraight', 'chain', 'logN', 'logBytes'];
function diff(a, b, fields) { for (const f of fields) if (!Object.is(a[f], b[f])) return `${f} ${a[f]} ≠ ${b[f]}`; return ''; }
function diffEvents(a, b) {
  if (a.length !== b.length) return `이벤트 수 ${a.length / 5} ≠ ${b.length / 5}`;
  for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) return `이벤트 #${(i / 5) | 0} 필드 ${i % 5}: ${a[i]} ≠ ${b[i]}`;
  return '';
}

// ---------- 실행 ----------
const t0 = Date.now();
const agg = {};
for (const b of BOTS) agg[b.name] = [0, 1, 2].map(() => ({ n: 0, clear: 0, done: 0, ratio: [], reach: [], frames: 0, last: 0, hot: 0, eject: 0, snag: 0, rows: 0, maxM: [] }));
const perProf = PROFILES.map(() => ({ n: 0, clear: 0 }));
let identN = 0, replayN = 0, lateTotal = 0;
for (let di = 0; di < DATES; di++) {
  const date = dateAdd(FROM, di);
  for (let ri = 0; ri < 3; ri++) {
    const C = L.buildCourse(date, ri);
    for (const bot of BOTS) {
      let ref = null;
      PROFILES.forEach((prof, pi) => {
        const r = runLive(C, bot, prof);
        lateTotal += r.late;
        if (r.overflow) fail(`${date} ${C.key} ${bot.name} ${prof.name}: FX 링 넘침 ${r.overflow}회`);
        if (r.late) fail(`${date} ${C.key} ${bot.name} ${prof.name}: 늦은 입력 예약 ${r.late}개 (프레임 의존)`);
        if (bot === REF) { perProf[pi].n++; if (r.finished) perProf[pi].clear++; }
        if (bot === REF && !r.finished) fail(`${date} ${C.key} REF ${prof.name}: 완주 실패 (k=${r.k}, mode=${r.mode}, crash=${r.crashKind})`);
        // GREEDY(0)은 깨끗한(GEN_PAD) 정수 표본 안에서만 뗀다 — G1이 맞으면 언제나 완주
        if (bot === GREEDY0 && !r.finished) fail(`${date} ${C.key} GREEDY0 ${prof.name}: 완주 실패 (k=${r.k}, mode=${r.mode}, crash=${r.crashKind})`);
        if (pi === 0) {
          ref = r;
          const A = agg[bot.name][ri];
          A.n++; A.clear += r.finished; A.done += r.mode === L.DONE ? 1 : 0; A.ratio.push(r.official / C.refMax);
          A.reach.push(Math.min(1, r.survived / C.len)); A.frames += r.frames;
          A.last += r.nLast; A.hot += r.nHot; A.eject += r.nEject; A.snag += r.nSnag; A.rows += r.nRow; A.maxM.push(r.maxMult);
        } else {
          identN++;
          const d1 = diff(ref, r, FIELDS) || (ref.log !== r.log ? 'log 문자열' : '') || diffEvents(ref.events, r.events);
          if (d1) fail(`A3 ${date} ${C.key} ${bot.name} ${prof.name} vs 60Hz: ${d1}`);
        }
        // 리플레이 동일성: encodeRun → decodeRun → simulateRun (라이브 로그는 언제나 유효 = 공식 점수를 돌려준다, −1이 아니다)
        const n = L.decodeRun(r.log, rbuf);
        if (n !== r.logN) fail(`${date} ${C.key} ${bot.name} ${prof.name}: decodeRun 길이 ${n} ≠ ${r.logN}`);
        const ret = L.simulateRun(C, rbuf, n, R);
        if (ret !== r.official) fail(`리플레이 ${date} ${C.key} ${bot.name} ${prof.name}: simulateRun ${ret} ≠ 공식 ${r.official} (라이브 로그를 무효로 봤다)`);
        if (r.official > C.absMax) fail(`${date} ${C.key} ${bot.name} ${prof.name}: 공식 ${r.official} > absMax ${C.absMax}`);
        replayN++;
        const rs = snap(R);
        const d2 = diff(r, rs, FIELDS.filter((f) => f !== 'D' || r.mode === L.DEAD || r.mode === L.DONE));
        if (d2) fail(`리플레이 ${date} ${C.key} ${bot.name} ${prof.name}: ${d2}`);
      });
    }
  }
}

// ---------- FUZZ: 무작위 계획으로 드문 경로까지 A3 (점수 기준 없음) ----------
const FUZZ_DATES = Math.min(DATES, 20), cov = {}, bump = (k) => { cov[k] = (cov[k] || 0) + 1; };
let fuzzN = 0;
for (let di = 0; di < FUZZ_DATES; di++) {
  const date = dateAdd(FROM, di);
  for (let ri = 0; ri < 3; ri++) {
    const C = L.buildCourse(date, ri);
    const FV = [[0.1, 0, 0.15], [0.3, 0, 0.15], [0.6, 0, 0.15], [0.9, 0, 0.15],
      [0.5, Math.round(0.6 * C.len), 0.7], [0.6, C.len + 2, 0.9], [0.8, C.len + 6, 0.9],
      [0.4, Math.round(0.45 * C.len), 0.95]];   // [chaos, lateK, burn] — 뒤 넷은 lateK까지 GREEDY0처럼 ×10을 쌓아 방패를 쓰게
                                                // (방패가 한 번뿐이라 마지막 것은 런 가운데서 연소 방패를 더 자주 부른다)
    FV.forEach(([chaos, lateK, burn], si) => {
      const bot = makeFuzz(date + ':' + ri + ':' + si, chaos, si % 2 === 1, lateK, burn);
      let ref = null;
      PROFILES.forEach((prof, pi) => {
        const r = runLive(C, bot, prof);
        if (r.overflow) fail(`FUZZ ${date} ${C.key} s${si} ${prof.name}: FX 링 넘침`);
        if (r.late) fail(`FUZZ ${date} ${C.key} s${si} ${prof.name}: 늦은 입력 ${r.late}개`);
        if (pi === 0) {
          ref = r; fuzzN++;
          const e = r.events;
          for (let i = 0; i < e.length; i += 5) {
            const t = e[i];
            if (t === L.FX_PEND) { const nx = e[i + 5]; bump(nx === L.FX_SNAG ? '코요테 잡기' : nx === L.FX_SHIELD ? (e[i + 6] ? '코요테 만료→방패' : '코요테 만료→유예') : nx === L.FX_CRASH ? '코요테 만료→충돌' : '코요테 ?'); }
            else if (t === L.FX_SHIELD) bump(e[i + 1] === 15 ? '방패(연소)' : e[i + 1] === 0 ? '연소 유예' : '방패(벽)');
            else if (t === L.FX_SNAG) bump('스내그');
            else if (t === L.FX_BURN) bump('연소 충돌');
            else if (t === L.FX_CRASH) bump('벽 충돌');
            else if (t === L.FX_EJECT) bump('사출');
            else if (t === L.FX_LAST) bump('LAST CALL');
            else if (t === L.FX_HOT) bump('HOT SLOT');
            else if (t === L.FX_FREE) bump('풀린 통과');
            else if (t === L.FX_THREAD) bump('THREAD');
            else if (t === L.FX_STRAIGHT) bump('STRAIGHT');
            else if (t === L.FX_ROW) bump('ROW');
            else if (t === L.FX_MAX) bump('MAX');
            else if (t === L.FX_FINISH) bump('FINISH');
          }
          if (r.finished) bump('완주');
          if (bot.tut) { let j = 0; while (j < e.length && e[j] !== L.FX_LATCH && e[j] !== L.FX_SNAG && e[j] !== L.FX_FREE && e[j] !== L.FX_CRASH && e[j] !== L.FX_PEND) j += 5;
            if (e[j] === L.FX_LATCH && e[j + 2] === C.list[0].D0) bump('튜토리얼 끈끈한 잡기'); else fail(`FUZZ ${date} ${C.key} s${si}: 튜토리얼 탭이 1번 게이트를 잡지 못했다`); }
        } else {
          identN++;
          const d1 = diff(ref, r, FIELDS) || (ref.log !== r.log ? 'log 문자열' : '') || diffEvents(ref.events, r.events);
          if (d1) fail(`A3 FUZZ ${date} ${C.key} s${si} ${prof.name} vs 60Hz: ${d1}`);
        }
        const n = L.decodeRun(r.log, rbuf);
        const ret = L.simulateRun(C, rbuf, n, R);
        replayN++;
        const d2 = diff(r, snap(R), FIELDS) || (ret !== r.official ? `simulateRun ${ret} ≠ 공식 ${r.official}` : '');
        if (d2) fail(`리플레이 FUZZ ${date} ${C.key} s${si} ${prof.name}: ${d2}`);
        if (r.official > C.absMax) fail(`FUZZ ${date} ${C.key} s${si} ${prof.name}: 공식 ${r.official} > absMax ${C.absMax}`);
      });
    });
  }
}

// ---------- SHIELD (명세 7.1 · 7.2 · G1): ×10에서 일부러 벽에 부딪혀 방패를 쓴 뒤 ----------
// GREEDY0처럼 달리다가 실효 ×10으로 잡힌 게이트 k에서 (체인 ≥ 57이 되면 — 예전 규칙이면 방패 뒤에도 ×10이 남던 곳 —, 못 가면
// 끝에서 5번째 게이트부터) '나쁜 놓기'를 한다: 다음 게이트 K = k+1에서 벽(충돌 띠) 또는 스내그 띠(안 쥐면 코요테 → 만료)가 되는
// 가장 이른 D. 그 뒤 계획은 잡힌 순간의 정확한 D 값만으로 정한다 (프레임과 무관):
//  auto-wall   — 안 쥔 채 벽 접촉 → 방패 강제 잡기 → 손대지 않는다 (코어가 황금 놓기에서 저절로 놓는다) → gold+1에 다음 게이트 무장
//  auto-pend   — 안 쥔 채 스내그 띠 → 코요테 만료 → 방패 → 손대지 않는다 → 같은 무장
//  regrab-pend — 코요테 만료 방패 직후 다시 쥐고(계속 탄다) gold에서 뗀다 → 무장
//  hold-wall   — 쥔 채 벽 접촉 → 방패 (쥔 채) → gold에서 뗀다 → 무장
// 확인: 방패는 벽(비용 30) 한 번 · 방패 직후 배율 ×5 (7.2) · 방패 잡기 GATE = 6 × 10 (7.1, 체인 변화 전 배율) ·
// 그 게이트를 떠나는 놓기 D = q16(gold) · 다음 접촉 = 깨끗한 잡기 (G1) · 완주 · 10개 프로필에서 같음(A3) · 리플레이 동일·유효
const SHIELD_VARIANTS = ['auto-wall', 'auto-pend', 'regrab-pend', 'hold-wall'];
// L3: 런이 짧아져(R1 12 · R2·R3 28 게이트) 체인 57은 거의 닿지 않는다. 방패 비용 30을 빼도 바닥+2(14)를 넘는 체인(≥ 45)이면
// '방패 뒤 체인은 12..14로 묶인다'(7.2)는 규칙을 똑같이 시험한다
const SH_HIGH = 45;
function makeShieldBot(variant) {
  const pend = variant.endsWith('pend'), hold = variant === 'hold-wall', regrab = variant === 'regrab-pend', want = pend ? 1 : 0;
  return {
    name: 'SHIELD-' + variant, variant, pend,
    reset(S, C, q) { this.kLat = -1; this.K = -1; this.chain = 0; this.late = 0; q.push(L.START_D + 1, 1); },
    observe(S, C, q) {
      if (S.mode !== L.LATCH || this.kLat === S.k) return;
      const k = this.kLat = S.k, g = C.list[k], gn = C.list[k + 1], Dl = S.Dl;
      if (!gn || k === this.K) return;                    // 방패 잡기 게이트는 이미 계획해 두었다
      if (this.K < 0 && k >= 1 && S.mult === 10 && (S.chain >= SH_HIGH || k >= C.len - 5) && k + 3 <= C.N - 1) {
        let hi = Math.floor(g.G - L.EX - 2);
        if (g.las) hi = Math.min(hi, Math.floor(g.Don - 2));   // 연소 방패가 아니라 벽 방패를 보려고 연소선 전에 뗀다
        const out = (D) => L.releaseOutcome(g, L.q16(g, D), gn, 0);
        for (let D = Math.ceil(Dl + RXN_D); D <= hi; D++) {
          if (out(D - 1) !== want || out(D) !== want || out(D + 1) !== want) continue;   // 띠 경계에서 떨어진 곳만
          this.K = k + 1; this.chain = S.chain;
          const Dc = L.arriveD(g, L.q16(g, D), gn), Dsh = pend ? Dc + L.COYOTE_T * gn.v : Dc;   // 방패가 터지는 D (+1 여유로 쓴다)
          q.push(D, 0);
          if (hold) q.push(D + 1, 1);                     // 쥔 채 벽으로
          if (regrab) q.push(Dsh + 1, 1);                 // 방패에 잡힌 직후 다시 쥔다
          if (hold || regrab) q.push(gn.gold, 0);         // 쥔 채 → 황금 놓기에서 뗀다
          q.push(gn.gold + 1, 1);                         // (저절로든 손으로든) 놓인 뒤 다음 게이트 무장
          return;
        }
      }
      let D = greedyTarget(g, gn, Dl, 0);
      if (D < Dl + RXN_D) D = Dl + RXN_D;
      if (D <= S.D) { this.late++; D = S.D; }
      q.push(D, 0); q.push(D + 1, 1);
    },
  };
}
const CONTACT_FX = new Set([L.FX_LATCH, L.FX_SNAG, L.FX_PEND, L.FX_CRASH, L.FX_FREE, L.FX_SHIELD, L.FX_BURN, L.FX_DONE]);
function shieldProblem(C, bot, r) {
  const e = r.events, gK = C.list[bot.K];
  let i = 0;
  while (i < e.length && e[i] !== L.FX_SHIELD) i += 5;
  if (i >= e.length) return `방패가 나오지 않았다 (k=${r.k}, mode=${r.mode})`;
  if (e[i + 1] !== 30) return `방패 비용 ${e[i + 1]} (벽 30이어야)`;
  if (bot.pend && e[i - 5] !== L.FX_PEND) return '코요테 만료 방패가 아니다';
  if (e[i + 5] !== L.FX_MULT || e[i + 6] !== 5) return `방패 직후 배율 ${e[i + 5] === L.FX_MULT ? '×' + e[i + 6] : '그대로'} (×5이어야, 7.2)`;
  if (e[i + 10] !== L.FX_LATCH || e[i + 11] !== L.SC.GATE * 10) return `방패 잡기 GATE ${e[i + 11]} (${L.SC.GATE * 10}이어야, 7.1)`;
  let j = i + 15;
  while (j < e.length && e[j] !== L.FX_RELEASE) j += 5;
  if (j >= e.length || e[j + 2] !== L.q16(gK, gK.gold)) return `방패 게이트 놓기 D ${e[j + 2]} ≠ q16(gold) ${L.q16(gK, gK.gold)}`;
  let c = j + 5;
  while (c < e.length && !CONTACT_FX.has(e[c])) c += 5;
  if (e[c] !== L.FX_LATCH) return `방패 다음 게이트 접촉이 깨끗한 잡기가 아니다 (fx ${e[c]})`;
  if (r.nShield !== 1) return `방패 ${r.nShield}번`;
  if (!r.finished) return `완주 실패 (k=${r.k}, crash=${r.crashKind})`;
  return '';
}
const shStat = {};
for (const v of SHIELD_VARIANTS) shStat[v] = { runs: 0, planned: 0, ok: 0, high: 0 };
for (let di = 0; di < DATES; di++) {
  const date = dateAdd(FROM, di);
  for (let ri = 0; ri < 3; ri++) {
    const C = L.buildCourse(date, ri);
    for (const v of SHIELD_VARIANTS) {
      const bot = makeShieldBot(v), st = shStat[v];
      let ref = null;
      PROFILES.forEach((prof, pi) => {
        const r = runLive(C, bot, prof);
        if (r.overflow) fail(`SHIELD ${v} ${date} ${C.key} ${prof.name}: FX 링 넘침`);
        if (r.late) fail(`SHIELD ${v} ${date} ${C.key} ${prof.name}: 늦은 입력 ${r.late}개`);
        if (r.official > C.absMax) fail(`SHIELD ${v} ${date} ${C.key} ${prof.name}: 공식 ${r.official} > absMax ${C.absMax}`);
        if (pi === 0) {
          ref = r; if (ri > 0) st.runs++;               // L3: 계획 비율은 R2·R3로 센다 (R1은 12 게이트라 ×10에 못 닿는 날이 많다 — 닿으면 똑같이 검사한다)
          if (bot.K >= 0) {
            if (ri > 0) st.planned++;
            if (bot.chain >= SH_HIGH) st.high++;
            const p = shieldProblem(C, bot, r);
            if (p) fail(`SHIELD ${v} ${date} ${C.key} K=${bot.K}: ${p}`); else st.ok++;
          }
        } else {
          identN++;
          const d1 = diff(ref, r, FIELDS) || (ref.log !== r.log ? 'log 문자열' : '') || diffEvents(ref.events, r.events);
          if (d1) fail(`A3 SHIELD ${v} ${date} ${C.key} ${prof.name} vs 60Hz: ${d1}`);
        }
        const n = L.decodeRun(r.log, rbuf);
        const ret = L.simulateRun(C, rbuf, n, R);
        replayN++;
        const d2 = diff(r, snap(R), FIELDS) || (ret !== r.official ? `simulateRun ${ret} ≠ 공식 ${r.official}` : '');
        if (d2) fail(`리플레이 SHIELD ${v} ${date} ${C.key} ${prof.name}: ${d2}`);
      });
    }
  }
}
// 방패 시나리오가 실제로 일어났는가: 변형마다 R2·R3 날짜·런의 90% 이상에서 계획되고, (날짜가 20일 이상이면) 체인 ≥ SH_HIGH에서 쓴 방패도 있어야 한다
let shHigh = 0;
for (const v of SHIELD_VARIANTS) {
  const st = shStat[v];
  shHigh += st.high;
  if (st.planned < 0.9 * st.runs) fail(`SHIELD ${v}: 방패 계획 ${st.planned}/${st.runs} < 90%`);
}
if (!shHigh && DATES >= 20) fail(`SHIELD: 체인 ≥ ${SH_HIGH}에서 쓴 방패가 하나도 없다 (7.2 한 번만 규칙을 시험하지 못한다)`);

// ---------- BURN (명세 7.2 · G1): ×10에서 레이저 게이트의 연소선을 넘겨 쥔다 → 연소 방패 → 연소선 뒤 아무 데서나 뗀다 ----------
// 연소선 뒤의 놓기는 언제나 보장 창 밖이라, 유예(S.grace)가 없으면 다음 게이트에서 25–39%가 죽는다 (방패가 한 번뿐이라 진짜 죽음).
// GREEDY0처럼 달리다가 실효 ×10으로 잡힌 첫 레이저 게이트 K(K+3 ≤ N−1)에서 놓기를 예약하지 않고 쥔 채 Don을 넘긴다 → 연소 방패.
// 그 뒤 놓기 D = Don + δ·v (δ초; 'eject'면 사출선까지 탄다 — 사출 D가 더 이르면 사출이 먼저다). 계획은 잡힌 순간의 정확한 D 값만으로:
//  free — 뗀 뒤 다시 쥐지 않는다 (K+1에 안 쥔 채 닿는다): 깨끗 = 풀린 통과 · 스내그 띠 = 코요테 만료 → 유예 · 벽 = 유예.
//         유예로 잡히면 손대지 않는다(코어가 K+1의 황금 놓기에서 저절로 놓는다) → gold+1에 다음 게이트 무장 → GREEDY0로 끝까지
//  arm  — 뗀 직후(+1D) 다시 쥔다 (K+1에 쥔 채 닿는다): 깨끗 잡기 · 스내그 잡기 · 유예 잡기(쥔 채) → GREEDY0로 끝까지
// 확인: 연소 방패 한 번(비용 15) · K+1 접촉에서 죽지 않는다 (모든 날짜·런·δ) · 유예는 방패 횟수에 안 센다 · 유예 잡기 GATE = 6 × 배율 ·
// free의 유예 뒤 놓기 D = q16(gold) · 그다음 접촉 = 깨끗한 잡기 (G1) · K+1에서 잡혔으면 완주 · 10개 프로필에서 같음(A3) · 리플레이 동일·유효
const BURN_DELAYS = [0, 0.03, 0.08, 0.15, 0.25, 0.4, 'eject'];
function makeBurnBot(delay, arm) {
  return {
    name: `BURN-${delay}-${arm ? 'arm' : 'free'}`, delay, arm,
    reset(S, C, q) { this.kLat = -1; this.K = -1; this.late = 0; q.push(L.START_D + 1, 1); },
    observe(S, C, q) {
      if (S.mode !== L.LATCH || this.kLat === S.k) return;
      const k = this.kLat = S.k, g = C.list[k], gn = C.list[k + 1], Dl = S.Dl;
      if (!gn || k === this.K) return;                    // 연소 방패 게이트는 이미 계획해 두었다
      if (this.K >= 0 && k === this.K + 1 && !arm) return;   // free: K+1의 잡기는 유예 잡기 — 저절로 놓이게 두고, gold+1 무장은 예약돼 있다
      if (this.K < 0 && k >= 1 && g.las && S.mult === 10 && k + 3 <= C.N - 1) {
        this.K = k;
        const ej = g.G - L.EX;
        // 놓기(뗌): δ초 뒤. 사출보다 늦으면 사출 뒤 날면서 뗀다(무장 풀기) — free는 K+1에 안 쥔 채 닿아야 하므로
        const Drel = this.delay === 'eject' ? ej + 1 : Math.min(g.Don + this.delay * g.v, ej + 1);
        q.push(Drel, 0);
        if (arm) q.push(Drel + 1, 1);                     // 다시 쥐고 K+1로
        else q.push(gn.gold + 1, 1);                      // 유예로 잡혔다면 저절로 놓인 직후 K+2 무장 (풀린 통과였다면 그냥 무장)
        return;
      }
      let D = greedyTarget(g, gn, Dl, 0);
      if (D < Dl + RXN_D) D = Dl + RXN_D;
      if (D <= S.D) { this.late++; D = S.D; }
      q.push(D, 0); q.push(D + 1, 1);
    },
  };
}
function burnProblem(C, bot, r, st) {
  const e = r.events, gK = C.list[bot.K], gK1 = C.list[bot.K + 1];
  let i = 0;
  while (i < e.length && !(e[i] === L.FX_SHIELD && e[i + 1] === 15)) i += 5;
  if (i >= e.length) return `연소 방패가 나오지 않았다 (k=${r.k}, mode=${r.mode}, crash=${r.crashKind})`;
  if (e[i + 2] !== gK.Don) return `연소 방패 D ${e[i + 2]} ≠ Don ${gK.Don}`;
  if (r.nShield !== 1) return `방패 ${r.nShield}번 (유예는 세지 않는다)`;
  let j = i + 5;
  while (j < e.length && e[j] !== L.FX_RELEASE) j += 5;   // 게이트 K를 떠나는 놓기·사출
  if (j >= e.length) return '연소 방패 뒤 놓기가 없다';
  if (e[j + 2] < gK.Don) return `연소 방패 뒤 놓기 D ${e[j + 2]} < Don`;
  let c = j + 5;
  while (c < e.length && !CONTACT_FX.has(e[c])) c += 5;
  if (c >= e.length) return `K+1 접촉이 없다 (k=${r.k}, mode=${r.mode})`;
  let t = e[c];
  if (t === L.FX_PEND) { c += 5; while (c < e.length && !CONTACT_FX.has(e[c])) c += 5; t = e[c]; }
  if (t === L.FX_CRASH || t === L.FX_BURN || c >= e.length) return `K+1 접촉에서 죽었다 (fx ${t}, 놓기 D ${e[j + 2]} = Don + ${((e[j + 2] - gK.Don) / gK.v).toFixed(3)} s)`;
  if (t === L.FX_FREE) { st.pass++; return ''; }       // 풀린 통과 — 그 뒤는 자발적 이탈이라 보지 않는다
  if (t === L.FX_SHIELD) {
    if (e[c + 1] !== 0) return `K+1 방패 비용 ${e[c + 1]} (유예는 0이어야)`;
    st.grace++;
    if (e[c + 5] !== L.FX_LATCH || e[c + 7] !== e[c + 2]) return `유예 뒤가 같은 D의 잡기가 아니다 (fx ${e[c + 5]})`;
    if (!bot.arm) {
      let k2 = c + 10;
      while (k2 < e.length && e[k2] !== L.FX_RELEASE) k2 += 5;
      if (k2 >= e.length || e[k2 + 2] !== L.q16(gK1, gK1.gold)) return `유예 게이트 놓기 D ${e[k2 + 2]} ≠ q16(gold) ${L.q16(gK1, gK1.gold)}`;
      let c2 = k2 + 5;
      while (c2 < e.length && !CONTACT_FX.has(e[c2])) c2 += 5;
      if (e[c2] !== L.FX_LATCH) return `유예 다음 게이트 접촉이 깨끗한 잡기가 아니다 (fx ${e[c2]})`;
    }
  } else if (t === L.FX_LATCH || t === L.FX_SNAG) st.latch++;
  else return `K+1 접촉 fx ${t}`;
  if (!r.finished) return `K+1에서 잡혔는데 완주 실패 (k=${r.k}, mode=${r.mode}, crash=${r.crashKind})`;
  return '';
}
const burnStat = {};
for (const d of BURN_DELAYS) for (const arm of [false, true]) burnStat[`${d}-${arm ? 'arm' : 'free'}`] = { runs: 0, planned: 0, ok: 0, grace: 0, pass: 0, latch: 0 };
for (let di = 0; di < DATES; di++) {
  const date = dateAdd(FROM, di);
  for (let ri = 0; ri < 3; ri++) {
    if (L.RUNS[ri].laser > L.RUNS[ri].len) continue;      // 레이저가 없는 런 (R1)
    const C = L.buildCourse(date, ri);
    for (const d of BURN_DELAYS) for (const arm of [false, true]) {
      const bot = makeBurnBot(d, arm), st = burnStat[`${d}-${arm ? 'arm' : 'free'}`];
      let ref = null;
      PROFILES.forEach((prof, pi) => {
        const r = runLive(C, bot, prof);
        if (r.overflow) fail(`BURN ${bot.name} ${date} ${C.key} ${prof.name}: FX 링 넘침`);
        if (r.late) fail(`BURN ${bot.name} ${date} ${C.key} ${prof.name}: 늦은 입력 ${r.late}개`);
        if (r.official > C.absMax) fail(`BURN ${bot.name} ${date} ${C.key} ${prof.name}: 공식 ${r.official} > absMax ${C.absMax}`);
        if (pi === 0) {
          ref = r; st.runs++;
          if (bot.K >= 0) {
            st.planned++;
            const p = burnProblem(C, bot, r, st);
            if (p) fail(`BURN ${bot.name} ${date} ${C.key} K=${bot.K}: ${p}`); else st.ok++;
          }
        } else {
          identN++;
          const d1 = diff(ref, r, FIELDS) || (ref.log !== r.log ? 'log 문자열' : '') || diffEvents(ref.events, r.events);
          if (d1) fail(`A3 BURN ${bot.name} ${date} ${C.key} ${prof.name} vs 60Hz: ${d1}`);
        }
        const n = L.decodeRun(r.log, rbuf);
        const ret = L.simulateRun(C, rbuf, n, R);
        replayN++;
        const d2 = diff(r, snap(R), FIELDS) || (ret !== r.official ? `simulateRun ${ret} ≠ 공식 ${r.official}` : '');
        if (d2) fail(`리플레이 BURN ${bot.name} ${date} ${C.key} ${prof.name}: ${d2}`);
      });
    }
  }
}
// 연소 방패 시나리오가 실제로 일어났는가: 변형마다 날짜·런의 90% 이상에서 계획되고, (날짜가 20일 이상이면) free 쪽에서 유예가 실제로 목숨을 구한 적이 있어야 한다
let burnGrace = 0;
for (const [v, st] of Object.entries(burnStat)) {
  if (v.endsWith('free')) burnGrace += st.grace;
  if (st.planned < 0.9 * st.runs) fail(`BURN ${v}: 연소 방패 계획 ${st.planned}/${st.runs} < 90%`);
}
if (!burnGrace && DATES >= 20) fail('BURN: 유예가 쓰인 적이 없다 (연소 방패 뒤 K+1 벽·코요테 만료 경로를 시험하지 못한다)');

// ---------- 조작된 로그 (명세 15.1): 라이브 플레이로 못 만드는 로그는 simulateRun이 −1을 돌려준다 ----------
// REF 60Hz 로그(유효, 모든 접촉이 잡기 3바이트)를 바꿔 본다. 같은 바이트 수의 무작위 로그는 −1이 아니면 absMax를 넘지 않아야 한다
const CRAFT = [
  ['원본', (b) => b, 'ok'],
  ['접촉 바이트 2', (b) => { b = b.slice(); b[0] = 2; return b; }],
  ['x16 0xFFFE (Dl 앞에서 놓기)', (b) => { b = b.slice(); b[1] = 0xFF; b[2] = 0xFE; return b; }],
  ['x16 959 (사출선 밖)', (b) => { b = b.slice(); b[1] = 959 >> 8; b[2] = 959 & 255; return b; }],
  ['x16 = Dl + 8에서 뗀 값 + 1', (b, C) => { const g = C.list[0], x = Math.floor((g.G - (g.D0 + L.MIN_RIDE_D)) * 16) + 1; b = b.slice(); b[1] = x >> 8; b[2] = x & 255; return b; }],
  ['꼬리 쓰레기 1바이트', (b) => b.concat([0])],
  ['마지막 바이트 잘림', (b) => b.slice(0, -1)],
  ['마지막 접촉 3바이트 잘림', (b) => b.slice(0, -3)],
  ['버퍼보다 긴 로그 (513바이트)', (b) => b.concat(new Array(513 - b.length).fill(0))],
];
const craftN = new Array(CRAFT.length).fill(0), cbuf = new Uint8Array(600);
let craftRand = 0, craftRandOk = 0;
for (let di = 0; di < FUZZ_DATES; di++) {
  const date = dateAdd(FROM, di);
  for (let ri = 0; ri < 3; ri++) {
    const C = L.buildCourse(date, ri);
    const r = runLive(C, REF, PROFILES[0]);
    const n0 = L.decodeRun(r.log, cbuf), base = Array.from(cbuf.subarray(0, n0));
    CRAFT.forEach(([name, make, want], ci) => {
      const b = make(base, C);
      cbuf.set(b);
      const ret = L.simulateRun(C, cbuf, b.length, R);
      const good = want === 'ok' ? ret === r.official : ret === -1;
      if (good) craftN[ci]++; else fail(`조작 로그 ${date} ${C.key} '${name}': simulateRun ${ret} (${want === 'ok' ? '공식 ' + r.official : '−1'}이어야)`);
    });
    const rng = L.mulberry32(L.hashStr('craft:' + date + ':' + ri));
    for (let t = 0; t < 50; t++) {
      // 반은 완전 무작위 바이트, 반은 그럴듯한 모양 (접촉 0 · 또는 1 + x16 ∈ [960, 5960))
      let m = 0;
      if (t & 1) for (; m < n0; m++) cbuf[m] = Math.floor(rng() * 256);
      else while (m < n0) { if (rng() < 0.3) cbuf[m++] = 0; else { const x = 960 + Math.floor(rng() * 5000); cbuf[m++] = 1; cbuf[m++] = x >> 8; cbuf[m++] = x & 255; } }
      let ret = L.simulateRun(C, cbuf, m, R);
      if (ret < 0 && R.mode >= L.DEAD && R.rdPos < m) ret = L.simulateRun(C, cbuf, R.rdPos, R);   // 런이 끝난 바이트에서 자르면 유효할 수 있다
      craftRand++;
      if (ret >= 0) { craftRandOk++; if (ret > C.absMax) fail(`무작위 로그 ${date} ${C.key} #${t}: 공식 ${ret} > absMax ${C.absMax}`); }
    }
  }
}

// ---------- A4 점수 봇: 60Hz, 런마다 σ > 0이면 4번 시도 (시도마다 다른 잡음 씨앗) ----------
const ATTEMPTS = 4;
const CFG = [
  { kind: 'SAFE', sigma: 0 }, { kind: 'SAFE', sigma: 0.06 }, { kind: 'SAFE', sigma: 0.08 },
  { kind: 'GREEDY', sigma: 0 }, { kind: 'GREEDY', sigma: 0.06 },
  { kind: 'LINER', sigma: 0 }, { kind: 'LINER', sigma: 0.06 },
];
for (const c of CFG) {
  c.name = c.kind + ' σ' + (c.sigma ? String(c.sigma).slice(1) : '0');
  c.run = [0, 1, 2].map(() => ({ n: 0, clear: 0, ratio: [], best: [], bestOff: [], bestFin: [], maxM: [], rides: [], ejectRides: 0,
    last: 0, hot: 0, row: 0, thread: 0, free: 0, str2: 0, snag: 0, eject: 0, shield: 0 }));
}
const cfgOf = (kind, sigma) => CFG.find((c) => c.kind === kind && c.sigma === sigma);
const lastStat = [0, 1, 2].map(() => ({ links: 0, win: 0, any: 0 }));
// 타기 시간 (초): 잡은 D → 직접 놓은 D, 그 구간 카메라 속도로 나눈다. 사출은 따로 센다
function ridesOf(C, e, X) {
  let Dl = NaN;
  for (let i = 0; i < e.length; i += 5) {
    const t = e[i];
    if (t === L.FX_LATCH || t === L.FX_SNAG) Dl = e[i + 2];
    else if (t === L.FX_RELEASE) {
      if (i + 5 < e.length && e[i + 5] === L.FX_EJECT) X.ejectRides++;
      else if (Dl === Dl) X.rides.push((e[i + 2] - Dl) / L.camV(C, (Dl + e[i + 2]) / 2));
      Dl = NaN;
    }
  }
}
const t1 = Date.now();
let replayA4 = 0, maxOffAbs = 0, maxOffRef = 0;
for (let di = 0; di < DATES; di++) {
  const date = dateAdd(FROM, di);
  for (let ri = 0; ri < 3; ri++) {
    const C = L.buildCourse(date, ri);
    // LAST CALL (A4): 보장 창(bestWindow, 생성기가 검증한 최장 깨끗한 창)의 끝이 x ≤ LAST_X에 닿는 링크 비율.
    // 참고로 [lo, hi] 안의 깨끗한 놓기가 하나라도 x ≤ LAST_X인 비율도 센다
    for (let i = 0; i < C.len - 1; i++) {
      const g = C.list[i], gn = C.list[i + 1], P = lastStat[ri];
      P.links++;
      if (g.G - g.win1 <= L.LAST_X) P.win++;
      let hi = Math.floor(g.D0 + L.RIDE_D - 4);
      if (g.las && g.Don - 1 < hi) hi = Math.floor(g.Don - 1);
      for (let D = hi; D >= g.G - L.LAST_X; D--) if (L.releaseOutcome(g, D, gn, L.GEN_PAD) === 2) { P.any++; break; }
    }
    for (const c of CFG) {
      const X = c.run[ri], tries = c.sigma ? ATTEMPTS : 1;
      let best = -1, bestFin = 0;
      for (let a = 0; a < tries; a++) {
        const r = runLive(C, makeScorer(c.kind, c.sigma, date + ':' + ri + ':' + a), PROFILES[0]);
        if (r.overflow) fail(`A4 ${date} ${C.key} ${c.name} #${a}: FX 링 넘침`);
        if (r.late) fail(`A4 ${date} ${C.key} ${c.name} #${a}: 늦은 입력 ${r.late}개`);
        const n = L.decodeRun(r.log, rbuf);
        const ret = L.simulateRun(C, rbuf, n, R);
        replayA4++;
        const d2 = diff(r, snap(R), FIELDS) || (ret !== r.official ? `simulateRun ${ret} ≠ 공식 ${r.official}` : '');
        if (d2) fail(`리플레이 A4 ${date} ${C.key} ${c.name} #${a}: ${d2}`);
        if (r.official > C.absMax) fail(`A4 ${date} ${C.key} ${c.name} #${a}: 공식 ${r.official} > absMax ${C.absMax}`);
        if (r.official > maxOffAbs * C.absMax) maxOffAbs = r.official / C.absMax;
        if (r.official > maxOffRef * C.refMax) maxOffRef = r.official / C.refMax;
        X.n++; X.clear += r.finished; X.ratio.push(r.official / C.refMax); X.maxM.push(r.maxMult);
        X.last += r.nLast; X.hot += r.nHot; X.row += r.nRow; X.thread += r.nThread; X.free += r.nFree;
        X.str2 += r.bestStraight >= 2 ? 1 : 0; X.snag += r.nSnag; X.eject += r.nEject; X.shield += r.nShield;
        ridesOf(C, r.events, X);
        if (r.official > best) best = r.official;
        if (r.finished) bestFin = 1;                     // 게임과 같다: 최고점(runBest)과 완주 여부(runClear)는 따로
      }
      X.best.push(best / C.refMax); X.bestOff.push(best); X.bestFin.push(bestFin);
    }
  }
}

// ---------- 보고 ----------
const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const mx = (a) => a.length ? Math.max(...a) : 0;
const pc = (x) => (100 * x).toFixed(1) + '%';
// 분위수 (선형 보간)
const quant = (a, f) => {
  if (!a.length) return NaN;
  const s = Float64Array.from(a).sort(), x = f * (s.length - 1), i = Math.floor(x);
  return i + 1 < s.length ? s[i] + (s[i + 1] - s[i]) * (x - i) : s[i];
};
console.log(`LATCHLINE ll-bots · ${FROM}부터 ${DATES}일 × 3런 · 프로필 ${PROFILES.length}개 · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('bot      run  clear   overdrive  score/refMax mean (max)   reach mean (max)   LAST/run HOT/run EJECT/run SNAG/run ROW/run  maxMult');
for (const b of BOTS) for (let ri = 0; ri < 3; ri++) {
  const A = agg[b.name][ri];
  console.log([b.name.padEnd(8), L.RUNS[ri].key.padEnd(4), pc(A.clear / A.n).padStart(6), pc(A.done / A.n).padStart(10),
    (pc(avg(A.ratio)) + ' (' + pc(mx(A.ratio)) + ')').padStart(25), (pc(avg(A.reach)) + ' (' + pc(mx(A.reach)) + ')').padStart(18),
    (A.last / A.n).toFixed(2).padStart(9), (A.hot / A.n).toFixed(2).padStart(7), (A.eject / A.n).toFixed(2).padStart(9),
    (A.snag / A.n).toFixed(2).padStart(8), (A.rows / A.n).toFixed(2).padStart(7), avg(A.maxM).toFixed(1).padStart(8)].join(' '));
}
console.log('REF 완주 (프로필별): ' + PROFILES.map((p, i) => `${p.name} ${perProf[i].clear}/${perProf[i].n}`).join(' · '));
console.log(`A3 (REF·HOLD·TAP·GREEDY0·FUZZ·SHIELD·BURN): 프로필 비교 ${identN}건 · 리플레이 비교 ${replayN + replayA4}건 (A4 ${replayA4}) · 늦은 예약 ${lateTotal}`);
console.log(`FUZZ 경로 (60Hz 기준 ${fuzzN}런): ` + Object.entries(cov).map(([k, v]) => `${k} ${v}`).join(' · '));
for (const k of ['튜토리얼 끈끈한 잡기', '코요테 잡기', '코요테 만료→충돌', '연소 충돌', '벽 충돌', '사출', 'HOT SLOT', '풀린 통과'])
  if (!cov[k]) console.log(`  경고: FUZZ가 '${k}' 경로를 한 번도 지나지 않았다`);
// 방패 경로는 A3(프레임 불변)·리플레이로 꼭 덮어야 한다 — 방패가 한 번만 나오게 된 뒤로 드물어졌으니 빠지면 실패로 친다
for (const k of ['방패(벽)', '방패(연소)', '코요테 만료→방패'])
  if (!cov[k]) fail(`FUZZ가 '${k}' 경로를 한 번도 지나지 않았다`);
// 연소 방패의 유예(다음 접촉의 벽 → 강제 잡기)도 — 연소 방패보다 드물어 날짜가 적으면 빠질 수 있으니 FUZZ 10일 이상에서만 요구한다
if (FUZZ_DATES >= 10 && !cov['연소 유예']) fail("FUZZ가 '연소 유예' 경로를 한 번도 지나지 않았다");
console.log('SHIELD (×10에서 일부러 벽·코요테 → 방패 → 다음 게이트, 깨끗/계획/날짜·런): ' +
  SHIELD_VARIANTS.map((v) => `${v} ${shStat[v].ok}/${shStat[v].planned}/${shStat[v].runs}`).join(' · ') + ` · 체인 ≥ 57에서 쓴 방패 ${shHigh}`);
console.log('BURN (×10 연소 방패 → Don + δ초에 뗌 → K+1, 통과/잡기/유예 · 문제없음/계획/날짜·런): ' +
  Object.entries(burnStat).map(([v, st]) => `${v} ${st.pass}/${st.latch}/${st.grace} · ${st.ok}/${st.planned}/${st.runs}`).join(' | '));
console.log('조작 로그 (기대대로 / ' + FUZZ_DATES * 3 + '): ' + CRAFT.map(([name], ci) => `${name} ${craftN[ci]}`).join(' · ') +
  ` · 무작위 ${craftRand}개 중 −1 아님 ${craftRandOk} (전부 ≤ absMax)`);

console.log(`\nA4 점수 봇 (60Hz · σ>0은 런마다 ${ATTEMPTS}번 시도 · ${((Date.now() - t1) / 1000).toFixed(1)} s) — 값은 시도당 평균, best = 날짜별 ${ATTEMPTS}번 중 최고 공식 점수/refMax`);
console.log('bot          run  tries  clear/try  ratio mean  best p25/p50/p75      maxMult  LAST   HOT    ROW    THREAD FREE   STR≥2  SNAG   EJECT  ride p50 s');
for (const c of CFG) for (let ri = 0; ri < 3; ri++) {
  const X = c.run[ri], f = (v) => (v / X.n).toFixed(2).padStart(6);
  console.log([c.name.padEnd(12), L.RUNS[ri].key.padEnd(4), String(X.n).padStart(5), pc(X.clear / X.n).padStart(10), pc(avg(X.ratio)).padStart(11),
    (pc(quant(X.best, 0.25)) + '/' + pc(quant(X.best, 0.5)) + '/' + pc(quant(X.best, 0.75))).padStart(20), avg(X.maxM).toFixed(2).padStart(8),
    f(X.last), f(X.hot), f(X.row), f(X.thread), f(X.free), pc(X.str2 / X.n).padStart(6), f(X.snag), f(X.eject),
    (X.rides.length ? quant(X.rides, 0.5).toFixed(3) : '-').padStart(10)].join(' '));
}
console.log(`A4 공식 점수 최대: refMax의 ${pc(maxOffRef)} · absMax의 ${pc(maxOffAbs)} (absMax는 엄격한 상한 — 모든 봇·FUZZ·SHIELD·BURN 런에서 검사)`);

// ---------- A4 합격 표 ----------
const rows = [];
const check = (name, value, thr, ok) => { rows.push([name, value, thr, ok]); if (!ok) fail(`A4 ${name}: ${value} (기준 ${thr})`); };
{
  const tot = perProf.reduce((s, p) => s + p.n, 0), clr = perProf.reduce((s, p) => s + p.clear, 0);
  check('REF clear, all dates/runs/profiles', `${clr}/${tot}`, '100%', clr === tot);
}
{
  const S8 = cfgOf('SAFE', 0.08), need = [0.99, 0.80, 0.55];
  for (let ri = 0; ri < 3; ri++) { const X = S8.run[ri], v = X.clear / X.n; check(`SAFE σ.08 clear/attempt ${L.RUNS[ri].key}`, `${pc(v)} (${X.clear}/${X.n})`, '≥ ' + pc(need[ri]), v >= need[ri]); }
}
for (let ri = 1; ri < 3; ri++) {
  const H = agg.HOLD[ri], key = L.RUNS[ri].key;
  check(`HOLD ${key} reach (mean)`, pc(avg(H.reach)), '≤ 25%', avg(H.reach) <= 0.25);
  check(`HOLD ${key} score/refMax (mean)`, pc(avg(H.ratio)), '≤ 2%', avg(H.ratio) <= 0.02);
}
for (let ri = 1; ri < 3; ri++) { const T = agg.TAP[ri]; check(`TAP ${L.RUNS[ri].key} clear`, `${T.clear}/${T.n}`, '0%', T.clear === 0); }
{
  const Lr = cfgOf('LINER', 0), Sf = cfgOf('SAFE', 0), rat = [];
  for (let ri = 0; ri < 3; ri++) for (let i = 0; i < Lr.run[ri].bestOff.length; i++) rat.push(Lr.run[ri].bestOff[i] / Sf.run[ri].bestOff[i]);
  const per = [0, 1, 2].map((ri) => quant(Lr.run[ri].bestOff.map((v, i) => v / Sf.run[ri].bestOff[i]), 0.5).toFixed(2)).join('/');
  check('LINER σ0 / SAFE σ0 median score ratio', `${quant(rat, 0.5).toFixed(2)}× (r1/r2/r3 ${per})`, '≥ 3×', quant(rat, 0.5) >= 3);
}
{
  const X = cfgOf('SAFE', 0.06).run, all = X.flatMap((r) => r.maxM);
  check('SAFE σ.06 mean max mult', `×${avg(all).toFixed(2)} (r1/r2/r3 ${X.map((r) => avg(r.maxM).toFixed(2)).join('/')})`, '≤ ×5', avg(all) <= 5);
}
{
  const X = cfgOf('SAFE', 0).run, all = X.flatMap((r) => r.rides), md = quant(all, 0.5);
  check('SAFE σ0 voluntary ride median', `${md.toFixed(3)} s (r1/r2/r3 ${X.map((r) => quant(r.rides, 0.5).toFixed(3)).join('/')}, n=${all.length})`, '0.35–0.80 s', md >= 0.35 && md <= 0.80);
}
for (let ri = 1; ri < 3; ri++) {
  const P = lastStat[ri], v = P.win / P.links;
  check(`LAST CALL window reaches x ≤ ${L.LAST_X}, ${L.RUNS[ri].key} links`, `${pc(v)} (${P.win}/${P.links}; any clean ${pc(P.any / P.links)})`, '25–50%', v >= 0.25 && v <= 0.50);
}
console.log('\nA4 acceptance');
for (const [n, v, t, ok] of rows) console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${n.padEnd(42)} ${String(v).padEnd(46)} ${t}`);

// ---------- 메달 컷 보정 (17.4) ----------
// 런 비율 = 공식 점수 / refMax, 날짜·런마다 4번 시도 중 최고. 세 런을 모아 분위수를 잡는다.
// 브론즈 0.02 · 실버 = SAFE σ.06 p50 · 골드 = max(0.7 × GREEDY σ.06 p50, 실버와 플래티넘의 가운데) · 플래티넘 = 0.85 × LINER σ0 p50. 0.01로 반올림, 0.04 이상 간격으로 엄격히 증가
{
  const pool = (c) => c.run.flatMap((r) => r.best);
  const raw = [0.02, quant(pool(cfgOf('SAFE', 0.06)), 0.5), 0.7 * quant(pool(cfgOf('GREEDY', 0.06)), 0.5), 0.85 * quant(pool(cfgOf('LINER', 0)), 0.5)];
  // L3: 창이 좁아져 GREEDY σ.06이 욕심내다 자주 죽어 0.7배가 실버에 붙었다 — 골드는 적어도 실버와 플래티넘의 가운데로 둔다
  const goldGreedy = raw[2];
  raw[2] = Math.max(raw[2], (raw[1] + raw[3]) / 2);
  const cut = raw.map((x) => Math.round(x * 100) / 100);
  console.log('\nMedal calibration (17.4) — pooled r1–r3 best-of-attempts ratios');
  console.log(`  raw: bronze 0.02 · silver SAFE σ.06 p50 ${raw[1].toFixed(4)} · gold max(0.7×GREEDY σ.06 p50 ${goldGreedy.toFixed(4)}, (silver+plat)/2) ${raw[2].toFixed(4)} · platinum 0.85×LINER σ0 p50 ${raw[3].toFixed(4)}`);
  let okCut = true;
  for (let i = 1; i < 4; i++) if (!(cut[i] - cut[i - 1] >= 0.04 - 1e-9)) { okCut = false; fail(`메달 컷 간격 ${cut[i - 1]} → ${cut[i]} < 0.04 (엄격히 증가해야 한다)`); }
  // 새 컷으로 본 봇별 메달 분포 (날짜·런 최고 기록 기준, 완주 못 하면 0)
  const medal = (r, fin) => { let m = 0; for (let i = 0; i < 4; i++) if (r >= cut[i]) m = i + 1; return fin ? Math.max(1, m) : 0; };
  for (const c of CFG) {
    const line = [0, 1, 2].map((ri) => {
      const X = c.run[ri], h = [0, 0, 0, 0, 0];
      X.best.forEach((r, i) => h[medal(r, X.bestFin[i])]++);
      return L.RUNS[ri].key + ' ' + h.map((v) => Math.round(100 * v / X.best.length)).join('/');
    }).join('  ');
    console.log(`  ${c.name.padEnd(12)} medal % none/bronze/silver/gold/plat  ${line}`);
  }
  console.log(`\n  붙여 넣을 줄 (ll-core):\n  const MEDAL_CUT = [${cut.map((x) => x.toFixed(2)).join(', ')}];`);
  const same = L.MEDAL_CUT.length === 4 && L.MEDAL_CUT.every((v, i) => v === cut[i]);
  console.log(`  ll-core MEDAL_CUT = [${L.MEDAL_CUT.join(', ')}] → ${same ? '보정값과 같다' : '보정값과 다르다'}`);
  // 보정 기준 집합(2026-12-01부터 60일)으로 돌렸을 때는 코어 값이 보정값과 같아야 한다
  if (!same && okCut && FROM === '2026-12-01' && DATES === 60) fail('ll-core MEDAL_CUT가 보정값과 다르다 — 위 줄을 붙여 넣는다');
}

if (fails.length) { console.log('\nFAIL'); for (const f of fails) console.log('  ' + f); process.exit(1); }
console.log('\nPASS — REF 100% 완주 (모든 날짜·프로필), A3 프레임 불변·리플레이 동일·유효, 방패 뒤 G1, 연소 방패 뒤 다음 게이트 생존(유예), 조작 로그 −1, A4 기준 전부 충족, MEDAL_CUT = 보정값');
