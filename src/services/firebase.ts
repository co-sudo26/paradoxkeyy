/**
 * Firebase Client SDK Configuration & Authentication Service.
 * Supports Bring-Your-Own-Database (BYODB) for open-source self-hosters:
 * - Dynamic custom configuration via localStorage ('paradoxkey_custom_firebase_config')
 * - Environment variables (VITE_FIREBASE_*)
 * - Safe fallback default demo configuration
 */

import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  signInAnonymously,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  GoogleAuthProvider,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  User,
  Auth,
} from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';

const env = (import.meta as unknown as { env?: Record<string, string> }).env || {};

const CUSTOM_CONFIG_KEY = 'paradoxkey_custom_firebase_config';

/**
 * Resolves active Firebase config:
 * 1. Checks user-supplied custom JSON config in localStorage
 * 2. Checks build environment variables (.env)
 * 3. Falls back to default demonstration instance
 */
export function getActiveFirebaseConfig() {
  try {
    const custom = localStorage.getItem(CUSTOM_CONFIG_KEY);
    if (custom) {
      const parsed = JSON.parse(custom);
      if (parsed.projectId && parsed.apiKey) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('[Firebase] Could not parse custom config from localStorage:', e);
  }

  return {
    apiKey: env.VITE_FIREBASE_API_KEY || 'AIzaSyAZRXG2kmsfONqnhm4HgqTnR_1ITqqdLtM',
    authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || 'vault-e065b.firebaseapp.com',
    projectId: env.VITE_FIREBASE_PROJECT_ID || 'vault-e065b',
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || 'vault-e065b.firebasestorage.app',
    messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '1022159953337',
    appId: env.VITE_FIREBASE_APP_ID || '1:1022159953337:web:8af32eb3ef2105bc7f2a68',
  };
}

let appInstance: FirebaseApp | null = null;
let authInstance: Auth | null = null;
let dbInstance: Firestore | null = null;

export function resetFirebaseInstances() {
  appInstance = null;
  authInstance = null;
  dbInstance = null;
}

export function getFirebaseApp(): FirebaseApp {
  if (!appInstance) {
    const config = getActiveFirebaseConfig();
    const existingApps = getApps();
    appInstance = existingApps.length > 0 ? getApp() : initializeApp(config);
  }
  return appInstance;
}

export function getFirebaseAuth(): Auth {
  if (!authInstance) {
    authInstance = getAuth(getFirebaseApp());
  }
  return authInstance;
}

export function getFirestoreDB(): Firestore {
  if (!dbInstance) {
    dbInstance = getFirestore(getFirebaseApp());
  }
  return dbInstance;
}

/**
 * Initializes or restores an authentication session (preserves existing logged in user).
 */
export async function initializeAuthSession(): Promise<User | null> {
  const auth = getFirebaseAuth();
  if (auth.currentUser) {
    return auth.currentUser;
  }

  // Wait briefly for Firebase Auth to restore persisted session from IndexedDB/LocalStorage
  return new Promise((resolve) => {
    const unsub = onAuthStateChanged(auth, (user) => {
      unsub();
      resolve(user);
    });
  });
}

/**
 * Signs in with email and cloud account password.
 */
export async function signInWithEmail(email: string, pass: string): Promise<User> {
  const auth = getFirebaseAuth();
  const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
  return cred.user;
}

/**
 * Signs in with Google account (Gmail 1-Click popup via Firebase Auth)
 */
export async function signInWithGoogle(): Promise<User> {
  const auth = getFirebaseAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(auth, provider);
  return cred.user;
}

/**
 * Creates a new cloud account with email and password.
 */
export async function signUpWithEmail(email: string, pass: string): Promise<User> {
  const auth = getFirebaseAuth();
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
  return cred.user;
}

/**
 * Signs out the current cloud user.
 */
export async function signOutUser(): Promise<void> {
  const auth = getFirebaseAuth();
  await signOut(auth);
}

/**
 * Sends a password reset email for the cloud sync account.
 */
export async function sendPasswordReset(email: string): Promise<void> {
  const auth = getFirebaseAuth();
  await sendPasswordResetEmail(auth, email.trim());
}

/**
 * Subscribes to Firebase auth state changes.
 */
export function subscribeToAuthState(callback: (user: User | null) => void): () => void {
  const auth = getFirebaseAuth();
  return onAuthStateChanged(auth, callback);
}

/**
 * Optional anonymous sign-in for zero-credential cloud sessions.
 */
export async function signInAnonymouslyUser(): Promise<User> {
  const auth = getFirebaseAuth();
  const cred = await signInAnonymously(auth);
  return cred.user;
}
