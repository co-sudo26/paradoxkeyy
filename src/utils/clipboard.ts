/**
 * Secure Clipboard Service.
 * Automatically wipes sensitive data from the operating system clipboard after 30 seconds.
 */

let activeClipboardTimeout: ReturnType<typeof setTimeout> | null = null;
let activeCountdownInterval: ReturnType<typeof setInterval> | null = null;
let lastCopiedSecret: string | null = null;

export const CLIPBOARD_AUTO_CLEAR_SECONDS = 30;

/**
 * Copies a secret string to the system clipboard and initiates a 30-second wipe timer.
 *
 * @param secret Plaintext credential or secret to copy.
 * @param onTick Optional callback invoked every second with remaining countdown seconds.
 * @param onCleared Optional callback invoked when the clipboard is scrubbed.
 * @returns Function to cancel the auto-clear timer if needed.
 */
export async function copyToClipboardSecurely(
  secret: string,
  onTick?: (secondsLeft: number) => void,
  onCleared?: () => void
): Promise<() => void> {
  // Cancel any existing active wipe timers
  cancelClipboardAutoClear();

  // Write to system clipboard
  if (navigator?.clipboard?.writeText) {
    await navigator.clipboard.writeText(secret);
  } else {
    // Fallback for non-secure contexts
    const textArea = document.createElement('textarea');
    textArea.value = secret;
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    document.body.appendChild(textArea);
    textArea.focus();
    textArea.select();
    document.execCommand('copy');
    document.body.removeChild(textArea);
  }

  lastCopiedSecret = secret;
  let secondsRemaining = CLIPBOARD_AUTO_CLEAR_SECONDS;
  onTick?.(secondsRemaining);

  activeCountdownInterval = setInterval(() => {
    secondsRemaining -= 1;
    if (secondsRemaining > 0) {
      onTick?.(secondsRemaining);
    } else {
      if (activeCountdownInterval) {
        clearInterval(activeCountdownInterval);
        activeCountdownInterval = null;
      }
    }
  }, 1000);

  activeClipboardTimeout = setTimeout(async () => {
    try {
      // Check if current clipboard contents still match our secret
      if (navigator?.clipboard?.readText) {
        const currentText = await navigator.clipboard.readText().catch(() => null);
        if (currentText === lastCopiedSecret) {
          await navigator.clipboard.writeText('');
        }
      } else {
        await navigator.clipboard.writeText('');
      }
    } catch {
      // Best-effort overwrite
      try {
        await navigator.clipboard.writeText('');
      } catch {
        // Silently handle if permission denied
      }
    } finally {
      lastCopiedSecret = null;
      activeClipboardTimeout = null;
      onTick?.(0);
      onCleared?.();
    }
  }, CLIPBOARD_AUTO_CLEAR_SECONDS * 1000);

  return cancelClipboardAutoClear;
}

/**
 * Manually cancels the clipboard timer and clears the tracked secret.
 */
export function cancelClipboardAutoClear(): void {
  if (activeClipboardTimeout) {
    clearTimeout(activeClipboardTimeout);
    activeClipboardTimeout = null;
  }
  if (activeCountdownInterval) {
    clearInterval(activeCountdownInterval);
    activeCountdownInterval = null;
  }
  lastCopiedSecret = null;
}
