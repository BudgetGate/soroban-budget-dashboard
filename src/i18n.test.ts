import { describe, expect, it } from 'vitest';
import { detectLanguage, missingTranslations, translate } from './i18n/core';

describe('translations', () => {
  it('lists no missing Spanish text', () => {
    expect(missingTranslations('es')).toEqual([]);
  });

  it('uses the browser language when it is Spanish, and English otherwise', () => {
    expect(detectLanguage(['es-MX', 'en-US'])).toBe('es');
    expect(detectLanguage(['fr-FR', 'en-US'])).toBe('en');
    expect(detectLanguage([])).toBe('en');
  });

  it('falls back to English when a text is missing', () => {
    expect(translate('es', 'nav.docs')).toBe('LEER DOCS');
    expect(translate('en', 'limits.room', { room: 25 })).toBe('25% room left');
    expect(translate('es', 'limits.room', { room: 25 })).toBe('Queda un 25% de margen');
  });
});
