/**
 * RFC 6238 TOTP (Time-Based One-Time Password) Cryptographic Engine
 * Complies with RFC 4226 (HOTP) and RFC 6238 (TOTP) standards.
 * Uses native Web Crypto API (`crypto.subtle`) for high-performance,
 * zero-dependency, hardware-accelerated HMAC computation.
 */

import { TotpOptions, ParsedOtpAuthUri, TotpAlgorithm } from './types';

// RFC 4648 Base32 alphabet
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/**
 * Decodes an RFC 4648 Base32 string into a Uint8Array.
 * Handles uppercase, lowercase, whitespace, and padding ('=').
 */
export function base32ToBytes(base32: string): Uint8Array {
  // Strip whitespace, hyphens, and padding
  const sanitized = base32.toUpperCase().replace(/[\s\-=]/g, '');

  if (!sanitized) {
    throw new Error('Base32 secret cannot be empty');
  }

  // Validate characters
  for (let i = 0; i < sanitized.length; i++) {
    if (BASE32_ALPHABET.indexOf(sanitized[i]) === -1) {
      throw new Error(`Invalid Base32 character encountered: '${sanitized[i]}'`);
    }
  }

  const length = sanitized.length;
  let bits = 0;
  let value = 0;
  let index = 0;
  const output = new Uint8Array(Math.floor((length * 5) / 8));

  for (let i = 0; i < length; i++) {
    const val = BASE32_ALPHABET.indexOf(sanitized[i]);
    value = (value << 5) | val;
    bits += 5;

    if (bits >= 8) {
      output[index++] = (value >>> (bits - 8)) & 255;
      bits -= 8;
    }
  }

  return output.slice(0, index);
}

/**
 * Encodes a Uint8Array to an RFC 4648 Base32 string.
 */
export function bytesToBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < bytes.length; i++) {
    value = (value << 8) | bytes[i];
    bits += 8;

    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }

  return output;
}

/**
 * Normalizes algorithm strings to valid Web Crypto Hash names.
 */
function normalizeAlgorithm(algStr?: string): TotpAlgorithm {
  if (!algStr) return 'SHA-1';
  const upper = algStr.toUpperCase().replace('-', '');
  if (upper === 'SHA256') return 'SHA-256';
  if (upper === 'SHA512') return 'SHA-512';
  return 'SHA-1';
}

/**
 * Parses an `otpauth://totp/...` URI or a raw Base32 secret string.
 * Example URI: otpauth://totp/GitHub:alice?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&digits=6&period=30
 */
export function parseOtpAuthUri(input: string): ParsedOtpAuthUri {
  const trimmed = input.trim();

  // If it's a full URI
  if (trimmed.toLowerCase().startsWith('otpauth://')) {
    try {
      const url = new URL(trimmed);
      const params = url.searchParams;
      const secret = params.get('secret');

      if (!secret) {
        throw new Error('Missing secret parameter in otpauth URI');
      }

      // Path format: /totp/Issuer:Account or /totp/Account
      let pathname = decodeURIComponent(url.pathname);
      if (pathname.startsWith('/totp/')) pathname = pathname.slice(6);
      else if (pathname.startsWith('/hotp/')) pathname = pathname.slice(6);
      else if (pathname.startsWith('/')) pathname = pathname.slice(1);

      let issuer = params.get('issuer') || '';
      let account = '';

      if (pathname.includes(':')) {
        const parts = pathname.split(':');
        if (!issuer) issuer = parts[0].trim();
        account = parts.slice(1).join(':').trim();
      } else {
        account = pathname.trim();
      }

      const digits = params.has('digits') ? parseInt(params.get('digits')!, 10) : 6;
      const period = params.has('period') ? parseInt(params.get('period')!, 10) : 30;
      const algorithm = normalizeAlgorithm(params.get('algorithm') || undefined);

      // Verify that secret is valid Base32
      base32ToBytes(secret);

      return {
        secret: secret.toUpperCase().replace(/[\s\-]/g, ''),
        issuer: issuer || undefined,
        account: account || undefined,
        digits: Number.isInteger(digits) && digits > 0 ? digits : 6,
        period: Number.isInteger(period) && period > 0 ? period : 30,
        algorithm,
      };
    } catch (err: unknown) {
      if (err instanceof Error) {
        throw new Error(`Invalid otpauth URI: ${err.message}`);
      }
      throw new Error('Invalid otpauth URI format');
    }
  }

  // Otherwise, treat as raw secret string
  const sanitized = trimmed.toUpperCase().replace(/[\s\-]/g, '');
  // Validate Base32
  base32ToBytes(sanitized);

  return {
    secret: sanitized,
    digits: 6,
    period: 30,
    algorithm: 'SHA-1',
  };
}

/**
 * Computes an RFC 6238 TOTP 6-digit or 8-digit code for a given secret and options.
 */
export async function generateTotp(
  secretOrUri: string,
  options?: TotpOptions
): Promise<string> {
  let secret = secretOrUri;
  let digits = options?.digits ?? 6;
  let period = options?.period ?? 30;
  let algorithm: TotpAlgorithm = options?.algorithm ?? 'SHA-1';

  // If the secret is an otpauth URI, parse it first
  if (secretOrUri.trim().toLowerCase().startsWith('otpauth://')) {
    const parsed = parseOtpAuthUri(secretOrUri);
    secret = parsed.secret;
    digits = options?.digits ?? parsed.digits ?? 6;
    period = options?.period ?? parsed.period ?? 30;
    algorithm = options?.algorithm ?? parsed.algorithm ?? 'SHA-1';
  }

  const keyBytes = base32ToBytes(secret);
  const timestamp = options?.timestamp ?? Date.now();

  // Step counter T = floor(timestampInSeconds / period)
  const counter = Math.floor(timestamp / 1000 / period);

  // 8-byte big-endian counter buffer
  const counterBuffer = new ArrayBuffer(8);
  const dataView = new DataView(counterBuffer);
  dataView.setBigUint64(0, BigInt(counter));

  // Native Web Crypto subtle HMAC
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes as unknown as BufferSource,
    { name: 'HMAC', hash: { name: algorithm } },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign('HMAC', cryptoKey, counterBuffer);
  const hmac = new Uint8Array(signature);

  // Dynamic Truncation (RFC 4226 Section 5.4)
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);

  const token = (binary % Math.pow(10, digits)).toString().padStart(digits, '0');
  return token;
}

/**
 * Calculates time remaining and percentage progress within the current TOTP period.
 */
export function getTotpTimeRemaining(
  period = 30,
  timestamp = Date.now()
): { remainingSeconds: number; percentRemaining: number } {
  const epochSec = Math.floor(timestamp / 1000);
  const elapsed = epochSec % period;
  const remainingSeconds = period - elapsed;
  const percentRemaining = (remainingSeconds / period) * 100;

  return {
    remainingSeconds,
    percentRemaining,
  };
}

/**
 * Formats a TOTP code for visual display (e.g. "492 813").
 */
export function formatTotpCode(code: string): string {
  if (code.length === 6) {
    return `${code.slice(0, 3)} ${code.slice(3)}`;
  }
  if (code.length === 8) {
    return `${code.slice(0, 4)} ${code.slice(4)}`;
  }
  return code;
}
