# D.A STORE — first-time Docker deploy (run ONCE per server).
# Creates TLS + DB volume if missing, starts Postgres, runs API migrations, brings up full stack.
# Does NOT remove or reset volume da_store_pgdata. For updates use redeploy.ps1 only.

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

function Invoke-Compose {
    param([string[]]$Args)
    docker compose @Args
    if ($LASTEXITCODE -ne 0) { throw "docker compose failed: $($Args -join ' ')" }
}

function Wait-PostgresHealthy {
    $deadline = (Get-Date).AddMinutes(3)
    while ((Get-Date) -lt $deadline) {
        $status = docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}starting{{end}}' da-store-postgres 2>$null
        if ($status -eq 'healthy') { return }
        Start-Sleep -Seconds 2
    }
    throw 'PostgreSQL did not become healthy in time.'
}

Write-Host '=== D.A STORE first-time deploy ===' -ForegroundColor Cyan

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Docker is not installed or not on PATH. Install Docker Desktop, open a new terminal, then run this script again.'
}

if (-not (Test-Path (Join-Path $PSScriptRoot '.env'))) {
    throw 'Missing .env — copy .env.docker.example to .env and set secrets before first deploy.'
}

$sslCrt = Join-Path $PSScriptRoot 'docker\ssl\selfsigned.crt'
$sslKey = Join-Path $PSScriptRoot 'docker\ssl\selfsigned.key'
if ((Test-Path $sslCrt) -and (Test-Path $sslKey)) {
    Write-Host 'TLS: certificate already present — reusing (not regenerating).'
} else {
    Write-Host 'TLS: generating self-signed certificate (one-time)...'
    & (Join-Path $PSScriptRoot 'docker\ssl\generate-self-signed.ps1')
}

$volInspect = docker volume inspect da_store_pgdata 2>$null
if ($LASTEXITCODE -eq 0) {
    Write-Host 'Volume: da_store_pgdata already exists — data preserved.'
} else {
    Write-Host 'Volume: creating da_store_pgdata...'
    docker volume create da_store_pgdata | Out-Null
}

Write-Host 'Starting PostgreSQL...'
Invoke-Compose @('up', '-d', 'postgres')
Wait-PostgresHealthy

Write-Host 'Building API image for migrations...'
Invoke-Compose @('build', 'api')

Write-Host 'Applying database migrations (supabase/migrations via API container)...'
Invoke-Compose @('run', '--rm', 'api', 'npm', 'run', 'migrate')

Write-Host 'Building and starting full stack...'
Invoke-Compose @('up', '-d', '--build')

Write-Host ''
Write-Host 'First deploy complete.' -ForegroundColor Green
Write-Host 'SSL and database volume are installed once. Use .\redeploy.ps1 for every later code update.'
Write-Host 'Never run: docker compose down -v  or  docker volume rm da_store_pgdata'