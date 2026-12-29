# Daily Arcade 플랫폼 전용 빌드 생성 (LATCHLINE).
#
# 웹/Play용 index.html은 그대로 두고, 여기서 Arcade SDK를 쓰는 별도 빌드를 찍어낸다.
#  - CrazyGames SDK 로더와 서비스 워커 등록을 빼고 Arcade SDK(/__sdk/v1.js)를 넣는다.
#    (플랫폼 게임 CDN은 서비스 워커 스크립트 요청을 403으로 막는다)
#  - Firebase 리더보드를 끈다 (LB_URL=''). 순위는 플랫폼이 맡는다.
#  - 저장 키 앞에 'latchline/'를 붙인다 (KEY_NS). /g/{id}/ 경로 모드에선 NEON GLIDE·WIREBELL 빌드와 오리진이 같다.
#  - 공유 문구의 주소(SITE_URL)를 -ShareUrl로 바꾼다. 기본 '' = 주소 없이 공유 (게임이 '👉 {url}' 꼬리를 지운다).
#  - 개인정보 문구(privacyText, 아홉 언어 모두)를 플랫폼 빌드에 맞게 바꾼다. 웹 문구는 리더보드 저장을 말하므로 남기면 틀린다.
#  - 게임 시작/종료를 Arcade.gameplay에 연결한다. 게임오버 때 공식 점수(세 런 합계)가 오늘 저장된
#    기록보다 높을 때만 Arcade.score.submit으로 알아서 제출하고(하루 리플레이 로그 llDayLog()를 replay로 함께),
#    결과("신기록 제출 완료")를 게임오버 화면에 직접 띄운다 (플랫폼은 게임 위에 결과 창을 띄우지 않는다).
#    그리고 판 사이 광고(Arcade.ad.break)를 요청하고, 광고가 끝날 때까지 소리를 줄인다 (llDuck).
#    플랫폼 밖에서 열면 SDK가 로컬 모드로 돌아가므로 이 빌드도 단독으로 열린다.
#  - 빌드 전에 코스 생성 하드 게이트(scripts/ll-check.mjs --days 60)를 돌린다. -SkipChecks면 건너뛴다.
#
#   .\scripts\make-arcade-build.ps1
#   .\scripts\make-arcade-build.ps1 -ShareUrl 'https://{플랫폼 호스트}/g/latchline'
#   .\scripts\make-arcade-build.ps1 -SkipChecks
param(
  [string]$ShareUrl = '',
  [switch]$SkipChecks
)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent

# 공유 주소는 JS 작은따옴표 문자열에 그대로 들어간다 — http(s) 주소만 받고 따옴표·역슬래시·공백은 막는다
if ($ShareUrl -and $ShareUrl -notmatch '^https?://[^\s''"\\]+$') { throw "-ShareUrl 형식이 잘못됐습니다: $ShareUrl" }

# --- 0. 빌드 전 검사: 코스 생성 하드 게이트 60일 (생성·보장 창·폴백·해시). 깨졌으면 빌드하지 않는다 ---
if (-not $SkipChecks) {
  node "$root\scripts\ll-check.mjs" --days 60
  if ($LASTEXITCODE -ne 0) { throw 'll-check.mjs --days 60 실패 — 코스 생성 게이트가 깨졌습니다 (빌드 중단)' }
}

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

