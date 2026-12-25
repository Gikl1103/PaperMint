[CmdletBinding()]
param(
 [string] $WebViewSDK,
 [switch] $BrowserTest,
 [switch] $Install
)
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
 if ($Install) {
  & npm.cmd ci --ignore-scripts --omit=optional --no-audit --no-fund
  if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
 }
 foreach ($file in @('paper/build.cjs','tests/paper.cjs','tests/layout.cjs')) {
  & node $file
  if ($LASTEXITCODE -ne 0) { throw "Failed $file" }
 }
 if ($BrowserTest) {
  & node tests/edge.cjs
  if ($LASTEXITCODE -ne 0) { throw 'Browser tests failed.' }
 }
 $parameters = @('publish','native/PaperMint.csproj','-c','Release','-o','release','-p:UseSharedCompilation=false')
 if ($WebViewSDK) {
  $parameters += '-p:WebViewSDK=' + (Resolve-Path -LiteralPath $WebViewSDK).Path
  $parameters += @('--configfile','native/NuGet.Offline.Config')
 } else {
  $parameters += @('--configfile','native/NuGet.Config')
 }
 & dotnet @parameters
 if ($LASTEXITCODE -ne 0) { throw 'dotnet publish failed.' }
 Copy-Item -LiteralPath 'build/PDF-LICENSES.txt' -Destination 'release' -Force
 $base = $WebViewSDK
 if (-not $base) {
  $pack = $env:NUGET_PACKAGES
  if (-not $pack) { $pack = Join-Path $HOME '.nuget/packages' }
  $base = Join-Path $pack 'microsoft.web.webview2/1.0.3179.45'
 }
 foreach ($legal in @('LICENSE.txt','NOTICE.txt')) {
  Copy-Item -LiteralPath (Join-Path $base $legal) -Destination (Join-Path 'release' ('WebView2-'+$legal)) -Force
 }
 $sdkHome=Split-Path -Parent (Get-Command dotnet.exe -ErrorAction Stop).Source
 Copy-Item -LiteralPath (Join-Path $sdkHome 'LICENSE.txt') -Destination 'release/DOTNET-LICENSE.txt' -Force
 Copy-Item -LiteralPath (Join-Path $sdkHome 'ThirdPartyNotices.txt') -Destination 'release/DOTNET-NOTICES.txt' -Force
 Get-ChildItem -LiteralPath 'release' | Select-Object Name,Length
} finally { Pop-Location }
