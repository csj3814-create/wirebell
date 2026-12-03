# GameDistribution 카탈로그 에셋 생성 → dist\gd-assets\ (GD가 요구하는 정확한 크기의 JPG 5장).
#
# 그림은 make-cards.mjs가 card.html로 그린다 — 실제 플레이 스크린샷(make-shots.mjs) 위에
# WIREBELL 워드마크와 태그라인. 예전의 System.Drawing 합성(커서·UI 크롬 덮기)은 더 필요 없다:
# 스크린샷 자체가 UI 크롬을 숨긴 사본에서 찍힌다.
#
#   .\scripts\make-gd-assets.ps1
$ErrorActionPreference = 'Stop'
node (Join-Path $PSScriptRoot 'make-cards.mjs') gd
if ($LASTEXITCODE -ne 0) { throw 'make-cards.mjs gd 실패' }
