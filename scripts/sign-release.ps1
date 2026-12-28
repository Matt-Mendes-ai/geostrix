<#
TASKS.csv #777 — sign and publish a GeoStrix release with the Certum certificate held in SimplySign.

The Release workflow builds and tests everything on GitHub's runner from the tagged commit, then stops: it
uploads the unpacked app ("unpacked-app") and does NOT publish. This script, run on the maintainer's PC with
SimplySign Desktop connected:
  1. waits for that run and downloads the unpacked app (curl, resuming after every stall or drop - #812; if even
     that cannot finish, it shows the browser link and waits for the zip in Downloads),
  2. signs GeoStrix.exe and the Python engine's executables,
  3. packages the installer from that same app (TASKS.csv #4099: no portable zip any more) (electron-builder --prepackaged) and signs the
     installer, its uninstaller and its elevation helper (scripts/sign-win.cjs),
  4. checks every signature, writes SHA256SUMS.txt (latest.yml is written by electron-builder from the
     SIGNED installer, so the auto-updater's checksum matches what users download),
  5. after you confirm, creates the GitHub release, uploads (latest.yml last), publishes and verifies it,
  6. then (TASKS.csv #4092) attaches the Linux beta files - GeoStrix-<version>-linux-beta.AppImage and .deb, unsigned - from the Linux build's own
     run for the tag, and adds their lines to SHA256SUMS.txt. Only when every job of that run passed; otherwise one line says why and nothing else changes:
     the Windows release is already published and complete by then.

Usage (from the repository root, at the tagged commit):
  powershell -ExecutionPolicy Bypass -File scripts\sign-release.ps1              # tag = v<package.json version>
  powershell -ExecutionPolicy Bypass -File scripts\sign-release.ps1 -Tag v0.1.53
  ... -DryRun                       # sign and package, but do not touch GitHub
  ... -SkipLinux                    # leave the Linux beta files out
  ... -Yes                          # publish without asking (every check above still has to pass first)
  ... -UnpackedDir release\win-unpacked -DryRun   # test with a local build instead of the CI artifact

The private key never leaves SimplySign; this script never sees a password or one-time code.
#>
param(
  [string]$Tag = "",
  [string]$Thumbprint = "",
  [string]$UnpackedDir = "",
  [switch]$DryRun,
  [switch]$SkipLinux,  # TASKS.csv #4092 - do not look for or attach the Linux beta files
  [switch]$Yes  # TASKS.csv #780 — publish without the y/N prompt: "release" in chat is the go-ahead
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root
$repo = "Matt-Mendes-ai/geostrix"

# Windows PowerShell 5.1 with ErrorActionPreference Stop turns ANY stderr line of a native command into a fatal
# error - including "release not found" from a probe that is expected to fail (#778: the v0.1.53 run stopped there).
# Probes go through this.
function Probe([scriptblock]$cmd) {
  $old = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  try { $out = & $cmd 2>$null; return @{ ok = ($LASTEXITCODE -eq 0); out = $out } } finally { $ErrorActionPreference = $old }
}
# TASKS.csv #4098 — each step says when it started and how long the one before took, and the end the total, so a slow release shows which step
$script:runStart = Get-Date; $script:stepName = $null; $script:stepAt = $null
function Step-Took { if ($script:stepName) { Write-Host ("   ({0}: {1:hh\:mm\:ss})" -f $script:stepName, ((Get-Date) - $script:stepAt)) -ForegroundColor DarkGray } }
function Total-Took { Step-Took; Write-Host ("   (total {0:hh\:mm\:ss}, from {1:HH:mm:ss})" -f ((Get-Date) - $script:runStart), $script:runStart) -ForegroundColor DarkGray }
function Fail($msg) { Total-Took; Write-Host ""; Write-Host "STOPPED: $msg" -ForegroundColor Red; exit 1 }
function Step($msg) { Step-Took; $script:stepName = $msg; $script:stepAt = Get-Date; Write-Host ""; Write-Host ("== {0}  [{1:HH:mm:ss}]" -f $msg, $script:stepAt) -ForegroundColor Cyan }

# ---- version and tag: the installer's version comes from THIS checkout's package.json, so it must be the tag's
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
if (-not $Tag) { $Tag = "v$version" }
if ($Tag -ne "v$version") { Fail "package.json says $version but the tag is $Tag. Check out the tagged commit first (git checkout $Tag)." }
if (-not $UnpackedDir) {
  git rev-parse -q --verify "refs/tags/$Tag" | Out-Null
  if ($LASTEXITCODE -ne 0) { Fail "Tag $Tag does not exist locally (git fetch --tags)." }
  git diff --quiet $Tag -- package.json scripts/sign-win.cjs build
  if ($LASTEXITCODE -ne 0) { Fail "package.json, scripts/sign-win.cjs or build/ differ from $Tag. Run this at the tagged commit so the installer matches the release." }
}

# TASKS.csv #778 — fetch the CI's unpacked app: gh first, then the browser. On the maintainer's PC `gh run download`
# stalled twice for v0.1.53 (froze at 155 MB; then 0 bytes for minutes) while a browser download of the same
# artifact worked, so after a time limit the script prints the artifact's page and waits for the zip in Downloads,
# accepting it only at exactly the size GitHub reports.
# TASKS.csv #988 — the zip is the app the private key will sign, so it is checked against the SHA-256 digest GitHub
# records for the artifact (upload-artifact v4.6+; download-artifact checks the same field), not by its size alone:
# a different file of the same size in Downloads, or a corrupted download, is refused. An artifact without a digest
# (an older upload) is accepted by size, with a warning.
function Assert-ArtifactDigest($path, $a) {
  if ("$($a.digest)" -match '^sha256:([0-9a-fA-F]{64})$') {
    $want = $Matches[1].ToLower()
    $got = (Get-FileHash -Algorithm SHA256 -LiteralPath $path).Hash.ToLower()
    if ($got -ne $want) { Fail "$(Split-Path $path -Leaf) does not match the artifact GitHub built (SHA-256 $got, expected $want). It was not unpacked or signed. Delete it and run this again." }
    Write-Host "  SHA-256 matches the artifact's digest"
  } else {
    Write-Host "  GitHub reports no digest for this artifact: accepted by size only" -ForegroundColor Yellow
  }
}

# TASKS.csv #5941 - one GitHub artifact, in parts at once, every part resuming. v0.2.47: the sign-in key was read once at the start; GitHub renewed it 18 minutes
# in and refused the old one (401) from then on, which this script called "connection dropped?" and repeated for good at 222 of 330 MB. So each try reads the key again
# and says what GitHub answered. Four streams took 2.5 minutes for what one needed about 9 for. The key goes to curl on standard input: not on the command line, in a file or on
# the screen. The parts stay in $partsDir after a stop, for the next run. $true when $zipPath has every byte; the caller checks the digest.
function Get-ArtifactLink([string]$url) {
  $OutputEncoding = [Text.Encoding]::ASCII
  $token = ((Probe { gh auth token }).out | Out-String).Trim()
  if (-not $token) { return @{ link = $null; why = "the GitHub CLI gave no sign-in key (gh auth login)" } }
  $old = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  # In a UTF-8 console (GitHub's runner has one) Windows PowerShell puts a byte order mark before what it pipes, and curl then does not know the "header" line
  $in = $null; try { $in = [Console]::InputEncoding; if ($in.GetPreamble().Length) { [Console]::InputEncoding = New-Object Text.UTF8Encoding $false } else { $in = $null } } catch { $in = $null }
  try { $head = ('header = "Authorization: Bearer {0}"' -f $token) | & curl.exe -s -o NUL -D - --connect-timeout 30 --max-time 60 -K - -H "Accept: application/vnd.github+json" $url 2>$null } finally { $ErrorActionPreference = $old; $token = $null; if ($in) { [Console]::InputEncoding = $in } }
  # TASKS.csv #1133 - an empty or redirect-less reply (a dropped connection) is one failed try, not a crash
  $m = $head | Select-String -Pattern '(?i)^location:\s*(\S+)' | Select-Object -First 1
  if ($m) { return @{ link = $m.Matches[0].Groups[1].Value; why = "" } }
  $st = $head | Select-String -Pattern '^HTTP/\S+\s+(\d{3}.*)$' | Select-Object -Last 1
  if ($st) { return @{ link = $null; why = "GitHub answered $($st.Matches[0].Groups[1].Value.Trim())" } }
  return @{ link = $null; why = "no answer from GitHub" }
}

function Save-ArtifactZip($a, [string]$zipPath, [string]$partsDir, [string]$repo, [int]$minutes, [int]$parts = 4, [string]$apiBase = "https://api.github.com", [int]$pauseSeconds = 5) {
  [long]$size = $a.size_in_bytes
  if ($size -le 0) { return $false }
  New-Item -ItemType Directory -Force $partsDir | Out-Null
  [long]$step = [Math]::Ceiling($size / $parts)
  $list = @()
  for ($i = 0; $i -lt $parts; $i++) {
    [long]$from = $i * $step
    if ($from -ge $size) { break }
    [long]$to = [Math]::Min($size, $from + $step) - 1
    $list += @{ from = $from; to = $to; want = ($to - $from + 1); file = (Join-Path $partsDir "$parts-$i.part"); chunk = (Join-Path $partsDir "$parts-$i.new") }
  }
  $have = { param($p) if (Test-Path $p.file) { (Get-Item $p.file).Length } else { [long]0 } }
  $deadline = (Get-Date).AddMinutes($minutes)
  for ($try = 1; ; $try++) {
    foreach ($p in $list) { if ((& $have $p) -gt $p.want) { Remove-Item $p.file -Force } }
    $open = @($list | Where-Object { (& $have $_) -lt $_.want })
    if (-not $open.Count) { break }
    if ((Get-Date) -ge $deadline) { return $false }
    $l = Get-ArtifactLink "$apiBase/repos/$repo/actions/artifacts/$($a.id)/zip"
    if (-not $l.link) { Write-Host "  no download link: $($l.why) - retrying" }
    else {
      $running = @(foreach ($p in $open) {
        Remove-Item $p.chunk -Force -ErrorAction SilentlyContinue
        $x = Start-Process -FilePath "curl.exe" -NoNewWindow -PassThru -ArgumentList ('-s -f --connect-timeout 30 --speed-limit 20000 --speed-time 45 -r {0}-{1} -o "{2}" "{3}"' -f ($p.from + (& $have $p)), $p.to, $p.chunk, $l.link)
        $null = $x.Handle
        $x
      })
      foreach ($x in $running) { $x.WaitForExit() }
      foreach ($p in $open) {
        if (-not (Test-Path $p.chunk)) { continue }
        # a server that ignores the range sends the file from its start: longer than what is missing, so not added
        if ((Get-Item $p.chunk).Length -le ($p.want - (& $have $p))) {
          $in = [IO.File]::OpenRead($p.chunk); $out = [IO.File]::Open($p.file, [IO.FileMode]::Append)
          try { $in.CopyTo($out) } finally { $out.Dispose(); $in.Dispose() }
        }
        Remove-Item $p.chunk -Force
      }
    }
    [long]$now = 0
    foreach ($p in $list) { $now += (& $have $p) }
    Write-Host ("  {0}, try {1}: {2:N0} of {3:N0} bytes" -f $a.name, $try, $now, $size)
    if ($now -lt $size) { Start-Sleep -Seconds $pauseSeconds }
  }
  $out = [IO.File]::Create($zipPath)
  try { foreach ($p in $list) { $in = [IO.File]::OpenRead($p.file); try { $in.CopyTo($out) } finally { $in.Dispose() } } } finally { $out.Dispose() }
  Remove-Item $partsDir -Recurse -Force
  return ((Get-Item $zipPath).Length -eq $size)
}

function Get-UnpackedApp($runId, $dest, $repo, [int]$ghMinutes = 15, [int]$browserMinutes = 60) {
  $art = (Probe { gh api "repos/$repo/actions/runs/$runId/artifacts" }).out | Out-String | ConvertFrom-Json
  $a = $art.artifacts | Where-Object { $_.name -eq "unpacked-app" } | Select-Object -First 1
  if (-not $a) { Fail "Build $runId has no unpacked-app artifact." }
  if ($a.expired) { Fail "The unpacked-app artifact of build $runId has expired (kept 7 days): re-run the Release workflow." }
  # TASKS.csv #812 — "ur download almost always fails": gh run download is one stream with no resume, so a stall
  # meant waiting out the time limit and then the browser. Save-ArtifactZip (above) resumes instead (#5941).
  $zipPath = Join-Path (Split-Path $dest) "unpacked-app.zip"
  # TASKS.csv #5620 - the zip outlives a run that stopped at signing (SimplySign signed out: v0.2.40 fetched the same 329 MB twice, 23 minutes each).
  # Named by the artifact's id, used only at its size AND its SHA-256, checked again below before unpacking; removed once everything is signed.
  $script:keptZip = Join-Path (Split-Path (Split-Path $dest)) "unpacked-app-$($a.id).zip"
  if (Test-Path $script:keptZip) {
    if ("$($a.digest)" -match '^sha256:([0-9a-fA-F]{64})$' -and (Get-Item $script:keptZip).Length -eq $a.size_in_bytes -and (Get-FileHash -Algorithm SHA256 -LiteralPath $script:keptZip).Hash -eq $Matches[1]) {
      Move-Item $script:keptZip $zipPath -Force; Write-Host "  using the download kept from the last run"
    } else { Remove-Item $script:keptZip -Force }
  }
  if ((Test-Path $zipPath) -or (Save-ArtifactZip $a $zipPath "$($script:keptZip).parts" $repo ($ghMinutes * 3))) {
    Assert-ArtifactDigest $zipPath $a
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    try { [IO.Compression.ZipFile]::ExtractToDirectory($zipPath, $dest) } catch { Write-Host "  the zip did not unpack: $($_.Exception.Message)" }
    if (Test-Path (Join-Path $dest "GeoStrix.exe")) { Move-Item $zipPath $script:keptZip -Force; Write-Host "  downloaded (resumable)"; return }
  }
  if (Test-Path $dest) { Remove-Item $dest -Recurse -Force -ErrorAction SilentlyContinue }
  if (Test-Path $zipPath) { Remove-Item $zipPath -Force -ErrorAction SilentlyContinue }
  $page = "https://github.com/$repo/actions/runs/$runId/artifacts/$($a.id)"
  Write-Host ""
  Write-Host "The download did not complete in $($ghMinutes * 3) minutes, even resuming. Download it in your browser instead (signed in to GitHub):" -ForegroundColor Yellow
  Write-Host "  $page" -ForegroundColor Yellow
  Write-Host "  and leave unpacked-app.zip ($('{0:N0}' -f $a.size_in_bytes) bytes) in your Downloads folder - this script waits for it."
  $dl = Join-Path $env:USERPROFILE "Downloads"
  $deadline = (Get-Date).AddMinutes($browserMinutes)
  $zip = $null
  while ((Get-Date) -lt $deadline) {
    $zip = Get-ChildItem $dl -Filter "unpacked-app*.zip" -File -ErrorAction SilentlyContinue | Where-Object { $_.Length -eq $a.size_in_bytes } | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if ($zip) { break }
    Start-Sleep -Seconds 10
  }
  if (-not $zip) { Fail "No unpacked-app.zip of $('{0:N0}' -f $a.size_in_bytes) bytes appeared in $dl within $browserMinutes minutes." }
  Start-Sleep -Seconds 3  # let the browser finish closing the file
  Assert-ArtifactDigest $zip.FullName $a
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  [IO.Compression.ZipFile]::ExtractToDirectory($zip.FullName, $dest)
  Write-Host "  unpacked $($zip.Name) from Downloads ($('{0:N0}' -f $zip.Length) bytes, the artifact GitHub built)"
}

# TASKS.csv #4092 (Linux beta) - the AppImage and the .deb come from the Linux workflow's OWN run for this tag (.github/workflows/linux.yml, a separate run beside the
# Release one), so a Linux failure can never fail or delay the Windows release. They are not signed (Authenticode is Windows-only). This is called AFTER the Windows files are
# published (a dry run: before it stops): it waits for that run if it is still going, takes the files only when EVERY job of the run passed, checks each file against the
# checksums the run wrote, copies them into $files and adds their lines to SHA256SUMS.txt (LF line ends, so `sha256sum -c` reads it on Linux). It returns @{ ok; names } or
# @{ ok = $false; why }, and never stops the script.
function Save-ArtifactResumable([string]$runId, [string]$name, [string]$dest, [string]$repo, [int]$minutes = 45) {
  # TASKS.csv #4845 - an artifact by curl, resuming after a stall or drop (Save-ArtifactZip, #5941).
  # v0.2.25 and v0.2.26 shipped without their Linux files: gh run download, one stream with no resume, did not finish the ~600 MB artifact in
  # 15 minutes. $true when the artifact is unpacked into $dest (its digest checked when GitHub reports one); $false otherwise, and the caller
  # falls back to gh run download.
  $art = Probe { gh api "repos/$repo/actions/runs/$runId/artifacts" }
  if (-not $art.ok) { return $false }
  $a = (($art.out | Out-String) | ConvertFrom-Json).artifacts | Where-Object { $_.name -eq $name } | Select-Object -First 1
  if (-not $a -or $a.expired) { return $false }
  $zipPath = Join-Path (Split-Path $dest) "$name.zip"
  $old = $ErrorActionPreference; $ErrorActionPreference = "Continue"
  try {
    if (-not (Save-ArtifactZip $a $zipPath "$zipPath.parts" $repo $minutes)) { return $false }
    if ("$($a.digest)" -match '^sha256:([0-9a-fA-F]{64})$') {
      $want = $Matches[1].ToLower()
      if ((Get-FileHash -Algorithm SHA256 -LiteralPath $zipPath).Hash.ToLower() -ne $want) { Write-Host "  $name.zip does not match the artifact's digest" -ForegroundColor Yellow; Remove-Item $zipPath -Force; return $false }
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    New-Item -ItemType Directory -Force $dest | Out-Null
    try { [IO.Compression.ZipFile]::ExtractToDirectory($zipPath, $dest) } catch { Write-Host "  $name.zip did not unpack: $($_.Exception.Message)"; return $false }
    Remove-Item $zipPath -Force
    return $true
  } catch { Write-Host "  $name did not download: $($_.Exception.Message)"; return $false } finally { $ErrorActionPreference = $old }
}

function Get-LinuxBeta([string]$tag, [string]$files, [string]$repo, [string]$version, [int]$waitMinutes = 30) {
  $dest = Join-Path (Split-Path $files) "linux-beta"
  if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
  $t0 = Get-Date
  $run = $null
  while ($true) {
    $listed = (Probe { gh run list --repo $repo --workflow linux.yml --limit 30 --json databaseId,headBranch,event,status,conclusion }).out | Out-String
    $runs = @()
    # Windows PowerShell 5.1's ConvertFrom-Json emits a JSON array as ONE object, so @() alone gave a one-item list holding every run and
    # the filter below matched them all (v0.2.19 read 'success success failure ...'); piping through ForEach-Object enumerates the runs
    if ($listed.Trim()) { $runs = @(($listed | ConvertFrom-Json) | ForEach-Object { $_ }) }
    $run = $runs | Where-Object { $_.headBranch -eq $tag -and $_.event -eq "push" } | Select-Object -First 1
    $mins = ((Get-Date) - $t0).TotalMinutes
    if ($run -and $run.status -eq "completed") { break }
    if (-not $run -and $mins -gt 3) { return @{ ok = $false; why = "there is no Linux build run for $tag (linux.yml)" } }
    if ($mins -gt $waitMinutes) { return @{ ok = $false; why = "the Linux build of $tag was still running after $waitMinutes minutes" } }
    $state = "not started yet"
    if ($run) { $state = $run.status }
    Write-Host "  Linux build $state - checking again in 30 s"
    Start-Sleep -Seconds 30
  }
  if ($run.conclusion -ne "success") { return @{ ok = $false; why = "the Linux build of $tag ended '$($run.conclusion)' (https://github.com/$repo/actions/runs/$($run.databaseId))" } }
  Write-Host "  Linux build $($run.databaseId) succeeded; downloading its files"
  # TASKS.csv #4845 - resumable first; gh run download (one stream) only if that did not finish
  if (-not (Save-ArtifactResumable "$($run.databaseId)" "GeoStrix-linux-beta" $dest $repo 45)) {
    if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
    $dl = Start-Process -FilePath "gh" -ArgumentList @("run", "download", "$($run.databaseId)", "--repo", $repo, "--name", "GeoStrix-linux-beta", "--dir", $dest) -NoNewWindow -PassThru
    $null = $dl.Handle
    if (-not $dl.WaitForExit(30 * 60 * 1000)) { try { $dl.Kill() } catch { }; return @{ ok = $false; why = "the Linux files did not download (45 minutes resuming, then 30 minutes with gh run download)" } }
  }
  $sumsFile = Join-Path $dest "SHA256SUMS-linux.txt"
  if (-not (Test-Path $sumsFile)) { return @{ ok = $false; why = "the Linux build's artifact has no SHA256SUMS-linux.txt" } }
  $linuxLines = @(Get-Content $sumsFile | Where-Object { $_.Trim() })
  $names = @()
  foreach ($line in $linuxLines) {
    if ($line -match '^([0-9a-f]{64})  (GeoStrix-[0-9A-Za-z.-]+)$') {
      $want = $Matches[1]; $name = $Matches[2]
    } else { return @{ ok = $false; why = "a line of SHA256SUMS-linux.txt is not 'hash  name': $line" } }
    $f = Join-Path $dest $name
    if (-not (Test-Path $f)) { return @{ ok = $false; why = "the Linux artifact has no $name" } }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $f).Hash.ToLower() -ne $want) { return @{ ok = $false; why = "$name does not match its checksum (a bad download); not attached" } }
    $names += $name
  }
  foreach ($need in @("GeoStrix-$version-linux-beta.AppImage", "GeoStrix-$version-linux-beta.deb")) {
    if ($names -notcontains $need) { return @{ ok = $false; why = "the Linux artifact has no $need" } }
  }
  foreach ($n in $names) { Copy-Item (Join-Path $dest $n) (Join-Path $files $n) -Force }
  $sumsPath = Join-Path $files "SHA256SUMS.txt"
  $all = @(Get-Content $sumsPath | Where-Object { $_.Trim() -and $_ -notmatch 'linux-beta' }) + $linuxLines
  [IO.File]::WriteAllText($sumsPath, (($all -join "`n") + "`n"), [Text.Encoding]::ASCII)
  return @{ ok = $true; names = $names }
}

# ---- the certificate (SimplySign Desktop must be connected for its private key to appear)
Step "Certificate"
$certs = Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.HasPrivateKey -and $_.Issuer -like "*Certum Code Signing*" -and $_.NotAfter -gt (Get-Date) }
if ($Thumbprint) { $certs = $certs | Where-Object { $_.Thumbprint -eq $Thumbprint.ToUpper() } }
$cert = $certs | Sort-Object NotAfter -Descending | Select-Object -First 1
if (-not $cert) { Fail "No Certum code-signing certificate with its private key. Open SimplySign Desktop, log in with the mobile app's code, and run this again." }
Write-Host "Signing as: $($cert.Subject)"
Write-Host "Thumbprint: $($cert.Thumbprint), valid to $($cert.NotAfter.ToString('yyyy-MM-dd'))"
$env:GEOSTRIX_SIGN_SHA1 = $cert.Thumbprint

$sdk = Join-Path ${env:ProgramFiles(x86)} "Windows Kits\10\bin"
$signtool = Get-ChildItem $sdk -Recurse -Filter signtool.exe -ErrorAction SilentlyContinue | Where-Object { $_.FullName -match "\\x64\\" } | Sort-Object FullName | Select-Object -Last 1
if (-not $signtool) { Fail "signtool.exe not found: install the Windows SDK's signing tools." }

function Sign-File($path) {
  $s = Get-AuthenticodeSignature -LiteralPath $path
  if ($s.Status -eq "Valid" -and $s.SignerCertificate.Thumbprint -eq $cert.Thumbprint) { Write-Host "  already signed: $path"; return }
  & $signtool.FullName sign /sha1 $cert.Thumbprint /fd sha256 /tr http://time.certum.pl /td sha256 /d GeoStrix /du https://geostrix.com $path | Out-Null
  if ($LASTEXITCODE -ne 0) { Fail "signtool failed on $path (is SimplySign still connected?)" }
  Write-Host "  signed: $path"
}
function Assert-Signed($path) {
  $s = Get-AuthenticodeSignature -LiteralPath $path
  if ($s.Status -ne "Valid" -or $s.SignerCertificate.Thumbprint -ne $cert.Thumbprint -or -not $s.TimeStamperCertificate) {
    Fail "$path is not validly signed and timestamped with this certificate ($($s.Status): $($s.StatusMessage))"
  }
}

$work = Join-Path $env:TEMP "geostrix-sign\$Tag"
if (Test-Path $work) { Remove-Item $work -Recurse -Force }
New-Item -ItemType Directory -Force $work | Out-Null
$app = Join-Path $work "win-unpacked"

# ---- the app GitHub built (or a local one for a dry run)
if ($UnpackedDir) {
  Step "Using the local app in $UnpackedDir (test only)"
  if (-not $DryRun) { Fail "-UnpackedDir is for testing: add -DryRun. Published releases are built by GitHub." }
  Copy-Item (Resolve-Path $UnpackedDir) $app -Recurse
} else {
  Step "Waiting for GitHub's Release build of $Tag"
  if (-not (Probe { gh auth status }).ok) { Fail "The GitHub CLI is not logged in (gh auth login)." }
  $probe = Probe { gh release view $Tag --repo $repo --json isDraft }
  if ($probe.ok -and -not (($probe.out | Out-String) | ConvertFrom-Json).isDraft) { Fail "$Tag is already published on GitHub. Nothing to do." }
  $run = $null
  for ($i = 0; $i -lt 120; $i++) {
    $runs = gh run list --repo $repo --workflow release.yml --limit 30 --json databaseId,headBranch,event,status,conclusion | ConvertFrom-Json
    $run = $runs | Where-Object { $_.headBranch -eq $Tag -and $_.event -eq "push" } | Select-Object -First 1
    if ($run -and $run.status -eq "completed") { break }
    $state = "not started yet"
    if ($run) { $state = $run.status }
    Write-Host "  build $state - checking again in 30 s"
    Start-Sleep -Seconds 30
  }
  if (-not $run -or $run.status -ne "completed") { Fail "The Release build of $Tag did not finish within an hour." }
  if ($run.conclusion -ne "success") { Fail "The Release build of $Tag ended '$($run.conclusion)' - see https://github.com/$repo/actions/runs/$($run.databaseId). Not signing a build that failed its tests." }
  Write-Host "Build $($run.databaseId) succeeded; downloading the unpacked app"
  Get-UnpackedApp $run.databaseId $app $repo
}
$exe = Join-Path $app "GeoStrix.exe"
if (-not (Test-Path $exe)) { Fail "The app has no GeoStrix.exe." }
$appVersion = (Get-Item $exe).VersionInfo.ProductVersion
if ($appVersion -notlike "$version*") { Fail "GeoStrix.exe is version $appVersion, expected $version." }

# ---- sign what is inside, then package and sign the installer
Step "Signing GeoStrix.exe and the Python engine"
Sign-File $exe
$engine = @(Get-ChildItem (Join-Path $app "resources\python-sidecar") -Recurse -Filter *.exe)
if ($engine.Count -eq 0) { Fail "The app has no Python engine executable." }
foreach ($f in $engine) { Sign-File $f.FullName }
# TASKS.csv #3925 — the AI-app bridge script (resources\mcp-bridge.ps1): signed like the executables, so a changed copy is told apart
if (-not (Test-Path (Join-Path $app "resources\mcp-bridge.ps1"))) { Fail "The app has no resources\mcp-bridge.ps1." }
Sign-File (Join-Path $app "resources\mcp-bridge.ps1")

Step "Packaging and signing the installer"
$out = Join-Path $work "out"
npx electron-builder --prepackaged $app --win nsis --publish never "-c.win.signtoolOptions.sign=./scripts/sign-win.cjs" "-c.directories.output=$out"
if ($LASTEXITCODE -ne 0) { Fail "electron-builder failed." }

Step "Checking signatures and collecting the release files"
$files = Join-Path $work "release-files"
New-Item -ItemType Directory -Force $files | Out-Null
Get-ChildItem $out -File | Where-Object { ($_.Name -like "GeoStrix*" -and $_.Name -match "\.(exe|blockmap)$") -or $_.Name -eq "latest.yml" } | ForEach-Object { Copy-Item $_.FullName (Join-Path $files ($_.Name -replace " ", "-")) }
$installer = Get-ChildItem $files -Filter "GeoStrix-Setup-$version.exe" | Select-Object -First 1
if (-not $installer) { Fail "No installer was built." }
foreach ($required in @("GeoStrix-Setup-$version.exe.blockmap", "latest.yml")) {
  if (-not (Test-Path (Join-Path $files $required))) { Fail "Missing $required." }
}
Assert-Signed $exe
foreach ($f in $engine) { Assert-Signed $f.FullName }
Assert-Signed $installer.FullName
if ($script:keptZip -and (Test-Path $script:keptZip)) { Remove-Item $script:keptZip -Force } # TASKS.csv #5620
$latest = Get-Content (Join-Path $files "latest.yml") -Raw
$declared = [regex]::Match($latest, "size:\s*(\d+)").Groups[1].Value
$sha = [Convert]::ToBase64String([Security.Cryptography.SHA512]::Create().ComputeHash([IO.File]::ReadAllBytes($installer.FullName)))
if ($declared -ne [string]$installer.Length -or $latest -notmatch [regex]::Escape($sha)) { Fail "latest.yml does not describe the signed installer - the auto-updater would reject it." }
$sums = Get-ChildItem $files -File | Where-Object { $_.Name -match "\.exe$" } | ForEach-Object { "$((Get-FileHash $_.FullName -Algorithm SHA256).Hash.ToLower())  $($_.Name)" }
$sums | Set-Content -Path (Join-Path $files "SHA256SUMS.txt") -Encoding ascii
Get-ChildItem $files | ForEach-Object { Write-Host ("  {0,12:N0}  {1}" -f $_.Length, $_.Name) }
Write-Host "All signatures valid and timestamped; latest.yml matches the signed installer."

# TASKS.csv #4092 - a dry run of a real tag also fetches and checks the Linux beta files (not uploaded), so the whole path is proved before the release
if ($DryRun -and -not $UnpackedDir -and -not $SkipLinux) {
  Step "Linux beta files (dry run: fetched and checked, not uploaded)"
  $lx = Get-LinuxBeta $Tag $files $repo $version
  if ($lx.ok) { Write-Host "  Linux files ready: $($lx.names -join ', ')" } else { Write-Host "  The Linux beta files would NOT be attached: $($lx.why)" -ForegroundColor Yellow }
}
if ($DryRun) { Write-Host ""; Write-Host "Dry run: nothing was uploaded. Files are in $files" -ForegroundColor Green; exit 0 }

# ---- publish
Step "Publish $Tag"
if ($Yes) {
  Write-Host "Publishing without asking (-Yes): every signature and latest.yml check above passed."
} else {
  $answer = Read-Host "Upload these files and publish $Tag on GitHub now? (y/N)"
  if ($answer -ne "y") { Write-Host "Not published. Files are in $files"; exit 0 }
}
# TASKS.csv #3916 — the separators arrived on GitHub as "Â·": Windows PowerShell 5.1 reads this BOM-less script as ANSI, and a command-line
# argument is re-encoded again. The dot is built from its code point (the source stays ASCII here), and gh reads the notes from a UTF-8 file.
$dot = [char]0x00B7
$notes = "Download **GeoStrix-Setup-$version.exe** below (Windows 10 / 11, 64-bit). No administrator rights? Choose 'Only for me' when installing. Signed by Open Source Developer Matheus Mendes de Albuquerque (Certum). Checksums: SHA256SUMS.txt.`n`n[Code signing policy](https://github.com/$repo/blob/master/CODE_SIGNING.md) $dot [Privacy policy](https://geostrix.com/privacy) $dot [geostrix.com](https://geostrix.com)"
if (-not (Probe { gh release view $Tag --repo $repo }).ok) {
  $notesFile = Join-Path $work "release-notes.md"
  [System.IO.File]::WriteAllText($notesFile, $notes, (New-Object System.Text.UTF8Encoding $false))  # UTF-8 without a BOM
  gh release create $Tag --repo $repo --title $Tag --notes-file $notesFile --draft --verify-tag
  if ($LASTEXITCODE -ne 0) { Fail "Could not create the release." }
}
$upload = Get-ChildItem $files -File | Where-Object { $_.Name -ne "latest.yml" } | ForEach-Object { $_.FullName }
gh release upload $Tag $upload --repo $repo --clobber
if ($LASTEXITCODE -ne 0) { Fail "Upload failed; the release is still a draft." }
gh release upload $Tag (Join-Path $files "latest.yml") --repo $repo --clobber  # last: the updater must find the installer it names
if ($LASTEXITCODE -ne 0) { Fail "Uploading latest.yml failed; the release is still a draft." }
gh release edit $Tag --repo $repo --draft=false --latest
if ($LASTEXITCODE -ne 0) { Fail "Could not publish the draft." }

$check = gh release view $Tag --repo $repo --json isDraft,assets | ConvertFrom-Json
$attached = ($check.assets | Where-Object { $_.name -eq $installer.Name }).size
if ($check.isDraft -or $attached -ne $installer.Length -or -not ($check.assets | Where-Object { $_.name -eq "latest.yml" })) { Fail "The published release does not look complete - check https://github.com/$repo/releases/tag/$Tag" }
Total-Took # #4098
Write-Host ""
Write-Host "Published https://github.com/$repo/releases/tag/$Tag (signed)." -ForegroundColor Green

# TASKS.csv #4092 - the Linux beta files, AFTER the Windows release is out and verified: whatever happens here, that release is already complete
if (-not $SkipLinux) {
  $script:stepName = $null # the Publish step's time was printed with the total above
  Step "Linux beta files"
  try {
    $lx = Get-LinuxBeta $Tag $files $repo $version
    if (-not $lx.ok) {
      Write-Host "  The Linux beta files were NOT attached to ${Tag}: $($lx.why)" -ForegroundColor Yellow
      Write-Host "  The Windows release above is published and complete. (To attach them later: gh release upload $Tag <the two files> --repo $repo)"
    } else {
      $up = @($lx.names | ForEach-Object { Join-Path $files $_ }) + (Join-Path $files "SHA256SUMS.txt")
      gh release upload $Tag $up --repo $repo --clobber
      if ($LASTEXITCODE -ne 0) { Write-Host "  Uploading the Linux files failed; the Windows release is not affected." -ForegroundColor Yellow }
      else {
        $have = @((gh release view $Tag --repo $repo --json assets | ConvertFrom-Json).assets | ForEach-Object { $_.name })
        $missing = @($lx.names | Where-Object { $have -notcontains $_ })
        if ($missing.Count) { Write-Host "  Not on the release after the upload: $($missing -join ', ')" -ForegroundColor Yellow }
        else {
          Write-Host "  Attached (unsigned): $($lx.names -join ', '); SHA256SUMS.txt now lists them too." -ForegroundColor Green
          # the release notes get one Linux paragraph, only now that the Linux files are really there; the notes as they stand (they may have been edited) are read back and kept
          $linuxNote = ('**Linux beta:** on Ubuntu or Debian, download **GeoStrix-{0}-linux-beta.deb** and install it with `sudo apt install ./GeoStrix-{0}-linux-beta.deb`. It is the recommended Linux download: its Chromium sandbox works on Ubuntu 22.04 and 24.04. **GeoStrix-{0}-linux-beta.AppImage** is for other distributions: it needs libfuse2 (libfuse2t64 on Ubuntu 24.04), and where the system limits user namespaces, such as a stock Ubuntu 24.04, it runs WITHOUT the Chromium sandbox. The Linux files are not signed, and Linux has no automatic updates yet: download new versions from this page. Checksums: SHA256SUMS.txt.' -f $version)
          $body = [string](gh release view $Tag --repo $repo --json body | ConvertFrom-Json).body
          if ($LASTEXITCODE -eq 0 -and $body -notmatch 'Linux beta') {
            $notesFile2 = Join-Path $work "release-notes-linux.md"
            [System.IO.File]::WriteAllText($notesFile2, ($body.TrimEnd() + "`n`n" + $linuxNote), (New-Object System.Text.UTF8Encoding $false))
            gh release edit $Tag --repo $repo --notes-file $notesFile2
            if ($LASTEXITCODE -ne 0) { Write-Host "  The release notes were not updated with the Linux paragraph; the files are attached." -ForegroundColor Yellow }
          }
        }
      }
    }
  } catch { Write-Host "  The Linux beta step failed (the Windows release is not affected): $($_.Exception.Message)" -ForegroundColor Yellow }
  Total-Took # the Linux step's own time, and the total with it; the Windows release's total is the line above
}
