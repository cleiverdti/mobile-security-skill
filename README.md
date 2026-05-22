# mobile-security — Claude Code plugin

Mobile application security testing capability for Claude Code. Covers Android + iOS auditing against the OWASP Mobile Top 10, Frida / Burp / MobSF workflow, certificate pinning, Keychain misuse, native code fuzzing, and exploit chaining.

Installs as a Claude Code marketplace plugin (auto-registers hooks) or via manual file copy.

---

## What's included

| Type | Name | Role |
|---|---|---|
| Skill | `mobile-security` | Knowledge base — 6-phase methodology, OWASP M1–M10, Android/iOS-specific attack surface, Frida hook templates, tool reference, reporting template |
| Agent | `mobile-security-reviewer` | Read-only diff/file review vs OWASP Mobile Top 10. Severity-tagged one-line findings |
| Agent | `mobile-security-investigator` | Read-only attack-surface mapper. Returns file:line table (exported components, hardcoded strings, WebView bridges, insecure storage, crypto usage, URL schemes, ATS) |
| Agent | `mobile-security-fixer` | Surgical 1–3 file remediation (exported→false, EncryptedSharedPreferences swap, CertificatePinner add, ATS hardening, Keychain protection class). Refuses 4+ file scope |
| Hook | `mobile-security-activate` (SessionStart) | Loads capability summary into context on every session |
| Hook | `mobile-security-keyword-context` (UserPromptSubmit) | Detects security keywords in prompts, injects OWASP Mobile Top 10 nudge |
| Hook | `mobile-security-secrets-scan` (PreToolUse: Edit\|Write) | Scans content for hardcoded secrets (AWS, GCP, Slack, Stripe, GitHub, JWT, PEM, password-like assignments). Blocks tool call on match |
| Hook | `mobile-security-manifest-watch` (PostToolUse: Edit\|Write) | Injects reviewer checklist when AndroidManifest.xml, Info.plist, network_security_config.xml, WebView JS bridges, OkHttp, weak crypto, Keychain calls, or plain SharedPreferences are edited |

---

## Install — plugin (recommended)

Add to `~/.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "mobile-security": {
      "source": {
        "source": "github",
        "repo": "OWNER/claude-mobile-security"
      }
    }
  },
  "enabledPlugins": {
    "mobile-security@mobile-security": true
  }
}
```

Replace `OWNER` with the GitHub owner of this repo. Restart Claude Code. Plugin install handles hook registration automatically — no `hooks` block edits needed.

Verify install:
- New session — banner `MOBILE-SECURITY CAPABILITY LOADED` appears in SessionStart context
- `mobile-security` appears in available-skills list
- `mobile-security-reviewer`, `-investigator`, `-fixer` available via Agent tool

---

## Install — manual (no plugin support)

For environments that don't support Claude Code plugins, or to install without a GitHub round-trip.

### Windows (PowerShell)

```powershell
cd manual-install
.\install.ps1
```

### macOS / Linux

```sh
cd manual-install
chmod +x install.sh
./install.sh
```

The script copies:
- `skills/mobile-security/SKILL.md` → `~/.claude/skills/mobile-security/SKILL.md`
- `agents/*.md` → `~/.claude/agents/`
- `hooks/*.js` → `~/.claude/hooks/`

