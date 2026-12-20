import { describe, it, expect } from 'vitest';
import { shortcutFor, stepFunction } from './shortcuts';

function press(key: string, init: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; target: EventTarget | null; defaultPrevented: boolean; isComposing: boolean }> = {}) {
  return shortcutFor({ key, ctrlKey: false, metaKey: false, altKey: false, target: document.body, defaultPrevented: false, isComposing: false, ...init });
}

describe('shortcutFor', () => {
  it.each([
    ['u', 'source'], ['/', 'search'], ['j', 'next'], ['k', 'previous'], ['a', 'all'], ['?', 'help'],
  ])('%s → %s', (key, action) => {
    expect(press(key)).toBe(action);
  });

  it('ignores other keys and any key held with Ctrl, Alt or Cmd', () => {
    expect(press('x')).toBeNull();
    expect(press('J')).toBeNull();
    expect(press('j', { ctrlKey: true })).toBeNull();
    expect(press('k', { metaKey: true })).toBeNull();
    expect(press('a', { altKey: true })).toBeNull();
  });

  it('is inactive while typing in a field, composing, or after another handler took the key', () => {
    for (const tag of ['input', 'textarea', 'select']) {
      expect(press('j', { target: document.createElement(tag) })).toBeNull();
    }
    const editable = document.createElement('div');
    editable.setAttribute('contenteditable', 'true');
    document.body.append(editable);
    expect(press('j', { target: editable })).toBeNull();
    editable.remove();
    expect(press('j', { isComposing: true })).toBeNull();
    expect(press('j', { defaultPrevented: true })).toBeNull();
  });
});

describe('stepFunction', () => {
  const names = ['mint', 'burn', 'transfer'];
  it.each([
    { selection: [], direction: 1 as const, want: 'mint' },
    { selection: [], direction: -1 as const, want: 'transfer' },
    { selection: ['mint'], direction: 1 as const, want: 'burn' },
    { selection: ['transfer'], direction: 1 as const, want: 'mint' },
    { selection: ['mint'], direction: -1 as const, want: 'transfer' },
    { selection: ['mint', 'transfer'], direction: -1 as const, want: 'burn' },
    { selection: ['gone'], direction: 1 as const, want: 'mint' },
  ])('$selection, $direction → $want', ({ selection, direction, want }) => {
    expect(stepFunction(names, selection, direction)).toBe(want);
  });

  it('has nowhere to go without functions', () => {
    expect(stepFunction([], [], 1)).toBeNull();
  });
});
