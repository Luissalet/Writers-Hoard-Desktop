import { useEffect, useRef, type ReactNode } from 'react';
import { useWorkspaceFocusChrome } from './workspaceFocus';

/**
 * The one thin row over a pane. What opens from it hangs below it instead of
 * pushing the page down, and closes with Escape or a click elsewhere.
 */
export default function PaneStrip({ tour, children }: { tour?: string; children: ReactNode }) {
  const focusChrome = useWorkspaceFocusChrome(), host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const folds = () => [...host.current?.querySelectorAll<HTMLDetailsElement>('details.wh-strip-fold[open]') ?? []];
    const away = (event: PointerEvent) => { for (const fold of folds()) if (!fold.contains(event.target as Node)) fold.open = false; };
    const escape = (event: KeyboardEvent) => {
      const open = event.key === 'Escape' && !event.defaultPrevented ? folds() : [];
      if (!open.length) return;
      event.preventDefault();
      for (const fold of open) { fold.open = false; if (fold.contains(document.activeElement)) fold.querySelector('summary')?.focus(); }
    };
    document.addEventListener('pointerdown', away, true);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', escape); };
  }, []);
  return <div ref={host} {...focusChrome} data-tour={tour} className="wh-strip">{children}</div>;
}
