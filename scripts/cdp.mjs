// 헤드리스 크롬을 CDP(DevTools 프로토콜)로 다루는 작은 도우미.
// 아이콘(make-icons.mjs)·소셜 카드(make-cards.mjs)·플레이 스크린샷(make-shots.mjs)이 같이 쓴다.
//
// - 크롬 경로는 환경 변수 CHROME로 바꿀 수 있다.
// - 페이지가 내는 요청은 Fetch 도메인으로 전부 가로채, 허용한 접두사(file:, data:, 127.0.0.1)만 통과시킨다.
//   스크린샷용 게임 사본이 Firebase나 광고 SDK에 닿는 일이 없게 하려는 것이다. 막힌 주소는 blocked에 남는다.
// - 외부 패키지 없이 Node 내장 WebSocket(Node 22+)만 쓴다.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const CHROME = process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function openChrome({ allow = ['file:', 'data:', 'blob:', 'http://127.0.0.1'] } = {}) {
  const port = 9300 + Math.floor(Math.random() * 600);
  const profile = mkdtempSync(join(tmpdir(), 'wb-cdp-'));
  const proc = spawn(CHROME, [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-sync',
    '--disable-background-networking', '--disable-component-update', '--no-pings',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--mute-audio', '--hide-scrollbars',
    '--force-color-profile=srgb', '--lang=en-US', 'about:blank',
  ], { stdio: 'ignore' });

  let targets = null;
  for (let i = 0; i < 100 && !targets; i++) {
    try { targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); } catch { await sleep(150); }
  }
  if (!targets) { proc.kill(); throw new Error('크롬 DevTools에 연결하지 못했습니다: ' + CHROME); }
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });

  let id = 0;
  const pending = new Map(), loadWaiters = [];
  const problems = [], blocked = [];
  const send = (method, params = {}) => new Promise((res, rej) => {
    const i = ++id;
    pending.set(i, (m) => (m.error ? rej(new Error(`${method}: ${m.error.message}`)) : res(m.result)));
    ws.send(JSON.stringify({ id: i, method, params }));
  });
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === 'Fetch.requestPaused') {
      const { requestId, request } = m.params;
      if (allow.some((a) => request.url.startsWith(a))) send('Fetch.continueRequest', { requestId }).catch(() => {});
      else { blocked.push(request.url); send('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }).catch(() => {}); }
    } else if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails;
      problems.push(d.exception?.description || d.text);
    } else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') {
      problems.push('console.error: ' + m.params.args.map((a) => a.value ?? a.description).join(' '));
    } else if (m.method === 'Page.loadEventFired') {
      while (loadWaiters.length) loadWaiters.shift()();
    }
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });

  const ev = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error('page: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result.value;
  };
  const navigate = async (url) => {
    const loaded = new Promise((r) => loadWaiters.push(r));
    await send('Page.navigate', { url });
    await loaded;
  };
  // 뷰포트를 이미지 크기에 맞춘다. 투명 배경(둥근 아이콘의 모서리)도 그대로 PNG 알파로 남게 한다
  const viewport = async (width, height, { transparent = false } = {}) => {
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setDefaultBackgroundColorOverride',
      transparent ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {});
  };
  // 그려진 프레임이 화면에 올라올 때까지 rAF 몇 번을 기다린다
  const frames = (n = 3) => ev(`new Promise(r => { let k = ${n}; const f = () => (--k <= 0 ? r(1) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);
  const capture = async (width, height, { format = 'png', quality } = {}) => {
    const r = await send('Page.captureScreenshot', {
      format, ...(quality ? { quality } : {}), clip: { x: 0, y: 0, width, height, scale: 1 },
    });
    return Buffer.from(r.data, 'base64');
  };
  const close = () => {
    try { ws.close(); } catch {}
    proc.kill();
    setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch {} }, 500);
  };
  return { send, ev, navigate, viewport, frames, capture, close, problems, blocked };
}
