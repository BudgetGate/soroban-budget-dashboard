import { useEffect } from 'react';

export type ShortcutAction = 'source' | 'search' | 'next' | 'previous' | 'all' | 'help';

// Single keys without modifiers, so none of them overlaps a browser shortcut (those all use Ctrl,
// Alt or Cmd). Screen readers in browse mode handle letter keys themselves, before the page sees
// them, so they keep working; a user who still finds a clash turns the shortcuts off.
export const SHORTCUTS: { key: string; action: ShortcutAction; label: string }[] = [
  { key: 'u', action: 'source', label: 'Go to the data source URL field' },
  { key: '/', action: 'search', label: 'Search functions' },
  { key: 'j', action: 'next', label: 'Next function' },
  { key: 'k', action: 'previous', label: 'Previous function' },
  { key: 'a', action: 'all', label: 'Back to all functions' },
  { key: '?', action: 'help', label: 'Show these shortcuts' },
];

export const SHORTCUTS_ENABLED_KEY = 'budgetgate.shortcuts.enabled';

// Shortcuts are on unless turned off in this browser. Storage can be unavailable (private mode).
export function loadShortcutsEnabled(): boolean {
  try {
    return window.localStorage.getItem(SHORTCUTS_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
}

export function saveShortcutsEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(SHORTCUTS_ENABLED_KEY, String(enabled));
  } catch {
    // Not remembered; the choice still holds for this page.
  }
}

// Whether a key press goes to something being typed in, where a letter must stay a letter.
function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  return target.closest('input, textarea, select, [contenteditable="true"]') !== null;
}

// The action for a key press, or null when it is not a shortcut here.
export function shortcutFor(event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'target' | 'defaultPrevented' | 'isComposing'>): ShortcutAction | null {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return null;
  if (isTyping(event.target)) return null;
  return SHORTCUTS.find(s => s.key === event.key)?.action ?? null;
}

// Calls onAction for each shortcut pressed while enabled is true.
export function useShortcuts(enabled: boolean, onAction: (action: ShortcutAction) => void): void {
  useEffect(() => {
    if (!enabled) return;
    const listener = (event: KeyboardEvent) => {
      const action = shortcutFor(event);
      if (action === null) return;
      event.preventDefault();
      onAction(action);
    };
    document.addEventListener('keydown', listener);
    return () => document.removeEventListener('keydown', listener);
  }, [enabled, onAction]);
}

// The function a next or previous shortcut moves to. From all functions, next is the first and
// previous the last; with several compared, it moves on from the last one picked.
export function stepFunction(names: string[], selection: string[], direction: 1 | -1): string | null {
  if (names.length === 0) return null;
  const current = selection.length > 0 ? names.indexOf(selection[selection.length - 1]) : -1;
  if (current === -1) return direction === 1 ? names[0] : names[names.length - 1];
  return names[(current + direction + names.length) % names.length];
}
