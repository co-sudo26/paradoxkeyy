/**
 * Cryptographic Password & Passphrase Generator.
 * Uses CSPRNG (Web Crypto API) to generate high-entropy passwords.
 */

export interface GeneratorOptions {
  length: number;
  uppercase: boolean;
  lowercase: boolean;
  numbers: boolean;
  symbols: boolean;
}

export const DEFAULT_GENERATOR_OPTIONS: GeneratorOptions = {
  length: 20,
  uppercase: true,
  lowercase: true,
  numbers: true,
  symbols: true,
};

const CHARSETS = {
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
  numbers: '0123456789',
  symbols: '!@#$%^&*()_+-=[]{}|;:,.<>?',
};

/**
 * Generates a cryptographically secure random password based on specified options.
 */
export function generatePassword(options: Partial<GeneratorOptions> = {}): string {
  const opts: GeneratorOptions = { ...DEFAULT_GENERATOR_OPTIONS, ...options };
  const length = Math.max(8, Math.min(128, opts.length));

  let pool = '';
  const requiredChars: string[] = [];

  // Helper to securely pick a random character from a string
  const pickRandom = (str: string): string => {
    const randomArray = new Uint32Array(1);
    globalThis.crypto.getRandomValues(randomArray);
    return str[randomArray[0] % str.length];
  };

  if (opts.uppercase) {
    pool += CHARSETS.uppercase;
    requiredChars.push(pickRandom(CHARSETS.uppercase));
  }
  if (opts.lowercase) {
    pool += CHARSETS.lowercase;
    requiredChars.push(pickRandom(CHARSETS.lowercase));
  }
  if (opts.numbers) {
    pool += CHARSETS.numbers;
    requiredChars.push(pickRandom(CHARSETS.numbers));
  }
  if (opts.symbols) {
    pool += CHARSETS.symbols;
    requiredChars.push(pickRandom(CHARSETS.symbols));
  }

  // Fallback if all options were toggled off
  if (pool.length === 0) {
    pool = CHARSETS.lowercase + CHARSETS.numbers;
    requiredChars.push(pickRandom(CHARSETS.lowercase));
    requiredChars.push(pickRandom(CHARSETS.numbers));
  }

  const result: string[] = [...requiredChars];
  const remainingCount = length - requiredChars.length;

  if (remainingCount > 0) {
    const randomArray = new Uint32Array(remainingCount);
    globalThis.crypto.getRandomValues(randomArray);
    for (let i = 0; i < remainingCount; i++) {
      result.push(pool[randomArray[i] % pool.length]);
    }
  }

  // Cryptographically shuffle the array (Fisher-Yates)
  for (let i = result.length - 1; i > 0; i--) {
    const randomArray = new Uint32Array(1);
    globalThis.crypto.getRandomValues(randomArray);
    const j = randomArray[0] % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }

  return result.join('');
}

export type PasswordStrength = 'Weak' | 'Medium' | 'Strong' | 'Very Strong';

/**
 * Calculates password entropy and categorical strength.
 */
export function evaluatePasswordStrength(password: string): {
  score: number; // 0 to 100
  label: PasswordStrength;
  color: string;
} {
  if (!password) {
    return { score: 0, label: 'Weak', color: '#ef4444' };
  }

  let poolSize = 0;
  if (/[a-z]/.test(password)) poolSize += 26;
  if (/[A-Z]/.test(password)) poolSize += 26;
  if (/[0-9]/.test(password)) poolSize += 10;
  if (/[^a-zA-Z0-9]/.test(password)) poolSize += 32;

  // Entropy = length * log2(poolSize)
  const entropy = password.length * Math.log2(Math.max(1, poolSize));

  if (entropy < 40 || password.length < 10) {
    return { score: Math.min(30, Math.round(entropy)), label: 'Weak', color: '#ef4444' };
  }
  if (entropy < 65 || password.length < 14) {
    return { score: Math.min(65, Math.round(entropy)), label: 'Medium', color: '#f59e0b' };
  }
  if (entropy < 90 || password.length < 18) {
    return { score: Math.min(85, Math.round(entropy)), label: 'Strong', color: '#10b981' };
  }
  return { score: 100, label: 'Very Strong', color: '#38bdf8' };
}
