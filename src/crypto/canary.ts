/**
 * Decryption Canary Engine.
 * Enables zero-knowledge verification of the master password without having to
 * decrypt the entire vault or store password hashes.
 */

import { CanaryData } from './types';
import { encryptText, decryptText } from './cipher';
import { uint8ArrayToBase64, base64ToUint8Array } from './utils';

export const CANARY_MAGIC_VALUE = 'PARADOXKEY_VAULT_CANARY_V1_OK';
const LEGACY_CANARY_MAGIC_VALUE = 'ANTIGRAVITY_VAULT_CANARY_V1_OK';

/**
 * Creates a new canary record from a derived master key and salt.
 *
 * @param key The derived master CryptoKey.
 * @param salt The PBKDF2 salt used to derive the key.
 * @returns CanaryData containing canaryCiphertext, canaryIv, and salt (all Base64).
 */
export async function createCanary(
  key: CryptoKey,
  salt: Uint8Array
): Promise<CanaryData> {
  const encrypted = await encryptText(CANARY_MAGIC_VALUE, key);
  return {
    canaryCiphertext: encrypted.ciphertext,
    canaryIv: encrypted.iv,
    salt: uint8ArrayToBase64(salt),
  };
}

/**
 * Validates a candidate master key against the stored CanaryData.
 *
 * @param canary Stored CanaryData containing ciphertext, iv, and salt.
 * @param candidateKey Candidate CryptoKey derived from user-entered password.
 * @returns boolean indicating whether the key successfully authenticates and decrypts the canary.
 */
export async function validateCanary(
  canary: CanaryData,
  candidateKey: CryptoKey
): Promise<boolean> {
  try {
    const decrypted = await decryptText(
      canary.canaryCiphertext,
      canary.canaryIv,
      candidateKey
    );
    return decrypted === CANARY_MAGIC_VALUE || decrypted === LEGACY_CANARY_MAGIC_VALUE;
  } catch {
    // Decryption failed due to authentication tag mismatch or bad key
    return false;
  }
}

/**
 * Helper to extract the salt Uint8Array from CanaryData.
 */
export function getCanarySaltBytes(canary: CanaryData): Uint8Array {
  return base64ToUint8Array(canary.salt);
}
