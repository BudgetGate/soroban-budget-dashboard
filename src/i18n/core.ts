import en from './en';
import es from './es';

export type Language = 'en' | 'es';

export const LANGUAGES: { value: Language; labelKey: string }[] = [
  { value: 'en', labelKey: 'language.en' },
  { value: 'es', labelKey: 'language.es' },
];

export const dictionaries: Record<Language, Record<string, string>> = {
  en: en as Record<string, string>,
  es,
};

export const LANGUAGE_STORAGE_KEY = 'budgetgate.language.v1';

export function isLanguage(value: unknown): value is Language {
  return value === 'en' || value === 'es';
}

// The first browser language that the dashboard speaks, English when none does.
export function detectLanguage(languages?: readonly string[]): Language {
  const list = languages ?? (typeof navigator === 'undefined'
    ? []
    : [...(navigator.languages ?? []), navigator.language]);
  for (const raw of list) {
    const code = raw.toLowerCase();
    if (code === 'es' || code.startsWith('es-')) return 'es';
  }
  return 'en';
}

export function translate(language: Language, key: string, vars: Record<string, string | number> = {}): string {
  const template = dictionaries[language]?.[key] ?? dictionaries.en[key] ?? key;
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (
    vars[name] === undefined ? match : String(vars[name])
  ));
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function browserStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function loadLanguage(storage: StorageLike | null = browserStorage()): Language {
  try {
    const saved = storage?.getItem(LANGUAGE_STORAGE_KEY);
    if (isLanguage(saved)) return saved;
  } catch {
    // Unreadable storage: use the browser language.
  }
  return detectLanguage();
}

export function saveLanguage(language: Language, storage: StorageLike | null = browserStorage()): void {
  try {
    storage?.setItem(LANGUAGE_STORAGE_KEY, language);
  } catch {
    // Storage full or blocked: the choice lasts until the page is closed.
  }
}

// Every key in the English table that the language has no text for. Used by the test.
export function missingTranslations(language: Language): string[] {
  return Object.keys(dictionaries.en).filter(key => !dictionaries[language]?.[key]);
}
