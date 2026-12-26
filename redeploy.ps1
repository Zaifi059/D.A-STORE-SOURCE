# D.A STORE — safe redeploy (Windows PowerShell)
# Removes old frontend/API images and containers, prunes dangling cache, rebuilds, restarts stack.
# NEVER deletes volume da_store_pgdata (PostgreSQL data).

$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

$leCrt = Join-Path $PSScriptRoot 'docker\ssl\fullchain.pem'
$selfCrt = Join-Path $PSScriptRoot 'docker\ssl\selfsigned.crt'
if (Test-Path $leCrt) {
    Write-Host 'TLS: using Let''s Encrypt certs in docker/ssl (not modified by redeploy).'
} elseif (Test-Path $selfCrt) {
    Write-Host 'TLS: using self-signed docker/ssl certs (not regenerated on redeploy).'
} else {
    Write-Host 'TLS: no certificate in docker/ssl — run setup-first-deploy or certbot first.'
}

if (docker volume inspect da_store_pgdata 2>$null) {
    Write-Host 'DB: volume da_store_pgdata exists — redeploy will not create, remove, or reset it.'
} else {
    Write-Host 'DB: volume da_store_pgdata missing — run .\setup-first-deploy.ps1 for first-time setup.'
}

function Invoke-Compose {
    param([string[]]$Args)
    docker compose @Args
    if ($LASTEXITCODE -ne 0) { throw "docker compose failed: $($Args -join ' ')" }
}

Write-Host 'Stopping frontend and API (postgres keeps running)...'
docker compose stop frontend api 2>$null | Out-Null

Write-Host 'Removing frontend and API containers...'
docker compose rm -f frontend api 2>$null | Out-Null

foreach ($svc in @('frontend', 'api')) {
    $ids = docker compose images -q $svc 2>$null
    if ($ids) {
        Write-Host "Removing image(s) for service: $svc"
        docker rmi -f $ids 2>$null
    }
}

$frontendTag = 'da-store-frontend:latest'
$existing = docker images -q $frontendTag 2>$null
if ($existing) {
    Write-Host "Removing tagged image $frontendTag"
    docker rmi -f $frontendTag 2>$null
}

Write-Host 'Building fresh frontend and API images (--no-cache)...'
Invoke-Compose @('build', '--no-cache', 'frontend', 'api')

Write-Host 'Pruning dangling images and build cache...'
docker image prune -f
docker builder prune -f

Write-Host 'Starting full stack (postgres volume unchanged)...'
Invoke-Compose @('up', '-d')

Write-Host 'Done. Database volume da_store_pgdata was NOT modified.'