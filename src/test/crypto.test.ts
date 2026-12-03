import { describe, it, expect } from 'vitest';
import {
  deriveMasterKey,
  encryptText,
  decryptText,
  encryptVaultItem,
  decryptVaultItem,
  createCanary,
  validateCanary,
  generateSalt,
  generateIV,
  uint8ArrayToBase64,
  base64ToUint8Array,
  VaultItemPayload,
} from '../crypto';

describe('Slice 1: Zero-Knowledge Cryptographic Core', () => {
  describe('Byte & Base64 Utilities', () => {
    it('generates secure random bytes of specified length', () => {
      const salt = generateSalt(16);
      expect(salt.byteLength).toBe(16);

      const iv = generateIV(12);
      expect(iv.byteLength).toBe(12);
    });

    it('round-trips Uint8Array to Base64 and back', () => {
      const original = new Uint8Array([0, 15, 255, 128, 42, 99]);
      const base64 = uint8ArrayToBase64(original);
      const restored = base64ToUint8Array(base64);

      expect(Array.from(restored)).toEqual(Array.from(original));
    });

    it('throws error when generating non-positive length bytes', () => {
      expect(() => generateSalt(0)).toThrow();
    });
  });

  describe('Key Derivation Function (PBKDF2-SHA256)', () => {
    it('derives a valid AES-GCM key deterministically from password and salt', async () => {
      const password = 'CorrectHorseBatteryStaple!99';
      const salt = generateSalt(16);

      // Derive two separate keys with the same parameters
      const key1 = await deriveMasterKey(password, salt);
      const key2 = await deriveMasterKey(password, salt);

      const plaintext = 'Zero-Knowledge Secret Payload';
      const encrypted = await encryptText(plaintext, key1);
      const decrypted = await decryptText(encrypted.ciphertext, encrypted.iv, key2);

      expect(decrypted).toBe(plaintext);
    });

    it('fails to decrypt when derived with different passwords', async () => {
      const salt = generateSalt(16);
      const key1 = await deriveMasterKey('PasswordAlpha#1', salt);
      const key2 = await deriveMasterKey('PasswordBeta#2', salt);

      const encrypted = await encryptText('Top Secret Info', key1);

      await expect(
        decryptText(encrypted.ciphertext, encrypted.iv, key2)
      ).rejects.toThrow(/Authentication failed/);
    });

    it('fails to decrypt when derived with different salts', async () => {
      const password = 'IdenticalPassword!123';
      const salt1 = generateSalt(16);
      const salt2 = generateSalt(16);

      const key1 = await deriveMasterKey(password, salt1);
      const key2 = await deriveMasterKey(password, salt2);

      const encrypted = await encryptText('Top Secret Info', key1);

      await expect(
        decryptText(encrypted.ciphertext, encrypted.iv, key2)
      ).rejects.toThrow(/Authentication failed/);
    });

    it('rejects empty password or undersized salt', async () => {
      const validSalt = generateSalt(16);
      await expect(deriveMasterKey('', validSalt)).rejects.toThrow();

      const shortSalt = new Uint8Array(8);
      await expect(deriveMasterKey('ValidPass123', shortSalt)).rejects.toThrow();
    });
  });

  describe('AES-256-GCM Authenticated Encryption & Decryption', () => {
    it('encrypts and decrypts text including Unicode and special characters', async () => {
      const salt = generateSalt(16);
      const key = await deriveMasterKey('MasterPassword#2026', salt);

      const testPayload = 'P@ssw0rd with emojis: 🔐🛡️⚡ and unicode: 日本語 / русский';
      const encrypted = await encryptText(testPayload, key);

      expect(encrypted.ciphertext).toBeTypeOf('string');
      expect(encrypted.iv).toBeTypeOf('string');
      expect(encrypted.ciphertext.length).toBeGreaterThan(0);

      const decrypted = await decryptText(encrypted.ciphertext, encrypted.iv, key);
      expect(decrypted).toBe(testPayload);
    });

    it('produces unique ciphertexts for identical plaintexts due to unique IVs', async () => {
      const salt = generateSalt(16);
      const key = await deriveMasterKey('MasterPassword#2026', salt);

      const plaintext = 'Repeated Confidential Data';
      const enc1 = await encryptText(plaintext, key);
      const enc2 = await encryptText(plaintext, key);

      expect(enc1.ciphertext).not.toBe(enc2.ciphertext);
      expect(enc1.iv).not.toBe(enc2.iv);
    });

    it('encrypts and decrypts structured VaultItemPayload objects', async () => {
      const salt = generateSalt(16);
      const key = await deriveMasterKey('VaultKey!456', salt);

      const item: VaultItemPayload = {
        id: 'item-uuid-1234',
        title: 'ProtonMail',
        username: 'alice@pm.me',
        password: 'UltraSecurePassword99!@#',
        url: 'https://mail.proton.me',
        notes: 'Backup recovery phrase: alpha beta gamma',
        category: 'Email',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const encrypted = await encryptVaultItem(item, key);
      const restored = await decryptVaultItem<VaultItemPayload>(encrypted, key);

      expect(restored).toEqual(item);
    });

    it('detects tampering and throws authentication failure when ciphertext is altered', async () => {
      const salt = generateSalt(16);
      const key = await deriveMasterKey('SecurityCheckKey', salt);

      const encrypted = await encryptText('Confidential Credentials', key);
      const rawCipher = base64ToUint8Array(encrypted.ciphertext);

      // Flip a bit in the ciphertext / auth tag
      rawCipher[rawCipher.length - 1] ^= 0x01;
      const tamperedCiphertext = uint8ArrayToBase64(rawCipher);

      await expect(
        decryptText(tamperedCiphertext, encrypted.iv, key)
      ).rejects.toThrow(/Authentication failed/);
    });

    it('detects tampering and throws authentication failure when IV is altered', async () => {
      const salt = generateSalt(16);
      const key = await deriveMasterKey('SecurityCheckKey', salt);

      const encrypted = await encryptText('Confidential Credentials', key);
      const rawIv = base64ToUint8Array(encrypted.iv);

      // Flip a bit in the IV
      rawIv[0] ^= 0x01;
      const tamperedIv = uint8ArrayToBase64(rawIv);

      await expect(
        decryptText(encrypted.ciphertext, tamperedIv, key)
      ).rejects.toThrow(/Authentication failed/);
    });
  });

  describe('Decryption Canary Engine', () => {
    it('successfully validates canary with correct master password', async () => {
      const password = 'MySecretMasterKey!789';
      const salt = generateSalt(16);
      const masterKey = await deriveMasterKey(password, salt);

      const canary = await createCanary(masterKey, salt);
      expect(canary.canaryCiphertext).toBeDefined();
      expect(canary.canaryIv).toBeDefined();
      expect(canary.salt).toBeDefined();

      // Simulate subsequent unlock: derive key using candidate password and stored salt
      const candidateKey = await deriveMasterKey(password, base64ToUint8Array(canary.salt));
      const isValid = await validateCanary(canary, candidateKey);

      expect(isValid).toBe(true);
    });

    it('rejects canary validation when candidate password is wrong', async () => {
      const password = 'OriginalMasterPassword!1';
      const salt = generateSalt(16);
      const masterKey = await deriveMasterKey(password, salt);

      const canary = await createCanary(masterKey, salt);

      // Wrong candidate password
      const wrongCandidateKey = await deriveMasterKey('WrongPassword!2', base64ToUint8Array(canary.salt));
      const isValid = await validateCanary(canary, wrongCandidateKey);

      expect(isValid).toBe(false);
    });

    it('rejects canary validation when canary ciphertext is corrupted', async () => {
      const password = 'PasswordToCheckCorrupt';
      const salt = generateSalt(16);
      const masterKey = await deriveMasterKey(password, salt);

      const canary = await createCanary(masterKey, salt);

      // Corrupt canary ciphertext
      const rawBytes = base64ToUint8Array(canary.canaryCiphertext);
      rawBytes[2] ^= 0x42;
      const corruptedCanary = {
        ...canary,
        canaryCiphertext: uint8ArrayToBase64(rawBytes),
      };

      const isValid = await validateCanary(corruptedCanary, masterKey);
      expect(isValid).toBe(false);
    });
  });
});
