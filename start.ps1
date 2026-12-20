$ErrorActionPreference = "Stop"

$RootDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BackendDir = Join-Path $RootDir "backend"
$FrontendDir = Join-Path $RootDir "frontend"
$VenvPython = Join-Path $BackendDir "venv\Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    Write-Host "[!] Python virtualenv tidak ditemukan di: $VenvPython" -ForegroundColor Red
    Write-Host "    Buat venv terlebih dahulu: python -m venv backend\venv && .\backend\venv\Scripts\pip install -r backend\requirements.txt" -ForegroundColor Yellow
    exit 1
}

if (-not (Test-Path (Join-Path $FrontendDir "node_modules"))) {
    Write-Host "[*] node_modules frontend belum ada. Menjalankan npm install..." -ForegroundColor Yellow
    npm --prefix $FrontendDir install
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}

function Test-TcpPort {
    param([string]$HostName, [int]$Port, [int]$TimeoutMs = 500)
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $iar = $client.BeginConnect($HostName, $Port, $null, $null)
        $wait = $iar.AsyncWaitHandle.WaitOne($TimeoutMs, $false)
        if ($wait -and $client.Connected) {
            $client.EndConnect($iar)
            return $true
        }
        return $false
    } catch {
        return $false
    } finally {
        $client.Close()
    }
}

Write-Host "====================================================================" -ForegroundColor Cyan
Write-Host "   CivicTrack - Menjalankan Database, Backend & Frontend Sekaligus" -ForegroundColor Cyan
Write-Host "====================================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Database Check & Initialization (MySQL / Laragon -> fallback SQLite)
$mysqlRunning = Test-TcpPort -HostName "127.0.0.1" -Port 3306 -TimeoutMs 500

if (-not $mysqlRunning) {
    $mysqlService = Get-Service -ErrorAction SilentlyContinue | Where-Object { $_.Name -match "^mysql|^mariadb" } | Select-Object -First 1
    if ($mysqlService -and $mysqlService.Status -ne "Running") {
        Write-Host "[DB] Menyalakan layanan MySQL ($($mysqlService.Name))..." -ForegroundColor Yellow
        try {
            Start-Service -Name $mysqlService.Name -ErrorAction Stop
            Start-Sleep -Seconds 2
            $mysqlRunning = Test-TcpPort -HostName "127.0.0.1" -Port 3306 -TimeoutMs 1000
        } catch {
            Write-Host "[DB] Gagal menyalakan service $($mysqlService.Name)." -ForegroundColor DarkYellow
        }
    }
}

if (-not $mysqlRunning) {
    $laragonMysqld = Get-ChildItem -Path @("C:\laragon\bin\mysql", "D:\laragon\bin\mysql") -Filter "mysqld.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($laragonMysqld) {
        $mysqlRoot = Split-Path (Split-Path $laragonMysqld.FullName -Parent) -Parent
        $myIni = Join-Path $mysqlRoot "my.ini"
        Write-Host "[DB] Menyalakan MySQL Laragon ($($laragonMysqld.FullName))..." -ForegroundColor Yellow

        $mysqldArgs = if (Test-Path $myIni) { @("--defaults-file=`"$myIni`"") } else { @() }
        Start-Process -FilePath $laragonMysqld.FullName -ArgumentList $mysqldArgs -WorkingDirectory $mysqlRoot -WindowStyle Hidden | Out-Null

        for ($i = 0; $i -lt 30; $i++) {
            if (Test-TcpPort -HostName "127.0.0.1" -Port 3306 -TimeoutMs 400) {
                $mysqlRunning = $true
                break
            }
            Start-Sleep -Milliseconds 500
        }
    }
}

if ($mysqlRunning) {
    Write-Host "[DB] MySQL Laragon/lokal aktif di 127.0.0.1:3306 (menggunakan backend\.env)." -ForegroundColor Green
    Push-Location $BackendDir
    try {
        & $VenvPython -c "import pymysql; conn=pymysql.connect(host='127.0.0.1', port=3306, user='root', password=''); cur=conn.cursor(); cur.execute('CREATE DATABASE IF NOT EXISTS civictrack_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci'); conn.commit(); conn.close()" 2>$null
    } catch {
        # Abaikan jika user/password bukan root kosong; backend\.env akan dipakai langsung oleh app.seed
    } finally {
        Pop-Location
    }
} else {
    Write-Host "[DB] MySQL/Laragon tidak ditemukan atau gagal menyala. Menggunakan SQLite lokal (backend\civictrack.db)." -ForegroundColor Yellow
    $env:DATABASE_URL = "sqlite:///./civictrack.db"
}

Write-Host "[DB] Memastikan tabel & data seed siap..." -ForegroundColor Cyan
Push-Location $BackendDir
try {
    & $VenvPython -m app.seed
    if ($LASTEXITCODE -ne 0) {
        throw "Gagal inisialisasi/seeding database."
    }
} finally {
    Pop-Location
}

# 2. Start Backend FastAPI (Port 8000)
$backendProc = $null
$backendAlreadyRunning = Test-TcpPort -HostName "127.0.0.1" -Port 8000 -TimeoutMs 400

if ($backendAlreadyRunning) {
    Write-Host "[Backend] Port 8000 sudah aktif, menggunakan proses backend yang berjalan." -ForegroundColor Yellow
} else {
    Write-Host "[Backend] Menyalakan FastAPI di http://127.0.0.1:8000 ..." -ForegroundColor Cyan
    $backendProc = Start-Process -FilePath $VenvPython `
        -ArgumentList "-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", "8000", "--reload" `
        -WorkingDirectory $BackendDir `
        -NoNewWindow `
        -PassThru

    $ready = $false
    for ($i = 0; $i -lt 30; $i++) {
        if ($backendProc.HasExited) {
            throw "Backend berhenti mendadak dengan exit code $($backendProc.ExitCode)."
        }
        if (Test-TcpPort -HostName "127.0.0.1" -Port 8000 -TimeoutMs 400) {
            $ready = $true
            break
        }
        Start-Sleep -Milliseconds 500
    }

    if ($ready) {
        Write-Host "[Backend] Siap! API: http://127.0.0.1:8000 | Docs: http://127.0.0.1:8000/docs" -ForegroundColor Green
    } else {
        Write-Host "[Backend] Masih memuat di latar belakang (port 8000)..." -ForegroundColor Yellow
    }
}

# 3. Start Frontend Vite (Port 5175, or fallback 5173/5176..5185 if busy) in foreground & clean up backend on exit
$frontendPort = 5175
if (Test-TcpPort -HostName "127.0.0.1" -Port $frontendPort -TimeoutMs 300) {
    $candidates = @(5173, 5176, 5177, 5178, 5179, 5180)
    foreach ($cand in $candidates) {
        if (-not (Test-TcpPort -HostName "127.0.0.1" -Port $cand -TimeoutMs 200)) {
            Write-Host "[Frontend] Port 5175 sedang dipakai aplikasi lain, menggunakan port $cand." -ForegroundColor Yellow
            $frontendPort = $cand
            break
        }
    }
}

Write-Host ""
Write-Host "[Frontend] Menyalakan Vite React di http://localhost:$frontendPort ..." -ForegroundColor Cyan
Write-Host "           Tekan Ctrl+C untuk menghentikan Backend & Frontend." -ForegroundColor DarkGray
Write-Host ""

try {
    npm --prefix $FrontendDir run dev -- --port $frontendPort --strictPort
} finally {
    if ($backendProc -and -not $backendProc.HasExited) {
        Write-Host ""
        Write-Host "[*] Menghentikan proses Backend..." -ForegroundColor Yellow
        Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
    }
}
