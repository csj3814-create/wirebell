// WIREBELL 플레이 스크린샷 3장(1280x720) 생성 — 진짜 게임을 봇이 날리고 그 프레임을 찍는다.
//
//   node scripts/make-shots.mjs                     screenshot-1/2/3.png (+ promo/에 원본 사본)
//   node scripts/make-shots.mjs --date 2026-12-04   장면 1·3의 코스 날짜 (기본값 고정 — 다시 돌려도 같은 그림;
//                                                   장면 2는 통로 셋 게이트가 또렷한 날짜를 아래 후보에 적어 둔다)
//   node scripts/make-shots.mjs --src FILE          index.html 대신 다른 사본을 쓴다
//   node scripts/make-shots.mjs --out DIR --only 1,3   DIR에만 쓰고, 고른 장면만
//   node scripts/make-shots.mjs --explore DIR       장면마다 후보를 여러 장 찍어 DIR에 둔다 (고를 때)
//
// 1. 5도(◆)가 울리고 'FIFTH' 팝업이 뜬 순간
// 2. 통로 세 개짜리 게이트와 오늘의 곡 고리(흰 고리)가 앞에 보이는 순간
// 3. ×10 SYMPATHY — 봇이 스스로 ×10에 닿은 런에서, 지나온 줄들이 공명 박에 다시 울리는 순간
//
// index.html은 건드리지 않는다. 메모리에서 사본(probe)을 만들어 127.0.0.1에서만 서빙한다:
//  - fetch·sendBeacon·서비스 워커를 막고, 페이지 요청도 CDP로 127.0.0.1 밖은 전부 차단한다 (Firebase에 아무것도 안 간다)
//  - 언어 선택·음소거·일시정지·전체화면 버튼과 토스트는 숨긴다 (HUD 글자는 둔다)
//  - update() 맨 앞에 봇 훅, 루프는 수동 스텝(1/60초 고정)으로 — 같은 날짜면 같은 프레임
//  - 내부 상태를 window.__wb로 연다
// 오버레이(시작·게임오버 화면)가 보이지 않는 플레이 프레임만 찍는다.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openChrome, sleep } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const DATE = opt('--date', '2026-12-04');
const SRC = resolve(opt('--src', join(ROOT, 'index.html')));
const OUT = opt('--out', null);
const EXPLORE = opt('--explore', null);
const ONLY = (opt('--only', '1,2,3')).split(',').map(Number);
const W = 1280, H = 720;

// ---------- 사본 만들기 ----------
function makeProbe(html) {
  const rep = (from, to, what) => {
    const n = html.split(from).length - 1;
    if (n !== 1) throw new Error(`index.html에서 '${what}' 자리를 ${n}곳 찾았습니다 (1곳이어야 함) — make-shots.mjs의 고정점을 고쳐 주세요`);
    html = html.replace(from, to);
  };
  rep('</head>', `<script>
  window.fetch = () => Promise.reject(new TypeError('shots: offline'));
  navigator.sendBeacon = () => false;
  try { ServiceWorkerContainer.prototype.register = () => Promise.reject(new Error('shots: no sw')); } catch (_) {}
</script>
<style>#lang, #mute, #pause-btn, #fs-btn, #toast, #btn-install { display: none !important; }</style>
</head>`, '</head>');
  rep('const dateStr = new Date().toISOString().slice(0, 10);',
    "const dateStr = new URLSearchParams(location.search).get('d') || new Date().toISOString().slice(0, 10);", 'dateStr');
  rep('  function update(dt) {\n', '  function update(dt) {\n    if (window.__pilot) window.__pilot();\n', 'update(dt)');
  rep("if (state === 'play') update(dt);", "if (state === 'play' && !window.__manual) update(dt);", 'loop update');
  rep('  function autoPause() {\n', '  function autoPause() {\n    if (window.__noPause) return;\n', 'autoPause');
  rep('  requestAnimationFrame(t => { lastT = t; requestAnimationFrame(loop); });\n})();', `  window.__wb = {
    reset, update, startGame, syncMult, updateHud, gateDY, gapHalf, runClear, SC_HARM, SC_TUNE,
    get W() { return W; }, get H() { return H; }, get courses() { return courses; },
    get state() { return state; }, get gates() { return gates; }, get player() { return player; },
    get elapsed() { return elapsed; }, get speed() { return speed; }, get speedF() { return speedF; },
    get energy() { return energy; }, get keyThrottle() { return keyThrottle; }, set keyThrottle(v) { keyThrottle = v; },
    set holding(v) { holding = v; }, get gatesPassed() { return gatesPassed; },
    get chain() { return chain; }, set chain(v) { chain = v; }, get mult() { return mult; }, set mult(v) { mult = v; },
    get popups() { return popups; }, get lastN() { return lastN; }, get score() { return score; },
  };
  requestAnimationFrame(t => { lastT = t; requestAnimationFrame(loop); });
})();`, 'loop start');
  return html;
}

