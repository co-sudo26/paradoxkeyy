# Project Brain: Memory, Architecture & State Tracker

## 1. Executive Summary & Purpose
This document serves as the persistent memory, architectural ledger, and active execution monitor for the Cross-Platform Password Manager project. Any AI assistant or developer working on this codebase **must** read this file first to know where work stopped and what comes next.

---

## 2. Current Execution State ("Where We Stopped")

| Field | Status / Value |
| :--- | :--- |
| **Current Phase** | **Phase 12 (Pluggable Multi-Provider Sync & Open-Source BYODB) - Complete** |
| **Active Slice** | **Slice 12: Pluggable Sync & BYODB (1-Click Drive + OneDrive + Self-Host)** |
| **Last Completed Action** | Implemented Option 1 (Static Hosting + Baked-in 1-Click OAuth): added `oauthConfig.ts` (`VITE_GOOGLE_CLIENT_ID` / `VITE_ONEDRIVE_CLIENT_ID`), bi-directional LWW Drive merge in `syncManager.ts`, fresh-device 1-Click Drive/OneDrive restore on `UnlockScreen.tsx`, cleaned simulation clutter from `SyncProviderModal.tsx`, and verified 97/97 tests and clean build. |
| **Exact Next Step** | User adds `VITE_GOOGLE_CLIENT_ID` (and optional `VITE_ONEDRIVE_CLIENT_ID`) to `.env`, rebuilds, and deploys to static hosting (Cloudflare Pages / GitHub Pages / Firebase Hosting). |
| **Current Blocker(s)** | None |
| **Environment Status** | Windows 11 PowerShell. Node.js v24.20.0, npm 11.19.0. All 97 tests pass across 12 suites. Full build verified. |

### State Resume Protocol
Whenever starting or resuming a session:
1. Open this file ([PROJECT_BRAIN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PROJECT_BRAIN.md)) and verify the **Exact Next Step**.
2. Cross-reference the corresponding slice checklist in [PLAN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PLAN.md).
3. Implement *only* that slice's sub-tasks, run the slice verification test.
4. Mark items complete in [PLAN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PLAN.md) and update the table above with the new **Last Completed Action** and **Exact Next Step**.

---

## 3. System Architecture & Zero-Knowledge Flow

```mermaid
sequenceDiagram
    autonumber
    actor User as User (PC / Android)
    participant UI as Responsive PWA UI
    participant Memory as Volatile Key Ring (Memory)
    participant Crypto as Web Crypto Engine (AES-256-GCM)
    participant LocalDB as Offline Cache (IndexedDB)
    participant Cloud as Firebase Firestore (Cloud)

    User->>UI: Enter Master Password
    UI->>Crypto: PBKDF2 / Argon2id (MasterPass + Salt)
    Crypto-->>Memory: Root Encryption Key (SymmetricKey)
    UI->>UI: Decrypt Canary String (Verify correctness)

    alt Add / Update Credential
        User->>UI: Save Credential (Title, User, Pass)
        UI->>Crypto: Encrypt(Payload, SymmetricKey, IV)
        Crypto-->>UI: Ciphertext + IV + Salt + Timestamp
        UI->>LocalDB: Put encrypted blob (Offline Ready)
        UI->>Cloud: Sync encrypted doc via Firestore API
    end

    alt Real-Time Sync on Other Device
        Cloud-->>UI: Snapshot Listener (New Encrypted Doc)
        UI->>LocalDB: Cache encrypted doc
        UI->>Crypto: Decrypt(Ciphertext, SymmetricKey, IV)
        Crypto-->>UI: Plaintext Record
        UI-->>User: Update Credential List in Real-Time
    end

    alt Inactivity Timer (10 min) or App Close
        UI->>Memory: Zero out & scrub Root Encryption Key
        UI-->>User: Lock Screen Displayed
    end
```

---

## 4. Architectural Decision Records (ADRs)

### ADR-001: PWA over Native Compiled Frameworks
* **Context**: Need immediate, friction-free deployment on both Windows and Android without requiring heavy localized desktop SDK installations.
* **Decision**: Build an installable Progressive Web App (PWA) with Service Worker and Web Manifest.
* **Consequence**: Users install natively via Chrome/Edge with 1-click on Windows and "Add to Home Screen" on Android. Full offline support via IndexedDB.

### ADR-002: Client-Side Zero-Knowledge Encryption via Web Crypto API
* **Context**: Complete privacy and data protection across all platforms.
* **Decision**: Use the W3C standard Web Crypto API (`window.crypto.subtle`). Key derivation via PBKDF2 (SHA-256, 100,000+ iterations) into AES-256-GCM.
* **Consequence**: Native hardware-accelerated cryptographic operations with zero external unverified third-party binary dependencies.

### ADR-003: Real-Time Sync with Firebase Firestore
* **Context**: Changes made on Windows must instantly show on Android and vice-versa.
* **Decision**: Use Firebase Firestore with real-time snapshot listeners (`onSnapshot`).
* **Consequence**: Instant updates across active devices. Firestore only stores encrypted binary/base64 blobs, user ID, and timestamps.

### ADR-004: Inactivity Timeout & Memory Scrubbing
* **Context**: Prevent credential exposure if device is left unattended.
* **Decision**: Global event listener tracking mouse, key, and touch events with a 10-minute timeout. On timeout or window unload, the encryption key reference is discarded and garbage-collected.

---

## 5. Security & Invariant Rules
1. **Never transmit master password**: Master password is never transmitted or stored anywhere.
2. **Never log secrets**: `console.log` and error logs must never include raw payloads, master passwords, or decrypted credentials.
3. **Always authenticate payloads**: AES-GCM provides authenticated encryption with associated data (AEAD); tampered ciphertexts will strictly throw an authentication tag mismatch error.

---

## 6. Document Map
* [SPEC.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/SPEC.md) - Product specifications & out-of-scope definitions.
* [GOAL.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/GOAL.md) - High-level vision and milestone metrics.
* [PLAN.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/PLAN.md) - Step-by-step vertical slice execution checklist.
* [AGENTS.md](file:///c:/Users/Sharushan/Documents/ANITIGRAVITY%20PROJECT/AGENTS.md) - Agent workflow instructions & rules.
