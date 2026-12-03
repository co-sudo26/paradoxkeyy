# Product Specification: ParadoxKey (Windows & Android)

## 1. Goal
Provide a secure, offline-first Progressive Web App (PWA) running seamlessly on **Windows** and **Android** that delivers real-time cloud sync powered by **Firebase Firestore** with strict **zero-knowledge, client-side encryption** (AES-256-GCM with PBKDF2/Argon2id key derivation). Users can securely create, search, and manage credentials across PC and mobile with instant real-time sync, WebAuthn biometric unlock (Windows Hello & Android Fingerprint), automated 10-minute inactivity auto-lock, and encrypted JSON backup export.

---

## 2. Inputs
* **Authentication**:
  * **Firebase Account Login**: User email and password (or Google Sign-In) to establish the cloud session.
  * **Master Password**: Client-only secret passphrase used to derive the local AES-256 root encryption key (never sent to Firebase).
  * **Biometric Auth Prompt**: WebAuthn credential challenge for quick unlock via Windows Hello or Android Fingerprint.
* **Vault Entries**:
  * Title / Service Name (e.g., `GitHub`)
  * Username / Email
  * Password (user-entered or generated)
  * Target URL / Application Identifier (optional)
  * Notes (optional)
  * 2FA TOTP Secret / `otpauth://` URI (optional for Time-based One-Time Passwords)
* **Search / Filter Query**: Real-time keyword filter to locate stored records.
* **User Activity Events**: Keyboard, mouse, and touch interactions to reset the inactivity timer.
* **Backup File Import**: Optional encrypted `.json` file input for vault restoration.

---

## 3. Outputs
* **Encrypted Firestore Documents**: Zero-knowledge encrypted records (ciphertext, initialization vector (IV), salt, and timestamp) synchronized in real-time across devices.
* **Offline Local Cache**: Encrypted vault cached in IndexedDB with Service Worker support for full offline functionality.
* **Decrypted Credentials View**: Responsive, mobile- and desktop-friendly UI displaying searchable credential cards with masked passwords.
* **Auto-Lock Security Enforcement**: Clears decryption keys from memory and locks the UI after 10 minutes of inactivity or when the app/window is closed.
* **Secure Clipboard Action**: One-click password copy with an automatic clipboard clear after 30 seconds.
* **Cryptographic Password Generator**: Configurable random password generator (length, uppercase, lowercase, numbers, symbols).
* **Encrypted Backup Export**: Downloadable `.json` backup file containing client-encrypted vault items.
* **Sync & Connectivity Indicator**: Visual status badge (`Synced`, `Syncing`, `Offline`).
* **2FA Authenticator Engine & Hub**: Zero-knowledge encrypted RFC 6238 TOTP code generation with real-time 30-second countdown indicators, integrated in credential cards and available via a dedicated Authenticator view.

---

## 4. Three Things Outside Version 1 (Out of Scope)
1. **OS-Level & Browser Extension Autofill**: No native browser extensions or Android Autofill Service integrations; credentials are transferred via copy/paste in V1.
2. **Multi-User Sharing & Team Vaults**: No shared organizational vaults, access permissions, or multi-user credential delegation.
3. **Emergency Account Recovery / Key Escrow**: No emergency contact recovery or backup passphrase reset; losing the master password means the encrypted data cannot be recovered.

---

## 5. One Simple Test That Proves It Works
* **Real-Time Cross-Device Sync, Decryption & Auto-Lock Test**:
  1. **On Windows**: Open the installed PWA, log in with your Firebase account, set Master Password `TestPass#2026`, and add an entry: Title: `GitHub`, Username: `alice@work.com`, Password: `VaultKey987!`.
  2. **On Android**: Open the installed PWA on the Android phone, log into the same account, and enter `TestPass#2026`.
  3. **Real-Time Sync Check**: Confirm `GitHub` appears immediately on Android. Add a new entry `Slack` on Android; verify that it automatically appears on Windows within 2 seconds without a page refresh.
  4. **Backup Check**: Click "Export Backup" on Windows and verify a valid encrypted `.json` backup file is downloaded.
  5. **Auto-Lock Check**: Leave the app idle for 10 minutes (or close the window/tab); verify the vault auto-locks, purges keys from memory, and requires the Master Password or biometric prompt to re-enter.
  6. **Security / Failure Check**: Attempt to unlock with an incorrect master password; confirm that decryption fails with an error and zero plaintext data is exposed.

---

## 6. Document Ecosystem Links
* **Goals & Vision**: [GOAL.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/GOAL.md)
* **Execution Plan & Checklists**: [PLAN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PLAN.md)
* **Project Brain & State Tracker**: [PROJECT_BRAIN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PROJECT_BRAIN.md)
* **Agent Directives**: [AGENTS.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/AGENTS.md)
* **Cursor Control Rules**: [.cursorrules](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/.cursorrules)

