#!/usr/bin/env node
// LATCHLINE 봇 플레이테스트 (명세 17.3) — 1단계: REF · HOLD · TAP 봇과 A3 프레임 불변성.
// index.html 안의 <script id="ll-core"> 바이트를 vm에서 그대로 돌린다 (ll-check.mjs의 loadCore).
//
//   node scripts/ll-bots.mjs                       # 2026-12-01부터 60일 × 3런, 모든 dt 프로필
//   node scripts/ll-bots.mjs --dates 10 --from 2027-03-01
//
// 봇은 실제 게임과 같은 경로(LLCore.frameStep)로 돈다. 입력은 D 공간에서 정해지고, 프레임마다
// (이전 D, D1] 안에 든 입력만 그 프레임의 이벤트 큐로 넘긴다 — 프레임 경계가 어디든 결과가 같아야 한다.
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
const BOTS = [REF, HOLD, TAP];
// FUZZ (A3 전용, 점수 기준 없음): 게이트마다 무작위 계획 — 누르고 있기·탭·탭 뒤 다시 쥐기·늦은 누름(코요테)·안 누름,
// 놓기는 gold ± 잡음 · LAST CALL/사출 근처 · 연소선 근처. 계획은 그 게이트로 날기 시작한 순간의 정확한 D 값(접촉 D, gold)만으로
// 정하므로 프레임과 무관하다. 코요테·방패(벽·연소)·튜토리얼 끈끈한 무장·재잡기 경로까지 프레임 불변성과 리플레이를 덮는다.
// lateK: 그 게이트 번호(0부터) 전까지는 REF처럼 완벽하게 (×10까지 쌓아 방패를 쓰게), burn: 레이저 게이트에서 연소선 너머로 놓을 확률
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
      if (perfect) D = g.gold;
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
    nRow: X.nRow, nShield: X.nShield, maxMult: X.maxMult, chain: X.chain, logN: X.logN, survived,
    logBytes: Array.from(X.log.subarray(0, X.logN)).join(',') };
}
const FIELDS = ['score', 'official', 'finished', 'mode', 'k', 'crashKind', 'D', 'nLatch', 'nFree', 'nThread', 'nLast', 'nHot', 'nSnag', 'nEject', 'nRow', 'nShield', 'maxMult', 'chain', 'logN', 'logBytes'];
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
        // 리플레이 동일성: encodeRun → decodeRun → simulateRun
        const n = L.decodeRun(r.log, rbuf);
        if (n !== r.logN) fail(`${date} ${C.key} ${bot.name} ${prof.name}: decodeRun 길이 ${n} ≠ ${r.logN}`);
        L.simulateRun(C, rbuf, n, R);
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
      [0.5, Math.round(0.6 * C.len), 0.7], [0.6, C.len + 2, 0.9], [0.8, C.len + 6, 0.9]];   // [chaos, lateK, burn] — 뒤 둘은 ×10에서 방패를 쓰게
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
            if (t === L.FX_PEND) { const nx = e[i + 5]; bump(nx === L.FX_SNAG ? '코요테 잡기' : nx === L.FX_SHIELD ? '코요테 만료→방패' : nx === L.FX_CRASH ? '코요테 만료→충돌' : '코요테 ?'); }
            else if (t === L.FX_SHIELD) bump(e[i + 1] === 15 ? '방패(연소)' : '방패(벽)');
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
        L.simulateRun(C, rbuf, n, R);
        replayN++;
        const d2 = diff(r, snap(R), FIELDS);
        if (d2) fail(`리플레이 FUZZ ${date} ${C.key} s${si} ${prof.name}: ${d2}`);
      });
    });
  }
}

// ---------- 보고 ----------
const avg = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0;
const mx = (a) => a.length ? Math.max(...a) : 0;
const pc = (x) => (100 * x).toFixed(1) + '%';
console.log(`LATCHLINE ll-bots · ${FROM}부터 ${DATES}일 × 3런 · 프로필 ${PROFILES.length}개 · ${((Date.now() - t0) / 1000).toFixed(1)} s`);
console.log('bot   run  clear   overdrive  score/refMax mean (max)   reach mean (max)   LAST/run HOT/run EJECT/run SNAG/run ROW/run  maxMult');
for (const b of BOTS) for (let ri = 0; ri < 3; ri++) {
  const A = agg[b.name][ri];
  console.log([b.name.padEnd(5), L.RUNS[ri].key.padEnd(4), pc(A.clear / A.n).padStart(6), pc(A.done / A.n).padStart(10),
    (pc(avg(A.ratio)) + ' (' + pc(mx(A.ratio)) + ')').padStart(25), (pc(avg(A.reach)) + ' (' + pc(mx(A.reach)) + ')').padStart(18),
    (A.last / A.n).toFixed(2).padStart(9), (A.hot / A.n).toFixed(2).padStart(7), (A.eject / A.n).toFixed(2).padStart(9),
    (A.snag / A.n).toFixed(2).padStart(8), (A.rows / A.n).toFixed(2).padStart(7), avg(A.maxM).toFixed(1).padStart(8)].join(' '));
}
console.log('REF 완주 (프로필별): ' + PROFILES.map((p, i) => `${p.name} ${perProf[i].clear}/${perProf[i].n}`).join(' · '));
console.log(`A3: 프로필 비교 ${identN}건 · 리플레이 비교 ${replayN}건 · 늦은 예약 ${lateTotal}`);
console.log(`FUZZ 경로 (60Hz 기준 ${fuzzN}런): ` + Object.entries(cov).map(([k, v]) => `${k} ${v}`).join(' · '));
for (const k of ['튜토리얼 끈끈한 잡기', '코요테 잡기', '코요테 만료→충돌', '방패(벽)', '방패(연소)', '연소 충돌', '벽 충돌', '사출', 'HOT SLOT', '풀린 통과'])
  if (!cov[k]) console.log(`  경고: FUZZ가 '${k}' 경로를 한 번도 지나지 않았다`);

// ---------- A4 (이 단계에서 보는 것) ----------
for (let ri = 1; ri < 3; ri++) {
  const H = agg.HOLD[ri], T = agg.TAP[ri], key = L.RUNS[ri].key;
  if (avg(H.reach) > 0.25) fail(`A4 HOLD ${key}: 평균 도달 ${pc(avg(H.reach))} > 25%`);
  if (avg(H.ratio) > 0.02) fail(`A4 HOLD ${key}: 평균 점수 ${pc(avg(H.ratio))} > refMax의 2%`);
  if (T.clear > 0) fail(`A4 TAP ${key}: 완주 ${T.clear}/${T.n} (0%여야 한다)`);
}
for (let ri = 0; ri < 3; ri++) if (agg.REF[ri].clear !== agg.REF[ri].n) fail(`A4 REF ${L.RUNS[ri].key}: 완주 ${agg.REF[ri].clear}/${agg.REF[ri].n}`);

if (fails.length) { console.log('\nFAIL'); for (const f of fails) console.log('  ' + f); process.exit(1); }
console.log('\nPASS — REF 100% 완주 (모든 날짜·프로필), A3 프레임 불변·리플레이 동일, HOLD/TAP A4 기준 충족');
