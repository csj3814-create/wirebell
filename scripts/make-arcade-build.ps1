# Daily Arcade 플랫폼 전용 빌드 생성.
#
# 웹/Play용 index.html은 그대로 두고, 여기서 Arcade SDK를 쓰는 별도 빌드를 찍어낸다.
#  - CrazyGames SDK 로더와 서비스 워커 등록을 빼고 Arcade SDK(/__sdk/v1.js)를 넣는다.
#    (플랫폼 게임 CDN은 서비스 워커 스크립트 요청을 403으로 막는다)
#  - Firebase 리더보드를 끈다 (LB_URL=''). 순위는 플랫폼이 맡는다.
#  - 게임 시작/종료를 Arcade.gameplay에 연결한다. 게임오버 때 공식 점수(세 런 합계)가 오늘 저장된
#    기록보다 높을 때만 Arcade.score.submit으로 알아서 제출하고, 결과("신기록 제출 완료")를 게임오버
#    화면에 직접 띄운다 (플랫폼은 게임 위에 결과 창을 띄우지 않는다). 그리고 판 사이 광고(Arcade.ad.break)를 요청한다.
#    플랫폼 밖에서 열면 SDK가 로컬 모드로 돌아가므로 이 빌드도 단독으로 열린다.
#
#   .\scripts\make-arcade-build.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$html = [System.IO.File]::ReadAllText("$root\index.html", [System.Text.Encoding]::UTF8)
# 줄바꿈을 LF로 통일한다. 체크아웃 설정(CRLF/LF)에 따라 아래 패턴이 어긋나지 않게.
$html = $html -replace "`r`n", "`n"

function Replace-Once([string]$text, [string]$old, [string]$new, [string]$what) {
  if (($text -split [regex]::Escape($old)).Count -ne 2) { throw "$what 를 정확히 한 번 찾지 못했습니다 — index.html 구조가 바뀌었는지 확인" }
  return $text.Replace($old, $new)
}

# --- 1. CrazyGames SDK 로더 → 제거 (Arcade SDK는 아래에서 별도 <script src>로 넣는다) ---
$cgPattern = '(?s)// CrazyGames SDK.*?\n\}\)\(\);'
if ($html -notmatch $cgPattern) { throw 'CrazyGames SDK 블록을 찾지 못했습니다' }
$html = [regex]::Replace($html, $cgPattern, '// Arcade SDK는 바로 위 <script src="/__sdk/v1.js">에서 로드된다 (Daily Arcade 빌드)', 1)

# --- 2. 서비스 워커 등록 제거 ---
$swPattern = "(?s)// PWA 서비스워커 등록.*?\n\}\n"
if ($html -notmatch $swPattern) { throw '서비스 워커 등록 블록을 찾지 못했습니다' }
$html = [regex]::Replace($html, $swPattern, '', 1)

