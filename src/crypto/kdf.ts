/**
 * Key Derivation Engine using PBKDF2-HMAC-SHA-256.
 * Adheres to OWASP and W3C Web Cryptography Standards.
 */

export const DEFAULT_PBKDF2_ITERATIONS = 100_000;

/**
 * Derives a 256-bit AES-GCM CryptoKey from a master password and salt.
 * The derived key is marked as non-extractable to prevent accidental export.
 *
 * @param password Plaintext master password.
 * @param salt Salt buffer (at least 16 bytes).
 * @param iterations Number of PBKDF2 iterations (defaults to 100,000).
 * @returns Non-extractable AES-256-GCM CryptoKey.
 */
export async function deriveMasterKey(
  password: string,
  salt: Uint8Array,
  iterations = DEFAULT_PBKDF2_ITERATIONS
): Promise<CryptoKey> {
  if (!password || password.length === 0) {
    throw new Error('Master password cannot be empty');
  }
  if (!salt || salt.byteLength < 16) {
    throw new Error('Salt must be at least 16 bytes');
  }

  const encoder = new TextEncoder();
  const passwordBytes = encoder.encode(password);

  // 1. Import raw password bytes as a PBKDF2 base key
  const baseKey = await globalThis.crypto.subtle.importKey(
    'raw',
    passwordBytes,
    { name: 'PBKDF2' },
    false,
    ['deriveKey']
  );

  // 2. Derive 256-bit AES-GCM symmetric key
  const derivedKey = await globalThis.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations: iterations,
      hash: 'SHA-256',
    },
    baseKey,
    {
      name: 'AES-GCM',
      length: 256,
    },
    false, // Non-extractable for memory safety
    ['encrypt', 'decrypt']
  );

  return derivedKey;
}
