/**
 * Authenticated Symmetric Encryption Engine using AES-256-GCM.
 * Provides confidentiality, integrity, and authenticity.
 */

import { EncryptedPayload } from './types';
import { generateIV, arrayBufferToBase64, base64ToUint8Array, uint8ArrayToBase64 } from './utils';

/**
 * Encrypts a string plaintext using AES-256-GCM.
 *
 * @param plaintext Plaintext string to encrypt.
 * @param key AES-GCM CryptoKey.
 * @param customIv Optional custom 12-byte IV (generated if not provided).
 * @returns Object with base64 ciphertext (including auth tag) and base64 IV.
 */
export async function encryptText(
  plaintext: string,
  key: CryptoKey,
  customIv?: Uint8Array
): Promise<EncryptedPayload> {
  const iv = customIv || generateIV(12);
  const encoder = new TextEncoder();
  const plaintextBytes = encoder.encode(plaintext);

  const ciphertextBuffer = await globalThis.crypto.subtle.encrypt(
    {
      name: 'AES-GCM',
      iv: iv as unknown as BufferSource,
      tagLength: 128, // 128-bit authentication tag
    },
    key,
    plaintextBytes as unknown as BufferSource
  );

  return {
    ciphertext: arrayBufferToBase64(ciphertextBuffer),
    iv: uint8ArrayToBase64(iv),
  };
}

/**
 * Decrypts an AES-256-GCM encrypted payload back to plaintext.
 * Throws an error if the key is incorrect or if the ciphertext has been tampered with.
 *
 * @param ciphertext Base64 encoded ciphertext (including auth tag).
 * @param iv Base64 encoded 12-byte IV.
 * @param key AES-GCM CryptoKey.
 * @returns Decrypted string plaintext.
 */
export async function decryptText(
  ciphertext: string,
  iv: string,
  key: CryptoKey
): Promise<string> {
  const ciphertextBytes = base64ToUint8Array(ciphertext);
  const ivBytes = base64ToUint8Array(iv);

  try {
    const decryptedBuffer = await globalThis.crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: ivBytes as unknown as BufferSource,
        tagLength: 128,
      },
      key,
      ciphertextBytes as unknown as BufferSource
    );

    const decoder = new TextDecoder();
    return decoder.decode(decryptedBuffer);
  } catch (error) {
    throw new Error('Authentication failed: Invalid key or corrupted/tampered ciphertext');
  }
}

/**
 * Serializes and encrypts an arbitrary structured vault item.
 *
 * @param item JavaScript object to encrypt.
 * @param key AES-GCM CryptoKey.
 * @returns Encrypted payload containing ciphertext and iv.
 */
export async function encryptVaultItem<T>(
  item: T,
  key: CryptoKey
): Promise<EncryptedPayload> {
  const serialized = JSON.stringify(item);
  return encryptText(serialized, key);
}

/**
 * Decrypts and deserializes a vault item back to its original object type.
 *
 * @param payload Encrypted payload with ciphertext and iv.
 * @param key AES-GCM CryptoKey.
 * @returns Deserialized object of type T.
 */
export async function decryptVaultItem<T>(
  payload: EncryptedPayload,
  key: CryptoKey
): Promise<T> {
  const decryptedJson = await decryptText(payload.ciphertext, payload.iv, key);
  try {
    return JSON.parse(decryptedJson) as T;
  } catch {
    throw new Error('Failed to parse decrypted vault item: Invalid JSON');
  }
}
