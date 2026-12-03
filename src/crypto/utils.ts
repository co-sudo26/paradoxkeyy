/**
 * Cryptographic utility functions for byte conversions and secure entropy.
 */

/**
 * Converts a Uint8Array into a standard Base64 string.
 */
export function uint8ArrayToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

/**
 * Converts an ArrayBuffer into a standard Base64 string.
 */
export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  return uint8ArrayToBase64(new Uint8Array(buffer));
}

/**
 * Converts a Base64 string into a Uint8Array.
 */
export function base64ToUint8Array(base64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(base64, 'base64');
    return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Generates cryptographically secure pseudorandom bytes.
 */
export function generateRandomBytes(length: number): Uint8Array {
  if (length <= 0) {
    throw new Error('Length must be greater than 0');
  }
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

/**
 * Generates a 16-byte random salt for PBKDF2 key derivation.
 */
export function generateSalt(length = 16): Uint8Array {
  return generateRandomBytes(length);
}

/**
 * Generates a 12-byte standard initialization vector (IV) for AES-GCM.
 */
export function generateIV(length = 12): Uint8Array {
  return generateRandomBytes(length);
}
