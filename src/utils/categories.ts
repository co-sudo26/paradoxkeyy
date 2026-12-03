import { VaultItemPayload } from '../crypto/types';

export const DEFAULT_CATEGORIES = [
  'Logins',
  '2FA / Authenticator',
  'Finance',
  'Personal',
  'Work',
  'Secure Notes',
];

const CUSTOM_CATEGORIES_KEY = 'paradoxkey_custom_categories';

export function getCustomCategories(): string[] {
  try {
    const raw = localStorage.getItem(CUSTOM_CATEGORIES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((c): c is string => typeof c === 'string' && c.trim().length > 0) : [];
  } catch {
    return [];
  }
}

export function getAllCategories(items: VaultItemPayload[] = []): string[] {
  const seen = new Set<string>(DEFAULT_CATEGORIES);
  const result = [...DEFAULT_CATEGORIES];

  for (const cat of [...getCustomCategories(), ...items.map((i) => i.category)]) {
    const trimmed = cat?.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      result.push(trimmed);
    }
  }
  return result;
}

export function addCustomCategory(name: string): string | null {
  const trimmed = name.trim();
  if (!trimmed || trimmed.toLowerCase() === 'all') return null;

  const existing = getAllCategories();
  const match = existing.find((c) => c.toLowerCase() === trimmed.toLowerCase());
  if (match) return match;

  const custom = getCustomCategories();
  custom.push(trimmed);
  try {
    localStorage.setItem(CUSTOM_CATEGORIES_KEY, JSON.stringify(custom));
  } catch {
    // Ignore storage quota errors
  }
  return trimmed;
}
