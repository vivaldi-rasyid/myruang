<#
.SYNOPSIS
  Menjalankan MyRuang untuk demo dengan SATU perintah (Windows / PowerShell).

.DESCRIPTION
  Menyiapkan semuanya yang belum siap, lalu membuka aplikasi di Chrome:
    1. cek prasyarat (Node.js, Docker; Flutter hanya bila web mobile perlu dibangun)
    2. menyalakan Docker Desktop + database PostgreSQL
    3. membuat berkas .env bila belum ada (sandi acak, tidak menimpa yang sudah ada)
    4. npm install bila perlu
    5. (opsional) reset data demo ke kondisi awal (26 Des 2026)
    6. membangun web mobile bila belum ada / sudah usang (butuh Flutter)
    7. menyalakan backend (mode demo) + dasbor admin
    8. membuka Chrome: aplikasi mobile (jendela seukuran ponsel) dan dasbor admin

.PARAMETER Reset     Reset data demo tanpa bertanya (MENGHAPUS semua data di database lokal).
.PARAMETER NoReset   Jangan reset data, pakai data yang ada.
.PARAMETER NoBrowser Jangan membuka Chrome otomatis.
.PARAMETER Stop      Matikan backend, admin, dan database lalu selesai.

.EXAMPLE
  .\run-demo.ps1            # biasanya cukup ini (akan bertanya reset data atau tidak)
  .\run-demo.ps1 -Reset     # selalu mulai dari data awal, tanpa bertanya
  .\run-demo.ps1 -Stop      # matikan semuanya
#>
[CmdletBinding()]
param(
  [switch]$Reset,
  [switch]$NoReset,
  [switch]$NoBrowser,
  [switch]$Stop
)

$ErrorActionPreference = 'Stop'
$Root     = $PSScriptRoot
$Infra    = Join-Path $Root 'infra'
$Backend  = Join-Path $Root 'backend'
$Admin    = Join-Path $Root 'admin'
$Mobile   = Join-Path $Root 'mobile'
$WebIndex = Join-Path $Mobile 'build\web\index.html'
$DbName   = 'myruang-db-1'
$ApiUrl   = 'http://localhost:3000'
$AdminUrl = 'http://localhost:5173'

