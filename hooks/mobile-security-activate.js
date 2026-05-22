#!/usr/bin/env node
// mobile-security — Claude Code SessionStart activation hook
//
// On every session start, emits a compressed mobile-security ruleset as hidden
// SessionStart context. The full skill lives at
//   ${CLAUDE_PLUGIN_ROOT}/skills/mobile-security/SKILL.md  (when installed as plugin)
//   $CLAUDE_CONFIG_DIR/skills/mobile-security/SKILL.md     (when installed manually)
// — invoke via Skill tool when the task warrants deep dive. This hook only
// ensures the model knows the skill + agents exist and what they cover.

const fs = require('fs');
const path = require('path');
const os = require('os');

// Resolve skill path. Plugin install sets CLAUDE_PLUGIN_ROOT. Manual install
// places this script in $CLAUDE_CONFIG_DIR/hooks/ and the skill in
// $CLAUDE_CONFIG_DIR/skills/mobile-security/. Fallback: path.dirname(__dirname)
// works for both layouts (plugin: <root>/hooks/ → <root>; manual:
// <claude>/hooks/ → <claude>).
const pluginRoot = process.env.CLAUDE_PLUGIN_ROOT ||
  process.env.CLAUDE_CONFIG_DIR ||
  path.dirname(__dirname) ||
  path.join(os.homedir(), '.claude');
const skillPath = path.join(pluginRoot, 'skills', 'mobile-security', 'SKILL.md');

let skillExists = false;
try { fs.accessSync(skillPath, fs.constants.R_OK); skillExists = true; } catch (e) {}

const output =
  'MOBILE-SECURITY CAPABILITY LOADED\n\n' +
  'Skill: `mobile-security` — Android + iOS app security testing knowledge base.\n' +
  '  Invoke via Skill tool when the task touches: auth, crypto, storage, IPC, WebView,\n' +
  '  cert pinning, Keychain, native libs, OWASP Mobile Top 10, or pentest planning.\n\n' +
  'Agents (delegate via Agent tool):\n' +
  '  - mobile-security-investigator — read-only attack-surface map (exported components,\n' +
  '    hardcoded strings, WebView bridges, insecure storage, crypto API usage). Returns\n' +
  '    file:line table.\n' +
  '  - mobile-security-reviewer — read-only diff/file review vs OWASP Mobile Top 10.\n' +
  '    One-line severity-tagged findings. Use for "security review this PR".\n' +
  '  - mobile-security-fixer — 1-3 file surgical remediation (exported→false,\n' +
  '    EncryptedSharedPreferences swap, CertificatePinner add, ATS hardening,\n' +
  '    Keychain protection-class fix). Refuses 4+ file scope.\n\n' +
  'Auto hooks active:\n' +
  '  - PreToolUse (Edit|Write): scan content for hardcoded secrets (AWS/GCP keys,\n' +
  '    JWTs, PEM private keys, password-like assignments). Blocks on match.\n' +
  '  - PostToolUse (Edit|Write): inject reviewer checklist when AndroidManifest.xml,\n' +
  '    Info.plist, network_security_config.xml, or files containing\n' +
  '    addJavascriptInterface are edited.\n' +
  '  - UserPromptSubmit: detect security keywords in user prompt and inject relevant\n' +
  '    OWASP Mobile Top 10 nudge.\n\n' +
  'When user mentions a security concern, prefer delegating to the appropriate agent\n' +
  'instead of doing the review inline — keeps main context lean.';

if (!skillExists) {
  process.stdout.write(
    output +
    '\n\nWARNING: skill file not found at ' + skillPath + ' — Skill tool invocation\n' +
    'will fail. Verify plugin installed correctly (or skill copied to manual-install location).'
  );
} else {
  process.stdout.write(output);
}
