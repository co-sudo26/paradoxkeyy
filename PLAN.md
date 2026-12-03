# Master Execution Plan: Vertical Slices & Checklist

## Cross-Document Integration
* **Specification**: [SPEC.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/SPEC.md)
* **Goal & Milestones**: [GOAL.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/GOAL.md)
* **Project Brain & State Tracker**: [PROJECT_BRAIN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PROJECT_BRAIN.md)
* **Agent Operational Directives**: [AGENTS.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/AGENTS.md)

---

## Slice Overview Matrix

| Slice | Focus Area | Primary Artifacts | Linked Spec Section | Status |
| :--- | :--- | :--- | :--- | :--- |
| **Slice 0** | Project Scaffolding & PWA Shell | `package.json`, Vite config, PWA manifest, Service Worker | Architecture | `[Done]` |
| **Slice 1** | Zero-Knowledge Crypto Core | `src/crypto/` (AES-256-GCM, PBKDF2, Canary) | Section 1, 2 | `[Done]` |
| **Slice 2** | Local Vault & Offline Cache | `src/storage/` (IndexedDB schema, Local CRUD) | Section 3 | `[Done]` |
| **Slice 3** | Responsive UI & Password Generator | `src/components/`, `src/views/` (Desktop & Mobile) | Section 2, 3 | `[Done]` |
| **Slice 4** | Inactivity Auto-Lock & Key Scrubbing | `src/security/` (10-min timer, memory wipe) | Section 3 | `[Done]` |
| **Slice 5** | Firebase Auth & Real-Time Sync | `src/services/firebase.ts`, Firestore listeners | Section 1, 3 | `[Done]` |
| **Slice 6** | WebAuthn Biometric Unlock | `src/security/biometrics.ts` (Windows Hello / Fingerprint) | Section 1, 2 | `[Done]` |
| **Slice 7** | Encrypted Backup Export & Import | `src/services/backup.ts` (JSON export/import) | Section 3 | `[Done]` |
| **Slice 8** | End-to-End Interop Verification | Full workflow cross-platform test run | Section 5 | `[Done]` |
| **Slice 9** | Native Windows Executable (`.exe`) | `electron/`, `electron-builder` configuration, Windows installer | Milestone 7 | `[Done]` |
| **Slice 10** | Native Android Package (`.apk`) | `android/`, `@capacitor/core`, `@capacitor/android` project | Milestone 8 | `[Done]` |
| **Slice 11** | 2FA TOTP Authenticator Engine & Hub | `src/crypto/totp.ts`, `src/components/TotpBadge.tsx`, `src/views/AuthenticatorView.tsx` | Section 2, 3 | `[Done]` |
| **Slice 12** | Pluggable Sync & BYODB (1-Click Drive + Self-Host) | `src/services/sync/`, `src/components/SyncProviderModal.tsx`, `SELF_HOSTING.md` | Architecture | `[In Progress]` |

---

## Detailed Vertical Slices & Checklists

### Slice 0: Project Scaffolding & Security Sandbox
**Goal**: Initialize a fast, modern PWA build environment supporting TypeScript, Vite, Tailwind CSS, and offline caching.
* [x] 0.1 Check and configure runtime environment (Node.js/npm).
* [x] 0.2 Initialize Vite project with TypeScript and React.
* [x] 0.3 Configure Tailwind CSS for responsive mobile and desktop layout styling.
* [x] 0.4 Configure Web App Manifest (`manifest.json`) with cross-platform PWA metadata and icons.
* [x] 0.5 Configure Service Worker (`sw.js`) for offline caching of application shell.
* [x] 0.6 Set up Vitest / test runner for automated unit testing.
* **Verification**: PWA builds cleanly, registers Service Worker, and passes a baseline smoke test. (PASSED)

---

