@echo off
setlocal
set "QIXING_LAUNCHER=%~f0"
set "QIXING_CHECK_ONLY="
if /i "%~1"=="--check" set "QIXING_CHECK_ONLY=1"
powershell.exe -NoLogo -NoProfile -Command "$text = Get-Content -LiteralPath $env:QIXING_LAUNCHER -Raw -Encoding UTF8; $body = ($text -split '(?m)^# QIXING_POWERSHELL\r?$', 2)[1]; & ([ScriptBlock]::Create($body))"
set "QIXING_EXIT_CODE=%ERRORLEVEL%"
if not "%QIXING_EXIT_CODE%"=="0" if not "%QIXING_CHECK_ONLY%"=="1" pause
exit /b %QIXING_EXIT_CODE%

# QIXING_POWERSHELL
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $env:QIXING_LAUNCHER
$backend = Join-Path $root 'edu-3d-backend'
$frontend = Join-Path $root 'edu-3d-frontend'
$environmentFile = Join-Path $backend '.env'
$environmentSample = Join-Path $backend '.env.example'

function Install-Dependencies {
    param([string]$Directory, [string]$Marker, [string]$Name)
    $lockfile = Join-Path $Directory 'node_modules/.package-lock.json'
    if ((Test-Path -LiteralPath $lockfile -PathType Leaf) -and
        (Test-Path -LiteralPath (Join-Path $Directory $Marker) -PathType Leaf)) {
        Write-Host "[OK] $Name 依赖已存在。"
        return
    }

    Write-Host "[安装] $Name 正在执行 npm ci ..."
    Push-Location -LiteralPath $Directory
    try {
        & $npm ci
        if ($LASTEXITCODE -ne 0) { throw "$Name 依赖安装失败，请检查网络或 npm 设置。" }
    } finally {
        Pop-Location
    }
}

function Test-LocalPort {
    param([int]$Port)
    $listener = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $Port)
    try {
        $listener.ExclusiveAddressUse = $true
        $listener.Start()
        return $true
    } catch {
        return $false
    } finally {
        $listener.Stop()
    }
}

function Wait-ForHttp {
    param([string]$Url, [int]$Seconds = 40)
    $deadline = [DateTime]::UtcNow.AddSeconds($Seconds)
    do {
        try {
            $response = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
            if ($response.StatusCode -eq 200) { return $true }
        } catch {
            Start-Sleep -Milliseconds 600
        }
    } while ([DateTime]::UtcNow -lt $deadline)
    return $false
}

function Initialize-Database {
    # The existing init.sql resets tables. Read only its CREATE TABLE statements.
    # This bootstrap never executes DROP, DELETE or TRUNCATE statements.
    $bootstrap = @'
const fs = require('node:fs');
const mysql = require('mysql2/promise');
const { db } = require('./src/config');

async function prepare() {
  const schema = fs.readFileSync('scripts/init.sql', 'utf8');
  const statements = Array.from(schema.matchAll(/^CREATE TABLE\s+(users|models|annotations)\b[\s\S]*?;/gm));
  const required = ['users', 'models', 'annotations'];
  if (statements.length !== required.length ||
      !required.every(name => statements.some(match => match[1] === name))) {
    throw new Error('Unexpected project database schema');
  }

  const connection = await mysql.createConnection({
    host: db.host, port: db.port, user: db.user, password: db.password,
    connectTimeout: 8000,
  });
  try {
    const [schemas] = await connection.execute('SELECT SCHEMA_NAME FROM INFORMATION_SCHEMA.SCHEMATA WHERE SCHEMA_NAME = ?', [db.database]);
    if (!schemas.length) {
      await connection.query('CREATE DATABASE IF NOT EXISTS ?? DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci', [db.database]);
    }
    await connection.query('USE ??', [db.database]);
    const [rows] = await connection.query('SHOW TABLES');
    const tables = new Set(rows.map(row => String(Object.values(row)[0]).toLowerCase()));
    if (required.every(name => tables.has(name))) {
      console.log('Database ready.');
      return;
    }
    if (tables.size !== 0) {
      throw new Error('Partial or unrelated database: choose a new DB_NAME or supply the complete project database.');
    }
    for (const [sql] of statements) {
      await connection.query(sql.replace(/^CREATE TABLE /, 'CREATE TABLE IF NOT EXISTS '));
    }
    console.log('Empty database initialized successfully.');
  } finally {
    await connection.end();
  }
}

prepare().catch(error => {
  console.error('Database preparation failed:', error.code || error.message);
  process.exitCode = 1;
});
'@

    Push-Location -LiteralPath $backend
    try {
        $bootstrap | & $node -
        if ($LASTEXITCODE -ne 0) {
            throw '数据库准备失败。请确认 MySQL 已启动、.env 中的数据库连接正确，且 DB_NAME 指向本项目的完整数据库或空数据库。'
        }
    } finally {
        Pop-Location
    }
}

