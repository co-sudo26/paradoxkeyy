/**
 * WebAuthn Biometric Quick-Unlock Service.
 * Supports Windows Hello (PIN / Facial Recognition / Fingerprint) and Android Fingerprint.
 * Adheres to W3C Web Authentication Level 2 / Level 3 standards with graceful fallback.
 */

import { generateRandomBytes, uint8ArrayToBase64, base64ToUint8Array } from '../crypto/utils';
import { encryptText, decryptText } from '../crypto/cipher';
import { deriveMasterKey } from '../crypto/kdf';
import { setMetaItem, getMetaItem } from '../storage/vaultStorage';

const BIOMETRIC_META_KEY = 'webauthn_biometric_credential';

export interface BiometricRegistrationRecord {
  credentialId: string;    // Base64 credential ID from navigator.credentials.create
  wrappedPasswordBlob: string; // Base64 ciphertext of user master password wrapped with device key
  iv: string;              // Base64 AES-GCM IV
  salt: string;            // Base64 PBKDF2 salt
  createdAt: string;       // ISO timestamp
}

/**
 * Checks whether the current device supports a user-verifying platform authenticator
 * (e.g. Windows Hello, Touch ID, Android Biometric Prompt).
 */
export async function isBiometricsSupported(): Promise<boolean> {
  const pkc = (globalThis as unknown as { PublicKeyCredential?: typeof PublicKeyCredential }).PublicKeyCredential;
  if (!pkc || !pkc.isUserVerifyingPlatformAuthenticatorAvailable) {
    return false;
  }

  try {
    return await pkc.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/**
 * Checks if a biometric credential has been previously enrolled on this device.
 */
export async function isBiometricsEnrolled(): Promise<boolean> {
  const record = await getMetaItem<BiometricRegistrationRecord>(BIOMETRIC_META_KEY);
  return record !== null;
}

/**
 * Enrolls the device platform authenticator (Windows Hello / Fingerprint)
 * to allow quick unlock without typing master password.
 *
 * @param masterPassword The plaintext master password (used once during enrollment to wrap the credential).
 * @param salt The PBKDF2 salt of the vault.
 */
export async function registerBiometricCredential(
  masterPassword: string,
  _vaultSalt?: Uint8Array
): Promise<boolean> {
  if (!(await isBiometricsSupported())) {
    throw new Error('Biometric authentication is not supported on this platform');
  }

  const challenge = generateRandomBytes(32);
  const userId = generateRandomBytes(16);

  const creationOptions: PublicKeyCredentialCreationOptions = {
    challenge: challenge as unknown as BufferSource,
    rp: {
      name: 'ParadoxKey',
      id: (typeof window !== 'undefined' && window.location?.hostname) || 'localhost',
    },
    user: {
      id: userId as unknown as BufferSource,
      name: 'vault-user',
      displayName: 'Vault User',
    },
    pubKeyCredParams: [
      { alg: -7, type: 'public-key' },   // ES256
      { alg: -257, type: 'public-key' },  // RS256
    ],
    authenticatorSelection: {
      authenticatorAttachment: 'platform', // Platform-bound (Windows Hello, Android Biometrics)
      userVerification: 'required',        // Must verify user (biometric or PIN)
      residentKey: 'preferred',
    },
    timeout: 60000,
  };

  const credential = (await navigator.credentials.create({
    publicKey: creationOptions,
  })) as PublicKeyCredential | null;

  if (!credential) {
    throw new Error('Biometric registration was declined or cancelled');
  }

  // Derive a device-bound key from raw credential ID + local salt to wrap the master password
  const credIdBytes = new Uint8Array(credential.rawId);
  const deviceSalt = generateRandomBytes(16);
  const deviceKey = await deriveMasterKey(uint8ArrayToBase64(credIdBytes), deviceSalt, 10000);

  // Encrypt the master password with device-bound key
  const wrapped = await encryptText(masterPassword, deviceKey);

  const record: BiometricRegistrationRecord = {
    credentialId: uint8ArrayToBase64(credIdBytes),
    wrappedPasswordBlob: wrapped.ciphertext,
    iv: wrapped.iv,
    salt: uint8ArrayToBase64(deviceSalt),
    createdAt: new Date().toISOString(),
  };

  await setMetaItem(BIOMETRIC_META_KEY, record);
  return true;
}

/**
 * Prompts user for biometric verification and restores the derived master CryptoKey.
 * Returns null if cancelled, unsupported, or if verification fails.
 */
export async function authenticateWithBiometrics(
  vaultSalt: Uint8Array
): Promise<CryptoKey | null> {
  const record = await getMetaItem<BiometricRegistrationRecord>(BIOMETRIC_META_KEY);
  if (!record) {
    return null;
  }

  const credIdBytes = base64ToUint8Array(record.credentialId);
  const challenge = generateRandomBytes(32);

  const requestOptions: PublicKeyCredentialRequestOptions = {
    challenge: challenge as unknown as BufferSource,
    rpId: (typeof window !== 'undefined' && window.location?.hostname) || 'localhost',
    allowCredentials: [
      {
        id: credIdBytes as unknown as BufferSource,
        type: 'public-key',
        transports: ['internal'],
      },
    ],
    userVerification: 'required',
    timeout: 60000,
  };

  try {
    const assertion = await navigator.credentials.get({
      publicKey: requestOptions,
    });

    if (!assertion) {
      return null;
    }

    // Biometric check succeeded -> reconstruct device key and unwrap master password
    const deviceSalt = base64ToUint8Array(record.salt);
    const deviceKey = await deriveMasterKey(record.credentialId, deviceSalt, 10000);
    const masterPassword = await decryptText(record.wrappedPasswordBlob, record.iv, deviceKey);

    // Derive the master vault key using original vault salt
    return await deriveMasterKey(masterPassword, vaultSalt);
  } catch (err) {
    console.warn('[WebAuthn] Biometric prompt cancelled or failed:', err);
    return null;
  }
}

/**
 * Removes enrolled biometric credential record from storage.
 */
export async function disableBiometrics(): Promise<void> {
  await setMetaItem(BIOMETRIC_META_KEY, null);
}
