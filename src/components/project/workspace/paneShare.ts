import { useState } from 'react';

const KEY = 'writers-hoard:workspace:split';
export const MIN_SHARE = 30, MAX_SHARE = 70;
const within = (value: number) => Math.min(MAX_SHARE, Math.max(MIN_SHARE, Math.round(value)));

/** How the window is shared between the two panes, remembered on this computer. */
export function usePaneShare(): [number, (value: number) => void] {
  const [share, setShare] = useState(() => { try { const saved = Number(localStorage.getItem(KEY)); return saved ? within(saved) : 50; } catch { return 50; } });
  return [share, value => { const next = within(value); setShare(next); try { localStorage.setItem(KEY, String(next)); } catch { /* it lasts what the window lasts */ } }];
}
