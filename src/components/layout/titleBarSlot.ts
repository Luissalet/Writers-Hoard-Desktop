import { useSyncExternalStore } from 'react';

function place() {
  let element: HTMLElement | null = null;
  const listeners = new Set<() => void>();
  return {
    set: (next: HTMLElement | null): void => { element = next; for (const listener of listeners) listener(); },
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    get: () => element,
  };
}

/** Where the page's bar goes when the window has one of its own, and where the assistant's button does. */
const bar = place(), assistant = place();
export const setTitleBarSlot = bar.set;
export const setAssistantSlot = assistant.set;
export const useTitleBarSlot = (): HTMLElement | null => useSyncExternalStore(bar.subscribe, bar.get, () => null);
export const useAssistantSlot = (): HTMLElement | null => useSyncExternalStore(assistant.subscribe, assistant.get, () => null);
