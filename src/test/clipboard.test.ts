import { describe, it, expect, vi, beforeEach } from 'vitest';
import { copyToClipboardSecurely, cancelClipboardAutoClear, CLIPBOARD_AUTO_CLEAR_SECONDS } from '../utils/clipboard';

describe('Slice 3: Secure Clipboard Auto-Clear Manager', () => {
  let clipboardContent = '';

  beforeEach(() => {
    clipboardContent = '';
    cancelClipboardAutoClear();

    // Mock navigator.clipboard
    Object.assign(globalThis.navigator, {
      clipboard: {
        writeText: vi.fn(async (text: string) => {
          clipboardContent = text;
        }),
        readText: vi.fn(async () => clipboardContent),
      },
    });
  });

  it('writes secret to clipboard and reports initial 30s countdown', async () => {
    let recordedSeconds = 0;
    const cancel = await copyToClipboardSecurely('SecretPassword123', (sec) => {
      recordedSeconds = sec;
    });

    expect(globalThis.navigator.clipboard.writeText).toHaveBeenCalledWith('SecretPassword123');
    expect(clipboardContent).toBe('SecretPassword123');
    expect(recordedSeconds).toBe(CLIPBOARD_AUTO_CLEAR_SECONDS);

    cancel();
  });

  it('cancels active clipboard countdown and resets cleanly', async () => {
    const cancel = await copyToClipboardSecurely('AnotherSecret');
    expect(clipboardContent).toBe('AnotherSecret');

    cancel();
    // Cancelling prevents clearing
    cancelClipboardAutoClear();
    expect(clipboardContent).toBe('AnotherSecret');
  });
});
