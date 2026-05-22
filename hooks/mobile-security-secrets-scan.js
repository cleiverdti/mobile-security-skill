#!/usr/bin/env node
// mobile-security — PreToolUse hook for Edit / Write
//
// Reads the tool input from stdin, scans for hardcoded secrets in the content
// being written. If a high-confidence match is found, blocks the tool call with
// exit code 2 (per Claude Code hook spec) so the model has to rewrite.
//
// Designed to be conservative: false positives waste the model's turn. Patterns
// here are well-known shapes (AWS, GCP, Slack, Stripe, GitHub, JWT, PEM) plus
// a guarded generic password regex. Test fixtures with obvious `EXAMPLE` or
// `FAKE` markers are skipped.

const fs = require('fs');

// Read full stdin (Claude Code hook payload).
let raw = '';
try {
  raw = fs.readFileSync(0, 'utf8');
} catch (e) {
  process.exit(0); // no stdin — nothing to scan, don't block
}

if (!raw || !raw.trim()) process.exit(0);

let payload;
try {
  payload = JSON.parse(raw);
} catch (e) {
  // Non-JSON payload — old hook spec or unrelated invocation. Don't block.
  process.exit(0);
}

const toolName = payload.tool_name || payload.toolName || '';
if (toolName !== 'Edit' && toolName !== 'Write') {
  process.exit(0);
}

const input = payload.tool_input || payload.toolInput || {};
const filePath = input.file_path || input.filePath || '';
const newString = input.new_string || input.newString || '';
const content = input.content || '';
const candidate = [newString, content].filter(Boolean).join('\n');

if (!candidate) process.exit(0);

// Skip test fixtures and documentation files — secrets in test data are often
// intentional examples that would trip the scanner endlessly.
const lowerPath = filePath.toLowerCase();
const isTestOrDoc =
  /(^|[\\/])test[s]?[\\/]/.test(lowerPath) ||
  /(^|[\\/])__tests__[\\/]/.test(lowerPath) ||
  /\.test\.|\.spec\./.test(lowerPath) ||
  /\.(md|rst|txt|adoc)$/.test(lowerPath) ||
  /(^|[\\/])fixtures?[\\/]/.test(lowerPath) ||
  /(^|[\\/])samples?[\\/]/.test(lowerPath);

// Skip well-known dummy markers — these are intentional fakes.
const dummyMarkers = /EXAMPLE|FAKE|DUMMY|PLACEHOLDER|YOUR[_-]?KEY|REDACTED|XXXXX/i;

const patterns = [
  { name: 'AWS access key ID', re: /\bAKIA[0-9A-Z]{16}\b/ },
  { name: 'AWS secret access key', re: /\b(?:[A-Za-z0-9+/]{40})\b(?=\s*["']?\s*(?:secret|aws))/i, requiresContext: true },
  { name: 'Google API key', re: /\bAIza[0-9A-Za-z_\-]{35}\b/ },
  { name: 'Slack token', re: /\bxox[baprs]-[0-9a-zA-Z\-]{10,48}\b/ },
  { name: 'Stripe live secret key', re: /\bsk_live_[0-9a-zA-Z]{24,}\b/ },
  { name: 'GitHub personal token', re: /\bghp_[0-9a-zA-Z]{36}\b/ },
  { name: 'GitHub fine-grained token', re: /\bgithub_pat_[0-9a-zA-Z_]{82}\b/ },
  { name: 'PEM private key', re: /-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/ },
  { name: 'JWT', re: /\beyJ[A-Za-z0-9_\-]{8,}\.eyJ[A-Za-z0-9_\-]{8,}\.[A-Za-z0-9_\-]{8,}\b/ },
  {
    name: 'hardcoded credential assignment',
    re: /(?:^|[^A-Za-z0-9_])(password|passwd|pwd|secret|api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret)\s*[:=]\s*["'`]([^"'`\n\r]{8,})["'`]/i,
    valueGroup: 2,
  },
];

const findings = [];

for (const p of patterns) {
  if (isTestOrDoc) continue; // skip everything in tests/docs
  const m = candidate.match(p.re);
  if (!m) continue;

  const matched = m[0];
  const value = p.valueGroup ? m[p.valueGroup] : matched;

  if (dummyMarkers.test(value)) continue;
  if (value && /^x+$/i.test(value)) continue;

  // Generic credential pattern: skip if value looks like a placeholder var
  // (ALL_CAPS_WITH_UNDERSCORES, ${...}, BuildConfig.X, env.X)
  if (p.name === 'hardcoded credential assignment') {
    if (/^\$\{?[A-Za-z0-9_.]+\}?$/.test(value)) continue;
    if (/^[A-Z][A-Z0-9_]+$/.test(value)) continue;
    if (/^(?:BuildConfig|process\.env|System\.getenv|env)\./.test(value)) continue;
  }

  findings.push({ name: p.name, snippet: matched.slice(0, 80) });
}

if (findings.length === 0) process.exit(0);

const lines = findings.map(f => `  - ${f.name}: ${f.snippet}`).join('\n');

// stderr message is shown to the model; exit code 2 blocks the tool call.
process.stderr.write(
  'BLOCKED by mobile-security-secrets-scan: hardcoded secret(s) detected in ' +
  (filePath || '<unknown file>') + '\n' +
  lines + '\n\n' +
  'Move secrets to one of: BuildConfig (read from local.properties / CI env), ' +
  'EncryptedSharedPreferences (Android), Keychain (iOS), or a server-side ' +
  'configuration endpoint. If this is intentional test data, add `EXAMPLE` ' +
  'or `FAKE` to the value, or place the file under tests/ / fixtures/ / samples/.\n'
);
process.exit(2);
