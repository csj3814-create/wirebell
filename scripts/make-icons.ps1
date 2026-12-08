# LATCHLINE 앱 아이콘(192 · 512 · maskable 512)과 소셜 링크 카드(og-card.png, 1200x630)를 그린다.
#
# 명세 10.2 (P1): 모눈종이 정사각형 위에 코발트 벽 기둥과 그 사이 슬롯, 직각으로만 꺾이는 잉크 궤적과
# 꼭짓점 고리(via), 끝의 노란 점. 게임과 같은 팔레트(PAPER · INK · WALL · DOT)와 모눈(잉크 7% · 13%)만 쓰고
# 흐림 · 그라디언트 · 네온은 쓰지 않는다. 궤적은 게임의 궤적처럼 벽에 닿은 자리에서 벽을 따라 세로로 탄 뒤
# 슬롯에서 곧게 빠져나간다 (시작 화면 워드마크의 계단 밑줄과 같은 모양: 아래 줄 → 직각으로 위 → 위 줄 → 노란 점).
#  - icon-192.png · icon-512.png (purpose any): 종이를 꽉 채우고 잉크 테두리
#  - icon-maskable-512.png: 테두리 없이 그림만 안전 영역(지름 80% 원) 안으로 줄인다. 기둥은 위아래 끝까지
#  - og-card.png: 왼쪽에 LATCHLINE 워드마크 + 계단 밑줄 + 태그라인 'one-finger circuit run',
#    오른쪽에 벽 두 개를 잡고 지나가는 궤적
#
#   .\scripts\make-icons.ps1
Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent

# ---------- 팔레트 (index.html의 :root · PAL과 같은 값) ----------
function Col([int]$hex, [int]$a = 255) { [System.Drawing.Color]::FromArgb($a, ($hex -shr 16) -band 255, ($hex -shr 8) -band 255, $hex -band 255) }
# PowerShell 변수 이름은 대소문자를 가리지 않는다 — 색 값은 C_ 접두사로 붓($ink 등)과 겹치지 않게
$C_PAPER = 0xEFE8DA; $C_INK = 0x1E1A16; $C_INK_SOFT = 0x6E655A; $C_WALL = 0x2B55B5; $C_WALL_DK = 0x1E3F8A; $C_DOT = 0xF3B71F
function Brush([int]$hex, [int]$a = 255) { New-Object System.Drawing.SolidBrush (Col $hex $a) }
function InkPen([single]$w, [int]$hex = $C_INK, [int]$a = 255) {
  $p = New-Object System.Drawing.Pen((Col $hex $a), $w)
  $p.StartCap = 'Square'; $p.EndCap = 'Square'; $p.LineJoin = 'Miter'
  return $p
}
function Rect($g, $brush, [double]$x, [double]$y, [double]$w, [double]$h) { $g.FillRectangle($brush, [single]$x, [single]$y, [single]$w, [single]$h) }
function Pt([double]$x, [double]$y) { New-Object System.Drawing.PointF([single]$x, [single]$y) }

