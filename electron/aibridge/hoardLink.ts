// The three things the shared proposals module takes from the family client,
// answered by this app's own: events leave through `emitFamilyEvent`, with the
// bridge's token. `muted` only matters to apps that rehearse calls in a
// transaction, which a library kept in a window cannot do.

import { emitFamilyEvent } from './family';
export { status } from '../familyPage/link';

export const emit = (type: string, data: Record<string, unknown> = {}): void => emitFamilyEvent(type, data);
export class Muted extends Error {}
export const muted = <T>(work: () => T): T => work();
