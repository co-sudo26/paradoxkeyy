# ParadoxKey Self-Hosting & Deployment Guide

ParadoxKey is designed with a pluggable architecture so that any user—from beginner to experienced developer—can run, deploy, and synchronize their passwords safely under a zero-knowledge security model.

---

## 1. Sync Modes

ParadoxKey provides three built-in synchronization options:

### Mode A: 1-Click Google Drive Sync (Non-Technical Users)
* **Best for**: Everyday users who want automatic cross-device sync with zero configuration.
* **Storage**: Encrypted JSON container saved directly inside your personal Google Drive AppData hidden folder (`drive.appdata`).
* **Zero Knowledge**: Passwords, notes, and 2FA secrets are encrypted locally using AES-256-GCM before uploading. Google cannot read your vault data.
* **Setup**:
  1. Open ParadoxKey.
  2. Click the **Sync Badge** in the top navigation bar.
  3. Select **Google Drive (Easy 1-Click)** and connect.

---

### Mode B: Bring-Your-Own-Database (Technical Users / Self-Hosters)
* **Best for**: Developers and sysadmins who want dedicated cloud infrastructure with real-time multi-device sync.
* **Database**: Your own Google Firebase Firestore instance.
* **In-App Setup**:
  1. Create a free project at [Firebase Console](https://console.firebase.google.com).
  2. Enable **Firestore Database** (test/production mode with user authentication rules).
  3. Enable **Authentication** (Email/Password provider).
  4. Copy your Web App configuration JSON from Project Settings.
  5. In ParadoxKey, click the **Sync Badge** > **Self-Hosted (BYODB)** > paste your configuration JSON.

---

### Mode C: Air-Gapped Offline Mode
* **Best for**: High-security environments where data must never leave the machine.
* **Storage**: 100% localized in browser/device encrypted IndexedDB.
* **Network**: Zero external requests or cloud dependencies.

---

## 2. Deploying Your Own Web Instance

### Option 1: Vercel or Netlify (Static Web Hosting)
1. Fork or clone this repository.
2. Link your repository in Vercel or Netlify.
3. Set build settings:
   * **Build Command**: `npm run build`
   * **Publish Directory**: `dist`
4. (Optional) Set environment variables matching `.env.example` if you want predefined Firebase defaults.
5. Deploy.

### Option 2: Firebase Hosting
1. Install Firebase CLI: `npm install -g firebase-tools`
2. Log in: `firebase login`
3. Build the app: `npm run build`
4. Deploy: `firebase deploy --only hosting`

### Option 3: Local Self-Hosted Server
```bash
git clone <your-repo-url>
cd paradoxkey
npm install
npm run build
npm run preview
```
Open your browser at `http://localhost:4173`.
