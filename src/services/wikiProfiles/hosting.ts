import { withAudit } from '@/services/aiBridge/tools/shared';
import {
  WIKI_HOST_COVER_IMAGE, WIKI_HOST_MANAGE_PATH,
  type HostedAddressUndo, type HostedAddressWrite, type WikiHostAddress, type WikiHostChange, type WikiHostListScope, type WikiHostSelection,
} from './hostingTypes';

export async function manageHostedAddress<T>(action: string, input: object, captureUndo = false): Promise<T> {
  const response = await fetch(WIKI_HOST_MANAGE_PATH, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, input, captureUndo }),
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || body === null) throw Error(body?.error ?? 'wiki_host_unavailable');
  return body as T;
}

export function listWikiAddresses(owner: WikiHostListScope) {
  return manageHostedAddress<WikiHostAddress[]>('list', owner);
}

export async function serveWikiEdition(input: WikiHostSelection, captureUndo = false) {
  if (input.coverImage != null) {
    if (!WIKI_HOST_COVER_IMAGE.test(input.coverImage)) throw Error('wiki_host_cover_invalid');
    const image = new Image();
    image.src = input.coverImage;
    await image.decode().catch(() => { throw Error('wiki_host_cover_invalid'); });
    if (!image.naturalWidth || !image.naturalHeight) throw Error('wiki_host_cover_invalid');
  }
  const { getWikiEdition } = await import('./store');
  const edition = await getWikiEdition(input.projectId, input.profileId, input.editionId);
  return manageHostedAddress<HostedAddressWrite<WikiHostAddress>>('publish', {
    ...input, sha256: edition.reader.sha256, html: edition.reader.html,
  }, captureUndo);
}

export function withdrawWikiAddress(input: WikiHostChange, captureUndo = false) {
  return manageHostedAddress<HostedAddressWrite<WikiHostAddress>>('withdraw', input, captureUndo);
}

export function undoHostedAddress(input: HostedAddressUndo) {
  return manageHostedAddress<{ undone: true }>('undo', input);
}

export function auditHostedAddress<T extends { projectId: string; slug: string }>(
  { undoReceipt, ...address }: HostedAddressWrite<T>,
) {
  return withAudit(address, {
    projectId: address.projectId,
    entityId: address.slug,
    ...(undoReceipt ? { before: { __hostAddressUndo: undoReceipt } } : { reversible: false }),
  });
}
