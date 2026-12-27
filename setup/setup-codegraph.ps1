<#
.SYNOPSIS
  Clones every repo of knowledge-bank/cita-ct-source and builds a codegraph index in each.

.DESCRIPTION
  1. Checks Node.js, npm and git.
  2. Installs codegraph (npm package @colbymchenry/codegraph) when it is missing.
  3. Clones each repo into knowledge-bank/cita-ct-source/<repo>. A repo that already exists
     is not touched, unless -Pull is given (fast-forward only).
  4. Runs `codegraph init -y` in each repo (or `codegraph sync` when already indexed).
  5. Prints a summary table.

  Nothing is written outside this knowledge base, and no credentials are stored by this
  script. Git asks for your Bitbucket login the usual way (credential manager or PAT).
  Source code stays read-only for Kiro: this script is the only thing that changes it.

.PARAMETER Root
  Folder that holds the repos. Default: ..\knowledge-bank\cita-ct-source (next to this script).

.PARAMETER BaseUrl
  Git server base URL. Default: https://source.app.pconnect.biz/scm/cde

.PARAMETER Only
  Run for these repos only, for example: -Only ayo-cita-backend,ayo-cita

.PARAMETER Pull
  Fast-forward existing clones (git pull --ff-only) before indexing.

.PARAMETER SkipClone
  Do not clone or pull. Only install codegraph and index the repos that already exist.

.PARAMETER Reindex
  Rebuild the index from scratch (codegraph index) instead of init or sync.

.EXAMPLE
  .\setup-codegraph.ps1

.EXAMPLE
  .\setup-codegraph.ps1 -Only ayo-cita-backend -Pull

.EXAMPLE
  .\setup-codegraph.ps1 -SkipClone -Reindex
