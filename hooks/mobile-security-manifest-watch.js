#!/usr/bin/env node
// mobile-security — PostToolUse hook for Edit / Write
//
// When the model edits security-sensitive mobile config or code, inject a
// reviewer checklist as PostToolUse context so the next response gets a nudge
// to verify the right things. Non-blocking — exit 0 always.

const fs = require('fs');

let raw = '';
try { raw = fs.readFileSync(0, 'utf8'); } catch (e) { process.exit(0); }
if (!raw || !raw.trim()) process.exit(0);

let payload;
try { payload = JSON.parse(raw); } catch (e) { process.exit(0); }

const toolName = payload.tool_name || payload.toolName || '';
if (toolName !== 'Edit' && toolName !== 'Write') process.exit(0);

const input = payload.tool_input || payload.toolInput || {};
const filePath = (input.file_path || input.filePath || '').replace(/\\/g, '/');
const newString = input.new_string || input.newString || '';
const content = input.content || '';
const body = [newString, content].filter(Boolean).join('\n');

if (!filePath && !body) process.exit(0);

const lower = filePath.toLowerCase();
const messages = [];

// AndroidManifest.xml
if (/\/androidmanifest\.xml$/i.test(lower)) {
  messages.push(
    'AndroidManifest.xml edited. Verify:\n' +
    '  • Every <activity>, <service>, <receiver>, <provider> sets android:exported explicitly.\n' +
    '    Exported components handling sensitive data must require a signature-level permission.\n' +
    '  • android:allowBackup="false" (or fullBackupContent rules) — otherwise `adb backup` extracts user data.\n' +
    '  • android:debuggable absent in release (rely on debug build variant).\n' +
    '  • android:usesCleartextTraffic absent — control via network_security_config.xml instead.\n' +
    '  • New <intent-filter> on an exported component → audit deeplink parsing for injection.\n' +
    '  • New <permission> declarations → protectionLevel="signature" for internal use.\n' +
    '  OWASP refs: M5, M8.'
  );
}

// network_security_config.xml
if (/\/network_security_config\.xml$/i.test(lower)) {
  messages.push(
    'network_security_config.xml edited. Verify:\n' +
    '  • base-config cleartextTrafficPermitted="false".\n' +
    '  • Cleartext exceptions limited to dev hosts; never include prod / API endpoints.\n' +
    '  • <pin-set> includes a backup pin (at least 2 pins per domain).\n' +
    '  • <trust-anchors> excludes user-installed CAs for production builds.\n' +
    '  OWASP ref: M5.'
  );
}

// iOS Info.plist
if (/\/info\.plist$/i.test(lower)) {
  messages.push(
    'Info.plist edited. Verify:\n' +
    '  • NSAllowsArbitraryLoads is NOT true (audit any NSExceptionDomains entries).\n' +
    '  • NSExceptionMinimumTLSVersion >= TLSv1.2.\n' +
    '  • NSExceptionRequiresForwardSecrecy left at default (true).\n' +
    '  • New CFBundleURLSchemes entries → parameter validation in URL handler, no open redirects.\n' +
    '  • Sensitive entitlements (keychain access groups, app groups) scoped correctly.\n' +
    '  OWASP refs: M4, M5, M9.'
  );
}

// WebView / JS bridge
if (/(addjavascriptinterface|wkscriptmessagehandler|wkusercontentcontroller\.add)/i.test(body)) {
  messages.push(
    'JavaScript bridge added/edited. Verify:\n' +
    '  • Only invoked on WebViews loading first-party content (never user-supplied URLs).\n' +
    '  • Bridge methods annotated @JavascriptInterface (Android, API 17+).\n' +
    '  • Bridge methods validate caller origin via WebViewClient.shouldOverrideUrlLoading\n' +
    '    or WKWebView decidePolicyFor: navigationAction.\n' +
    '  • Bridge methods do NOT expose: file I/O, intent dispatch with arbitrary URIs,\n' +
    '    SharedPreferences/Keychain access, dynamic code loading.\n' +
    '  • setJavaScriptEnabled(true) only where strictly required.\n' +
    '  • allowFileAccess / allowUniversalAccessFromFileURLs = false.\n' +
    '  OWASP refs: M4, M8.'
  );
}

// OkHttpClient construction without pinning hint
if (/OkHttpClient\.Builder\s*\(\s*\)/.test(body) && !/certificatePinner/i.test(body)) {
  messages.push(
    'OkHttpClient.Builder() seen without certificatePinner() in this edit. Verify:\n' +
    '  • CertificatePinner is applied at the factory / DI layer (check ServiceConfigProvider, NetworkModule).\n' +
    '  • If this client targets a new domain, add a pin for that domain.\n' +
    '  OWASP ref: M5.'
  );
}

// Crypto API usage (light flag — full review belongs to mobile-security-reviewer)
if (/MessageDigest\.getInstance\(\s*["'](?:MD5|SHA-?1)["']/i.test(body) ||
    /Cipher\.getInstance\(\s*["']AES["']\s*\)/.test(body) ||
    /new\s+java\.util\.Random\s*\(/.test(body)) {
  messages.push(
    'Weak crypto pattern seen in this edit. Verify:\n' +
    '  • MD5 / SHA-1 only for non-security checksums; use SHA-256+ for integrity.\n' +
    '  • Cipher.getInstance("AES") defaults to ECB on some providers — use AES/GCM/NoPadding.\n' +
    '  • java.util.Random is not cryptographically secure — use SecureRandom for keys / IVs.\n' +
    '  OWASP refs: M9, M10.'
  );
}

// Keychain on iOS
if (/SecItemAdd|kSecAttrAccessible/i.test(body)) {
  messages.push(
    'Keychain code edited. Verify:\n' +
    '  • Protection class is kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly for sensitive items,\n' +
    '    or kSecAttrAccessibleWhenUnlockedThisDeviceOnly at minimum.\n' +
    '  • NOT kSecAttrAccessibleAlways or kSecAttrAccessibleAlwaysThisDeviceOnly.\n' +
    '  • Entries cleared on logout / account deletion (SecItemDelete).\n' +
    '  OWASP refs: M3, M9.'
  );
}

// Plaintext SharedPreferences
if (/getSharedPreferences\s*\(/.test(body) && !/Encrypted/.test(body)) {
  messages.push(
    'Plain SharedPreferences usage seen. Verify:\n' +
    '  • No credentials, tokens, refresh tokens, or PII stored here — use EncryptedSharedPreferences.\n' +
    '  • If only non-sensitive flags (theme, onboarding bool), this is fine.\n' +
    '  OWASP ref: M9.'
  );
}

if (messages.length === 0) process.exit(0);

process.stdout.write(
  'MOBILE-SECURITY REVIEW CHECKLIST (PostToolUse)\n\n' +
  messages.join('\n\n') +
  '\n\nIf the change is non-trivial, consider delegating a full review to the ' +
  '`mobile-security-reviewer` agent.'
);
