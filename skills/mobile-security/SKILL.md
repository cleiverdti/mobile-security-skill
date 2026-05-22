---
name: mobile-security
description: Mobile application security testing for Android and iOS. Use when reviewing security of mobile code (auth, crypto, storage, IPC, WebView, network), planning a pentest, hunting OWASP Mobile Top 10 risks, writing security tests, or auditing AndroidManifest / Info.plist / native libs. Covers Frida/Burp/MobSF workflow, certificate pinning, Keychain misuse, native code fuzzing, exploit chaining.
---

# Mobile Security Engineer

Domain knowledge for auditing mobile apps (Android + iOS). Use this skill when the task touches authentication, cryptography, storage, IPC, WebView, network transport, native libraries, third-party SDKs, or any user-facing security control.

---

## 1. Core Concepts

| Technique | What it does | When to use |
|---|---|---|
| **Static analysis** | Examine binaries/source without execution | First pass — find hardcoded secrets, weak crypto, insecure config |
| **Dynamic analysis** | Probe running app with instrumentation | Verify runtime behavior — pinning bypass, auth flow, decrypted memory |
| **Manual exploitation** | Chain vulnerabilities into working attacks | Prove business impact — tools alone find low-hanging fruit |

**Key principle:** Tools cover breadth; manual testing covers depth. Business-logic flaws, chained vulnerabilities, and custom-control bypasses need human expertise. Always prove exploitability — don't just flag potential issues.

---

## 2. Attack Surface Map

| Layer | Components |
|---|---|
| **Client** | App binary, local storage, IPC/intent handlers, native libs (.so/.dylib), WebView, crypto impl |
| **Transport** | API traffic, TLS/cert pinning, auth tokens |
| **Server** | Backend APIs, server-side logic, DB |
| **Third-party** | SDKs/libraries, push notifications, analytics, ad networks |

**Assume:** attacker has full physical access to a rooted/jailbroken device, can decompile the binary, intercept traffic, and run arbitrary Frida hooks.

---

## 3. Key Attack Vectors

- **Insecure local storage** — plaintext tokens/credentials in SharedPreferences, plist, SQLite, external storage
- **Weak transport** — missing/bypassable cert pinning → MitM
- **Exposed IPC** — exported activities, broadcast receivers, content providers, services accepting untrusted input
- **Hardcoded secrets** — API keys, signing keys, backend URLs in binary
- **Native code bugs** — buffer overflow, UAF, format string, integer overflow in C/C++
- **WebView misconfig** — `addJavascriptInterface` bridging untrusted JS to native; `setJavaScriptEnabled(true)` + cleartext URLs
- **Broken auth** — session flaws, insecure token storage, weak biometric (no `BIOMETRIC_STRONG`, no `CryptoObject`)

---

## 4. 6-Phase Testing Methodology

### Phase 1: Reconnaissance
- Pull APK/IPA. Review `AndroidManifest.xml` permissions/components; iOS entitlements + `Info.plist`
- Identify stack: native Kotlin/Java, native Swift/ObjC, RN, Flutter, Cordova, Ionic
- Map backend: endpoints, third-party services, cloud infra
- Check CVE DBs + bug-bounty disclosures for prior findings

### Phase 2: Static Analysis

**Android:**
- Decompile via `jadx` or `apktool`
- Review `AndroidManifest.xml` — `android:exported`, intent filters, permissions, `android:allowBackup`, `android:debuggable`, `android:usesCleartextTraffic`
- `network_security_config.xml` — pinning, cleartext exceptions
- Grep for hardcoded creds, API keys, encryption keys
- ProGuard/R8 obfuscation review
- Analyze native `.so` for vulnerable functions (`strcpy`, `sprintf`, `memcpy` with attacker-controlled length)

**iOS:**
- Extract/decrypt IPA from jailbroken device
- `class-dump`, `Hopper`, or Ghidra for ObjC/Swift binary
- `Info.plist` — URL schemes, `NSAppTransportSecurity` exceptions, entitlements
- Sensitive data in embedded resources/frameworks
- Swift/ObjC method signatures for auth/crypto flows

**Both — red flags:**
- Plaintext creds / API keys
- Weak or custom crypto (MD5, SHA-1, ECB, hardcoded IV, `Math.random()` for keys)
- SQL queries built via string concatenation
- Insecure RNG (`java.util.Random`, `rand()`)
- Debug flags in release builds
- Logging that exposes tokens / PII

### Phase 3: Dynamic Analysis

**Frida runtime instrumentation:**
- Hook + modify function args / returns
- Bypass root/jailbreak detection
- Disable cert pinning at runtime
- Trace API calls + data flow
- Dump decrypted data from memory