After running:
1. Open `~/.claude/settings.json`
2. Merge the `hooks` block from `manual-install/settings-snippet.json` into your top-level `hooks` object (don't replace — extend existing arrays)
3. Replace every `<HOME>` placeholder in the merged snippet with your actual home path (`%USERPROFILE%` on Windows, `$HOME` on POSIX)
4. Restart Claude Code

### Manual install — what each hook key does

| Hook key | Matcher | Effect |
|---|---|---|
| `SessionStart` | — | Emits capability banner so model knows skill + agents exist |
| `UserPromptSubmit` | — | If prompt contains security keywords (auth, token, crypto, pinning, webview, keychain, etc.), injects OWASP Mobile Top 10 nudge |
| `PreToolUse` | `Edit\|Write` | Scans tool input for hardcoded secrets. **Blocks the tool call (exit 2) if a high-confidence match is found** |
| `PostToolUse` | `Edit\|Write` | After Edit/Write, if file is AndroidManifest.xml / Info.plist / network_security_config.xml or contains WebView bridge / weak crypto / Keychain / plain SharedPreferences, injects a reviewer checklist |

---

## How to use it

Once installed, the capability surfaces in three ways:

1. **Hooks fire automatically** — no command needed. Try `Edit`ing a file with a fake AWS key (`AKIAJX5MNOPQRSTUVWXY`) — the PreToolUse scan blocks it.
2. **Skill on demand** — invoke via the Skill tool when the task warrants deep methodology dive (full 6-phase pentest plan, OWASP coverage map, Frida hook templates).
3. **Agents for focused work**:
   - "Map the attack surface of `feature/auth/`" → `mobile-security-investigator`
   - "Security review this PR" → `mobile-security-reviewer`
   - "Fix the exported activity at line 18" → `mobile-security-fixer`

---

## OWASP Mobile Top 10 coverage

The skill body covers all ten risks. Each agent frames findings in those terms.

| ID | Risk |
|---|---|
| M1 | Improper Credential Usage |
| M2 | Inadequate Supply Chain Security |
| M3 | Insecure Authentication / Authorization |
| M4 | Insufficient Input / Output Validation |
| M5 | Insecure Communication |
| M6 | Inadequate Privacy Controls |
| M7 | Insufficient Binary Protections |
| M8 | Security Misconfiguration |
| M9 | Insecure Data Storage |
| M10 | Insufficient Cryptography |

See `skills/mobile-security/SKILL.md` section 7 for full table with test focus and impact.

---

## Verifying the install end-to-end

After install (plugin or manual):

1. **SessionStart banner** — new CC session shows `MOBILE-SECURITY CAPABILITY LOADED` in context
2. **Skill discoverable** — running a skill list shows `mobile-security`
3. **Agents available** — `mobile-security-reviewer` / `-investigator` / `-fixer` show in Agent tool list
4. **Secrets scanner blocks** — attempt `Edit` of a scratch file with content `val key = "AKIAJX5MNOPQRSTUVWXY"` → hook exits 2, blocks tool call
5. **Manifest watcher fires** — edit any `AndroidManifest.xml` → PostToolUse output appends OWASP M5/M8 checklist
6. **Keyword nudge** — prompt containing `webview auth token` → UserPromptSubmit injects M3 + M9 + M4 nudges

---

## Uninstall

### Plugin install
Set `enabledPlugins["mobile-security@mobile-security"]: false` in `~/.claude/settings.json` (or delete the key). Restart Claude Code.

### Manual install
Delete:
- `~/.claude/skills/mobile-security/`
- `~/.claude/agents/mobile-security-reviewer.md`
- `~/.claude/agents/mobile-security-investigator.md`
- `~/.claude/agents/mobile-security-fixer.md`
- `~/.claude/hooks/mobile-security-*.js`

Remove the four `mobile-security-*` hook entries from `~/.claude/settings.json` `hooks` block. Restart Claude Code.

---

## Repo layout

```
claude-mobile-security/
├── .claude-plugin/
│   ├── marketplace.json       # marketplace metadata
│   └── plugin.json            # plugin metadata + hook registrations (CLAUDE_PLUGIN_ROOT)
├── skills/
│   └── mobile-security/
│       └── SKILL.md           # knowledge base — invoked via Skill tool
├── agents/
│   ├── mobile-security-reviewer.md
│   ├── mobile-security-investigator.md
│   └── mobile-security-fixer.md
├── hooks/
│   ├── mobile-security-activate.js          # SessionStart
│   ├── mobile-security-keyword-context.js   # UserPromptSubmit
│   ├── mobile-security-secrets-scan.js      # PreToolUse (Edit|Write) — blocking
│   └── mobile-security-manifest-watch.js    # PostToolUse (Edit|Write)
├── manual-install/
│   ├── install.ps1            # Windows install script
│   ├── install.sh             # POSIX install script
│   └── settings-snippet.json  # hooks block for manual settings.json edit
├── README.md
├── LICENSE                    # MIT
└── .gitignore
```

---

## Dependencies

- Node.js — hooks are Node scripts. Claude Code already requires Node; no extra install needed.
- No npm packages — hooks use Node's standard library only (`fs`, `path`, `os`).

---

## Threat model / scope

- Static analysis assistance (skill + reviewer + investigator)
- Hook-based safety net (secret scanning, manifest watcher, keyword nudges)
- Surgical remediation guidance (fixer)

Does NOT include:
- Runtime instrumentation (Frida orchestration) — skill documents the approach, doesn't ship Frida scripts
- Native fuzzing harnesses (AFL++, libFuzzer) — skill points to them
- Network proxy automation (Burp / mitmproxy) — manual workflow
- Production cert pinning verification — relies on human review

Hooks are heuristics — false negatives possible. Treat as defense-in-depth, not a replacement for human review.

---

## Contributing

Issues and PRs welcome. Each finding pattern, regex, or remediation template should be:
- Self-contained
- Manually verified via a smoke test in a Claude Code session
- Documented in the skill body if it changes user-facing behavior

---

## License

MIT — see `LICENSE`.
