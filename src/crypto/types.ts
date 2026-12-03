/**
 * Core cryptographic types for Zero-Knowledge Vault operations.
 */

export interface EncryptedPayload {
  ciphertext: string; // Base64 encoded AES-256-GCM ciphertext + auth tag
  iv: string;         // Base64 encoded 12-byte initialization vector
  salt?: string;      // Base64 encoded PBKDF2 salt (if applicable)
}

export interface CanaryData {
  canaryCiphertext: string; // Base64 encoded ciphertext of known canary string
  canaryIv: string;         // Base64 encoded IV
  salt: string;             // Base64 encoded PBKDF2 salt used to derive master key
}

export type TotpAlgorithm = 'SHA-1' | 'SHA-256' | 'SHA-512';

export interface TotpOptions {
  digits?: number;      // Number of digits (default: 6)
  period?: number;      // Step period in seconds (default: 30)
  algorithm?: TotpAlgorithm; // Hash algorithm (default: 'SHA-1')
  timestamp?: number;   // Epoch timestamp in milliseconds (default: Date.now())
}

export interface ParsedOtpAuthUri {
  secret: string;
  issuer?: string;
  account?: string;
  algorithm?: TotpAlgorithm;
  digits?: number;
  period?: number;
}

export interface VaultItemPayload {
  id: string;
  title: string;
  username: string;
  password: string;
  url?: string;
  notes?: string;
  category?: string;
  totpSecret?: string;       // Base32 encoded TOTP shared secret
  totpIssuer?: string;       // Optional issuer name (e.g., 'GitHub', 'Google')
  totpDigits?: number;       // Number of digits (default: 6)
  totpPeriod?: number;       // Time window in seconds (default: 30)
  totpAlgorithm?: TotpAlgorithm; // 'SHA-1' | 'SHA-256' | 'SHA-512'
  createdAt: string;
  updatedAt: string;
}
