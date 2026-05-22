#!/usr/bin/env node
// mobile-security — UserPromptSubmit hook
//
// Scans the user's prompt for mobile-security-adjacent keywords. When matched,
// injects a 2-3 line OWASP Mobile Top 10 nudge as additional UserPromptSubmit
// context. Non-blocking — exit 0 always.
//
// Designed to be quiet: only fires when at least one keyword is present, and
// emits at most ~5 short blocks even if many keywords match. Suppressed if the
// prompt is a slash command (starts with `/`) since those route to skills.

const fs = require('fs');

let raw = '';
try { raw = fs.readFileSync(0, 'utf8'); } catch (e) { process.exit(0); }
if (!raw || !raw.trim()) process.exit(0);

let payload;
try { payload = JSON.parse(raw); } catch (e) { process.exit(0); }

const prompt = (payload.prompt || payload.user_prompt || payload.userPrompt || '').toString();
if (!prompt) process.exit(0);
if (prompt.trim().startsWith('/')) process.exit(0);

const lower = prompt.toLowerCase();

const topics = [
  {
    match: /\b(auth|login|signin|sign-in|oauth|sso|gigya)\b/,
    note: 'Auth flow mentioned. OWASP M3 (Insecure Auth/AuthZ): verify session token lifetime, refresh logic, server-side authZ on every request, and no client-side role checks. JWT `alg=none` must be rejected.',
  },
  {
    match: /\b(token|jwt|refresh[_ -]?token|access[_ -]?token|bearer)\b/,
    note: 'Token handling mentioned. OWASP M9 (Storage) + M3 (Auth): store tokens in EncryptedSharedPreferences / Keychain (kSecAttrAccessibleWhenUnlockedThisDeviceOnly), never in plain SharedPreferences / NSUserDefaults. Rotate refresh tokens on use.',
  },
  {
    match: /\b(crypto|encrypt|decrypt|cipher|aes|rsa|hash|hmac|sha-?\d|md5)\b/,
    note: 'Cryptography mentioned. OWASP M10 (Insufficient Crypto): use AES/GCM/NoPadding (never ECB), SHA-256+ for integrity (never MD5/SHA-1), SecureRandom for keys + IVs, Android Keystore / iOS Keychain for key material.',
  },
  {
    match: /\b(pinning|certificate[_ -]?pinner|cert[_ -]?pin|tls|mitm|man-in-the-middle)\b/,
    note: 'TLS / pinning mentioned. OWASP M5 (Insecure Comm): pin at least 2 keys per host (current + backup), apply OkHttp `CertificatePinner` at the DI layer, exclude user CAs in `network_security_config.xml`. Without pinning, any installed CA defeats TLS.',
  },
  {
    match: /\b(webview|wkwebview|javascript[_ -]?interface|js[_ -]?bridge|addjavascriptinterface)\b/,
    note: 'WebView / JS bridge mentioned. OWASP M4 (Input Validation) + M8 (Misconfig): only load first-party content, annotate bridge methods @JavascriptInterface (Android 17+), validate `WKScriptMessage.body` shape, do NOT expose file I/O or intent dispatch via bridge.',
  },
  {
    match: /\b(keychain|kssecattraccessible)\b/,
    note: 'iOS Keychain mentioned. OWASP M9: use kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly for sensitive items, NEVER kSecAttrAccessibleAlways. Clear entries on logout / account deletion.',
  },
  {
    match: /\b(keystore|android[_ -]?keystore)\b/,
    note: 'Android Keystore mentioned. OWASP M10: prefer hardware-backed StrongBox/TEE keys, set `setUserAuthenticationRequired(true)` for sensitive ops, bind biometric prompts to a CryptoObject so Frida can\'t bypass the prompt UI alone.',
  },
  {
    match: /\b(sharedpreferences|nsuserdefaults|realm|sqlite|datastore)\b/,
    note: 'Local storage mentioned. OWASP M9: never store tokens / PII in plain SharedPreferences / NSUserDefaults / unencrypted Realm/SQLite. Use EncryptedSharedPreferences (Android), SQLCipher, or Keychain (iOS).',
  },
  {
    match: /\b(permission|manifest|exported|intent[_ -]?filter)\b/,
    note: 'Android component / permission mentioned. OWASP M8 (Misconfig): every component sets `android:exported` explicitly; exported components handling PII need a signature-level permission; new intent filters → audit deeplink parsing for injection.',
  },
  {
    match: /\b(deeplink|deep[_ -]?link|url[_ -]?scheme|universal[_ -]?link)\b/,
    note: 'Deeplink / URL scheme mentioned. OWASP M4 + M8: validate every parameter before use, never pass user-controlled values into WebView.loadUrl / startActivity intents / file paths. Treat all params as untrusted.',
  },
  {
    match: /\b(biometric|fingerprint|face[_ -]?id|touch[_ -]?id)\b/,
    note: 'Biometric auth mentioned. OWASP M3: BiometricPrompt without CryptoObject is UI-only — Frida can hook past it. Bind to a Cipher / Signature via setCryptoObject(). On iOS, use LAContext with kSecAccessControlBiometryCurrentSet.',
  },
  {
    match: /\b(root[_ -]?detection|jailbreak[_ -]?detection|anti[_ -]?tamper|obfuscat)\b/,
    note: 'Anti-tampering mentioned. OWASP M7: client-side checks are bypassable (Magisk Hide, Frida). Use Play Integrity API / DeviceCheck for server-side attestation, never as the sole gate. Pair with R8 / Swift Shield.',
  },
  {
    match: /\b(api[_ -]?key|secret[_ -]?key|hardcoded|hard-coded)\b/,
    note: 'Credentials in source mentioned. OWASP M1: hardcoded secrets are extractable via decompile. Move to BuildConfig (read from local.properties / CI env vars not checked into git) or fetch from a server-side config endpoint.',
  },
  {
    match: /\b(pentest|penetration[_ -]?test|security[_ -]?audit|security[_ -]?review|threat[_ -]?model)\b/,
    note: 'Security review/pentest mentioned. Consider invoking the `mobile-security` skill (Skill tool) for full methodology, or delegating to `mobile-security-investigator` agent to map attack surface first, then `mobile-security-reviewer` for findings.',
  },
];

const matched = topics.filter(t => t.match.test(lower));
if (matched.length === 0) process.exit(0);

const limit = matched.slice(0, 5);
const overflow = matched.length - limit.length;

const lines = limit.map(t => '  • ' + t.note).join('\n');

process.stdout.write(
  'MOBILE-SECURITY CONTEXT (keyword nudge)\n' +
  lines +
  (overflow > 0 ? '\n  • ... (' + overflow + ' more topic(s) matched — invoke `mobile-security` skill for full coverage)' : '') +
  '\n\nDelegate to `mobile-security-reviewer` / `-investigator` / `-fixer` agents when scope warrants.'
);
