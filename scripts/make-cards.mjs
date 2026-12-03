// WIREBELL 홍보 이미지 생성: scripts/card.html을 헤드리스 크롬으로 그려 찍는다.
//
//   node scripts/make-cards.mjs              og-card.png (1200x630) + feature-graphic.png (1024x500)
//   node scripts/make-cards.mjs og           소셜 링크 카드만
//   node scripts/make-cards.mjs feature      Play 기능 그래픽만
//   node scripts/make-cards.mjs gd           GameDistribution 카탈로그 JPG 5장 → dist/gd-assets/
//   node scripts/make-cards.mjs --out DIR    저장소 대신 DIR에 쓴다 (미리보기용)
//
// 배경은 make-shots.mjs가 찍은 실제 플레이 화면(screenshot-3 = ×10 SYMPATHY)이다. 스크린샷을 다시 찍었으면
// 이것도 다시 돌린다. og:image가 1.91:1이 아니면 플랫폼마다 제멋대로 잘라 HUD나 글자가 날아가므로 여기서 맞춘다.
import { writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { openChrome } from './cdp.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '..');
const argv = process.argv.slice(2);
const oi = argv.indexOf('--out');
const OUT = oi >= 0 ? resolve(argv[oi + 1]) : null;
const which = argv.filter((a, i) => !a.startsWith('--') && (oi < 0 || i !== oi + 1));
const SRC = 'screenshot-3.png';                    // 기본 배경 (대상마다 src로 바꿀 수 있다)

// sx, sy, ss: 스크린샷에서 보여 줄 부분 (card.html 참고). 원본 HUD(위 0~60px)와 에너지 바(아래 650px~)는 잘라 낸다
const SETS = {
  og: [{ file: 'og-card.png', w: 1200, h: 630, layout: 'bottom', sx: 90, sy: 58, ss: 1.07 }],
  feature: [{ file: 'feature-graphic.png', w: 1024, h: 500, layout: 'split', panel: 0.44, src: 'screenshot-1.png', sx: 150, sy: 100, ss: 1 }],
  gd: [
    { file: 'dist/gd-assets/thumb-512x384.jpg', w: 512, h: 384, layout: 'bottom', sx: 0, sy: 60, ss: 0.62 },
    { file: 'dist/gd-assets/thumb-512x512.jpg', w: 512, h: 512, layout: 'bottom', sx: 160, sy: 60, ss: 0.76 },
    { file: 'dist/gd-assets/thumb-200x120.jpg', w: 200, h: 120, layout: 'bottom', sx: 0, sy: 70, ss: 0.24, tag: 0 },
    { file: 'dist/gd-assets/marketing-1280x720.jpg', w: 1280, h: 720, layout: 'bottom', sx: 10, sy: 58, ss: 1.1 },
    { file: 'dist/gd-assets/marketing-1280x550.jpg', w: 1280, h: 550, layout: 'split', panel: 0.4, src: 'screenshot-1.png', sx: 170, sy: 90, ss: 1 },
  ],
};
const targets = (which.length ? which : ['og', 'feature']).flatMap((k) => {
  if (!SETS[k]) throw new Error('알 수 없는 대상: ' + k + ' (og | feature | gd)');
  return SETS[k];
});
for (const t of targets) if (!existsSync(join(ROOT, t.src || SRC))) throw new Error('배경 스크린샷이 없습니다: ' + (t.src || SRC) + ' — 먼저 node scripts/make-shots.mjs');

const page = pathToFileURL(join(HERE, 'card.html')).href;
const cr = await openChrome();
try {
  if (!OUT && which.includes('gd')) rmSync(join(ROOT, 'dist', 'gd-assets'), { recursive: true, force: true });
  for (const t of targets) {
    const qs = new URLSearchParams({ w: t.w, h: t.h, layout: t.layout, sx: t.sx, sy: t.sy, ss: t.ss,
      src: pathToFileURL(join(ROOT, t.src || SRC)).href, ...(t.panel ? { panel: t.panel } : {}), ...(t.tag === 0 ? { tag: 0 } : {}) });
    await cr.viewport(t.w, t.h);
    await cr.navigate(`${page}?${qs}`);
    for (let i = 0; i < 100 && !(await cr.ev('window.done || !!window.failed')); i++) await new Promise((r) => setTimeout(r, 30));
    const failed = await cr.ev('window.failed || (window.done ? "" : "timeout")');
    if (failed) throw new Error(`card.html 실패 (${t.file}): ${failed}`);
    await cr.frames(2);
    const jpg = t.file.endsWith('.jpg');
    const img = await cr.capture(t.w, t.h, jpg ? { format: 'jpeg', quality: 90 } : {});
    const dest = OUT ? join(OUT, t.file.split('/').pop()) : join(ROOT, t.file);
    mkdirSync(dirname(dest), { recursive: true });
    writeFileSync(dest, img);
    console.log(`생성: ${dest}  (${t.w} x ${t.h}, ${(img.length / 1024).toFixed(0)} KB)`);
  }
  if (cr.problems.length) throw new Error('페이지 오류: ' + cr.problems.join(' | '));
  if (cr.blocked.length) console.log('막은 외부 요청:', cr.blocked.join(', '));
} finally {
  cr.close();
}
