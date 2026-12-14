# TASKS.csv #4092 - runs scripts/sign-release.ps1 Get-LinuxBeta against a fake gh (a .cmd in a temp folder): success, a failed run, a bad checksum, a missing .deb, another version, a run still going. Used by test/linuxBuild4092.test.mjs (Windows only).
param([string]$Repo)
$ErrorActionPreference = "Stop"
$src = Get-Content (Join-Path $Repo "scripts\sign-release.ps1") -Raw
$probeText = [regex]::Match($src, '(?s)function Probe\(\[scriptblock\]\$cmd\) \{.*?\r?\n\}\r?\n').Value
$fnText = [regex]::Match($src, '(?s)function Get-LinuxBeta\(.*?\r?\n\}\r?\n').Value
# TASKS.csv #4845 - the resumable download Get-LinuxBeta tries first; the fake gh answers no 'api' call, so it returns $false and gh run download is used
$saveText = [regex]::Match($src, '(?s)function Save-ArtifactResumable\(.*?\r?\n\}\r?\n').Value
if (-not $probeText -or -not $fnText -or -not $saveText) { throw "could not extract the functions" }
Invoke-Expression $probeText
Invoke-Expression $saveText
Invoke-Expression $fnText

$root = Join-Path $env:TEMP ("lxbeta-" + [guid]::NewGuid().ToString("N").Substring(0, 8))
New-Item -ItemType Directory -Force "$root\bin", "$root\fix", "$root\work\release-files" | Out-Null
@'
@echo off
if "%2"=="list" ( type "%FAKE_LIST%" & exit /b 0 )
if "%2"=="download" ( xcopy /e /i /y /q "%FAKE_FIX%" "%~9" >nul & exit /b 0 )
exit /b 1
'@ | Set-Content "$root\bin\gh.cmd" -Encoding ascii
$env:PATH = "$root\bin;$env:PATH"
$env:FAKE_FIX = "$root\fix"
$env:FAKE_LIST = "$root\list.json"

function Make-Fixture([string]$ver, [switch]$BadHash, [switch]$NoDeb) {
  Remove-Item "$root\fix\*" -Force -ErrorAction SilentlyContinue
  [IO.File]::WriteAllText("$root\fix\GeoStrix-$ver-linux-beta.AppImage", "appimage bytes")
  if (-not $NoDeb) { [IO.File]::WriteAllText("$root\fix\GeoStrix-$ver-linux-beta.deb", "deb bytes") }
  $lines = @()
  foreach ($n in (Get-ChildItem "$root\fix" -File | ForEach-Object Name)) {
    $h = (Get-FileHash "$root\fix\$n" -Algorithm SHA256).Hash.ToLower()
    if ($BadHash) { $h = "0" * 64 }
    $lines += "$h  $n"
  }
  [IO.File]::WriteAllText("$root\fix\SHA256SUMS-linux.txt", (($lines -join "`n") + "`n"))
}
function Make-Files { Remove-Item "$root\work\release-files\*" -Force -Recurse -ErrorAction SilentlyContinue; "abc123  GeoStrix-Setup-1.2.3.exe`r`n" | Set-Content "$root\work\release-files\SHA256SUMS.txt" -Encoding ascii -NoNewline }
function Set-List($conclusion, $status = "completed") { "[{`"databaseId`":99,`"headBranch`":`"v1.2.3`",`"event`":`"push`",`"status`":`"$status`",`"conclusion`":`"$conclusion`"}]" | Set-Content "$root\list.json" -Encoding ascii }
$files = "$root\work\release-files"
$fail = 0
function Expect($name, $cond) { if ($cond) { Write-Host "PASS $name" } else { Write-Host "FAIL $name"; $script:fail++ } }

Set-List "success"; Make-Fixture "1.2.3"; Make-Files
$r = Get-LinuxBeta "v1.2.3" $files "o/r" "1.2.3" 1
Expect "success: ok" ($r.ok -eq $true)
Expect "success: both files copied" ((Test-Path "$files\GeoStrix-1.2.3-linux-beta.AppImage") -and (Test-Path "$files\GeoStrix-1.2.3-linux-beta.deb"))
$sums = [IO.File]::ReadAllText("$files\SHA256SUMS.txt")
Expect "success: sums keep the Windows line and add two Linux lines, LF only" (($sums -match "GeoStrix-Setup-1.2.3.exe") -and ($sums -match "linux-beta.AppImage") -and ($sums -match "linux-beta.deb") -and ($sums -notmatch "`r"))
Write-Host ($sums.Trim())

Set-List "failure"; Make-Files
$r = Get-LinuxBeta "v1.2.3" $files "o/r" "1.2.3" 1
Expect "a failed run: not ok, says why, copies nothing" (($r.ok -eq $false) -and ($r.why -match "ended 'failure'") -and -not (Test-Path "$files\GeoStrix-1.2.3-linux-beta.deb"))
Write-Host "  why: $($r.why)"

Set-List "success"; Make-Fixture "1.2.3" -BadHash; Make-Files
$r = Get-LinuxBeta "v1.2.3" $files "o/r" "1.2.3" 1
Expect "a file that does not match its checksum is refused" (($r.ok -eq $false) -and ($r.why -match "does not match") -and -not (Test-Path "$files\GeoStrix-1.2.3-linux-beta.AppImage"))

Set-List "success"; Make-Fixture "1.2.3" -NoDeb; Make-Files
$r = Get-LinuxBeta "v1.2.3" $files "o/r" "1.2.3" 1
Expect "a missing .deb is refused" (($r.ok -eq $false) -and ($r.why -match "\.deb"))

Set-List "success"; Make-Fixture "9.9.9"; Make-Files
$r = Get-LinuxBeta "v1.2.3" $files "o/r" "1.2.3" 1
Expect "files of another version are refused" (($r.ok -eq $false) -and ($r.why -match "1\.2\.3-linux-beta"))

Set-List "" "in_progress"; Make-Files
$t = Get-Date
$r = Get-LinuxBeta "v1.2.3" $files "o/r" "1.2.3" 0
Expect "a run still going past the wait limit: not ok, one answer" (($r.ok -eq $false) -and ($r.why -match "still running"))

Remove-Item $root -Recurse -Force
if ($fail) { Write-Host "$fail FAILED"; exit 1 } else { Write-Host "all passed" }