#>
[CmdletBinding()]
param(
  [string]$Root = (Join-Path $PSScriptRoot '..\knowledge-bank\cita-ct-source'),
  [string]$BaseUrl = 'https://source.app.pconnect.biz/scm/cde',
  [string[]]$Only,
  [switch]$Pull,
  [switch]$SkipClone,
  [switch]$Reindex
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'

# Repo name -> branch to check out. $null means the server's default branch.
# ayo-cita is worked on from 'development'; the others use their default (master).
$Repos = [ordered]@{
  'ayo-cita'               = 'development'
  'ayo-cita-backend'       = $null
  'ayo-control-tower-exim' = $null
  'ayo-control-tower-go'   = $null
  'ayo-lambda-all'         = $null
  'ayo-principal'          = $null
  'ayo-principal-react'    = $null
  'ayo-trans-service'      = $null
  'ayo-trans-service-v2'   = $null
}

$CodegraphPackage = '@colbymchenry/codegraph'

function Write-Step([string]$Message) { Write-Host "`n== $Message" -ForegroundColor Cyan }
function Write-Ok([string]$Message)   { Write-Host "   OK    $Message" -ForegroundColor Green }
function Write-Warn([string]$Message) { Write-Host "   WARN  $Message" -ForegroundColor Yellow }
function Write-Fail([string]$Message) { Write-Host "   FAIL  $Message" -ForegroundColor Red }

function Test-Command([string]$Name) {
  return [bool](Get-Command $Name -ErrorAction SilentlyContinue)
}

# Run a native command in a folder. Returns exit code and combined output.
function Invoke-Native {
  param([string]$WorkDir, [string]$Exe, [string[]]$Arguments)
  Push-Location $WorkDir
  try {
    $previous = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'   # native stderr must not throw
    $output = & $Exe @Arguments 2>&1 | Out-String
    $code = $LASTEXITCODE
    $ErrorActionPreference = $previous
    return [pscustomobject]@{ Code = $code; Output = $output.Trim() }
  }
  finally { Pop-Location }
}

# ---------------------------------------------------------------- 1. prerequisites
Write-Step 'Checking prerequisites'
$missing = @()
foreach ($tool in 'git', 'node', 'npm') {
  if (Test-Command $tool) { Write-Ok "$tool found" } else { $missing += $tool }
}
if ($missing.Count -gt 0) {
  Write-Fail "Missing: $($missing -join ', '). Install Git and Node.js 18 or newer, then run again."
  exit 1
}

# ---------------------------------------------------------------- 2. codegraph
Write-Step 'Installing codegraph'
if (Test-Command 'codegraph') {
  Write-Ok "codegraph already installed ($((& codegraph --version 2>&1 | Out-String).Trim()))"
} else {
  & npm install -g $CodegraphPackage
  if ($LASTEXITCODE -ne 0) {
    Write-Fail "npm install -g $CodegraphPackage failed. Check your npm registry and permissions."
    exit 1
  }
  # npm's global bin may not be on PATH in this session yet.
  if (-not (Test-Command 'codegraph')) {
    $npmBin = (& npm prefix -g).Trim()
    $env:PATH = "$npmBin;$env:PATH"
  }
  if (-not (Test-Command 'codegraph')) {
    Write-Fail 'codegraph installed but not on PATH. Open a new terminal and run this script again.'
    exit 1
  }
  Write-Ok "codegraph installed ($((& codegraph --version 2>&1 | Out-String).Trim()))"
}

# ---------------------------------------------------------------- 3. select repos
$selected = @($Repos.Keys)
if ($Only) {
  $unknown = @($Only | Where-Object { $_ -notin $Repos.Keys })
  if ($unknown.Count -gt 0) {
    Write-Fail "Unknown repo(s): $($unknown -join ', '). Known: $($Repos.Keys -join ', ')"
    exit 1
  }
  $selected = @($Only)
}

$Root = [System.IO.Path]::GetFullPath($Root)
New-Item -ItemType Directory -Force -Path $Root | Out-Null
Write-Step "Repos folder: $Root"

# ---------------------------------------------------------------- 4. clone + index
$results = New-Object System.Collections.Generic.List[object]

foreach ($name in $selected) {
  Write-Step $name
  $path = Join-Path $Root $name
  $row = [ordered]@{ Repo = $name; Clone = '-'; Index = '-'; Note = '' }

  try {
    # --- clone or pull
    if (-not $SkipClone) {
      if (-not (Test-Path (Join-Path $path '.git'))) {
        if ((Test-Path $path) -and (Get-ChildItem $path -Force | Select-Object -First 1)) {
          throw "Folder $path exists, is not empty and is not a git clone. Move or remove it, then run again."
        }
        $gitArgs = @('clone')
        if ($Repos[$name]) { $gitArgs += @('--branch', $Repos[$name]) }
        $gitArgs += @("$BaseUrl/$name.git", $path)
        $clone = Invoke-Native -WorkDir $Root -Exe 'git' -Arguments $gitArgs
        if ($clone.Code -ne 0) { throw "git clone failed: $($clone.Output)" }
        $row.Clone = 'cloned'
        Write-Ok 'cloned'
      }
      elseif ($Pull) {
        $pull = Invoke-Native -WorkDir $path -Exe 'git' -Arguments @('pull', '--ff-only')
        if ($pull.Code -ne 0) { throw "git pull --ff-only failed: $($pull.Output)" }
        $row.Clone = 'pulled'
        Write-Ok 'pulled (fast-forward only)'
      }
      else {
        $row.Clone = 'exists'
        Write-Ok 'already cloned (use -Pull to update)'
      }
    }
    elseif (-not (Test-Path $path)) {
      $row.Clone = 'missing'
      $row.Index = 'skipped'
      Write-Warn 'not cloned and -SkipClone given'
      $results.Add([pscustomobject]$row)
      continue
    }

    # --- index
    $hasIndex = Test-Path (Join-Path $path '.codegraph')
    $command =
      if ($Reindex -and $hasIndex) { @('index') }
      elseif ($hasIndex)           { @('sync') }
      else                         { @('init', '-y') }

    $index = Invoke-Native -WorkDir $path -Exe 'codegraph' -Arguments $command
    if ($index.Code -ne 0) { throw "codegraph $($command -join ' ') failed: $($index.Output)" }

    $summary = ($index.Output -split "`r?`n" | Where-Object { $_ -match 'Indexed|nodes' }) -join ' | '
    $row.Index = "$($command[0])"
    $row.Note  = ($summary -replace '[^\x20-\x7E]', '').Trim()
    Write-Ok "codegraph $($command -join ' ')  $($row.Note)"

    $status = Invoke-Native -WorkDir $path -Exe 'codegraph' -Arguments @('status')
    if ($status.Output -match 'Files:\s+0\b') {
      $row.Note = 'no indexable files (empty repo?)'
      Write-Warn $row.Note
    }
  }
  catch {
    $row.Index = if ($row.Index -eq '-') { 'FAILED' } else { $row.Index }
    $row.Note = $_.Exception.Message
    Write-Fail $row.Note
  }
  $results.Add([pscustomobject]$row)
}

# ---------------------------------------------------------------- 5. summary
Write-Step 'Summary'
$results | Format-Table Repo, Clone, Index, Note -AutoSize -Wrap

$failed = @($results | Where-Object { $_.Index -eq 'FAILED' -or $_.Clone -eq 'missing' })
Write-Host ''
Write-Host 'Next: query from a repo folder, for example:' -ForegroundColor Cyan
Write-Host "  cd `"$(Join-Path $Root 'ayo-cita-backend')`""
Write-Host '  codegraph query "order_history"'

if ($failed.Count -gt 0) {
  Write-Host "`n$($failed.Count) repo(s) need attention (see FAIL lines above)." -ForegroundColor Red
  exit 1
}
Write-Host "`nDone." -ForegroundColor Green
