#!/usr/bin/env node
// LATCHLINE 코스 생성 하드 게이트 (명세 17.2 A1) + 엔진 간 해시 목록 (A2).
// index.html 안의 <script id="ll-core"> 바이트를 그대로 떼어 vm에서 돌린다 — 배포되는 코드를 시험한다.
//
//   node scripts/ll-check.mjs                                  # 2026-12-01부터 730일, ll-hashes.txt와 대조
//   node scripts/ll-check.mjs --from 2026-12-01 --days 60      # Arcade 빌드 사전 검사
//   node scripts/ll-check.mjs --write-hashes                    # --from부터 365일 해시를 scripts/ll-hashes.txt에 쓴다
//
// 실패하면 종료 코드 1. 의존성 없음 (Node 18+).
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { performance } from 'node:perf_hooks';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HASH_FILE = path.join(ROOT, 'scripts', 'll-hashes.txt');

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i < 0 ? def : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true);
}
const FROM = arg('from', '2026-12-01');
const DAYS = +arg('days', 730);
const WRITE_HASHES = !!arg('write-hashes', false);
const HASH_DAYS = 365;

// ---- ll-core 로드 (배포 바이트 그대로) ----
export function loadCore(file = path.join(ROOT, 'index.html')) {
  const html = fs.readFileSync(file, 'utf8');
  const m = html.match(/<script id="ll-core">([\s\S]*?)<\/script>/);
  if (!m) throw new Error('index.html에 <script id="ll-core"> 블록이 없습니다');
  const code = m[1];
  const ctx = { window: {} };
  vm.runInNewContext(code, ctx, { filename: 'll-core' });
  if (!ctx.window.LLCore) throw new Error('ll-core가 window.LLCore를 만들지 않았습니다');
  return { L: ctx.window.LLCore, code };
}
export function dateAdd(from, k) {
  const [y, mo, d] = from.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, d + k)).toISOString().slice(0, 10);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();

