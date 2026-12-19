param([switch]$PrepareOnly)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot

docker info --format '{{.ServerVersion}}' | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Start Docker Desktop before running this script.' }
npm.cmd --version | Out-Null
if ($LASTEXITCODE -ne 0) { throw 'Node.js and npm are required.' }

foreach ($Package in 'backend', 'frontend') {
    if (-not (Test-Path (Join-Path $Root "$Package\node_modules\.package-lock.json"))) {
        npm.cmd --prefix (Join-Path $Root $Package) ci --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw "npm ci failed for $Package." }
    }
}

node (Join-Path $Root 'scripts\prepare-demo.cjs')
if ($LASTEXITCODE -ne 0) { throw 'Demo preparation failed.' }
if ($PrepareOnly) { exit 0 }

docker compose --project-directory $Root up -d prometheus alertmanager grafana
if ($LASTEXITCODE -ne 0) { throw 'The monitoring stack could not start.' }

$EscapedRoot = $Root.Replace("'", "''")
Start-Process powershell.exe -ArgumentList "-NoExit -Command `"Set-Location -LiteralPath '$EscapedRoot\backend'; npm.cmd start`""
Start-Process powershell.exe -ArgumentList "-NoExit -Command `"Set-Location -LiteralPath '$EscapedRoot\frontend'; npm.cmd run dev`""
Write-Host 'Frontend: http://localhost:5173 | API readiness: http://127.0.0.1:3000/health'
Write-Host 'Grafana: http://localhost:3001/dashboards'
