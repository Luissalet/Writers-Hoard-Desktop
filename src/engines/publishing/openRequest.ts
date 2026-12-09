// One pending "show this" for the incorporated publishing views. The library
// keeps its own route (navigation.ts); whoever wants a document shown leaves the
// request here and navigates to /publishing, and the engine takes it when it
// mounts (or at once, when it is already on screen).

export interface PublishingOpenRequest { module: 'library'; hash: string }

export const PUBLISHING_OPEN_EVENT = 'writer:publishing-open';

let pending: PublishingOpenRequest | null = null;

export function requestPublishingOpen(request: PublishingOpenRequest): void {
  pending = request;
  window.dispatchEvent(new Event(PUBLISHING_OPEN_EVENT));
}

/** The pending request, handed over once. */
export function takePublishingOpen(): PublishingOpenRequest | null {
  const request = pending;
  pending = null;
  return request;
}
