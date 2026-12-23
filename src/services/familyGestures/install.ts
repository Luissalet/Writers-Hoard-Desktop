// The family's gestures (Space to look, Ctrl K, the tray, drag and drop). The
// module is served from this window's own address by electron/familyPage, so
// it is loaded by URL and never bundled.

export interface FamilyThing { uri: string; app: string; kind: string; id: string; title?: string; type?: string; el?: Element }
type Label = string | { es: string; en: string };
export interface FamilyAction { id: string; title: Label; icon?: string; keys?: string; keywords?: string; when?: (things: FamilyThing[]) => boolean; run: (things: FamilyThing[]) => unknown }
export interface FamilyRow { id?: string; title: Label; detail?: string; group?: Label; icon?: string; keys?: string; after?: string; keywords?: string; always?: boolean; quiet?: boolean; weight?: number; run: () => unknown; alt?: { title: Label; run: () => unknown } }
export interface FamilyGestures {
  selection?: () => Array<string | Partial<FamilyThing>>;
  actions?: FamilyAction[] | ((things: FamilyThing[]) => FamilyAction[]);
  ctrlK?: boolean;
  open?: (thing: FamilyThing) => unknown;
  onDrop?: (things: FamilyThing[], target: unknown) => boolean | Promise<boolean>;
  provide?: (id: string, rows: (text: string, things: FamilyThing[], signal: AbortSignal) => Promise<FamilyRow[]>) => void;
  preview?: (what: unknown, options?: Record<string, unknown>) => void;
  palette?: (options?: { things?: unknown[]; query?: string }) => void;
  tonight?: (things: unknown[], instruction?: string) => unknown;
  convert?: (things: unknown[], options: Record<string, unknown>) => Promise<unknown>;
  ask?: (things: unknown[], text?: string) => unknown;
  tray?: { add: (things: unknown[]) => unknown; open: () => void };
}
declare global { interface Window { hoardGestures?: FamilyGestures } }

const SCRIPT = '/api/family/gestures.js';

export function installFamilyGestures(): void {
  if (document.querySelector(`script[src="${SCRIPT}"]`)) return;
  const script = document.createElement('script');
  script.type = 'module';
  script.src = SCRIPT;
  document.body.append(script);
}