# --- 3. Arcade SDK 로드: 방금 비운 로더 자리(옛 주소 기록 받기 스크립트 다음 인라인 스크립트) 바로 앞에 넣는다 ---
#     기록 받기 스크립트는 이 빌드에도 남지만 오리진이 달라 아무것도 하지 않는다.
$marker = "<script>`n// Arcade SDK는"
$html = Replace-Once $html $marker ("<script src=`"/__sdk/v1.js`"></script>`n" + $marker) 'SDK 삽입 지점'

# --- 4. Firebase 리더보드 끄기 ---
$html = Replace-Once $html "const LB_URL = 'https://neon-glide-6e378-default-rtdb.firebaseio.com/neonglide';" "const LB_URL = '';   // Daily Arcade 빌드: 순위는 플랫폼이 맡는다" 'LB_URL'

# --- 4-1. 곡집을 계정에 저장 (로그인한 플레이어만; 플랫폼 밖이나 로그아웃 상태면 SDK가 ok:false를 돌려주고 기기에만 남는다) ---
$html = Replace-Once $html "  const songCloud = null;" "  const songCloud = window.Arcade && window.Arcade.save || null;" 'songCloud'

# --- 5. 게임플레이 구간과 점수 제출 ---
# 제출 결과 문구(영어·한국어; 다른 언어는 T()가 영어로 폴백)와 오늘 저장된 기록.
$tLine = "  const T = key => (I18N[lang] && I18N[lang][key]) || I18N.en[key] || '';"
$tNew = $tLine + @"

  // Daily Arcade 빌드: 게임오버 화면에 띄우는 기록 제출 결과
  Object.assign(I18N.en, { arcadeNew: '✅ New record submitted · today {s} pts', arcadeSaved: '✅ Record saved · today {s} pts', arcadeGuest: 'Sign in to save your record' });
  Object.assign(I18N.ko, { arcadeNew: '✅ 신기록 제출 완료 · 오늘 {s}점', arcadeSaved: '✅ 기록 저장됨 · 오늘 {s}점', arcadeGuest: '로그인하면 기록이 저장돼요' });
  let arcadeBest = 0, arcadeDay = '';   // 오늘 플랫폼에 저장된 공식 점수 (같은 날 더 낮은 점수는 다시 보내지 않는다)
"@ -replace "`r`n", "`n"
$html = Replace-Once $html $tLine $tNew 'T 함수'

# --- 언어: 사이트에서 고른 언어를 따른다 ---
# 사이트는 게임 주소 끝에 #lang=ko처럼 자기 언어를 적고, 게임이 열려 있는 동안 바뀌면 메시지로 알린다 (daily-arcade docs/design.md 62).
# 게임 안에서 고른 언어가 먼저지만, 그 뒤에 사이트의 언어를 바꾸면 사이트를 따른다: 나중에 고른 쪽. ng-lang-at = 게임 안에서 고를 때의 사이트 언어
$langLine = "  let lang = localStorage.getItem('ng-lang');"
$langNew = @"
  const knownLang = l => typeof l === 'string' && Object.keys(I18N).includes(l);
  let siteLang = (/[#&]lang=([\w-]+)/.exec(location.hash) || [])[1] || '';
  let lang = localStorage.getItem('ng-lang');
  if (knownLang(siteLang) && localStorage.getItem('ng-lang-at') !== siteLang) lang = siteLang;
"@ -replace "`r`n", "`n"
$html = Replace-Once $html $langLine $langNew '언어 고르기'
$pickLine = "    localStorage.setItem('ng-lang', lang);"
$html = Replace-Once $html $pickLine ($pickLine + "`n    localStorage.setItem('ng-lang-at', siteLang);") '게임 안에서 고른 언어'
$hearLine = "  langSel.addEventListener('pointerdown', e => e.stopPropagation());"
$hearNew = $hearLine + @"

  addEventListener('message', e => {
    const m = e.data;
    if (parent === window || e.source !== parent || !m || m.p !== 'arcade/1' || m.t !== 'locale' || !knownLang(m.locale)) return;
    siteLang = m.locale;
    localStorage.setItem('ng-lang-at', '');
    if (lang === siteLang) return;
    lang = langSel.value = siteLang;
    applyLang();
  });
"@ -replace "`r`n", "`n"
$html = Replace-Once $html $hearLine $hearNew '사이트 언어가 바뀔 때'

$startLine = "    try { if (window.CrazyGames) CrazyGames.SDK.game.gameplayStart(); } catch (_) {}"
$html = Replace-Once $html $startLine ($startLine + "`n    try { if (window.Arcade) window.Arcade.gameplay.start(); } catch (_) {}") 'gameplayStart'

$stopLine = "    try { if (window.CrazyGames) CrazyGames.SDK.game.gameplayStop(); } catch (_) {}"
$stopNew = $stopLine + @"

    try { if (window.Arcade) window.Arcade.gameplay.stop(); } catch (_) {}
    // 공식 점수 = 오늘 세 런 최고점의 합. 어느 런을 개선해도 단조 증가하므로 그대로 최고점 보드에 맞는다.
    // 오늘 저장된 기록보다 높을 때만 알아서 제출하고, 결과를 게임오버 화면(rank-hint)에 알린다.
    try {
      if (arcadeDay !== dateStr) { arcadeDay = dateStr; arcadeBest = 0; }
      if (window.Arcade && submitScore > arcadeBest) {
        const day = dateStr;
        Promise.all([window.Arcade.score.submit({ score: submitScore }), window.Arcade.init()]).then(([r, ctx]) => {
          const el = document.getElementById('rank-hint');
          if (!r || !r.ok || day !== dateStr || !el) return;
          if (r.saved) {
            arcadeBest = Math.max(arcadeBest, r.best);
            el.textContent = T(r.improved ? 'arcadeNew' : 'arcadeSaved').replace('{s}', r.best.toLocaleString());
          } else if (ctx && ctx.mode === 'platform') {
            el.textContent = T('arcadeGuest');
          }
        });
      } else if (window.Arcade && window.Arcade.round) {
        // 신기록이 아닌 판도 끝난 것은 알린다: 플랫폼이 "다음 게임"과 공유 버튼을 보여 준다.
        window.Arcade.round.over(submitScore || undefined);
      }
    } catch (_) {}
    // 판 사이 광고 요청. 첫 판 전 금지·90초 간격 같은 빈도 제한은 플랫폼이 판단한다.
    try { if (window.Arcade) window.Arcade.ad.break('next'); } catch (_) {}
"@ -replace "`r`n", "`n"
$html = Replace-Once $html $stopLine $stopNew 'gameplayStop'

# --- 검증 ---
if ($html -match 'sdk\.crazygames\.com') { throw 'CrazyGames SDK가 남아 있습니다' }
if ($html -match 'serviceWorker\.register') { throw '서비스 워커 등록이 남아 있습니다' }
if ($html -match 'neon-glide-6e378') { throw 'Firebase 리더보드 주소가 남아 있습니다' }
if ($html -notmatch 'Arcade\.score\.submit' -or $html -notmatch '/__sdk/v1\.js') { throw 'Arcade SDK 연결 실패' }

# --- 출력 ---
$out = "$root\dist\arcade"
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Path $out -Force | Out-Null
[System.IO.File]::WriteAllText("$out\index.html", $html, (New-Object System.Text.UTF8Encoding $false))
'manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png' | ForEach-Object { Copy-Item "$root\$_" $out }
# 다시 듣기에 쓰는 녹음 악기. 목록과 출처는 audio/AUDIO.md
New-Item -ItemType Directory -Path "$out\audio" -Force | Out-Null
Copy-Item "$root\audio\*" "$out\audio" -Include *.mp3, *.wav

# 인라인 스크립트 문법 검사 — 깨진 빌드를 내보내지 않는다
$i = 0
foreach ($m in [regex]::Matches($html, '(?s)<script>(.*?)</script>')) {
  $i++
  $tmp = [System.IO.Path]::GetTempFileName() + '.js'
  [System.IO.File]::WriteAllText($tmp, $m.Groups[1].Value, [System.Text.Encoding]::UTF8)
  node --check $tmp
  if ($LASTEXITCODE -ne 0) { throw "Arcade 빌드 인라인 스크립트 $i 문법 오류" }
  Remove-Item $tmp -Force
}
"Arcade 빌드 생성 완료: $out (인라인 스크립트 $($i)개 검사 통과)"
