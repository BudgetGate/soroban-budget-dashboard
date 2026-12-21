import { useEffect, useRef } from 'react';
import { pageIcon, pageTitle } from './pageTitle';
import type { PageState } from './pageTitle';

// Keeps the tab's title and icon in step with the page. The state of the last load of each source
// is kept, so loading it again with a different state is marked as a change. `reloading` is true
// while the same source loads again with its last history still shown (useHistory's refresh).
export function usePageTitle(state: PageState, source: string, selection: string[], reloading = false) {
  const lastStates = useRef(new Map<string, PageState>());
  const changeFor = useRef<{ source: string; changed: boolean } | null>(null);

  useEffect(() => {
    if (state === 'loading' || reloading) {
      changeFor.current = null;
      return;
    }
    if (changeFor.current?.source === source) return;
    const before = lastStates.current.get(source);
    const measured = state === 'regression' || state === 'clear';
    changeFor.current = { source, changed: measured && (before === 'regression' || before === 'clear') && before !== state };
    lastStates.current.set(source, state);
  }, [state, source, reloading]);

  useEffect(() => {
    const changed = state !== 'loading' && changeFor.current?.source === source && changeFor.current.changed;
    document.title = pageTitle(state, source, selection, changed);
    let icon = document.querySelector<HTMLLinkElement>('link#state-icon');
    if (!icon) {
      // The static icons in index.html are replaced by one this hook keeps up to date.
      document.querySelectorAll('link[rel~="icon"]').forEach(link => link.remove());
      icon = document.createElement('link');
      icon.id = 'state-icon';
      icon.rel = 'icon';
      icon.type = 'image/svg+xml';
      document.head.appendChild(icon);
    }
    icon.href = pageIcon(state, changed);
  }, [state, source, selection, reloading]);
}
