import { describe, it, expect } from 'vitest';
import {
  generatePassword,
  evaluatePasswordStrength,
} from '../utils/passwordGenerator';

describe('Slice 3: Password Generator & Strength Engine', () => {
  it('generates a password of the requested length', () => {
    const p12 = generatePassword({ length: 12 });
    expect(p12.length).toBe(12);

    const p32 = generatePassword({ length: 32 });
    expect(p32.length).toBe(32);

    const p64 = generatePassword({ length: 64 });
    expect(p64.length).toBe(64);
  });

  it('clamps minimum length to 8 characters', () => {
    const p = generatePassword({ length: 4 });
    expect(p.length).toBe(8);
  });

  it('includes uppercase characters when enabled', () => {
    const p = generatePassword({ length: 30, uppercase: true, lowercase: false, numbers: false, symbols: false });
    expect(/[A-Z]/.test(p)).toBe(true);
    expect(/[a-z]/.test(p)).toBe(false);
    expect(/[0-9]/.test(p)).toBe(false);
  });

  it('includes digits when enabled', () => {
    const p = generatePassword({ length: 30, uppercase: false, lowercase: false, numbers: true, symbols: false });
    expect(/[0-9]/.test(p)).toBe(true);
    expect(/[a-zA-Z]/.test(p)).toBe(false);
  });

  it('includes symbols when enabled', () => {
    const p = generatePassword({ length: 30, uppercase: false, lowercase: false, numbers: false, symbols: true });
    expect(/[^a-zA-Z0-9]/.test(p)).toBe(true);
  });

  it('evaluates password strength dynamically', () => {
    const weak = evaluatePasswordStrength('12345');
    expect(weak.label).toBe('Weak');
    expect(weak.score).toBeLessThan(40);

    const strong = evaluatePasswordStrength('K#9xL@2wP$8vQ!4m');
    expect(['Strong', 'Very Strong']).toContain(strong.label);
    expect(strong.score).toBeGreaterThanOrEqual(70);
  });
});