// ---------- 봇 (페이지 안에서 돈다) ----------
// 게이트마다 건널 때의 통로 위치를 미리 계산해 목표 높이를 정하고, 누름/뗌으로 따라간다.
// strat: 'fifth' = ◆(없으면 ■)를 노린다, 'greedy' = 점수가 가장 큰 노드(곡 노드·댐퍼 틈 포함)
function installPilot() {
  const w = window.__wb;
  const PX = w.W * 0.28, LIFT = 370, THREAD = 30, L = 0.12;
  const dyAt = (g, te) => {
    if (!g.amp) return 0;
    const dy = Math.sin(te * 2.2 + g.phase) * g.amp;
    let minC = Infinity, maxC = -Infinity;
    for (const gp of g.gaps) { minC = Math.min(minC, gp.cy - gp.half); maxC = Math.max(maxC, gp.cy + gp.half); }
    return Math.max(40 - minC, Math.min(w.H - 40 - maxC, dy));
  };
  const halfAt = (g, gp, te) => (g.pulseAmp ? gp.half * (1 + g.pulseAmp * Math.sin(te * 2.6 + g.pulse)) : gp.half);
  const laserOnAt = (l, te) => ((te + l.pulse) % 1.6) < 0.7;
  const laserOnDuring = (l, t0, t1) => { for (let t = t0; t <= t1; t += 0.02) if (laserOnAt(l, t)) return true; return laserOnAt(l, t1); };
  const seg = (gp, c, half) => {
    if (gp.laser.full) return [c - half, c + half];
    const sl = half * 2 * 0.55;
    return gp.segTop ? [c - half, c - half + sl] : [c + half - sl, c + half];
  };
  function gateMids(g, el, spd) {
    const te = el + Math.max(0, (g.x - (PX + 8)) / spd);
    const tIn = el + Math.max(0, (g.x - (PX + 27)) / spd), tOut = el + Math.max(0, (g.x - (PX - 27)) / spd);
    const mids = [];
    for (const gp of g.gaps) {
      const c = gp.cy + dyAt(g, te), half = halfAt(g, gp, te);
      let lo = c - half + 18, hi = c + half - 18;
      if (gp.laser && laserOnDuring(gp.laser, tIn - 0.05, tOut + 0.05)) {
        if (gp.laser.full) continue;
        const [a, b] = seg(gp, c, half);
        if (gp.segTop) lo = Math.max(lo, b + 14); else hi = Math.min(hi, a - 14);
      }
      if (hi >= lo) mids.push(Math.max(lo, Math.min(hi, c)));
    }
    return mids;
  }
  function planGate(g, strat, el, spd, py, pvy, gNext) {
    const tc = Math.max(0, (g.x - (PX + 8)) / spd), te = el + tc;
    const tIn = el + Math.max(0, (g.x - (PX + 27)) / spd), tOut = el + Math.max(0, (g.x - (PX - 27)) / spd);
    const traj = py + pvy * 0.12, reach = LIFT * tc * 0.85 + 30;
    const cands = [];
    for (let k = 0; k < g.gaps.length; k++) {
      const gp = g.gaps[k], c = gp.cy + dyAt(g, te), half = halfAt(g, gp, te);
      let lo = c - half + 18, hi = c + half - 18, threadOk = false, band = null;
      if (gp.laser) {
        const on = laserOnDuring(gp.laser, tIn - 0.05, tOut + 0.05);
        const [a, b] = seg(gp, c, half);
        if (gp.laser.full) { if (on) continue; threadOk = true; }
        else if (on) { if (gp.segTop) lo = Math.max(lo, b + 14); else hi = Math.min(hi, a - 14); }
        else { threadOk = true; band = [a + 12, b - 12]; }
      }
      if (hi < lo) continue;
      const nodes = [];
      for (let ni = 0; ni < gp.nodes.length; ni++) {
        const nd = gp.nodes[ni], y = c - half + nd.f * 2 * half;
        if (y < lo || y > hi) continue;
        const v = w.SC_HARM[nd.n] + (g.mg === k && g.mn === ni ? w.SC_TUNE : 0);
        const inL = threadOk && (gp.laser.full || (band && y > band[0] && y < band[1]));
        nodes.push({ y, n: nd.n, vt: v + (inL ? THREAD : 0) });
      }
      const mid = Math.max(lo, Math.min(hi, c));
      cands.push({ k, lo, hi, nodes, mid, dtraj: Math.abs(mid - traj), dist: Math.abs(mid - py), reach });
    }
    if (!cands.length) {
      let best = null;
      for (const gp of g.gaps) {
        const c = gp.cy + dyAt(g, te), d = Math.abs(c - py);
        if (!best || d < best.d) best = { d, y: c };
      }
      return { y: best.y };
    }
    if (gNext && cands.length > 1) {
      const mids = gateMids(gNext, el, spd), T = Math.max(0.05, (gNext.x - g.x - 54) / spd), comfy = LIFT * T * 0.7;
      for (const cd of cands) {
        let m = Infinity; for (const y of mids) m = Math.min(m, Math.abs(y - cd.mid));
        cd.pen = mids.length ? Math.max(0, m - comfy) : 0;
      }
    } else for (const cd of cands) cd.pen = 0;
    const reachable = cands.filter((c) => Math.abs(c.mid - py) <= c.reach);
    const pool = reachable.length ? reachable : cands;
    const key = strat === 'fifth' ? 'dist' : 'dtraj';
    const gap = pool.reduce((a, b) => (b[key] + 4 * b.pen < a[key] + 4 * a.pen ? b : a));
    let y = gap.mid;
    if (strat === 'fifth') {
      const pick = (n) => gap.nodes.filter((nd) => nd.n === n).sort((a, b) => Math.abs(a.y - py) - Math.abs(b.y - py))[0];
      const nd = pick(3) || pick(4);
      if (nd) y = nd.y;
    } else {
      let best = null;
      for (const nd of gap.nodes) if (!best || nd.vt > best.vt || (nd.vt === best.vt && Math.abs(nd.y - py) < Math.abs(best.y - py))) best = nd;
      if (best) y = best.y;
    }
    return { y };
  }
  window.__setPilot = (strat) => {
    window.__pilot = () => {
      const el = w.elapsed, p = w.player, spd = Math.max(60, w.speed * w.speedF), gates = w.gates;
      let i0 = -1;
      for (let i = 0; i < gates.length; i++) if (gates[i].x > PX - 27) { i0 = i; break; }
      if (i0 < 0) { w.holding = p.y > w.H / 2; return; }
      const g0 = gates[i0];
      let target, lo = 20, hi = w.H - 20;
      if (!g0.rung) target = planGate(g0, strat, el, spd, p.y, p.vy, gates[i0 + 1]).y;
      else {
        // 줄은 이미 울렸다: 다음 게이트를 노리되 이 게이트의 통로(켜진 댐퍼 밖)를 빠져나갈 때까지는 그 안에 머문다
        const dy = w.gateDY(g0);
        for (const gp of g0.gaps) {
          const c = gp.cy + dy, hh = w.gapHalf(g0, gp);
          if (p.y > c - hh && p.y < c + hh) {
            lo = c - hh + 16; hi = c + hh - 16;
            const tOut = el + Math.max(0, (g0.x - (PX - 27)) / spd);
            if (gp.laser && !gp.laser.full && laserOnDuring(gp.laser, el, tOut + 0.05)) {
              const [a, b] = seg(gp, c, hh);
              if (gp.segTop) lo = Math.max(lo, b + 12); else hi = Math.min(hi, a - 12);
            }
            break;
          }
        }
        const g1 = gates[i0 + 1];
        target = g1 ? planGate(g1, strat, el, spd, p.y, p.vy, gates[i0 + 2]).y : w.H / 2;
        target = Math.max(lo, Math.min(hi, target));
      }
      target = Math.max(30, Math.min(w.H - 30, target));
      w.holding = p.y + p.vy * L > target;
    };
  };
}

