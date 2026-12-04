# ParadoxKey 🛡️

> **Zero-Knowledge, Cross-Platform Password Manager & 2FA Authenticator Hub**  
> Running seamlessly on **Web, Windows, and Android** with 1-Click Google Drive sync, Bring-Your-Own-Database (Firebase Firestore), offline air-gapped persistence, WebAuthn biometric unlock, and client-side AES-256-GCM encryption.

---

## 🌟 Key Features

* **Modern Security Dashboard**: Sleek Black, Ash & Green interface featuring a sidebar navigation, `Ctrl + K` instant search, live **Security Score** overview, Recent Items, and Quick Actions.
* **Zero-Knowledge Security**: All encryption occurs locally using standard W3C Web Crypto APIs (`AES-256-GCM`). Raw passwords, master passwords, TOTP secrets, and notes **NEVER** leave your browser unencrypted.
* **Pluggable Multi-Provider Sync**:
  * **1-Click Google Drive (Easy Mode)**: Zero-config personal sync using Google Drive's hidden `drive.appdata` folder with bi-directional Last-Write-Wins (LWW) merge across PC and Android.
  * **Bring-Your-Own-Database (Pro / Self-Hosted)**: Real-time multi-device sync with custom Firebase Firestore instances via in-app JSON configuration or `.env`.
  * **Air-Gapped Offline Mode**: 100% local persistence in encrypted IndexedDB. Zero network requests.
* **Custom Categories**: Organize credentials with built-in categories or create your own custom categories directly from the filter bar or credential modal.
* **RFC 6238 2FA Authenticator Engine & Hub**: Built-in two-factor authentication with 30-second live circular countdown timers, inline token generation on credential cards, and camera/image QR code scanning.
* **Key Derivation (PBKDF2)**: Derives 256-bit AES-GCM symmetric keys using PBKDF2 with SHA-256 and **100,000 iterations** combined with a CSPRNG 16-byte cryptographic salt.
* **Canary Authentication & Vault Reset**: Password correctness is verified using a zero-knowledge Canary string (`"PARADOXKEY_VAULT_CANARY_V1_OK"`), with a built-in `[Reset Vault]` flow if a master password is forgotten.
* **Volatile Memory Scrubbing**: Master keys are held strictly in runtime volatile memory while unlocked. On inactivity timeout (10 minutes), window blur/minimize, or manual lock, keys are actively scrubbed.
* **WebAuthn Biometrics**: Quick-unlock using **Windows Hello** (PIN/Face) or **Android Fingerprint** without typing your master password each time.
* **Smart Encrypted Backups**: Portable, timestamped `.json` backup archives with automatic **re-encryption** when restoring backups created under a different vault salt or older master password.

---

## 🚀 Quick Start & Development

### Prerequisites
* Node.js LTS (v20+ or v24+)
* npm v10+

### Setup & Run
```bash
# Install dependencies
npm install

# Run automated test suite
npm test

# Launch local development server
npm run dev

# Compile production PWA bundle
npm run build

# Preview production build locally
npm run preview
```

---

## 📖 Self-Hosting & Deployment

For step-by-step instructions on deploying your own instance to Vercel, Netlify, Firebase Hosting, or local servers, see [SELF_HOSTING.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/SELF_HOSTING.md).

For environment configuration options, see `.env.example`.

---

## 📱 Cross-Platform Installation

### Windows (Desktop PWA)
1. Open the application URL in **Google Chrome** or **Microsoft Edge**.
2. Click the **Install** button in the address bar (or menu `...` -> *Apps* -> *Install ParadoxKey*).
3. The app opens in its own standalone window with desktop shortcuts and Windows Hello biometric support.

### Android (Mobile PWA)
1. Open the application URL in **Chrome for Android**.
2. Tap the browser menu `⋮` and select **Add to Home screen** / **Install app**.
3. Launch ParadoxKey from your home screen. It behaves like a native Android application with offline support and fingerprint quick-unlock.

---

## 🧪 Test Coverage & Invariants

ParadoxKey contains exhaustive automated test suites covering:
* Web Crypto API (AES-256-GCM, PBKDF2 key derivation, Canary validation)
* RFC 6238 TOTP Authenticator algorithms and standard RFC test vectors
* IndexedDB encrypted-at-rest storage and migration
* Sync providers (Google Drive container format, Firebase dynamic BYODB, Offline mode)
* Biometric enrollment and signature verification
* Secure clipboard auto-clearing
* Password generation entropy and character distribution