function Step($n, $text) { Write-Host ""; Write-Host "[$n] $text" -ForegroundColor Cyan }
function Ok($text)       { Write-Host "    OK  $text" -ForegroundColor Green }
function Info($text)     { Write-Host "    ... $text" -ForegroundColor Gray }
function Warn($text)     { Write-Host "    !!  $text" -ForegroundColor Yellow }
function Fail($text)     { Write-Host ""; Write-Host "GAGAL: $text" -ForegroundColor Red; exit 1 }
function Has($cmd)       { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

# Perintah native yang keluarannya dibuang: lewat cmd agar tidak memicu galat PowerShell 5.1.
function Quiet($cmdline) { cmd /c "$cmdline >nul 2>&1"; return $LASTEXITCODE }
function Docker-Ready    { return ((Quiet 'docker info') -eq 0) }

# Jalankan perintah native; berhenti bila gagal.
function Run($file, $arguments, $dir) {
  Push-Location $dir
  try {
    & $file @arguments
    if ($LASTEXITCODE -ne 0) { Fail "'$file $($arguments -join ' ')' gagal (kode $LASTEXITCODE)." }
  } finally { Pop-Location }
}

# Matikan proses yang mendengarkan port tertentu, HANYA bila itu proses proyek ini.
function Stop-ProjectOnPort($port) {
  $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  foreach ($c in $conns) {
    $p = Get-CimInstance Win32_Process -Filter "ProcessId=$($c.OwningProcess)" -ErrorAction SilentlyContinue
    if ($p -and $p.CommandLine -and $p.CommandLine -like "*$Root*") {
      Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
      Info "port ${port}: proses proyek (PID $($p.ProcessId)) dihentikan"
    } elseif ($p) {
      Fail "Port ${port} dipakai program lain (PID $($p.ProcessId)). Tutup program itu dulu, lalu jalankan ulang."
    }
  }
}

function Wait-Http($url, $seconds) {
  $until = (Get-Date).AddSeconds($seconds)
  while ((Get-Date) -lt $until) {
    try { Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 3 | Out-Null; return $true } catch { Start-Sleep -Seconds 2 }
  }
  return $false
}

# ---------------------------------------------------------------- Stop
if ($Stop) {
  Write-Host "Mematikan MyRuang ..." -ForegroundColor Cyan
  Stop-ProjectOnPort 3000
  Stop-ProjectOnPort 5173
  if ((Has 'docker') -and (Docker-Ready)) {
    Push-Location $Infra
    $null = Quiet 'docker compose stop db'
    Pop-Location
    Ok "database dihentikan (data tetap tersimpan)"
  }
  Write-Host "Selesai." -ForegroundColor Green
  exit 0
}

Write-Host ""
Write-Host "=== MyRuang - mode demo ===" -ForegroundColor White

# ---------------------------------------------------------------- 1. Prasyarat
Step 1 'Memeriksa prasyarat'
if (-not (Has 'node')) { Fail 'Node.js belum terpasang. Pasang Node.js 20+ dari https://nodejs.org lalu jalankan ulang.' }
$nodeMajor = [int]((& node -p "process.versions.node.split('.')[0]").Trim())
if ($nodeMajor -lt 20) { Fail "Node.js $nodeMajor terlalu lama; butuh 20 atau lebih baru." }
Ok "Node.js $(& node -v)"
if (-not (Has 'npm'))    { Fail 'npm tidak ditemukan (ikut terpasang bersama Node.js).' }
if (-not (Has 'docker')) { Fail 'Docker belum terpasang. Pasang Docker Desktop dari https://www.docker.com lalu jalankan ulang.' }
Ok 'Docker terpasang'

# ---------------------------------------------------------------- 2. Docker + database
Step 2 'Menyalakan Docker dan database'
if (-not (Docker-Ready)) {
  $running = Get-Process -Name 'Docker Desktop' -ErrorAction SilentlyContinue
  if (-not $running) {
    # Berkas basi ini sering membuat Docker Desktop gagal start (lihat README > Pemecahan masalah).
    Get-ChildItem "$env:LOCALAPPDATA\docker-secrets-engine" -Filter 'engine.sock*' -ErrorAction SilentlyContinue |
      ForEach-Object { Remove-Item $_.FullName -Force -ErrorAction SilentlyContinue }
    $exe = @(
      "$env:LOCALAPPDATA\Programs\DockerDesktop\Docker Desktop.exe",
      "$env:ProgramFiles\Docker\Docker\Docker Desktop.exe"
    ) | Where-Object { Test-Path $_ } | Select-Object -First 1
    if (-not $exe) { Fail 'Docker Desktop tidak ditemukan. Jalankan Docker Desktop secara manual, tunggu sampai siap, lalu ulangi.' }
    Info 'menyalakan Docker Desktop (bisa 1-2 menit) ...'
    Start-Process $exe
  }
  $until = (Get-Date).AddSeconds(240)
  while (-not (Docker-Ready)) {
    if ((Get-Date) -gt $until) { Fail 'Docker tidak kunjung siap. Buka Docker Desktop secara manual, tunggu sampai berstatus Running, lalu ulangi.' }
    Start-Sleep -Seconds 4
  }
}
Ok 'Docker siap'

# ---------------------------------------------------------------- 3. Berkas .env
Step 3 'Memeriksa konfigurasi (.env)'
function New-Secret($len) { -join ((48..57) + (65..90) + (97..122) | Get-Random -Count $len | ForEach-Object { [char]$_ }) }
$infraEnv   = Join-Path $Infra '.env'
$backendEnv = Join-Path $Backend '.env'

$dbPass = $null
if (Test-Path $backendEnv) {
  $m = [regex]::Match((Get-Content $backendEnv -Raw), 'DATABASE_URL=postgresql://[^:]+:([^@]+)@')
  if ($m.Success) { $dbPass = $m.Groups[1].Value }
}
if (-not (Test-Path $infraEnv)) {
  if (-not $dbPass) { $dbPass = New-Secret 24 }
  Set-Content -Path $infraEnv -Value "POSTGRES_USER=myruang`nPOSTGRES_PASSWORD=$dbPass`nPOSTGRES_DB=myruang" -Encoding ASCII
  Ok 'infra/.env dibuat'
} else { Ok 'infra/.env sudah ada' }
if (-not (Test-Path $backendEnv)) {
  if (-not $dbPass) { Fail 'infra/.env ada tetapi backend/.env tidak; salin backend/.env.example menjadi backend/.env dan samakan sandi database-nya.' }
  $txt = Get-Content (Join-Path $Backend '.env.example') -Raw
  $txt = $txt.Replace('change_me@localhost', "$dbPass@localhost")
  $txt = [regex]::Replace($txt, '(?m)^JWT_ACCESS_SECRET=.*$',  { "JWT_ACCESS_SECRET=$(New-Secret 40)" })
  $txt = [regex]::Replace($txt, '(?m)^JWT_REFRESH_SECRET=.*$', { "JWT_REFRESH_SECRET=$(New-Secret 40)" })
  Set-Content -Path $backendEnv -Value $txt -Encoding ASCII
  Ok 'backend/.env dibuat'
} else { Ok 'backend/.env sudah ada' }

# Nama pengguna/database Postgres (untuk pemeriksaan isi database).
$pgUser = 'myruang'; $pgDb = 'myruang'
$infraTxt = Get-Content $infraEnv -Raw
$m = [regex]::Match($infraTxt, '(?m)^POSTGRES_USER=(.+)$'); if ($m.Success) { $pgUser = $m.Groups[1].Value.Trim() }
$m = [regex]::Match($infraTxt, '(?m)^POSTGRES_DB=(.+)$');   if ($m.Success) { $pgDb   = $m.Groups[1].Value.Trim() }

# ---------------------------------------------------------------- 4. Dependensi
Step 4 'Memeriksa dependensi'
foreach ($d in @($Backend, $Admin)) {
  if (-not (Test-Path (Join-Path $d 'node_modules'))) {
    Info "npm install di $(Split-Path $d -Leaf) (pertama kali, beberapa menit) ..."
    Run 'npm' @('install', '--no-audit', '--no-fund') $d
  }
}
Ok 'dependensi siap'

# ---------------------------------------------------------------- 5. Matikan server lama + database
Step 5 'Menyiapkan database'
Stop-ProjectOnPort 3000
Stop-ProjectOnPort 5173
Push-Location $Infra
try { if ((Quiet 'docker compose up -d db') -ne 0) { Fail 'docker compose up gagal.' } } finally { Pop-Location }
$until = (Get-Date).AddSeconds(90)
while ($true) {
  $h = ((cmd /c "docker inspect -f {{.State.Health.Status}} $DbName 2>nul") -join '').Trim()
  if ($h -eq 'healthy') { break }
  if ((Get-Date) -gt $until) { Fail 'Database tidak kunjung sehat. Cek Docker Desktop.' }
  Start-Sleep -Seconds 2
}
Ok 'database PostgreSQL sehat'

# ---------------------------------------------------------------- 6. Data demo
Step 6 'Data demo'
$hasData = $false
$n = ((cmd /c "docker exec $DbName psql -U $pgUser -d $pgDb -t -A -c ""select count(*) from users"" 2>nul") -join '').Trim()
if ($n -match '^[0-9]+$' -and [int]$n -gt 0) { $hasData = $true }

$doReset = $false
if (-not $hasData) {
  $doReset = $true
  Info 'database masih kosong: data demo akan dibuat'
} elseif ($Reset) {
  $doReset = $true
} elseif ($NoReset) {
  $doReset = $false
} else {
  Write-Host '    Reset data demo ke kondisi awal? Ini MENGHAPUS semua data di database lokal.' -ForegroundColor Yellow
  $ans = 'Y'
  try { $ans = Read-Host '    Reset sekarang? [Y/n] (Enter = Ya)' } catch { $ans = 'Y' }
  if ($ans -match '^[nN]') { $doReset = $false } else { $doReset = $true }
}

if ($doReset) {
  Info 'reset + seed (sekitar 15-30 detik) ...'
  Run 'npm' @('run', 'demo:reset') $Backend
  Ok 'data demo siap (tanggal 26 Des 2026)'
} else {
  Info 'memakai data yang ada; memastikan skema terbaru ...'
  Run 'npx' @('prisma', 'migrate', 'deploy') $Backend
  Ok 'data yang ada dipakai'
}

# ---------------------------------------------------------------- 7. Web mobile
Step 7 'Aplikasi mobile (versi web)'
$needBuild = -not (Test-Path $WebIndex)
if (-not $needBuild -and (Has 'flutter')) {
  $built  = (Get-Item (Join-Path $Mobile 'build\web\main.dart.js') -ErrorAction SilentlyContinue).LastWriteTime
  $newest = Get-ChildItem (Join-Path $Mobile 'lib') -Recurse -Filter '*.dart' | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($built -and $newest -and $newest.LastWriteTime -gt $built) { $needBuild = $true; Info 'kode mobile lebih baru dari hasil build' }
}
if ($needBuild) {
  if (Has 'flutter') {
    Info 'membangun web mobile (beberapa menit pertama kali) ...'
    Run 'flutter' @('pub', 'get') $Mobile
    Run 'flutter' @('build', 'web') $Mobile
    Ok 'web mobile dibangun'
  } else {
    Warn 'Web mobile belum dibangun dan Flutter tidak ditemukan -> hanya dasbor admin yang tersedia.'
    Warn 'Pasang Flutter (https://flutter.dev), lalu jalankan ulang skrip ini.'
  }
} else { Ok 'web mobile sudah ada' }

# ---------------------------------------------------------------- 8. Server
Step 8 'Menyalakan backend dan dasbor admin'
$psExe = (Get-Process -Id $PID).Path
Start-Process -FilePath $psExe -WorkingDirectory $Backend -ArgumentList @(
  '-NoExit', '-NoProfile', '-Command',
  "`$Host.UI.RawUI.WindowTitle='MyRuang Backend (demo)'; npm run demo")
Start-Process -FilePath $psExe -WorkingDirectory $Admin -ArgumentList @(
  '-NoExit', '-NoProfile', '-Command',
  "`$Host.UI.RawUI.WindowTitle='MyRuang Admin'; npm run dev")
Info 'menunggu server siap ...'
if (-not (Wait-Http "$ApiUrl/time" 90))  { Fail "Backend tidak merespons di $ApiUrl. Lihat jendela 'MyRuang Backend (demo)'." }
Ok "backend siap: $ApiUrl"
if (-not (Wait-Http $AdminUrl 90))       { Fail "Dasbor admin tidak merespons di $AdminUrl. Lihat jendela 'MyRuang Admin'." }
Ok "dasbor admin siap: $AdminUrl"

# ---------------------------------------------------------------- 9. Browser
if (-not $NoBrowser) {
  Step 9 'Membuka Chrome'
  $chrome = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
  ) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
  $hasWeb = Test-Path $WebIndex
  if ($chrome) {
    if ($hasWeb) { Start-Process $chrome -ArgumentList @("--app=$ApiUrl", '--window-size=430,900', '--window-position=40,40') }
    Start-Process $chrome -ArgumentList @('--new-window', $AdminUrl)
    Ok 'Chrome dibuka'
  } else {
    Warn 'Chrome tidak ditemukan; membuka browser bawaan.'
    if ($hasWeb) { Start-Process $ApiUrl }
    Start-Process $AdminUrl
  }
}