try {
    Write-Host '启形 3D 教学模型系统 · 启动程序' -ForegroundColor Cyan
    $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
    $npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (-not $nodeCommand -or -not $npmCommand) { throw '请先安装 Node.js 和 npm，并将其加入 PATH。' }
    $node = $nodeCommand.Source
    $npm = $npmCommand.Source
    $version = [version]((& $node --version).Trim().TrimStart('v'))
    if (-not (($version.Major -eq 20 -and $version.Minor -ge 19) -or
        ($version.Major -eq 22 -and $version.Minor -ge 12) -or $version.Major -gt 22)) {
        throw '请安装 Node.js 20.19+ 的 20 系列，或 22.12 及以上版本。'
    }
    foreach ($file in @($environmentSample, (Join-Path $backend 'package-lock.json'),
        (Join-Path $frontend 'package-lock.json'), (Join-Path $backend 'scripts/init.sql'))) {
        if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "项目文件缺失：$file" }
    }
    Write-Host "[OK] Node.js $version，项目目录完整。"

    if ($env:QIXING_CHECK_ONLY -eq '1') {
        Write-Host '[OK] 启动文件自检通过。'
        exit 0
    }

    if (-not (Test-Path -LiteralPath $environmentFile -PathType Leaf)) {
        Copy-Item -LiteralPath $environmentSample -Destination $environmentFile
        Write-Host '[首次运行] 已从配置样例创建 .env。'
        Write-Host '请在打开的文件中填写 MySQL 连接信息；按需要配置教师邀请码及 AI 服务密钥。'
        Start-Process -FilePath 'notepad.exe' -ArgumentList ('"{0}"' -f $environmentFile)
        [void](Read-Host '保存 .env 并关闭编辑器后，按 Enter 继续')
    }

    Install-Dependencies -Directory $backend -Marker 'node_modules/mysql2/package.json' -Name '后端'
    Install-Dependencies -Directory $frontend -Marker 'node_modules/.bin/vite.cmd' -Name '前端'

    Push-Location -LiteralPath $backend
    try {
        $portText = & $node -e "const p=require('./src/config').port;if(!Number.isInteger(p)||p<1||p>65535)process.exit(1);process.stdout.write(String(p))"
        if ($LASTEXITCODE -ne 0) { throw '请检查 .env 中的 PORT 配置。' }
        $backendPort = [int]$portText
    } finally {
        Pop-Location
    }
    if (-not (Test-LocalPort -Port $backendPort)) {
        throw "后端端口 $backendPort 不可用。请关闭占用该端口的旧服务，或调整 .env 中的 PORT。"
    }
    $frontendPort = 5173
    while ($frontendPort -le 5190 -and -not (Test-LocalPort -Port $frontendPort)) {
        $frontendPort++
    }
    if ($frontendPort -gt 5190) { throw '5173 至 5190 端口均不可用，请关闭其他占用服务。' }

    Write-Host '[检查] 正在连接 MySQL 并准备数据库 ...'
    Initialize-Database

    $backendUrl = "http://127.0.0.1:$backendPort/api/health"
    $frontendUrl = "http://127.0.0.1:$frontendPort"

    Start-Process -FilePath $env:ComSpec -ArgumentList '/d /k npm run dev' -WorkingDirectory $backend
    Write-Host "[启动] 后端：$backendUrl"
    if (-not (Wait-ForHttp -Url $backendUrl -Seconds 45)) {
        throw '后端健康检查超时，请查看后端终端中的运行信息。'
    }

    Start-Process -FilePath $env:ComSpec -ArgumentList "/d /k npm run dev -- --host 127.0.0.1 --port $frontendPort --strictPort" -WorkingDirectory $frontend
    Write-Host "[启动] 前端：$frontendUrl"
    if (-not (Wait-ForHttp -Url $frontendUrl -Seconds 45)) {
        throw '前端启动超时，请查看前端终端中的运行信息。'
    }

    Write-Host '[OK] 项目启动成功。关闭前端、后端终端可以停止服务。' -ForegroundColor Green
    Start-Process "$frontendUrl/register"
    exit 0
} catch {
    Write-Host ('[启动失败] ' + $_.Exception.Message) -ForegroundColor Red
    exit 1
}