### Slice 1: Zero-Knowledge Cryptographic Core
**Goal**: Implement and verify the client-side encryption and key-derivation engine using the Web Crypto API.
* [x] 1.1 Implement cryptographic key derivation function (`deriveMasterKey(password, salt)`) using PBKDF2 with SHA-256 and 100,000+ iterations.
* [x] 1.2 Implement AES-256-GCM authenticated encryption (`encryptVaultItem(plaintext, key)` -> `{ ciphertext, iv, salt }`).
* [x] 1.3 Implement AES-256-GCM authenticated decryption (`decryptVaultItem(encryptedPayload, key)` -> `plaintext`).
* [x] 1.4 Implement Decryption Canary generator and validator (to verify master password correctness without decrypting entire vault).
* [x] 1.5 Write automated unit tests for:
  * Key derivation determinism.
  * Successful round-trip encryption/decryption.
  * Authentication failure on tampered ciphertext (integrity check).
* **Verification**: Unit tests execute and 100% pass for all crypto operations. (PASSED - 18/18 tests pass)

---

### Slice 2: Local Vault & Offline State Management
**Goal**: Implement client-side persistent storage using IndexedDB so the vault is accessible with zero network latency.
* [x] 2.1 Set up IndexedDB wrapper with stores: `vault_meta` (salt, canary) and `vault_items` (encrypted blobs).
* [x] 2.2 Implement local CRUD operations (`saveItem`, `getItems`, `deleteItem`, `updateItem`).
* [x] 2.3 Implement offline sync queue tracking pending writes when network is unavailable.
* [x] 2.4 Write unit tests for local storage read/write persistence.
* **Verification**: Local vault items can be stored and retrieved offline without errors. (PASSED - 28/28 tests pass)

---

### Slice 3: Responsive Cross-Platform UI & Password Generator
**Goal**: Build clean, touch-friendly (Android) and keyboard-navigable (Windows) interface.
* [x] 3.1 Build Master Password unlock & vault initialization screen.
* [x] 3.2 Build Credential List view with real-time search/filter bar.
* [x] 3.3 Build Credential Detail & Edit modal with masked password fields and show/hide toggle.
* [x] 3.4 Build Secure Clipboard copy button with visual 30-second countdown and automatic clipboard clear.
* [x] 3.5 Build Cryptographic Password Generator modal (configurable length, uppercase, lowercase, numbers, symbols, and strength indicator).
* **Verification**: UI is fully responsive on mobile screen widths (360px+) and desktop monitors; clipboard auto-clears after 30 seconds. (PASSED - 36/36 tests pass)

---

### Slice 4: Inactivity Detection & Auto-Lock Security
**Goal**: Enforce strict auto-lock policy to prevent unauthorized access on unattended screens.
* [x] 4.1 Implement global user activity listener tracking `mousemove`, `keydown`, `touchstart`, and `scroll`.
* [x] 4.2 Set 10-minute countdown timer that triggers `lockVault()` on expiration.
* [x] 4.3 Add window `blur` / `visibilitychange` detection to lock on app minimize (configurable).
* [x] 4.4 Ensure `lockVault()` scrubs encryption keys from volatile memory and resets UI to Unlock Screen.
* [x] 4.5 Write tests verifying key destruction on lock trigger.
* **Verification**: Inactivity timer triggers lock screen and keys cannot be recovered from memory without master password re-entry. (PASSED - 43/43 tests pass)

---

### Slice 5: Firebase Cloud Integration & Real-Time Sync
**Goal**: Sync encrypted records in real-time across Windows and Android devices using Firebase Firestore.
* [x] 5.1 Configure Firebase client SDK (`src/services/firebase.ts`).
* [x] 5.2 Implement user authentication (Firebase Auth - email/password or anonymous/custom session).
* [x] 5.3 Implement Firestore encrypted document schema:
  * Document: `{ id, ciphertext, iv, salt, updatedAt, userId }`.
