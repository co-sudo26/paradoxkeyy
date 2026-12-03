import { describe, it, expect, vi, beforeEach } from 'vitest';
import 'fake-indexeddb/auto';
import {
  isBiometricsSupported,
  isBiometricsEnrolled,
  registerBiometricCredential,
  authenticateWithBiometrics,
  disableBiometrics,
} from '../security/biometrics';
import { clearVaultDatabase } from '../storage/vaultStorage';
import { generateSalt } from '../crypto/utils';

describe('Slice 6: WebAuthn Biometric Quick-Unlock', () => {
  beforeEach(async () => {
    await clearVaultDatabase();
    vi.restoreAllMocks();
  });

  describe('Platform Support & Detection', () => {
    it('returns false when window.PublicKeyCredential is not available', async () => {
      const orig = (globalThis as unknown as { PublicKeyCredential: unknown }).PublicKeyCredential;
      delete (globalThis as unknown as { PublicKeyCredential?: unknown }).PublicKeyCredential;

      const supported = await isBiometricsSupported();
      expect(supported).toBe(false);

      (globalThis as unknown as { PublicKeyCredential: unknown }).PublicKeyCredential = orig;
    });

    it('returns true when platform authenticator is available', async () => {
      (globalThis as unknown as { PublicKeyCredential: unknown }).PublicKeyCredential = {
        isUserVerifyingPlatformAuthenticatorAvailable: vi.fn(async () => true),
      };

      const supported = await isBiometricsSupported();
      expect(supported).toBe(true);
    });
  });

  describe('Biometric Enrollment & Authentication Flow', () => {
    const mockCredId = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16]);

    beforeEach(() => {
      // Mock navigator.credentials
      (globalThis as unknown as { PublicKeyCredential: unknown }).PublicKeyCredential = {
        isUserVerifyingPlatformAuthenticatorAvailable: vi.fn(async () => true),
      };

      Object.assign(globalThis.navigator, {
        credentials: {
          create: vi.fn(async () => ({
            rawId: mockCredId.buffer,
            id: 'mock-cred-id',
          })),
          get: vi.fn(async () => ({
            id: 'mock-cred-id',
          })),
        },
      });
    });

    it('enrolls biometric credential and unwraps master key on verification', async () => {
      const masterPassword = 'SuperSecretMasterPassword!99';
      const vaultSalt = generateSalt(16);

      expect(await isBiometricsEnrolled()).toBe(false);

      // Register biometric credential
      const success = await registerBiometricCredential(masterPassword, vaultSalt);
      expect(success).toBe(true);
      expect(await isBiometricsEnrolled()).toBe(true);

      // Authenticate with biometrics
      const derivedKey = await authenticateWithBiometrics(vaultSalt);
      expect(derivedKey).not.toBeNull();
      expect(derivedKey?.algorithm.name).toBe('AES-GCM');
    });

    it('falls back gracefully (returns null) when user cancels biometric prompt', async () => {
      const masterPassword = 'CancelTestPassword!123';
      const vaultSalt = generateSalt(16);

      await registerBiometricCredential(masterPassword, vaultSalt);

      // Simulate user cancellation on navigator.credentials.get
      (globalThis.navigator.credentials.get as unknown as ReturnType<typeof vi.fn>).mockResolvedValueOnce(null);

      const derivedKey = await authenticateWithBiometrics(vaultSalt);
      expect(derivedKey).toBeNull();
    });

    it('disables biometric unlock cleanly', async () => {
      const masterPassword = 'DisableTestPassword!456';
      const vaultSalt = generateSalt(16);

      await registerBiometricCredential(masterPassword, vaultSalt);
      expect(await isBiometricsEnrolled()).toBe(true);

      await disableBiometrics();
      expect(await isBiometricsEnrolled()).toBe(false);

      const derivedKey = await authenticateWithBiometrics(vaultSalt);
      expect(derivedKey).toBeNull();
    });
  });
});