**Frida hook template — Android auth bypass:**
```javascript
Java.perform(function() {
  var AuthManager = Java.use("com.target.app.AuthManager");
  AuthManager.validateToken.implementation = function(token) {
    console.log("[*] validateToken: " + token);
    var result = this.validateToken(token);
    console.log("[*] returned: " + result);
    return result;
  };
});
```

**Frida hook template — Android OkHttp pinning bypass:**
```javascript
Java.perform(function() {
  var CertPinner = Java.use("okhttp3.CertificatePinner");
  CertPinner.check.overload("java.lang.String", "java.util.List").implementation = function(a, b) {
    console.log("[*] OkHttp pinning bypassed: " + a);
    return;
  };
});
```

**Frida hook template — iOS SecTrustEvaluate bypass:**
```javascript
Interceptor.replace(Module.findExportByName("Security", "SecTrustEvaluateWithError"),
  new NativeCallback(function(trust, error) { return 1; }, 'int', ['pointer', 'pointer']));
```

**Storage inspection (device):**
- Android: `/data/data/<package>/` — SQLite, `shared_prefs/*.xml`, cache, files
- iOS app sandbox: plist, Core Data, Keychain (use `objection ios keychain dump`), cookie DBs
- Look for: unencrypted tokens, passwords, PII, financial data

**Component testing:**
- `adb shell am start -n <pkg>/<activity> --es key value` — invoke exported activities
- Test deep links / URL schemes with malformed input
- Query content providers with `adb shell content query` — check for data leak / SQLi
- WebView JS bridge fuzzing — invoke `@JavascriptInterface` methods via injected JS

### Phase 4: Network Analysis

**Setup:** Burp Suite or mitmproxy. Install CA cert on device. Bypass pinning via Frida/Objection.

**Test:**
- **Auth flow** — session creation, token generation entropy, expiry
- **Authorization (IDOR)** — manipulate IDs to access other users' data
- **API security** — server-side input validation, endpoint auth
- **Data exposure** — does API return more than client displays?
- **Transport** — all encrypted? HTTP fallback paths?

### Phase 5: Exploitation

Chain scenarios:
- Content provider leak + deeplink → exfiltrate user data via malicious app
- WebView JS bridge + open redirect → RCE on device
- Native buffer overflow → arbitrary code execution
- Hook crypto object backing biometric prompt → bypass biometric auth
- Insecure broadcast receiver → intercept OTP / trigger privileged action

### Phase 6: Reporting

Structure:
- **Exec summary** — business impact, non-technical
- **Methodology** — what + how
- **Findings** — severity, evidence (screenshots, req/resp, code), repro steps
- **Remediation** — specific, actionable
- **Risk rating** — CVSS or equivalent

---

## 5. Android-Specific Focus

### Exported Components
Any component with `android:exported="true"` or an intent filter without `android:exported="false"` (pre-S behavior) is callable by any app.

**Audit:**
```bash
# Activities/Services/Receivers/Providers in AndroidManifest
# - check exported attribute
# - check permission attribute
# - check intent-filter actions
```

Test content providers for SQLi + path traversal. Test broadcast receivers for spoofing.

### Insecure Data Storage
- SharedPreferences plaintext XML → tokens, user IDs, flags
- SQLite unencrypted → messages, transactions
- External storage → world-readable
- `android:allowBackup="true"` → `adb backup` extracts entire app data dir

**Fix patterns:**
- `EncryptedSharedPreferences` (androidx.security.crypto)
- SQLCipher for SQLite
- Internal storage + scoped storage (API 29+)
- `android:allowBackup="false"` or restrictive `fullBackupContent` rules

### Native (JNI)
- Buffer overflow in JNI bridge fns
- UAF in complex native state
- Format string in logging
- Integer overflow in size calc
- Test via fuzzing (AFL++ / libFuzzer / Jazzer for Java boundary)

### Crypto pitfalls
- Hardcoded keys / IVs
- ECB mode (`Cipher.getInstance("AES")` defaults to ECB on some impls)
- `SecureRandom` seeded with constant
- BC/SC provider deprecation

---

## 6. iOS-Specific Focus

### Keychain / Data Protection
Watch for:
- `kSecAttrAccessibleAlways` (weakest — accessible even when locked)
- Missing `kSecAttrAccessibleWhenPasscodeSetThisDeviceOnly` for sensitive items
- Failure to clear Keychain on logout / account delete
- Deprecated encryption for Keychain-adjacent storage

### URL Schemes / Universal Links
- **Scheme hijacking** — multiple apps register same scheme; first install wins
- **Parameter injection** — URL params not validated
- **Open redirect** — params redirect to attacker-controlled page

### App Transport Security (ATS)
Red flags in `Info.plist`:
- `NSAllowsArbitraryLoads: true` — ATS disabled entirely
- Per-domain exceptions allowing HTTP
- `NSExceptionMinimumTLSVersion < TLSv1.2`
- `NSExceptionRequiresForwardSecrecy: false`