* [x] 5.4 Attach real-time snapshot listener (`onSnapshot`) to listen for incoming cloud changes.
* [x] 5.5 Implement Last-Write-Wins (LWW) conflict resolution using ISO timestamps.
* [x] 5.6 Implement visual sync state badge (`Synced`, `Syncing`, `Offline`).
* **Verification**: Saving an entry in one tab/browser window updates another window in real-time via Firestore listener. (PASSED - 49/49 tests pass)

---

### Slice 6: WebAuthn Biometric Quick-Unlock
**Goal**: Enable fast authentication using Windows Hello and Android Fingerprint via the Web Authentication API.
* [x] 6.1 Check browser/platform WebAuthn biometric support (`PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable`).
* [x] 6.2 Implement Biometric Registration flow (creating WebAuthn credential and securely wrapping session unlock key).
* [x] 6.3 Implement Biometric Unlock flow (asserting credential to unlock the vault without typing master password).
* [x] 6.4 Implement fallback to Master Password if biometric prompt is cancelled or fails.
* **Verification**: User can unlock vault with biometric prompt on compatible devices. (PASSED - 54/54 tests pass)

---

### Slice 7: Encrypted Backup & Import
**Goal**: Provide data portability and disaster recovery via encrypted JSON export/import.
* [x] 7.1 Implement `exportEncryptedBackup()`: compiles all encrypted vault entries and metadata into a timestamped `.json` file.
* [x] 7.2 Implement `importEncryptedBackup(file)`: parses, validates structure, and merges/restores records into local and cloud stores.
* [x] 7.3 Add UI buttons for "Export Backup" and "Import Backup" with confirmation dialogs.
* **Verification**: Exported file contains only ciphertext; imported backup decrypts successfully with master password. (PASSED - 61/61 tests pass)

---

