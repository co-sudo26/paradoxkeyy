/**
 * Auto-Lock & Inactivity Security Engine.
 * Monitored user activity across mouse, keyboard, touch, and scroll events.
 * Automatically triggers lock and scrubs volatile keys on timeout or app minimize.
 */

import { keyRing } from './keyRing';

export const DEFAULT_AUTO_LOCK_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes

export interface AutoLockOptions {
  timeoutMs?: number;
  lockOnMinimize?: boolean;
  onLock?: () => void;
}

export class InactivityMonitor {
  private timeoutMs: number = DEFAULT_AUTO_LOCK_TIMEOUT_MS;
  private lockOnMinimize: boolean = false;
  private onLockCallback: (() => void) | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private lastActivityTimestamp: number = Date.now();
  private isListening: boolean = false;
  private throttleIntervalMs: number = 1000; // Throttle activity resets to once per sec
  private lastResetTimestamp: number = 0;

  private activityEvents = [
    'mousemove',
    'mousedown',
    'keydown',
    'touchstart',
    'scroll',
    'wheel',
  ];

  /**
   * Starts monitoring user activity and starts the inactivity timer.
   */
  public start(options: AutoLockOptions = {}): () => void {
    this.stop();

    this.timeoutMs = options.timeoutMs ?? DEFAULT_AUTO_LOCK_TIMEOUT_MS;
    this.lockOnMinimize = options.lockOnMinimize ?? false;
    this.onLockCallback = options.onLock ?? null;
    this.lastActivityTimestamp = Date.now();
    this.lastResetTimestamp = Date.now();

    this.attachEventListeners();
    this.scheduleTimeout();
    this.isListening = true;

    return () => this.stop();
  }

  /**
   * Stops the monitor and detaches all event listeners.
   */
  public stop(): void {
    this.clearScheduledTimeout();
    this.detachEventListeners();
    this.isListening = false;
    this.onLockCallback = null;
  }

  /**
   * Resets the inactivity timer to full duration.
   */
  public reset(): void {
    const now = Date.now();
    // Throttle resets to avoid excess work on continuous events (e.g. mousemove)
    if (now - this.lastResetTimestamp < this.throttleIntervalMs) {
      return;
    }

    this.lastResetTimestamp = now;
    this.lastActivityTimestamp = now;

    if (this.isListening) {
      this.clearScheduledTimeout();
      this.scheduleTimeout();
    }
  }

  /**
   * Returns remaining milliseconds before lock occurs.
   */
  public getRemainingMs(): number {
    const elapsed = Date.now() - this.lastActivityTimestamp;
    return Math.max(0, this.timeoutMs - elapsed);
  }

  /**
   * Forces an immediate lock trigger and scrubs memory keys.
   */
  public triggerLock(): void {
    this.clearScheduledTimeout();
    keyRing.scrub();
    if (this.onLockCallback) {
      try {
        this.onLockCallback();
      } catch (err) {
        console.error('[InactivityMonitor] Lock callback error:', err);
      }
    }
  }

  private scheduleTimeout(): void {
    this.timer = setTimeout(() => {
      this.triggerLock();
    }, this.timeoutMs);
  }

  private clearScheduledTimeout(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  private handleUserActivity = (): void => {
    this.reset();
  };

  private handleVisibilityChange = (): void => {
    if (this.lockOnMinimize && typeof document !== 'undefined' && document.hidden) {
      this.triggerLock();
    }
  };

  private attachEventListeners(): void {
    if (typeof window === 'undefined') return;

    this.activityEvents.forEach((event) => {
      window.addEventListener(event, this.handleUserActivity, { passive: true });
    });

    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }

  private detachEventListeners(): void {
    if (typeof window === 'undefined') return;

    this.activityEvents.forEach((event) => {
      window.removeEventListener(event, this.handleUserActivity);
    });

    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    }
  }
}

export const inactivityMonitor = new InactivityMonitor();