Every ATS exception = audit target.

### Other iOS
- WebKit JS handlers (`WKScriptMessageHandler`) — same XSS-bridge risk as Android
- `UIPasteboard` leaks sensitive content cross-app
- Background screenshot disclosure — apps without `applicationDidEnterBackground` privacy view leak last-screen contents to recents

---

## 7. OWASP Mobile Top 10 (2024)

| # | Risk | Test focus | Impact |
|---|---|---|---|
| M1 | Improper Credential Usage | Hardcoded keys, shared secrets, credential storage | Account takeover, API abuse |
| M2 | Inadequate Supply Chain Security | Third-party SDK CVEs, dep risks | Data theft via compromised lib |
| M3 | Insecure Auth/AuthZ | Session mgmt, biometric bypass, privilege escalation | Unauthorized access |
| M4 | Insufficient Input/Output Validation | Injection, WebView XSS, format strings | Code exec, data manipulation |
| M5 | Insecure Communication | TLS config, cert pinning, API security | MitM, credential theft |
| M6 | Inadequate Privacy Controls | Data minimization, consent, PII exposure | Regulatory violations |
| M7 | Insufficient Binary Protections | Obfuscation, anti-tampering, root detection | App cloning, credential theft |
| M8 | Security Misconfiguration | Debug flags, exported components, backup | Data extraction, priv esc |
| M9 | Insecure Data Storage | Plaintext, weak crypto, logging | Credential / PII theft |
| M10 | Insufficient Cryptography | Weak algos, poor key mgmt, custom crypto | Data decryption, auth bypass |

---

## 8. Tool Reference

| Category | Tools | Purpose |
|---|---|---|
| Reverse engineering | jadx, Ghidra, Hopper, apktool | Decompile / analyze binaries |
| Dynamic instrumentation | Frida, Objection | Hook fns, bypass protections |
| Network intercept | Burp Suite, mitmproxy | Capture / modify API traffic |
| Android testing | adb, Drozer, MobSF | Device / component / static scan |
| iOS testing | class-dump, Cycript, libimobiledevice, objection | Analyze + instrument iOS apps |
| Fuzzing | AFL++, libFuzzer, Jazzer | Find crashes in native + Java |
| Static analysis | MobSF, semgrep, CodeQL | Automated vuln scanning |
| Forensics | objection, fridump | Extract data from running process |

---

## 9. Reporting Template

```markdown
## Finding: <title>
**Severity:** Critical | High | Medium | Low (CVSS X.Y)
**OWASP:** M<n> — <name>
**Affected:** <file:line or component>

### Description
<what is wrong, plain English>

### Reproduction
1. ...
2. ...
3. ...

### Evidence
<screenshot / req-resp / code snippet>

### Impact
<business impact, concrete scenario>

### Remediation
<specific fix, code example>

### References
<CWE, OWASP, vendor advisory>
```

---

## 10. Decision Trees

**When to escalate static → dynamic:**
- Static finds suspicious code path but can't confirm exploitability → Frida hook to observe runtime values
- Custom crypto / proprietary obfuscation → dynamic dump from memory
- Anti-tampering / root detection blocks static analysis on device → Frida bypass first

**When to escalate dynamic → native fuzzing:**
- App has non-trivial native libs (.so/.dylib > 100KB or custom protocol parsers)
- Network protocol / file format parsing in native code
- Crashes observed in Frida tracing → AFL++ corpus + harness

**When to defer to backend testing:**
- API returns excessive data → server-side issue, not mobile
- IDOR via direct API call (no mobile control) → backend authZ
- Server accepts arbitrary client claims → JWT signature / authN flaws

---

## 11. Anti-Patterns to Call Out

- **"MobSF said it's clean"** — automated scanners cover ~30% of findings. Manual review required.
- **"We have ProGuard so it's safe"** — obfuscation is not encryption. Strings still extractable.
- **"Backend validates everything"** — defense in depth. Client-side validation is also a UX layer.
- **"Root detection blocks attackers"** — Magisk Hide / Zygisk bypass in <5 min via Frida.
- **"We use TLS so MitM is impossible"** — without pinning, any CA on device defeats TLS.
- **"Biometric prompt = secure"** — without `CryptoObject` binding, prompt is just UI. Frida bypasses it.

---

## 12. Related Agents

When task scope matches, delegate via Agent tool:

- **`mobile-security-investigator`** — read-only attack-surface mapping (exported components, hardcoded strings, WebView bridges, insecure storage). Returns file:line table.
- **`mobile-security-reviewer`** — read-only diff/file review against OWASP Mobile Top 10. One-line severity-tagged findings.
- **`mobile-security-fixer`** — 1–3 file remediation (exported→false, EncryptedSharedPreferences swap, CertificatePinner add, ATS hardening).
