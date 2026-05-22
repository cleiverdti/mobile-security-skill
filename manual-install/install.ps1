# mobile-security — manual install script (Windows PowerShell)
#
# Copies skill, agents, and hooks from this repo into the user's Claude Code
# config directory ($CLAUDE_CONFIG_DIR or $HOME\.claude by default). After
# running, the user must merge manual-install/settings-snippet.json into their
# settings.json hooks block.
#
# Usage:
#   .\install.ps1

$ErrorActionPreference = 'Stop'

$claudeDir = if ($env:CLAUDE_CONFIG_DIR) { $env:CLAUDE_CONFIG_DIR } else { Join-Path $HOME ".claude" }
$repoRoot  = Split-Path -Parent $PSScriptRoot

Write-Host "Installing mobile-security to $claudeDir"

$skillDir  = Join-Path $claudeDir "skills\mobile-security"
$agentsDir = Join-Path $claudeDir "agents"
$hooksDir  = Join-Path $claudeDir "hooks"

New-Item -ItemType Directory -Force -Path $skillDir  | Out-Null
New-Item -ItemType Directory -Force -Path $agentsDir | Out-Null
New-Item -ItemType Directory -Force -Path $hooksDir  | Out-Null

Copy-Item -Force (Join-Path $repoRoot "skills\mobile-security\SKILL.md") (Join-Path $skillDir "SKILL.md")
Copy-Item -Force (Join-Path $repoRoot "agents\*.md") $agentsDir
Copy-Item -Force (Join-Path $repoRoot "hooks\*.js") $hooksDir

Write-Host ""
Write-Host "Files copied. Next steps:"
Write-Host "  1. Open $claudeDir\settings.json"
Write-Host "  2. Merge the hooks block from:"
Write-Host "       $repoRoot\manual-install\settings-snippet.json"
Write-Host "     into the top-level `"hooks`" object of settings.json."
Write-Host "  3. Replace <HOME> placeholders in the merged snippet with: $HOME"
Write-Host "  4. Restart Claude Code."
