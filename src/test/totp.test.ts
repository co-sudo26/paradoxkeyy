import { describe, it, expect } from 'vitest';
import {
  base32ToBytes,
  bytesToBase32,
  parseOtpAuthUri,
  generateTotp,
  getTotpTimeRemaining,
  formatTotpCode,
} from '../crypto/totp';
import { encryptVaultItem, decryptVaultItem } from '../crypto/cipher';
import { deriveMasterKey } from '../crypto/kdf';
import { generateSalt } from '../crypto/utils';
import { VaultItemPayload } from '../crypto/types';

describe('RFC 6238 TOTP Cryptographic Engine', () => {
  describe('Base32 Encoding & Decoding', () => {
    it('correctly decodes standard Base32 strings', () => {
      // "Hello!" in Base32 is "JBSWY3DPEE"
      const bytes = base32ToBytes('JBSWY3DPEE');
      const text = new TextDecoder().decode(bytes);
      expect(text).toBe('Hello!');
    });

    it('handles lowercase, spaces, dashes, and padding', () => {
      const bytes1 = base32ToBytes('JBSWY3DPEE======');
      const bytes2 = base32ToBytes('jbswy-3dpee');
      const bytes3 = base32ToBytes('JBSW Y3DP EE');
      expect(new TextDecoder().decode(bytes1)).toBe('Hello!');
      expect(new TextDecoder().decode(bytes2)).toBe('Hello!');
      expect(new TextDecoder().decode(bytes3)).toBe('Hello!');
    });

    it('performs roundtrip Base32 encoding and decoding', () => {
      const original = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 255]);
      const base32 = bytesToBase32(original);
      const decoded = base32ToBytes(base32);
      expect(Array.from(decoded)).toEqual(Array.from(original));
    });

    it('throws error on invalid Base32 characters', () => {
      expect(() => base32ToBytes('INVALID189!')).toThrow(/Invalid Base32 character/);
      expect(() => base32ToBytes('')).toThrow(/cannot be empty/);
    });
  });

  describe('RFC 6238 Standard Test Vectors (RFC Appendix B)', () => {
    // RFC test vector key: "12345678901234567890" (20 bytes ASCII)
    // Base32 representation: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ"
    const rfcSecretSha1 = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';

    it('matches RFC 6238 SHA-1 8-digit test vectors across timestamps', async () => {
      // Time = 59 sec
      const code1 = await generateTotp(rfcSecretSha1, {
        timestamp: 59 * 1000,
        digits: 8,
        period: 30,
        algorithm: 'SHA-1',
      });
      expect(code1).toBe('94287082');

      // Time = 1111111109 sec
      const code2 = await generateTotp(rfcSecretSha1, {
        timestamp: 1111111109 * 1000,
        digits: 8,
        period: 30,
        algorithm: 'SHA-1',
      });
      expect(code2).toBe('07081804');

      // Time = 1111111111 sec
      const code3 = await generateTotp(rfcSecretSha1, {
        timestamp: 1111111111 * 1000,
        digits: 8,
        period: 30,
        algorithm: 'SHA-1',
      });
      expect(code3).toBe('14050471');

      // Time = 1234567890 sec
      const code4 = await generateTotp(rfcSecretSha1, {
        timestamp: 1234567890 * 1000,
        digits: 8,
        period: 30,
        algorithm: 'SHA-1',
      });
      expect(code4).toBe('89005924');

      // Time = 2000000000 sec
      const code5 = await generateTotp(rfcSecretSha1, {
        timestamp: 2000000000 * 1000,
        digits: 8,
        period: 30,
        algorithm: 'SHA-1',
      });
      expect(code5).toBe('69279037');
    });

    it('matches standard 6-digit TOTP calculation', async () => {
      // 6-digit code is the last 6 digits of the 8-digit RFC test vector (94287082 -> 287082)
      const code = await generateTotp(rfcSecretSha1, {
        timestamp: 59 * 1000,
        digits: 6,
        period: 30,
        algorithm: 'SHA-1',
      });
      expect(code).toBe('287082');
    });

    it('matches RFC 6238 SHA-256 8-digit test vector', async () => {
      // 32-byte key: "12345678901234567890123456789012"
      const rfcSecretSha256 = bytesToBase32(new TextEncoder().encode('12345678901234567890123456789012'));
      const code = await generateTotp(rfcSecretSha256, {
        timestamp: 59 * 1000,
        digits: 8,
        period: 30,
        algorithm: 'SHA-256',
      });
      expect(code).toBe('46119246');
    });
  });

  describe('URI Parsing & Parameter Extraction', () => {
    it('parses standard otpauth:// URI with issuer and account', () => {
      const uri = 'otpauth://totp/GitHub:alice@domain.com?secret=JBSWY3DPEHPK3PXP&issuer=GitHub&digits=6&period=30';
      const parsed = parseOtpAuthUri(uri);
      expect(parsed.secret).toBe('JBSWY3DPEHPK3PXP');
      expect(parsed.issuer).toBe('GitHub');
      expect(parsed.account).toBe('alice@domain.com');
      expect(parsed.digits).toBe(6);
      expect(parsed.period).toBe(30);
      expect(parsed.algorithm).toBe('SHA-1');
    });

    it('parses otpauth:// URI with encoded characters and custom SHA256', () => {
      const uri = 'otpauth://totp/AWS%20Cloud:admin?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=AWS%20Cloud&algorithm=SHA256&digits=8&period=60';
      const parsed = parseOtpAuthUri(uri);
      expect(parsed.secret).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
      expect(parsed.issuer).toBe('AWS Cloud');
      expect(parsed.account).toBe('admin');
      expect(parsed.algorithm).toBe('SHA-256');
      expect(parsed.digits).toBe(8);
      expect(parsed.period).toBe(60);
    });

    it('parses plain Base32 secret string', () => {
      const parsed = parseOtpAuthUri('jbsw-y3dp-ehpk-3pxp');
      expect(parsed.secret).toBe('JBSWY3DPEHPK3PXP');
      expect(parsed.digits).toBe(6);
      expect(parsed.period).toBe(30);
      expect(parsed.algorithm).toBe('SHA-1');
    });

    it('generates TOTP directly from an otpauth:// URI', async () => {
      const uri = 'otpauth://totp/TestApp:test?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&digits=6';
      const code = await generateTotp(uri, { timestamp: 59 * 1000 });
      expect(code).toBe('287082');
    });
  });

  describe('Countdown & Formatting Utilities', () => {
    it('calculates time remaining in 30s period', () => {
      // 59 seconds elapsed: 59 % 30 = 29 -> remaining = 30 - 29 = 1 second
      const { remainingSeconds, percentRemaining } = getTotpTimeRemaining(30, 59 * 1000);
      expect(remainingSeconds).toBe(1);
      expect(percentRemaining).toBeCloseTo(3.33, 1);

      // 60 seconds elapsed: 60 % 30 = 0 -> remaining = 30 seconds
      const nextCycle = getTotpTimeRemaining(30, 60 * 1000);
      expect(nextCycle.remainingSeconds).toBe(30);
      expect(nextCycle.percentRemaining).toBe(100);
    });

    it('formats 6-digit and 8-digit codes with spaces', () => {
      expect(formatTotpCode('123456')).toBe('123 456');
      expect(formatTotpCode('12345678')).toBe('1234 5678');
      expect(formatTotpCode('123')).toBe('123');
    });
  });

  describe('Zero-Knowledge Vault Integration', () => {
    it('safely encrypts, persists, decrypts, and computes TOTP for a vault item', async () => {
      const salt = generateSalt(16);
      const masterKey = await deriveMasterKey('MasterPass#2026', salt);
      const originalItem: VaultItemPayload = {
        id: 'item_totp_test_1',
        title: 'GitHub Security',
        username: 'octocat',
        password: 'TopSecretPassword99!',
        totpSecret: 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ',
        totpIssuer: 'GitHub',
        totpDigits: 6,
        totpPeriod: 30,
        totpAlgorithm: 'SHA-1',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      // Encrypt with AES-256-GCM
      const encrypted = await encryptVaultItem(originalItem, masterKey);
      expect(encrypted.ciphertext).toBeDefined();
      expect(encrypted.ciphertext).not.toContain('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
      expect(encrypted.ciphertext).not.toContain('TopSecretPassword99!');

      // Decrypt
      const decrypted = await decryptVaultItem<VaultItemPayload>(encrypted, masterKey);
      expect(decrypted.totpSecret).toBe(originalItem.totpSecret);
      expect(decrypted.totpIssuer).toBe('GitHub');

      // Generate TOTP from decrypted item
      const code = await generateTotp(decrypted.totpSecret!, {
        timestamp: 59 * 1000,
        digits: decrypted.totpDigits,
      });
      expect(code).toBe('287082');
    });
  });
});
