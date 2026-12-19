import { useCallback, useEffect, useState } from 'react';
import { applyTheme, readThemeChoice, resolveTheme, saveThemeChoice, type ThemeChoice } from './theme';

// The reader's theme choice, applied to the page. While the choice is "system" the page follows the
// system setting as it changes.
export function useTheme(): [ThemeChoice, (choice: ThemeChoice) => void] {
  const [choice, setChoice] = useState<ThemeChoice>(readThemeChoice);

  useEffect(() => {
    applyTheme(resolveTheme(choice));
    if (choice !== 'system' || typeof window.matchMedia !== 'function') return;
    const query = window.matchMedia('(prefers-color-scheme: light)');
    const follow = () => applyTheme(resolveTheme('system'));
    query.addEventListener('change', follow);
    return () => query.removeEventListener('change', follow);
  }, [choice]);

  const choose = useCallback((next: ThemeChoice) => {
    saveThemeChoice(next);
    setChoice(next);
  }, []);

  return [choice, choose];
}
