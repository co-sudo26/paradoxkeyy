import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { keyRing, inactivityMonitor } from '../security';
import { deriveMasterKey, generateSalt, encryptText, decryptText } from '../crypto';

describe('Slice 4: Inactivity Detection & Auto-Lock Security', () => {
  let sampleKey: CryptoKey;

  beforeEach(async () => {
    vi.useFakeTimers();
    inactivityMonitor.stop();
    keyRing.scrub();

    const salt = generateSalt(16);
    sampleKey = await deriveMasterKey('TestAutoLockPass#123', salt);
  });

  afterEach(() => {
    inactivityMonitor.stop();
    keyRing.scrub();
    vi.useRealTimers();
  });

  describe('Volatile Key Ring & Memory Scrubbing (Invariant 4)', () => {
    it('holds key in volatile memory while unlocked', () => {
      keyRing.setKey(sampleKey);
      expect(keyRing.isUnlocked()).toBe(true);
      expect(keyRing.getKey()).toBe(sampleKey);
    });

    it('completely scrubs key reference from memory on lock', () => {
      keyRing.setKey(sampleKey);
      expect(keyRing.isUnlocked()).toBe(true);

      // Trigger memory scrub
      keyRing.scrub();

      expect(keyRing.isUnlocked()).toBe(false);
      expect(keyRing.getKey()).toBeNull();
    });

    it('notifies all registered lock listeners when scrub is triggered', () => {
      const lockListener1 = vi.fn();
      const lockListener2 = vi.fn();

      const unsub1 = keyRing.onLock(lockListener1);
      const unsub2 = keyRing.onLock(lockListener2);

      keyRing.setKey(sampleKey);
      keyRing.scrub();

      expect(lockListener1).toHaveBeenCalledTimes(1);
      expect(lockListener2).toHaveBeenCalledTimes(1);

      // Test unsubscribe
      unsub1();
      keyRing.scrub();
      expect(lockListener1).toHaveBeenCalledTimes(1); // Not called again
      expect(lockListener2).toHaveBeenCalledTimes(2);

      unsub2();
    });
  });

  describe('Inactivity Timer & Auto-Lock Trigger', () => {
    it('automatically triggers lock and memory scrub on timeout expiration', () => {
      const lockCallback = vi.fn();
      keyRing.setKey(sampleKey);

      // Start monitor with 5 seconds timeout for testing
      inactivityMonitor.start({
        timeoutMs: 5000,
        onLock: lockCallback,
      });

      expect(keyRing.isUnlocked()).toBe(true);

      // Advance time by 4 seconds (should still be unlocked)
      vi.advanceTimersByTime(4000);
      expect(keyRing.isUnlocked()).toBe(true);
      expect(lockCallback).not.toHaveBeenCalled();

      // Advance by remaining 1.1 seconds (timeout expires)
      vi.advanceTimersByTime(1100);
      expect(keyRing.isUnlocked()).toBe(false);
      expect(keyRing.getKey()).toBeNull();
      expect(lockCallback).toHaveBeenCalledTimes(1);
    });

    it('resets countdown when user activity is detected', () => {
      const lockCallback = vi.fn();
      keyRing.setKey(sampleKey);

      inactivityMonitor.start({
        timeoutMs: 5000,
        onLock: lockCallback,
      });

      // Advance by 3 seconds
      vi.advanceTimersByTime(3000);
      expect(keyRing.isUnlocked()).toBe(true);

      // Simulate user activity event
      inactivityMonitor.reset();

      // Advance by 3 seconds (6s total, but reset occurred at 3s so 2s remaining)
      vi.advanceTimersByTime(3000);
      expect(keyRing.isUnlocked()).toBe(true);
      expect(lockCallback).not.toHaveBeenCalled();

      // Advance by 2.1 seconds to cross the new reset deadline
      vi.advanceTimersByTime(2100);
      expect(keyRing.isUnlocked()).toBe(false);
      expect(lockCallback).toHaveBeenCalledTimes(1);
    });

    it('cancels auto-lock timer cleanly when monitor is stopped', () => {
      const lockCallback = vi.fn();
      keyRing.setKey(sampleKey);

      inactivityMonitor.start({
        timeoutMs: 5000,
        onLock: lockCallback,
      });

      // User manually stops monitor
      inactivityMonitor.stop();

      // Advance well past timeout
      vi.advanceTimersByTime(15000);

      // Key must not have been scrubbed by the timer
      expect(lockCallback).not.toHaveBeenCalled();
    });

    it('proves locked memory cannot perform cryptographic operations', async () => {
      keyRing.setKey(sampleKey);
      const secret = 'Top Secret Banking Pin 1234';
      const encrypted = await encryptText(secret, sampleKey);

      // Vault locks & key is destroyed
      keyRing.scrub();

      const activeKey = keyRing.getKey();
      expect(activeKey).toBeNull();

      // Attempting to decrypt with scrubbed key throws
      await expect(
        decryptText(encrypted.ciphertext, encrypted.iv, activeKey as unknown as CryptoKey)
      ).rejects.toThrow();
    });
  });
});