function main() {
  const { L, code } = loadCore();
  const fails = [];
  const fail = (msg) => { if (fails.length < 40) fails.push(msg); else if (fails.length === 40) fails.push('…'); };

  // 0. 코어 금지 API (명세 0장·16장): 텍스트에 아예 없어야 한다.
  //    Math 함수는 맨 위 구조 분해 한 줄로만 들여오므로, 금지 함수의 이름이 단어로 나오기만 해도 실패로 친다.
  const banned = /Math\s*[.[]\s*['"]?(random|sin|cos|tan|asin|acos|atan|exp|pow|log|hypot)|\b(sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|exp|expm1|pow|log1p|log2|log10|hypot|cbrt|random)\b|\blog\s*\(|toFixed|\bDate\b|localStorage|document\b|<\/script>/g;
  const hits = code.match(banned);
  if (hits) fail('ll-core에 금지 토큰: ' + [...new Set(hits)].join(', '));
  const mathLine = code.match(/const \{([^}]*)\} = Math\b/);
  if (!mathLine || code.split(/\bMath\b/).length !== 2) fail('ll-core는 Math를 맨 위 구조 분해 한 줄에서만 써야 합니다');
  else for (const f of mathLine[1].split(',').map((s) => s.trim())) if (!['abs', 'ceil', 'floor', 'imul', 'max', 'min', 'round', 'sqrt', 'trunc', 'sign'].includes(f)) fail('ll-core가 허용되지 않은 Math.' + f + '를 씁니다');

  const q = (a, f) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(f * (s.length - 1)))]; };
  const per = [0, 1, 2].map(() => ({ links: 0, win: [], lateMax: 0, fb: 0, fbB: 0, retry: 0, emerg: 0, lines: 0, rows: 0,
    pre: 0, preN: 0, courses: 0, refMax: [], absMax: [], lastShare: 0, lastN: 0, gates: 0 }));
  const buildMs = [];
  let dayAbsMax = 0;
  const hashes = [];

  for (let di = 0; di < DAYS; di++) {
    const date = dateAdd(FROM, di);
    const t0 = performance.now();
    const cs = [0, 1, 2].map((ri) => L.buildCourse(date, ri));
    buildMs.push(performance.now() - t0);
    const h1 = L.courseHash(date, cs);
    const h2 = L.courseHash(date);                     // 두 번 지어도 같은 해시
    if (h1 !== h2) fail(`${date}: courseHash 불일치 ${h1} / ${h2}`);
    hashes.push([date, h1]);
    let dayAbs = 0;
    for (let ri = 0; ri < 3; ri++) {
      const C = cs[ri], R = L.RUNS[ri], P = per[ri], list = C.list;
      P.courses++; P.retry += C.nRetry; P.emerg += C.nEmerg; P.refMax.push(C.refMax); P.absMax.push(C.absMax);
      dayAbs += C.absMax;
      if (C.nEmerg) fail(`${date} ${R.key}: 비상 게이트 ${C.nEmerg}개`);
      if (list.length !== R.len + 12) fail(`${date} ${R.key}: 게이트 수 ${list.length}`);
      for (let i = 0; i < list.length; i++) {
        const g = list[i];
        P.gates++;
        if (g.isLine) P.lines++;
        if (g.fb > 0) P.fb++;
        if (g.fb === 2) P.fbB++;
        if (g.idx !== i + 1) fail(`${date} ${R.key}: idx ${g.idx} @${i}`);
        // 슬롯 전체가 [40, 680] 안 — 화면에 보이는 동안 2D 간격 표본
        for (let D = g.G - L.W - 40; D <= g.G + 40; D += 2) {
          const y = L.slotY(g, D), hh = L.slotH(g, D);
          if (y - hh < L.MARGIN - 1e-6 || y + hh > L.H - L.MARGIN + 1e-6) { fail(`${date} ${R.key} g${g.idx}: 슬롯이 화면 밖 D=${D} y=${y} h=${hh}`); break; }
        }
        // 레이저는 접촉에 절대 관여하지 않는다: D ≤ D0 + lateMax 에서 lit() = false
        if (L.lit(g, g.D0 + g.lateMax) || (g.las && !(g.Don > g.D0 + g.lateMax))) fail(`${date} ${R.key} g${g.idx}: 접촉 구간에 레이저`);
        if (i === list.length - 1) { if (g.las) fail(`${date} ${R.key}: 마지막 게이트에 레이저`); continue; }
        // 링크 i → i+1: 보장 창 (G1)
        const gn = list[i + 1];
        P.links++;
        P.lateMax = Math.max(P.lateMax, gn.lateMax);
        const lo = g.D0 + g.lateMax + L.SNAP_D, hi = g.D0 + L.RIDE_D - 4, need = R.wmin * g.v;
        const wl = g.win1 - g.win0;
        if (!(wl >= need)) fail(`${date} ${R.key} g${g.idx}: 창 ${wl} < ${need.toFixed(1)}`);
        if (!(g.win0 >= lo && g.win1 <= hi)) fail(`${date} ${R.key} g${g.idx}: 창이 [lo,hi] 밖`);
        if (!(g.gold >= g.win0 && g.gold <= g.win1)) fail(`${date} ${R.key} g${g.idx}: gold가 창 밖`);
        if (g.las && !(g.win1 <= g.Don - 1)) fail(`${date} ${R.key} g${g.idx}: 창이 연소선에 닿음`);
        if (L.releaseOutcome(g, g.gold, gn, 0) !== 2) fail(`${date} ${R.key} g${g.idx}: gold 놓기가 깨끗하지 않음`);
        P.win.push(wl / g.v);
        if (g.star) P.rows++;
        // 도킹 전 도착 비율 (깨끗한 놓기 중 도착 D > D0_n): 새총이 도착 시각을 바꾸는가
        for (let D = g.win0; D <= g.win1; D += 2) { P.preN++; if (L.arriveD(g, D, gn) > gn.D0 + 0.5) P.pre++; }
        // LAST CALL 창: 깨끗한 놓기가 x ≤ 120 까지 닿는 링크 비율 (A4 참고치)
        if (i < C.len - 1) { P.lastN++; if (g.G - g.win1 <= L.LAST_X) P.lastShare++; }
      }
    }
    dayAbsMax = Math.max(dayAbsMax, dayAbs);
  }

  // ---- 표 ----
  const pct = (a, b) => (b ? (100 * a / b) : 0).toFixed(2) + '%';
  console.log(`LATCHLINE ll-check · ${FROM} 부터 ${DAYS}일 · ll-core ${code.length} chars`);
  console.log('run  links  win s min/p10/p50     lateMax  fb%      fbB%     retry%   LINE/crs  rows/crs  predock%  lastcall%  refMax p50  emerg');
  for (let ri = 0; ri < 3; ri++) {
    const P = per[ri];
    console.log([
      L.RUNS[ri].key.padEnd(4), String(P.links).padStart(6),
      ('  ' + q(P.win, 0).toFixed(3) + ' / ' + q(P.win, 0.1).toFixed(3) + ' / ' + q(P.win, 0.5).toFixed(3)).padEnd(22),
      P.lateMax.toFixed(1).padStart(7), pct(P.fb, P.links).padStart(8), pct(P.fbB, P.links).padStart(8), pct(P.retry, P.links).padStart(8),
      (P.lines / P.courses).toFixed(2).padStart(9), (P.rows / P.courses).toFixed(2).padStart(9),
      pct(P.pre, P.preN).padStart(9), pct(P.lastShare, P.lastN).padStart(10), String(Math.round(q(P.refMax, 0.5))).padStart(11), String(P.emerg).padStart(6),
    ].join(' '));
  }
  const bm = Float64Array.from(buildMs).sort();
  const mean = buildMs.reduce((a, b) => a + b, 0) / buildMs.length;
  console.log(`build ms/day: mean ${mean.toFixed(2)} · p50 ${bm[Math.floor(bm.length / 2)].toFixed(2)} · p99 ${bm[Math.floor(bm.length * 0.99)].toFixed(2)} · max ${bm[bm.length - 1].toFixed(2)} (첫 날 JIT 포함)`);
  console.log(`day absMax max ${dayAbsMax} (규칙 상한 150000)`);

  // ---- 게이트 ----
  for (let ri = 0; ri < 3; ri++) {
    const P = per[ri], key = L.RUNS[ri].key;
    if (P.fb / P.links > 0.01) fail(`${key}: 폴백 ${pct(P.fb, P.links)} > 1%`);
  }
  if (per[1].pre / per[1].preN < 0.15) fail(`r2: 도킹 전 도착 ${pct(per[1].pre, per[1].preN)} < 15%`);
  if (per[2].pre / per[2].preN < 0.40) fail(`r3: 도킹 전 도착 ${pct(per[2].pre, per[2].preN)} < 40%`);
  if (mean > 5) fail(`빌드 평균 ${mean.toFixed(2)} ms/일 > 5 ms`);
  if (dayAbsMax > 150000) fail(`하루 absMax ${dayAbsMax} > 150000 (Firebase 규칙 s 상한)`);

  // ---- A2: 해시 목록 ----
  // 파일 내용 = index.html의 ?llhash=1 페이지가 <pre>에 찍는 글자 그대로. 그 페이지가 보여 주는 '목록 요약값'(hashStr)도 여기서 찍는다
  const list365 = () => {
    const a = [];
    for (let k = 0; k < HASH_DAYS; k++) { const d = dateAdd(FROM, k); a.push(d + ' ' + (k < hashes.length ? hashes[k][1] : L.courseHash(d))); }
    return '# LATCHLINE courseHash (ll-core ' + L.COURSE_VER + ') — 날짜 해시. 브라우저 ?llhash=1 출력과 대조한다\n' + a.join('\n') + '\n';
  };
  const digest = (text) => L.hashStr(text).toString(16).padStart(8, '0');
  const llhashUrl = '?llhash=1' + (FROM === '2026-12-01' ? '' : '&from=' + FROM);
  if (WRITE_HASHES) {
    const text = list365();
    fs.writeFileSync(HASH_FILE, text);
    console.log(`A2: ${HASH_FILE} 에 ${HASH_DAYS}일 해시를 썼습니다 · 브라우저 ${llhashUrl} 목록 요약값 ${digest(text)}`);
  } else if (fs.existsSync(HASH_FILE)) {
    const ref = new Map(fs.readFileSync(HASH_FILE, 'utf8').split(/\r?\n/).filter((s) => /^\d{4}-/.test(s)).map((s) => s.split(' ')));
    let n = 0, bad = 0;
    for (const [d, h] of hashes) if (ref.has(d)) { n++; if (ref.get(d) !== h) { bad++; if (bad <= 3) fail(`A2: ${d} 해시 ${h} ≠ ll-hashes.txt ${ref.get(d)} (코스가 바뀌었다면 시드 버전을 올리고 --write-hashes)`); } }
    let tail = '';
    if (hashes.length >= HASH_DAYS) {
      const text = list365();
      tail = ` · 브라우저 ${llhashUrl} 목록 요약값 ${digest(text)}`;
      // 기본 시작일이면 파일 글자 전체(머리줄 포함, 줄바꿈은 LF로)가 페이지 <pre>와 같아야 요약값 대조가 뜻이 있다
      if (FROM === '2026-12-01' && fs.readFileSync(HASH_FILE, 'utf8').replace(/\r\n/g, '\n') !== text) fail('A2: ll-hashes.txt 글자가 ?llhash=1 목록과 다르다 (--write-hashes로 다시 쓴다)');
    }
    console.log(`A2: ll-hashes.txt 대조 ${n}일 · 불일치 ${bad}` + tail);
  } else console.log('A2: ll-hashes.txt 없음 (--write-hashes로 만든다)');
  // ?llhash=1 페이지 (index.html 메인 스크립트, 개발 호스트 전용): 위 머리줄을 똑같이 찍어야 한다
  const page = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  if (!page.includes("QS.get('llhash') === '1'") || !page.includes("') — 날짜 해시. 브라우저 ?llhash=1 출력과 대조한다'"))
    fail('A2: index.html에 ?llhash=1 해시 목록 페이지가 없거나 머리줄이 ll-hashes.txt와 다르다');

  if (fails.length) { console.log('\nFAIL'); for (const f of fails) console.log('  ' + f); process.exit(1); }
  console.log('\nPASS — A1 생성 게이트 전부 통과');
}
