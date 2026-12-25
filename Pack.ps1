# Release only the files listed here. Test the extracted copy before publishing.
[CmdletBinding()]
param([switch]$SelfTest)
$ErrorActionPreference='Stop'
Push-Location -LiteralPath $PSScriptRoot
try {
  $version=(Get-Content package.json -Raw -Encoding UTF8 | ConvertFrom-Json).version
  if ($version -notmatch '^[0-9]+\.[0-9]+\.[0-9]+$') {throw 'Expected a stable version'}
  $native=([xml](Get-Content native/PaperMint.csproj -Raw -Encoding UTF8)).Project.PropertyGroup[0].Version
  if ($native -ne $version -or (Get-Item release/PaperMint.exe).VersionInfo.ProductVersion.Split('+')[0] -ne $version) {throw 'Version mismatch'}
  $stage=Join-Path $PSScriptRoot ('build/pack-'+[Guid]::NewGuid().ToString('N'))
  $dist=Join-Path $PSScriptRoot 'dist'
  [IO.Directory]::CreateDirectory($dist) | Out-Null
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  foreach ($target in @('offline','win-x64')) {
    $dir=Join-Path $stage $target
    [IO.Directory]::CreateDirectory($dir) | Out-Null
    $files=[ordered]@{'README.txt'='docs/GettingStarted.md';'LICENSE.txt'='LICENSE';'PDF-LICENSES.txt'='build/PDF-LICENSES.txt'}
    if ($target -eq 'offline') {
      $files['PaperMint.html']='build/paper.html'
    } else {
      foreach ($item in @('PaperMint.exe','WebView2-LICENSE.txt','WebView2-NOTICE.txt','DOTNET-LICENSE.txt','DOTNET-NOTICES.txt')) {
        $files[$item]='release/'+$item
      }
    }
    foreach ($pair in $files.GetEnumerator()) {
      $src=Get-Item -LiteralPath $pair.Value
      if ($src.Length -lt 1 -or $src.LinkType) {throw "Invalid release input $src"}
      Copy-Item -LiteralPath $src.FullName -Destination (Join-Path $dir $pair.Key)
    }
    $file="PaperMint-v$version-$target.zip"
    $candidate=Join-Path $stage $file
    [IO.Compression.ZipFile]::CreateFromDirectory($dir,$candidate)
    $verify=Join-Path $stage ('verify-'+$target)
    [IO.Compression.ZipFile]::ExtractToDirectory($candidate,$verify)
    $actual=@(Get-ChildItem -LiteralPath $verify -Force | ForEach-Object {$_.Name})
    if (Compare-Object -ReferenceObject @($files.Keys) -DifferenceObject $actual) {throw 'Unexpected archive members'}
    foreach ($pair in $files.GetEnumerator()) {
      if ((Get-FileHash -LiteralPath $pair.Value).Hash -ne (Get-FileHash -LiteralPath (Join-Path $verify $pair.Key)).Hash) {throw "Mismatch $($pair.Key)"}
    }
    if ($SelfTest -and $target -eq 'win-x64') {
      $app=Start-Process -FilePath (Join-Path $verify 'PaperMint.exe') -ArgumentList '--self-test' -WorkingDirectory $verify -WindowStyle Hidden -PassThru
      if (!$app.WaitForExit(150000)) { $app.Kill(); throw 'Self-test timeout' }
      $pass=Join-Path $verify '_mint_verify/passed.json'
      if ($app.ExitCode -ne 0 -or !(Test-Path -LiteralPath $pass)) {
        $failure=Join-Path $verify '_mint_verify/failure.txt'
        if (Test-Path -LiteralPath $failure) {Get-Content -LiteralPath $failure -Encoding UTF8}
        throw "Self-test exit code $($app.ExitCode)"
      }
      $report=Get-Content -LiteralPath $pass -Raw -Encoding UTF8 | ConvertFrom-Json
      if (!$report.ok -or $report.jobs -ne 2 -or $report.booklet -ne 2 -or !$report.download) {throw 'Incomplete self-test'}
      Write-Output ('Self-test OK '+($report | ConvertTo-Json -Compress))
    }
    $zip=Join-Path $dist $file
    Copy-Item -LiteralPath $candidate -Destination $zip -Force
    $hash=(Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
    [IO.File]::WriteAllText("$zip.sha256","$hash  $file"+[Environment]::NewLine,[Text.Encoding]::ASCII)
    Write-Output "$file  $hash"
  }
} finally {Pop-Location}
