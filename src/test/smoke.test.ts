import { describe, it, expect } from 'vitest';

describe('Slice 0: Environment & Crypto Engine Baseline', () => {
  it('has access to Web Crypto subtle API in runtime', () => {
    // In Node 19+ or browser environments, globalThis.crypto is natively provided
    expect(globalThis.crypto).toBeDefined();
    expect(globalThis.crypto.subtle).toBeDefined();
  });

  it('generates secure cryptographically random values', () => {
    const randomArray = new Uint8Array(16);
    globalThis.crypto.getRandomValues(randomArray);
    const nonZeroCount = randomArray.filter((x) => x !== 0).length;
    expect(nonZeroCount).toBeGreaterThan(0);
  });

  it('derives SHA-256 digest via Web Crypto API', async () => {
    const encoder = new TextEncoder();
    const data = encoder.encode('Antigravity Zero Knowledge Test');
    const hashBuffer = await globalThis.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    
    expect(hashHex).toHaveLength(64);
  });
});
