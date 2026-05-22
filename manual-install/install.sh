#!/usr/bin/env bash
# mobile-security — manual install script (POSIX shell)
#
# Copies skill, agents, and hooks from this repo into the user's Claude Code
# config directory ($CLAUDE_CONFIG_DIR or $HOME/.claude by default). After
# running, the user must merge manual-install/settings-snippet.json into their
# settings.json hooks block.
#
# Usage:
#   ./install.sh

set -euo pipefail

CLAUDE_DIR="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"

echo "Installing mobile-security to $CLAUDE_DIR"

mkdir -p "$CLAUDE_DIR/skills/mobile-security"
mkdir -p "$CLAUDE_DIR/agents"
mkdir -p "$CLAUDE_DIR/hooks"

cp "$REPO_ROOT/skills/mobile-security/SKILL.md" "$CLAUDE_DIR/skills/mobile-security/SKILL.md"
cp "$REPO_ROOT/agents/"*.md "$CLAUDE_DIR/agents/"
cp "$REPO_ROOT/hooks/"*.js "$CLAUDE_DIR/hooks/"

echo ""
echo "Files copied. Next steps:"
echo "  1. Open $CLAUDE_DIR/settings.json"
echo "  2. Merge the hooks block from:"
echo "       $REPO_ROOT/manual-install/settings-snippet.json"
echo "     into the top-level \"hooks\" object of settings.json."
echo "  3. Replace <HOME> placeholders in the merged snippet with: $HOME"
echo "  4. Restart Claude Code."
