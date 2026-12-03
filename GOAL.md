# Project Goals & Vision: AegisVault (Cross-Platform Password Manager)

## 1. Vision Statement
Deliver a seamless, private, and zero-compromise cross-platform password manager accessible on both **Windows** (desktop PWA) and **Android** (mobile PWA). The application guarantees absolute user privacy through client-side zero-knowledge encryption while providing friction-free real-time synchronization via Firebase Firestore and instant biometric access.

---

## 2. Core Milestones & Success Criteria

```mermaid
flowchart LR
    M1["M1: Core Crypto & Engine"] --> M2["M2: Offline Local Vault"]
    M2 --> M3["M3: Cross-Platform UI"]
    M3 --> M4["M4: Firebase Real-Time Sync"]
    M4 --> M5["M5: Biometrics & Auto-Lock"]
    M5 --> M6["M6: E2E Verification & Release"]
```

### Milestone 1: Zero-Knowledge Cryptographic Foundation
* **Target**: Cryptographic engine using Web Crypto API.
* **Metric**: Pass 100% of cryptographic test vectors for AES-256-GCM encryption, decryption, and PBKDF2 key derivation. Zero plaintext leaks in memory leaks or logs.

### Milestone 2: Offline-First Local Storage Engine
* **Target**: IndexedDB encrypted storage layer with Service Worker cache.
* **Metric**: Full read/write functionality in airplane mode (offline). Instant startup under 200ms.

### Milestone 3: Responsive Adaptive UI
* **Target**: Mobile-first and desktop-optimized UI tailored for touch screens (Android) and keyboard/mouse shortcuts (Windows).
* **Metric**: Smooth 60fps animations, accessible contrast, secure clipboard copy with 30s auto-clear countdown.

### Milestone 4: Firebase Real-Time Cloud Sync
* **Target**: Real-time snapshot sync of encrypted blobs across devices.
* **Metric**: Record added on Windows appears on Android within `< 2 seconds` over standard network. Conflict resolution via deterministic Last-Write-Wins (LWW).

### Milestone 5: Biometric Quick-Unlock & Security Hardening
* **Target**: WebAuthn biometric unlock (Windows Hello and Android Fingerprint) paired with strict 10-minute inactivity auto-lock.
* **Metric**: Biometric unlock succeeds in `< 500ms`. Inactivity timer clears memory encryption keys reliably.

### Milestone 6: Backup, Restore & End-to-End Interop Verification
* **Target**: Encrypted JSON vault export/import and completion of the master test defined in `SPEC.md`.
* **Metric**: Successful round-trip export from Windows, import into Android, and verification against corrupted/tampered payloads.

---

## 3. Non-Negotiable Security Principles
1. **Zero-Knowledge Architecture**: The master password and decrypted passwords NEVER touch the cloud, logs, or external storage. Firebase only ever receives ciphertext, IV, and salt.
2. **Deterministic Encryption Parameters**: Standard AES-GCM 256-bit with unique 12-byte IV per entry, 100,000+ PBKDF2/Argon2 iterations with unique 16-byte cryptographic salt.
3. **No Unencrypted Memory Persistence**: Master keys exist in volatile memory only while the vault is unlocked, and are scrubbed upon lock or timeout.
4. **Verifiable State Tracking**: All development steps must map directly to [PLAN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PLAN.md) and record progress in [PROJECT_BRAIN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PROJECT_BRAIN.md).

---

## 4. Cross-Reference Links
* Product Specification: [SPEC.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/SPEC.md)
* Execution Plan & Checklists: [PLAN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PLAN.md)
* Project Brain & State Tracker: [PROJECT_BRAIN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PROJECT_BRAIN.md)
* Agent Directives: [AGENTS.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/AGENTS.md)