function New-Canvas([int]$w, [int]$h) {
  $bmp = New-Object System.Drawing.Bitmap($w, $h, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = 'AntiAlias'
  $g.PixelOffsetMode = 'HighQuality'
  $g.TextRenderingHint = 'AntiAliasGridFit'
  $g.Clear((Col $C_PAPER))
  return $bmp, $g
}

# 모눈: 가는 선(잉크 7%)과 굵은 선(잉크 13%, majorEvery칸마다). 단위 좌표 — 변환을 건 뒤에 부른다
function Draw-Grid($g, [double]$w, [double]$h, [double]$step, [int]$majorEvery, [double]$lw) {
  $minor = InkPen $lw $C_INK 18
  $major = InkPen ($lw * 1.6) $C_INK 33
  $minor.StartCap = 'Flat'; $minor.EndCap = 'Flat'; $major.StartCap = 'Flat'; $major.EndCap = 'Flat'
  for ($i = 0; $i * $step -le $w; $i++) {
    $p = if ($i % $majorEvery -eq 0) { $major } else { $minor }
    $g.DrawLine($p, [single]($i * $step), [single]0, [single]($i * $step), [single]$h)
  }
  for ($j = 0; $j * $step -le $h; $j++) {
    $p = if ($j % $majorEvery -eq 0) { $major } else { $minor }
    $g.DrawLine($p, [single]0, [single]($j * $step), [single]$w, [single]($j * $step))
  }
}

# 게이트 하나: 코발트 기둥 둘(왼쪽 가장자리 띠는 진한 코발트) + 오른쪽 잉크 그림자 띠 + 슬롯 가장자리의 잉크 턱.
# cx = 벽 가운데 x, w = 벽 폭, gapT·gapB = 슬롯 위·아래 가장자리, y0·y1 = 기둥이 닿는 위·아래 끝
function Draw-Gate($g, [double]$cx, [double]$w, [double]$gapT, [double]$gapB, [double]$y0, [double]$y1) {
  $ink = Brush $C_INK; $wall = Brush $C_WALL; $wallDk = Brush $C_WALL_DK
  $x = $cx - $w / 2; $sh = $w * 0.22; $edge = $w * 0.17
  Rect $g $ink ($x + $w) ($y0 + $sh) $sh ($gapT - $y0 - $sh)          # 그림자 띠 (아래로 비켜 선 잉크 사각형 — 흐림 없음)
  Rect $g $ink ($x + $w) ($gapB + $sh) $sh ($y1 - $gapB - $sh)
  Rect $g $wall $x $y0 $w ($gapT - $y0)
  Rect $g $wall $x $gapB $w ($y1 - $gapB)
  Rect $g $wallDk $x $y0 $edge ($gapT - $y0)
  Rect $g $wallDk $x $gapB $edge ($y1 - $gapB)
  $jw = $w * 1.44; $jh = $w * 0.33                                     # 턱 26×6 (벽 18 기준)
  Rect $g $ink ($cx - $jw / 2) ($gapT - $jh) $jw $jh
  Rect $g $ink ($cx - $jw / 2) $gapB $jw $jh
}

# 궤적(잉크 꺾은선, 각진 끝 · 마이터 이음) + 꼭짓점의 속 빈 via 고리 + 끝의 노란 점(잉크 고리)
function Draw-Trace($g, [System.Drawing.PointF[]]$pts, [double]$lw, [double]$viaR, [int[]]$vias, [double]$dotR) {
  $g.DrawLines((InkPen $lw), $pts)
  $paper = Brush $C_PAPER
  $ring = InkPen ($lw * 0.4)
  foreach ($i in $vias) {
    $p = $pts[$i]
    $g.FillEllipse($paper, [single]($p.X - $viaR), [single]($p.Y - $viaR), [single](2 * $viaR), [single](2 * $viaR))
    $g.DrawEllipse($ring, [single]($p.X - $viaR), [single]($p.Y - $viaR), [single](2 * $viaR), [single](2 * $viaR))
  }
  $e = $pts[$pts.Length - 1]
  $g.FillEllipse((Brush $C_DOT), [single]($e.X - $dotR), [single]($e.Y - $dotR), [single](2 * $dotR), [single](2 * $dotR))
  $g.DrawEllipse((InkPen ($lw * 0.46)), [single]($e.X - $dotR), [single]($e.Y - $dotR), [single](2 * $dotR), [single](2 * $dotR))
}

# 아이콘 그림 (512 단위 좌표): 벽 하나, 아래에서 들어와 벽을 타고 슬롯 가운데로 올라간 뒤 곧게 빠져나가는 궤적
function Draw-IconMotif($g, [double]$y0, [double]$y1) {
  $cx = 282; $gapT = 170; $gapB = 294; $yc = ($gapT + $gapB) / 2; $yLow = 382
  Draw-Gate $g $cx 64 $gapT $gapB $y0 $y1
  $pts = [System.Drawing.PointF[]]@((Pt 46 $yLow), (Pt $cx $yLow), (Pt $cx $yc), (Pt 404 $yc))
  Draw-Trace $g $pts 26 22 @(1, 2) 42
}

function Save-Png($bmp, [string]$name) {
  $out = Join-Path $root $name
  $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
  "생성: $out  ({0} x {1}, {2:N1} KB)" -f $bmp.Width, $bmp.Height, ((Get-Item $out).Length / 1KB)
}

# ---------- 아이콘 (purpose any): 512 그림을 크기에 맞춰 축소, 잉크 테두리 ----------
foreach ($size in 192, 512) {
  $bmp, $g = New-Canvas $size $size
  $s = $size / 512
  $g.ScaleTransform([single]$s, [single]$s)
  Draw-Grid $g 512 512 32 4 ([Math]::Max(1.5, 1.1 / $s))
  Draw-IconMotif $g -20 532
  $g.ResetTransform()
  $fw = [Math]::Max(3, [Math]::Round(12 * $s))                          # 필드 테두리처럼 잉크 테두리
  $ink = Brush $C_INK
  Rect $g $ink 0 0 $size $fw; Rect $g $ink 0 ($size - $fw) $size $fw
  Rect $g $ink 0 0 $fw $size; Rect $g $ink ($size - $fw) 0 $fw $size
  $g.Dispose()
  Save-Png $bmp "icon-$size.png"
  $bmp.Dispose()
}

# ---------- maskable: 종이 · 모눈은 끝까지, 그림은 가운데에서 0.74배 (가장 먼 점이 반지름 196 < 안전 원 204.8) ----------
$bmp, $g = New-Canvas 512 512
Draw-Grid $g 512 512 32 4 1.5
$k = 0.74
$g.TranslateTransform([single]256, [single]256); $g.ScaleTransform([single]$k, [single]$k); $g.TranslateTransform([single]-256, [single]-256)
Draw-IconMotif $g (256 - 256 / $k - 30) (256 + 256 / $k + 30)             # 기둥(과 그 그림자 띠)은 줄여도 위아래 끝까지
$g.Dispose()
Save-Png $bmp 'icon-maskable-512.png'
$bmp.Dispose()

# ---------- og-card.png (1200x630): 워드마크 + 계단 밑줄 + 태그라인 + 두 벽을 지나는 궤적 ----------
$W = 1200; $H = 630
$bmp, $g = New-Canvas $W $H
Draw-Grid $g $W $H 40 4 1.2
$ink = Brush $C_INK

# 오른쪽 그림: 아래에서 들어와 벽 A를 타고 슬롯 A 높이로 올라가 곧게 날아가서, 벽 B에 잡혀 아래로 타는 중 (노란 점 = 기체)
$fr = 10
Draw-Gate $g 868 34 186 290 $fr ($H - $fr)
Draw-Gate $g 1052 34 352 456 $fr ($H - $fr)
$pts = [System.Drawing.PointF[]]@((Pt 720 470), (Pt 868 470), (Pt 868 238), (Pt 1052 238), (Pt 1052 404))
Draw-Trace $g $pts 13 11 @(1, 2, 3) 21

# 워드마크: 굵은 검정 대문자 (Arial Black), 폭 600에 맞춘다
$ff = New-Object System.Drawing.FontFamily('Arial Black')
$sf = [System.Drawing.StringFormat]::GenericTypographic
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$path.AddString('LATCHLINE', $ff, [int][System.Drawing.FontStyle]::Regular, [single]100, (Pt 0 0), $sf)
$b = $path.GetBounds()
$sc = 600 / $b.Width
$m = New-Object System.Drawing.Drawing2D.Matrix
$m.Translate([single](78 - $b.Left * $sc), [single](150 - $b.Top * $sc)); $m.Scale([single]$sc, [single]$sc)
$path.Transform($m)
$g.FillPath($ink, $path)
$wb = $path.GetBounds()

# 계단 밑줄 (CSS .trace와 같은 모양): 아래 줄 0~38% → 직각으로 위 → 위 줄 → 노란 점
$tx0 = $wb.Left + 4; $tx1 = $wb.Right - 4; $yb = $wb.Bottom + 44; $yt = $yb - 24; $xs = $tx0 + ($tx1 - $tx0) * 0.38
$pen = InkPen 9
$g.DrawLines($pen, [System.Drawing.PointF[]]@((Pt $tx0 $yb), (Pt $xs $yb), (Pt $xs $yt), (Pt ($tx1 - 18) $yt)))
$dr = 15
$g.FillEllipse((Brush $C_DOT), [single]($tx1 - $dr), [single]($yt - $dr), [single](2 * $dr), [single](2 * $dr))
$g.DrawEllipse((InkPen 5), [single]($tx1 - $dr), [single]($yt - $dr), [single](2 * $dr), [single](2 * $dr))

# 태그라인: 모노 작은 대문자 느낌 (대문자 + 넓은 자간), 잉크 소프트
$fTag = New-Object System.Drawing.Font('Consolas', [single]25, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$soft = Brush $C_INK_SOFT
$x = $tx0; $yTag = $yb + 30
foreach ($ch in 'ONE-FINGER CIRCUIT RUN'.ToCharArray()) {
  $g.DrawString([string]$ch, $fTag, $soft, [single]$x, [single]$yTag, $sf)
  # GenericTypographic은 공백 폭을 0으로 재므로 공백은 글자 반 칸으로 센다
  $adv = if ($ch -eq ' ') { 12.5 } else { $g.MeasureString([string]$ch, $fTag, (New-Object System.Drawing.PointF(0, 0)), $sf).Width }
  $x += $adv + 6.5
}

# 한 줄 설명 (게임 설명문에서) — 썸네일 크기에서도 읽히게 굵게 두 줄
$f1 = New-Object System.Drawing.Font('Arial', [single]30, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$f2 = New-Object System.Drawing.Font('Arial', [single]25, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$g.DrawString('Hold to clamp. Let go to shoot straight.', $f1, $ink, [single]($tx0 - 2), [single]($yTag + 84), $sf)
$g.DrawString('Three new courses every day, the same for everyone.', $f2, $soft, [single]($tx0 - 1), [single]($yTag + 128), $sf)

# 필드처럼 잉크 테두리
Rect $g $ink 0 0 $W $fr; Rect $g $ink 0 ($H - $fr) $W $fr; Rect $g $ink 0 0 $fr $H; Rect $g $ink ($W - $fr) 0 $fr $H
$g.Dispose()
Save-Png $bmp 'og-card.png'
$bmp.Dispose()