# ---------------------------------------------------------------- Ringkasan
$pw = 'MyRuang-Dev-2026!'
$m = [regex]::Match((Get-Content $backendEnv -Raw), '(?m)^SEED_PASSWORD=(.+)$')
if ($m.Success) { $pw = $m.Groups[1].Value.Trim() }
Write-Host ""
Write-Host "=============================================================" -ForegroundColor Green
Write-Host " MyRuang siap digunakan" -ForegroundColor Green
Write-Host "=============================================================" -ForegroundColor Green
Write-Host " Aplikasi mobile (web) : $ApiUrl"
Write-Host " Dasbor admin          : $AdminUrl"
Write-Host ""
Write-Host " Akun admin     : admin.demo@telkomuniversity.ac.id"
Write-Host " Akun mahasiswa : aulia.rahma@student.telkomuniversity.ac.id"
Write-Host " Kata sandi     : $pw"
Write-Host ""
Write-Host " Jam aplikasi dikunci ke Sabtu, 26 Des 2026 pukul 10.00 WIB saat server menyala."
Write-Host " Check-in tanpa kamera: pakai 'kode manual' (mis. myruang:room:fif-2.2)."
Write-Host " Panduan alur demo     : docs\DEMO.md"
Write-Host ""
Write-Host " Selesai demo : .\run-demo.ps1 -Stop   (atau klik stop-demo.bat)"
Write-Host ""