### Slice 8: End-to-End Interoperability Test
**Goal**: Execute the verification test defined in Section 5 of `SPEC.md`.
* [x] 8.1 Initialize vault on Windows environment, create entry `ProtonMail` (`user@pm.me`, `SecretKey#99`).
* [x] 8.2 Verify real-time sync across second client (simulating Android device).
* [x] 8.3 Verify 10-minute inactivity auto-lock and memory wipe.
* [x] 8.4 Verify biometric quick-unlock.
* [x] 8.5 Verify export backup file generation.
* [x] 8.6 Verify wrong master password rejects cleanly without exposing data.
* **Verification**: All criteria in [SPEC.md Section 5](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/SPEC.md#5-one-simple-test-that-proves-it-works) pass. (PASSED - 66/66 tests pass across 10 suites)

---

### Slice 9: Native Windows Desktop Executable (`.exe`)
**Goal**: Package the zero-knowledge vault into an isolated, standalone Windows desktop application without browser bars, autofill prompts, or web extension interference.
* [x] 9.1 Set up Electron infrastructure (`electron/main.cjs`, `electron/preload.cjs`).
* [x] 9.2 Configure secure desktop environment (`contextIsolation: true`, `nodeIntegration: false`, safe navigation handlers).
* [x] 9.3 Configure `electron-builder` in `package.json` with app metadata, Windows icons, and build targets (portable `.exe`).
* [x] 9.4 Add npm build scripts: `npm run build:exe`.
* [x] 9.5 Compile and verify Windows desktop application binary output (`release/Antigravity Vault 1.0.0.exe`).
* **Verification**: Running `npm run build:exe` compiles a standalone `.exe` that launches the encrypted vault locally. (PASSED - `release/Antigravity Vault 1.0.0.exe` generated cleanly, 103 MB)

---

### Slice 10: Native Android Application Package (`.apk`)
**Goal**: Package the zero-knowledge vault into an Android application package (`.apk`) using Capacitor.
* [x] 10.1 Install and configure Capacitor core & CLI (`@capacitor/core`, `@capacitor/cli`, `@capacitor/android`).
* [x] 10.2 Configure `capacitor.config.ts` (appId: `com.antigravity.vault`, appName: `Antigravity Vault`, webDir: `dist`).
* [x] 10.3 Initialize native Android project scaffold (`android/` directory with Gradle configuration, manifests, and app icons).
* [x] 10.4 Sync web build artifacts to Android project (`npx cap sync android`).
* [x] 10.5 Provide Android APK build automation script (`scripts/build-apk.ps1`) and GitHub Actions CI workflow (`.github/workflows/build-apk.yml`) for direct `.apk` artifact generation.
* **Verification**: Android Gradle structure generates cleanly and Capacitor synchronization succeeds with zero errors. (PASSED - `android/` scaffold created and synced)

---

### Slice 11: 2FA TOTP Authenticator Engine & Hub
**Goal**: Integrate full RFC 6238 TOTP authenticator capabilities into the zero-knowledge vault, supporting both inline 2FA tokens on credential cards and a dedicated Authenticator Hub view.
* [x] 11.1 Implement RFC 6238 TOTP algorithm and Base32 decoding in `src/crypto/totp.ts` using native Web Crypto HMAC.
* [x] 11.2 Implement `otpauth://` URI parser for seamless import of standard 2FA setup strings and keys.
* [x] 11.3 Extend `VaultItemPayload` in `src/crypto/types.ts` with optional TOTP attributes (`totpSecret`, `totpIssuer`, `totpDigits`, `totpPeriod`, `totpAlgorithm`).
* [x] 11.4 Build `TotpBadge` and live countdown timer components with circular animated 30s tickers and 1-click clipboard copy.
* [x] 11.5 Integrate TOTP into `CredentialCard` and `CredentialModal` with smart URI detection and automatic parameter extraction.
* [x] 11.6 Build dedicated `AuthenticatorView` tab/hub providing an authenticators-only experience (large cards, rotating codes, search, and quick 2FA key setup).
* [x] 11.7 Write comprehensive unit tests for TOTP RFC test vectors, Base32 decoding, URI parsing, and vault item encryption roundtrips with 2FA tokens.
* [x] 11.8 Build interactive live Camera QR Scanner & Screenshot Analyzer modal (`QrScannerModal`) powered by `jsQR` for 1-click 2FA setup.
* **Verification**: All TOTP RFC 6238 test vectors pass and test suite reports 100% green tests. (PASSED - 80/80 tests pass across 11 suites)

---

### Slice 12: Open-Source Pluggable Sync & BYODB (1-Click Drive + Self-Host)
**Goal**: Decouple the synchronization engine into pluggable storage providers, supporting 1-Click Google Drive sync for non-technical users, custom self-hosted cloud databases for technical users, and an air-gapped offline mode.
* [x] 12.1 Define the common `SyncProvider` interface in `src/services/sync/types.ts`.
* [x] 12.2 Implement 1-Click Google Drive Sync Provider in `src/services/sync/googleDriveSync.ts` using zero-knowledge encrypted `drive.appdata` storage.
* [x] 12.3 Refactor Firebase sync into `src/services/sync/firebaseSync.ts` with dynamic in-app configuration (removing all hardcoded keys and supporting runtime custom DB credentials).
* [x] 12.4 Build `SyncProviderModal.tsx` allowing users to select between Easy Mode (Google Drive), Pro Mode (Firebase BYODB), and Offline Mode.
* [x] 12.5 Update `SyncBadge.tsx` and header to reflect the active sync provider and connection state.
* [x] 12.6 Create open-source documentation: `SELF_HOSTING.md`, `.env.example`, and updated `README.md`.
* [x] 12.7 Write automated unit tests for provider switching, Drive serialization, and dynamic configuration loading in `src/test/syncProvider.test.ts`.
* **Verification**: All 91 automated unit tests pass across 12 test suites, full production bundle builds cleanly (`tsc && vite build`), and Android assets are synced with Capacitor.