# --- 3. Arcade SDK 로드: 첫 인라인 스크립트(방금 비운 로더 자리) 바로 앞에 넣는다 ---
$marker = "<script>`n// Arcade SDK는"
$html = Replace-Once $html $marker ("<script src=`"/__sdk/v1.js`"></script>`n" + $marker) 'SDK 삽입 지점'

# --- 4. Firebase 리더보드 끄기 ---
$html = Replace-Once $html "const LB_URL = 'https://neon-glide-6e378-default-rtdb.firebaseio.com/neonglide';" "const LB_URL = '';   // Daily Arcade 빌드: 순위는 플랫폼이 맡는다" 'LB_URL'

# --- 4b. 저장 키 이름공간과 공유 주소 ---
$html = Replace-Once $html "  const KEY_NS = '';" "  const KEY_NS = 'latchline/';   // Daily Arcade 빌드: 같은 오리진(/g/{id}/ 경로 모드)의 다른 게임과 키를 나눈다" 'KEY_NS'
$html = Replace-Once $html "  const SITE_URL = 'https://neon.habitschool.kr/';" ("  const SITE_URL = '" + $ShareUrl + "';   // Daily Arcade 빌드: 플랫폼의 게임 페이지 (비면 주소 없이 공유)") 'SITE_URL'

# --- 5. 게임플레이 구간과 점수 제출 ---
# 제출 결과 문구(영어·한국어; 다른 언어는 T()가 영어로 폴백)와 개인정보 문구(아홉 언어)와 오늘 저장된 기록.
$tLine = "  const T = key => (I18N[lang] && I18N[lang][key]) || I18N.en[key] || '';"
$tNew = $tLine + @"

  // Daily Arcade 빌드: 게임오버 화면에 띄우는 기록 제출 결과, 플랫폼 빌드에 맞춘 개인정보 문구
  Object.assign(I18N.en, { arcadeNew: '✅ New record submitted · today {s} pts', arcadeSaved: '✅ Record saved · today {s} pts', arcadeGuest: 'Sign in to save your record',
    privacyText: 'Scores and sign-in are handled by Daily Arcade. This game keeps only your settings and best runs on this device, and the platform may show ads between rounds.' });
  Object.assign(I18N.ko, { arcadeNew: '✅ 신기록 제출 완료 · 오늘 {s}점', arcadeSaved: '✅ 기록 저장됨 · 오늘 {s}점', arcadeGuest: '로그인하면 기록이 저장돼요',
    privacyText: '점수와 로그인은 Daily Arcade가 맡습니다. 이 게임은 설정과 최고 기록만 이 기기에 저장하며, 플랫폼이 판 사이에 광고를 보여 줄 수 있습니다.' });
  // 다른 일곱 언어도 플랫폼 빌드용 개인정보 문구로 — 웹 문구는 리더보드에 이름·점수가 저장된다고 말하므로 이 빌드에선 틀린다
  Object.assign(I18N.ja, { privacyText: 'スコアとログインは Daily Arcade が管理します。このゲームがこの端末に保存するのは設定とベスト記録だけで、ラウンドの合間にプラットフォームが広告を表示することがあります。' });
  Object.assign(I18N.zh, { privacyText: '分数和登录由 Daily Arcade 处理。本游戏只在此设备上保存你的设置和最佳成绩，平台可能会在两局之间显示广告。' });
  Object.assign(I18N.es, { privacyText: 'Las puntuaciones y el inicio de sesión los gestiona Daily Arcade. Este juego solo guarda tus ajustes y tus mejores runs en este dispositivo, y la plataforma puede mostrar anuncios entre partidas.' });
  Object.assign(I18N.pt, { privacyText: 'Pontuações e login ficam a cargo do Daily Arcade. Este jogo guarda apenas suas configurações e suas melhores runs neste dispositivo, e a plataforma pode exibir anúncios entre as partidas.' });
  Object.assign(I18N.fr, { privacyText: "Les scores et la connexion sont gérés par Daily Arcade. Ce jeu ne conserve que tes réglages et tes meilleures runs sur cet appareil, et la plateforme peut afficher des pubs entre les parties." });
  Object.assign(I18N.de, { privacyText: 'Scores und Anmeldung übernimmt Daily Arcade. Dieses Spiel speichert nur deine Einstellungen und besten Runs auf diesem Gerät, und die Plattform kann zwischen den Runden Werbung zeigen.' });
  Object.assign(I18N.ru, { privacyText: 'Очками и входом в аккаунт занимается Daily Arcade. Игра хранит на этом устройстве только ваши настройки и лучшие заезды, а платформа может показывать рекламу между раундами.' });
  let arcadeBest = 0, arcadeDay = '';   // 오늘 플랫폼에 저장된 공식 점수 (같은 날 더 낮은 점수는 다시 보내지 않는다)
"@ -replace "`r`n", "`n"
$html = Replace-Once $html $tLine $tNew 'T 함수'

# --- 언어: 사이트에서 고른 언어를 따른다 ---
# 사이트는 게임 주소 끝에 #lang=ko처럼 자기 언어를 적고, 게임이 열려 있는 동안 바뀌면 메시지로 알린다 (daily-arcade docs/design.md 62).
# 게임 안에서 고른 언어가 먼저지만, 그 뒤에 사이트의 언어를 바꾸면 사이트를 따른다: 나중에 고른 쪽. ng-lang-at = 게임 안에서 고를 때의 사이트 언어
$langLine = "  let lang = LS.get('ng-lang');"
$langNew = @"
  const knownLang = l => typeof l === 'string' && Object.keys(I18N).includes(l);
  let siteLang = (/[#&]lang=([\w-]+)/.exec(location.hash) || [])[1] || '';
  let lang = LS.get('ng-lang');
  if (knownLang(siteLang) && LS.get('ng-lang-at') !== siteLang) lang = siteLang;
"@ -replace "`r`n", "`n"
$html = Replace-Once $html $langLine $langNew '언어 고르기'
$pickLine = "    LS.set('ng-lang', lang);"
$html = Replace-Once $html $pickLine ($pickLine + "`n    LS.set('ng-lang-at', siteLang);") '게임 안에서 고른 언어'
$hearLine = "  langSel.addEventListener('pointerdown', e => e.stopPropagation());"
$hearNew = $hearLine + @"

  addEventListener('message', e => {
    const m = e.data;
    if (parent === window || e.source !== parent || !m || m.p !== 'arcade/1' || m.t !== 'locale' || !knownLang(m.locale)) return;
    siteLang = m.locale;
    LS.set('ng-lang-at', '');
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
    // replay = 하루 리플레이 로그 ('L3.' + 코스 해시 6자리 + 런별 로그, 8000자 넘으면 undefined) — 플랫폼이 나중에 검증할 수 있게
    // 개발용 매개변수(?date·?autoplay 등, NO_SUBMIT)로 연 판은 웹 빌드처럼 제출하지 않는다 — 봇·시험 점수가 플랫폼 순위에 섞이지 않게
    try {
      if (arcadeDay !== dateStr) { arcadeDay = dateStr; arcadeBest = 0; }
      if (window.Arcade && !NO_SUBMIT && submitScore > arcadeBest) {
        const day = dateStr;
        Promise.all([window.Arcade.score.submit({ score: submitScore, replay: llDayLog() }), window.Arcade.init()]).then(([r, ctx]) => {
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
    // 광고 동안 게임 소리를 줄이고(llDuck) 광고가 끝나면(성공·실패 모두) 되돌린다. 동기 예외에도 덕킹이 남지 않게 catch에서 푼다
    try { if (window.Arcade) { llDuck(true); Promise.resolve(window.Arcade.ad.break('next')).finally(() => llDuck(false)); } } catch (_) { llDuck(false); }
"@ -replace "`r`n", "`n"
$html = Replace-Once $html $stopLine $stopNew 'gameplayStop'

# --- 검증 ---
if ($html -match 'sdk\.crazygames\.com') { throw 'CrazyGames SDK가 남아 있습니다' }
if ($html -match 'serviceWorker\.register') { throw '서비스 워커 등록이 남아 있습니다' }
if ($html -match 'neon-glide-6e378') { throw 'Firebase 리더보드 주소가 남아 있습니다' }
if ($html -notmatch 'Arcade\.score\.submit' -or $html -notmatch '/__sdk/v1\.js') { throw 'Arcade SDK 연결 실패' }
if ($html -notmatch "const KEY_NS = 'latchline/';") { throw "KEY_NS = 'latchline/' 치환이 빠졌습니다" }
if ($html -notmatch 'replay: llDayLog\(\)') { throw 'score.submit에 replay: llDayLog()가 없습니다' }
if ($html -notmatch 'llDuck\(true\); Promise\.resolve\(window\.Arcade\.ad\.break') { throw '광고 요청이 llDuck으로 감싸이지 않았습니다' }
if ($html -notmatch 'id="ll-core"') { throw '<script id="ll-core"> 블록이 없습니다' }
# ll-core 금지 API (명세 0장): 엔진마다 비트가 다르거나 바깥 상태를 읽는 것 — 코어 텍스트에 아예 없어야 한다
$core = [regex]::Match($html, '(?s)<script id="ll-core">(.*?)</script>')
if (-not $core.Success) { throw 'll-core 블록을 떼어 내지 못했습니다' }
$banned = [regex]::Matches($core.Groups[1].Value, 'Math\.(random|sin|cos|tan|asin|acos|atan2?|exp|pow|log|hypot)\b|toFixed|\bDate\b|localStorage|\bdocument\.')
if ($banned.Count -gt 0) { throw ('ll-core에 금지 API: ' + (($banned | ForEach-Object { $_.Value } | Select-Object -Unique) -join ', ')) }

# --- 출력 ---
$out = "$root\dist\arcade"
if (Test-Path $out) { Remove-Item $out -Recurse -Force }
New-Item -ItemType Directory -Path $out -Force | Out-Null
[System.IO.File]::WriteAllText("$out\index.html", $html, (New-Object System.Text.UTF8Encoding $false))
'manifest.webmanifest','icon-192.png','icon-512.png','icon-maskable-512.png' | ForEach-Object { Copy-Item "$root\$_" $out }

# 인라인 스크립트 문법 검사 — 깨진 빌드를 내보내지 않는다 (ll-core 블록 포함)
$i = 0; $coreChecked = $false
foreach ($m in [regex]::Matches($html, '(?s)<script(?: id="ll-core")?>(.*?)</script>')) {
  $i++
  if ($m.Value.StartsWith('<script id="ll-core">')) { $coreChecked = $true }
  $tmp = [System.IO.Path]::GetTempFileName() + '.js'
  [System.IO.File]::WriteAllText($tmp, $m.Groups[1].Value, [System.Text.Encoding]::UTF8)
  node --check $tmp
  if ($LASTEXITCODE -ne 0) { throw "Arcade 빌드 인라인 스크립트 $i 문법 오류" }
  Remove-Item $tmp -Force
}
if (-not $coreChecked) { throw 'll-core 인라인 스크립트가 문법 검사에서 빠졌습니다' }
"Arcade 빌드 생성 완료: $out (인라인 스크립트 $($i)개 검사 통과, ll-core 포함)"
