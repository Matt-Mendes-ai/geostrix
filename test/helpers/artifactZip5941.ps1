# TASKS.csv #5941 - runs scripts/sign-release.ps1 Save-ArtifactZip against the test's own server and a fake gh that prints the key in a file. Used by test/signDownload5941.test.mjs (Windows only).
param([string]$Repo, [string]$Dir, [string]$Api, [long]$Size, [int]$Minutes = 1, [switch]$Utf8)
$ErrorActionPreference = "Stop"
$src = Get-Content (Join-Path $Repo "scripts\sign-release.ps1") -Raw
foreach ($head in 'function Probe\(\[scriptblock\]\$cmd\) \{', 'function Get-ArtifactLink\(', 'function Save-ArtifactZip\(') {
  $text = [regex]::Match($src, "(?s)$head.*?\r?\n\}\r?\n").Value
  if (-not $text) { throw "could not extract $head" }
  Invoke-Expression $text
}
$env:PATH = "$Dir\bin;$env:PATH"
if ($Utf8) { [Console]::InputEncoding = [Text.Encoding]::UTF8 } # a console like the one of GitHub's runner: what is piped starts with a byte order mark
$ok = Save-ArtifactZip @{ id = 7; name = "unpacked-app"; size_in_bytes = $Size } "$Dir\out.zip" "$Dir\parts" "o/r" $Minutes 4 $Api 0
Write-Host "RESULT $ok"
