/**
 * Volatile Key Ring Service.
 * Enforces Security Invariant 4: Encryption keys must strictly reside in volatile
 * runtime memory and are completely scrubbed on vault lock or inactivity timeout.
 */

type LockListener = () => void;

export class VolatileKeyRing {
  private activeKey: CryptoKey | null = null;
  private lockListeners: Set<LockListener> = new Set();

  /**
   * Sets the volatile master encryption key.
   */
  public setKey(key: CryptoKey): void {
    this.activeKey = key;
  }

  /**
   * Retrieves the current volatile master encryption key.
   * Returns null if the vault is locked.
   */
  public getKey(): CryptoKey | null {
    return this.activeKey;
  }

  /**
   * Returns true if a valid master key is loaded in memory.
   */
  public isUnlocked(): boolean {
    return this.activeKey !== null;
  }

  /**
   * Immediately wipes and scrubs the active encryption key from memory.
   */
  public scrub(): void {
    this.activeKey = null;
    this.notifyLockListeners();
  }

  /**
   * Subscribes a listener to vault lock events.
   * @returns Cleanup unsubscribe function.
   */
  public onLock(listener: LockListener): () => void {
    this.lockListeners.add(listener);
    return () => {
      this.lockListeners.delete(listener);
    };
  }

  private notifyLockListeners(): void {
    this.lockListeners.forEach((listener) => {
      try {
        listener();
      } catch (err) {
        console.error('[KeyRing] Error in lock listener:', err);
      }
    });
  }
}

// Global singleton volatile key ring
export const keyRing = new VolatileKeyRing();
