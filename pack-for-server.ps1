# Create a zip archive for upload to a server (excludes node_modules, dumps, optional flaws report).
param(
    [string]$OutPath = "",
    [switch]$IncludeFlawsReport
)

$ErrorActionPreference = 'Stop'
$Root = $PSScriptRoot
$Name = "da-store-deploy-$(Get-Date -Format 'yyyyMMdd')"
if (-not $OutPath) { $OutPath = Join-Path (Split-Path $Root -Parent) "$Name.zip" }

$exclude = @(
    'node_modules', 'dist', '.git', '.env', '.cursor', 'agent-transcripts', 'coverage'
)
if (-not $IncludeFlawsReport) { $exclude += 'STORE_FLAWS_REPORT.txt' }

$staging = Join-Path $env:TEMP "da-store-pack-$(Get-Random)"
New-Item -ItemType Directory -Path $staging -Force | Out-Null
try {
    robocopy $Root $staging /MIR /XD node_modules dist .git .cursor agent-transcripts coverage `
        /XF .env *.dump *.sql.gz /NFL /NDL /NJH /NJS | Out-Null
    if (-not $IncludeFlawsReport) {
        Remove-Item (Join-Path $staging 'STORE_FLAWS_REPORT.txt') -ErrorAction SilentlyContinue
    }
    if (Test-Path $OutPath) { Remove-Item $OutPath -Force }
    Compress-Archive -Path (Join-Path $staging '*') -DestinationPath $OutPath -CompressionLevel Optimal
    Write-Host "Created: $OutPath"
    Write-Host 'Upload to server, extract, copy .env.docker.example to .env, run ./setup-first-deploy.sh'
}
finally {
    Remove-Item $staging -Recurse -Force -ErrorAction SilentlyContinue
}