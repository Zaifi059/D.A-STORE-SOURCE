# External smoke test for https://dastore.online:5468 (no SSH)
$Base = "https://dastore.online:5468"
$AnonCandidates = @("local-postgres-docker", "docker-deploy-placeholder")

$Routes = @(
  "/",
  "/shop",
  "/customize",
  "/new-arrivals",
  "/collections",
  "/favorites",
  "/cart",
  "/account",
  "/about",
  "/contact",
  "/install",
  "/login",
  "/checkout",
  "/dashboard",
  "/pos",
  "/admin",
  "/admin?tab=orders",
  "/admin?tab=storefront",
  "/admin/customizations",
  "/payments",
  "/operations/suppliers",
  "/operations/stores",
  "/operations/promotions",
  "/operations/pricing",
  "/operations/staff",
  "/operations/purchasing",
  "/tools/reports",
  "/tools/integrations",
  "/tools/settings",
  "/tools/marketplaces",
  "/tools/mobile",
  "/api/health",
  "/api/auth/v1/health"
)

function Get-Status($url) {
  try {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 30
    return [int]$r.StatusCode
  } catch {
    if ($_.Exception.Response) { return [int]$_.Exception.Response.StatusCode }
    return -1
  }
}

Write-Host "=== SPA / API routes ===" 
$bad = @()
foreach ($p in $Routes) {
  $code = Get-Status "$Base$p"
  $mark = if ($code -ge 200 -and $code -lt 400) { "OK" } else { "FAIL" }
  Write-Host ("{0,-45} {1,4} {2}" -f $p, $code, $mark)
  if ($mark -eq "FAIL") { $bad += $p }
}

Write-Host "`n=== Storage API (must be 200 after latest deploy) ==="
foreach ($p in @("/api/storage/v1/bucket")) {
  $code = Get-Status "$Base$p"
  Write-Host "$p -> $code"
}

Write-Host "`n=== PostgREST (products) ==="
foreach ($anon in $AnonCandidates) {
  $h = @{
    apikey        = $anon
    Authorization = "Bearer $anon"
  }
  try {
    $r = Invoke-WebRequest -Uri "$Base/api/rest/v1/products?select=id&limit=1" -Headers $h -UseBasicParsing -TimeoutSec 30
    Write-Host "anon=$anon -> $($r.StatusCode) len=$($r.Content.Length)"
  } catch {
    $c = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { -1 }
    Write-Host "anon=$anon -> $c"
  }
}

Write-Host "`n=== Admin auth + profiles ==="
$adminEmail = $env:DEPLOY_ADMIN_EMAIL; if (-not $adminEmail) { $adminEmail = "admin@dastore.online" }
$adminPassword = $env:DEPLOY_ADMIN_PASSWORD; if (-not $adminPassword) { throw "Set DEPLOY_ADMIN_PASSWORD for admin API checks" }
$loginBody = @{ email = $adminEmail; password = $adminPassword } | ConvertTo-Json
try {
  $auth = Invoke-RestMethod -Uri "$Base/api/auth/v1/token?grant_type=password" -Method Post -Body $loginBody -ContentType "application/json" -TimeoutSec 30
  $tok = $auth.access_token
  Write-Host "login OK token_len=$($tok.Length)"
  foreach ($anon in $AnonCandidates) {
    $h = @{ apikey = $anon; Authorization = "Bearer $tok" }
    try {
      $prof = Invoke-WebRequest -Uri "$Base/api/rest/v1/profiles?select=role,full_name&limit=1" -Headers $h -UseBasicParsing -TimeoutSec 30
      Write-Host "profiles anon=$anon -> $($prof.StatusCode) $($prof.Content.Substring(0, [Math]::Min(120, $prof.Content.Length)))"
    } catch {
      $c = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { -1 }
      Write-Host "profiles anon=$anon -> $c"
    }
  }
  $rpcTables = @(
    "/api/rest/v1/rpc/get_customer_summary",
    "/api/rest/v1/business_settings?select=id&limit=1",
    "/api/rest/v1/suppliers?select=id&limit=1",
    "/api/rest/v1/customers?select=id&limit=1",
    "/api/rest/v1/purchase_orders?select=id&limit=1",
    "/api/rest/v1/orders?select=id&limit=1"
  )
  Write-Host "`n=== Authenticated REST samples ==="
  foreach ($path in $rpcTables) {
    $h = @{ apikey = "local-postgres-docker"; Authorization = "Bearer $tok" }
    try {
      if ($path -match "rpc") {
        $r = Invoke-WebRequest -Uri "$Base$path" -Method Post -Headers $h -Body "{}" -ContentType "application/json" -UseBasicParsing -TimeoutSec 30
      } else {
        $r = Invoke-WebRequest -Uri "$Base$path" -Headers $h -UseBasicParsing -TimeoutSec 30
      }
      Write-Host "$path -> $($r.StatusCode)"
    } catch {
      $c = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { -1 }
      Write-Host "$path -> $c"
    }
  }
} catch {
  Write-Host "login FAILED: $($_.Exception.Message)"
}

Write-Host "`n=== Bundle markers (deployed frontend) ==="
try {
  $html = (Invoke-WebRequest -Uri "$Base/pos" -UseBasicParsing -TimeoutSec 30).Content
  if ($html -match '/assets/index-([^"]+)\.js') {
    $js = $Matches[1]
    $jsUrl = "$Base/assets/index-$js.js"
    $bundle = Invoke-WebRequest -Uri $jsUrl -UseBasicParsing -TimeoutSec 60
    $text = $bundle.Content
    $hasReceipt = $text -match "computeReceiptCoverage|loadPosReceipt"
    $hasVariant = $text -match "variantStock|adjust_variant_stock"
    Write-Host "index-$js.js size=$($text.Length) receipt_fix=$hasReceipt variant_ui=$hasVariant"
  }
} catch {
  Write-Host "bundle check failed: $($_.Exception.Message)"
}

if ($bad.Count) { Write-Host "`nROUTE FAILURES: $($bad -join ', ')"; exit 1 }
exit 0