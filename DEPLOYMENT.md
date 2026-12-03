# Deployment & Production Distribution Guide

This document outlines how to deploy the Antigravity Vault Progressive Web App (PWA) to production hosting platforms with HTTPS, Service Worker support, and secure header configuration.

---

## 1. Prerequisites for PWA Installation

To qualify as an installable PWA on Windows (Edge/Chrome) and Android (Chrome):
* **HTTPS**: The app must be served over a secure TLS connection (or `localhost` for local testing).
* **Web App Manifest**: Served at `/manifest.json` with `standalone` display mode and standard icon definitions.
* **Active Service Worker**: Registered at `/sw.js` capable of responding to offline fetch requests.

All three requirements are pre-configured in this repository.

---

## 2. Deploying to Firebase Hosting (Recommended)

Because Firebase Authentication and Firestore are already integrated, Firebase Hosting provides zero-configuration deployment with free automatic SSL.

### Steps:
1. Install Firebase CLI:
   ```bash
   npm install -g firebase-tools
   ```
2. Authenticate:
   ```bash
   firebase login
   ```
3. Initialize hosting (select your existing Firebase project):
   ```bash
   firebase init hosting
   ```
   * What do you want to use as your public directory? **`dist`**
   * Configure as a single-page app (rewrite all urls to /index.html)? **`Yes`**
   * Set up automatic builds and deploys with GitHub? **`Optional (No)`**
4. Compile the production bundle:
   ```bash
   npm run build
   ```
5. Deploy:
   ```bash
   firebase deploy --only hosting
   ```
6. Your live PWA URL will be output: `https://<YOUR-PROJECT-ID>.web.app`.

---

## 3. Deploying to Vercel

1. Install Vercel CLI or connect via GitHub:
   ```bash
   npm install -g vercel
   vercel
   ```
2. Build Command: `npm run build`
3. Output Directory: `dist`
4. Create `vercel.json` for SPA routing:
   ```json
   {
     "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
   }
   ```

---

## 4. Deploying to Netlify

1. Build Command: `npm run build`
2. Publish Directory: `dist`
3. Create `public/_redirects`:
   ```
   /*    /index.html   200
   ```

---

## 5. Security Headers (Recommended)

When serving `dist/` in production, configure your web server or hosting provider to return these response headers:

```http
Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline' https://apis.google.com https://*.firebaseio.com; connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com; style-src 'self' 'unsafe-inline'; img-src 'self' data:;
X-Content-Type-Options: nosniff
X-Frame-Options: DENY
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: publickey-credentials-get=(self), publickey-credentials-create=(self), clipboard-write=(self)
```
*(Note: `publickey-credentials-get` and `publickey-credentials-create` permit WebAuthn biometric unlock on your origin).*

---

## 6. Verifying Cross-Platform PWA Installation

### Windows Hello Biometric Test:
1. Open the hosted URL in Microsoft Edge or Google Chrome on a Windows PC equipped with a Hello PIN, camera, or fingerprint reader.
2. In the omnibox, click the **Install** icon.
3. Once opened in the app window, click **Biometrics** in the top action bar to enroll your device.
4. Lock the vault and verify the **Unlock with Windows Hello** prompt appears and functions.

### Android Fingerprint Test:
1. Open the hosted URL in Chrome on an Android device.
2. Tap the `⋮` menu -> **Install app** or **Add to Home screen**.
3. Launch from the Android launcher and verify offline functionality (turn on Airplane mode; the app opens instantly from IndexedDB cache).
4. Enroll fingerprint biometrics and verify 1-touch unlock.