// ---------- 서버 + 크롬 ----------
const probe = makeProbe(readFileSync(SRC, 'utf8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.css': 'text/css' };
const server = createServer(async (req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (p === '/' || p === '/index.html') { res.writeHead(200, { 'Content-Type': TYPES['.html'] }); res.end(probe); return; }
  const file = join(ROOT, p.replace(/^\/+/, '').replace(/\.\.+/g, ''));
  try { const body = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const cr = await openChrome({ allow: [origin + '/', 'data:', 'blob:'] });
const { ev } = cr;

async function load(date = DATE) {
  const base = `${origin}/index.html?d=${date}`;
  await cr.viewport(W, H);
  await cr.navigate(base);
  // 첫 방문으로 출처를 정한 뒤 저장소를 비우고 영어로 고정해 다시 연다
  await ev(`try { localStorage.clear(); localStorage.setItem('ng-lang', 'en'); } catch (_) {} 1`);
  await cr.navigate(base + '&r=' + Date.now());
  for (let i = 0; i < 100 && !(await ev('!!window.__wb')); i++) await sleep(30);
  await ev(`window.__noPause = true; (${installPilot})(); 1`);
}
async function begin(ri, strat) {
  await ev(`(() => { const w = window.__wb; for (let i = 0; i < ${ri}; i++) w.runClear[i] = true;
    window.__manual = true; w.startGame(${ri}); window.__setPilot('${strat}'); w.updateHud(); return 1; })()`);
}
// 1/60초씩 cond(w에 대한 JS 식)가 참이 될 때까지, 많아야 max 스텝
const stepUntil = async (cond, max = 30000) => {
  const r = await ev(`(() => { const w = window.__wb; let n = 0;
    while (w.state === 'play' && n < ${max}) { if (${cond}) break; w.update(1 / 60); n++; }
    return { n, st: w.state, gp: w.gatesPassed, mult: w.mult, ok: !!(${cond}) }; })()`);
  if (r.st !== 'play') throw new Error('봇이 런을 끝내 버렸습니다: ' + JSON.stringify(r));
  return r;
};
const step = (k) => stepUntil('false', k);
async function grab() {
  await ev('window.__wb.updateHud(); 1');
  await cr.frames(3);
  // 오버레이가 하나라도 떠 있으면 실패 — 사본엔 옛 제목이 남아 있을 수 있다
  const ov = await ev(`[...document.querySelectorAll('.overlay')].filter(o => !o.classList.contains('hidden') && getComputedStyle(o).display !== 'none').map(o => o.id).join(',')`);
  if (ov) throw new Error('오버레이가 보이는 프레임입니다: ' + ov);
  return cr.capture(W, H);
}

// 장면: 후보 프레임마다 save(i, tag)를 부른다. 보통 실행에선 pick번째 후보를 저장하고 끝내며,
// --explore에선 후보를 전부 저장한다 (어느 날짜·어느 순간이 좋은지 고를 때).
const fresh = (re) => `w.popups.some(p => !p.big && ${re}.test(p.txt) && p.life > 0.9 - 1.5 / 60)`;
// 지나온 줄이 공명 박에 다시 맞아 번쩍이는 순간
const strikeFlash = "w.gates.some(g => g.x > 40 && g.x < w.W * 0.28 - 40 && g.gaps.some(gp => gp.ring.on && gp.ring.flash > 0.9))";
// 화면 안(양 끝 EDGE px 안쪽)에서 아직 또렷이 울리는 줄이 k개 이상
const EDGE = 40;
const ringingOnScreen = (k) => `w.gates.filter(g => g.x > ${EDGE} && g.x < w.W - ${EDGE} && g.gaps.some(gp => gp.ring.on && gp.ring.amp > 0.3)).length >= ${k}`;
const SCENES = {
  // 5도(◆)를 노리는 봇, 배율이 아직 ×5 아래일 때 — 꼬리가 방금 울린 5도의 녹청을 그대로 띤다 (×5부터는 금빛이 섞인다).
  // 'FIFTH' 팝업이 새로 뜬 지 9프레임: 줄의 7Hz 떨림이 다시 최대 폭이고, 기체는 줄을 막 벗어나 울림을 가리지 않는다.
  // 다른 팝업(×n·별·배너)이 겹치지 않은 순간만 후보로 센다
  1: { date: DATE, pick: 1, runs: [[0, 1], [1, 1]], wait: 9, async run(save) {
    let i = 0;
    for (const [ri, g0] of this.runs) {
      await load(this.date);
      await begin(ri, 'fifth');
      await stepUntil(`w.gatesPassed >= ${g0}`);
      for (let n = 0, tries = 0; n < 5 && tries < 25; tries++) {
        const r = await stepUntil(fresh('/FIFTH/'), 3000);
        if (!r.ok || r.mult >= 5) break;
        await step(this.wait);
        if (await ev('window.__wb.popups.length === 1')) {
          if (await save(i++, `r${ri + 1}-g${r.gp}`)) return;
          n++;
        }
        await step(20);
      }
    }
  } },
  // 통로 셋 + 곡 노드(흰 고리)가 있는 게이트가 화면 오른쪽에 왔을 때.
  // 통로 셋짜리 게이트는 통로끼리 거의 붙어 있어 사이 기둥이 또렷한 코스가 드물다 — 날짜를 훑어 골라 둔 후보
  // (날짜·런·게이트 번호). 첫 후보 2026-12-17 RUN 3 게이트 39: 위 통로(◆·곡 고리·★) / 가운데 통로(펠트 댐퍼) /
  // 아래 통로가 또렷하고, 기체는 앞 게이트의 댐퍼 틈을 막 꿰었다. x < 800이면 오른쪽 끝에 피니시 기둥이 걸린다
  2: { pick: 0, cands: [['2026-12-17', 2, 39], ['2026-12-04', 2, 35], ['2026-12-08', 2, 36], ['2026-12-18', 2, 38]],
    xs: [820, 860, 780], async run(save) {
    let i = 0;
    for (const [date, ri, idx] of this.cands) {
      for (const x of this.xs) {
        await load(date);
        await begin(ri, 'greedy');
        await stepUntil(`(() => { const g = w.gates.find(g => g.idx === ${idx}); return g && g.x < ${x}; })()`);
        if (await save(i++, `${date}-r${ri + 1}-g${idx}-x${x}`)) return;
      }
    }
  } },
  // ×10 공명 — 봇이 체인을 하나도 손대지 않고 스스로 ×10에 닿은 런에서만 찍는다. 점수·배율·게이트 번호가
  // 실제 플레이에서 나올 수 있는 화면이어야 한다 (예전엔 첫 게이트 뒤 체인을 25로 올려 'R1 2 / 26에서 ×10'이 찍혔다).
  // 탐욕 봇은 세 런 모두 12번째 게이트쯤 ×10에 닿는데, 그때 게이트 간격은 약 400px이라 기체(358px) 뒤에
  // 지나온 줄이 하나 더 보이지 않는다 — 실제로 나오는 그림은 '방금 ×10을 만든 줄 + SYMPATHY 배너'다.
  // 후보: ×10에 닿은 뒤 offs 프레임(배너가 떠 있다), 그리고 화면 안의 줄이 공명 박에 다시 맞아 번쩍이는 첫 프레임.
  // 고른 것(pick 3): RUN 3 게이트 12 — 방금 ×10을 만든 두 옥타브 줄이 첫 공명 박에 다시 울리고, 배너와
  // 앞쪽 게이트의 ★ 골드·곡 고리가 함께 보인다 (HUD: 2234 · 🛡 ×10 · R3 12 / 40)
  3: { date: DATE, pick: 3, runs: [2, 1, 0], offs: [1, 4, 10], async run(save) {
    let i = 0;
    for (const ri of this.runs) {
      await load(this.date);
      await begin(ri, 'greedy');
      try {
        const r = await stepUntil('w.mult >= 10', 40000);
        if (!r.ok) { console.log(`장면 3 RUN ${ri + 1}: ×10에 닿지 못함`); continue; }
        let done = 0;
        for (const k of this.offs) {
          await step(k - done); done = k;
          if (await save(i++, `r${ri + 1}-g${r.gp}-f${k}`)) return;
        }
        const c = await stepUntil(`${ringingOnScreen(1)} && ${strikeFlash}`, 600);
        if (c.ok) { await step(1); if (await save(i++, `r${ri + 1}-g${c.gp}-beat`)) return; }
      } catch (e) { console.log(`장면 3 RUN ${ri + 1} 건너뜀: ${e.message}`); }
    }
  } },
};

const NAMES = { 1: 'fifth', 2: 'three-gaps', 3: 'sympathy' };
try {
  for (const s of ONLY) {
    const sc = SCENES[s];
    let saved = false;
    await sc.run(async (i, tag = '') => {
      if (EXPLORE) {
        mkdirSync(EXPLORE, { recursive: true });
        const f = join(EXPLORE, `s${s}-${i}${tag ? '-' + tag : ''}.png`);
        writeFileSync(f, await grab());
        console.log('후보', f);
        return false;
      }
      if (i !== sc.pick) return false;
      const png = await grab();
      const outs = OUT ? [join(OUT, `screenshot-${s}.png`)]
        : [join(ROOT, `screenshot-${s}.png`), join(ROOT, 'promo', `screenshot-${s}-${NAMES[s]}.png`)];
      for (const f of outs) { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, png); console.log(`생성: ${f}  (${W} x ${H}, ${(png.length / 1024).toFixed(0)} KB)`); }
      return (saved = true);
    });
    if (!EXPLORE && !saved) throw new Error(`장면 ${s}: 후보가 ${sc.pick + 1}개보다 적습니다 — --explore로 보고 pick을 고쳐 주세요`);
  }
  if (cr.problems.length) throw new Error('페이지 오류: ' + cr.problems.join(' | '));
  const ext = cr.blocked.filter((u) => !u.startsWith('http://127.0.0.1'));
  console.log(ext.length ? `막은 외부 요청 ${ext.length}건: ${[...new Set(ext.map((u) => new URL(u).host))].join(', ')}` : '외부 요청 없음');
} finally {
  cr.close();
  server.close();
}
