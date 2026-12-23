// Where the author left each thing. The family's place.js keeps it in the Hub:
// what was written last, what was left to do, the exact spot and what was open
// beside it. It is served from this window's own address like the gestures;
// without it, or without the Hub, nothing happens.

export interface FoundPlace { ok?: boolean; uri?: string; days?: number; place?: { view?: unknown } | null }
export interface PlaceOptions {
  title: string | (() => string);
  /** The text as it is now: from here come the last sentence written and what was left half done. */
  text?: () => string | undefined;
  /** The part one is in, in words. */
  where?: () => string | undefined;
  /** What is needed to go back there. */
  view?: () => unknown;
  /** `asked` when the person pressed «Go back there»; otherwise it is the thing being opened again. */
  restore?: (view: unknown, found?: FoundPlace, asked?: boolean) => void;
  left?: () => string[];
  did?: () => { text: { es: string; en: string } } | null | undefined;
  tell?: boolean;
}
export interface FamilyPlace {
  track: (uri: string, options: PlaceOptions) => () => void;
  card: (uri: string, fresh?: boolean) => Promise<FoundPlace>;
}
declare global { interface Window { hoardPlace?: FamilyPlace } }

let ready: Promise<FamilyPlace | null> | undefined;
function place(): Promise<FamilyPlace | null> {
  // gestures.js loads the module by itself; this waits for it instead of asking
  // twice for a file that an older shared package does not have.
  ready ??= new Promise(resolve => {
    let left = 40;
    const timer = window.setInterval(() => {
      if (window.hoardPlace || (left -= 1) <= 0) { window.clearInterval(timer); resolve(window.hoardPlace ?? null); }
    }, 250);
  });
  return ready;
}

/** Note where this thing is left. Returns the function that ends it. */
export function trackPlace(uri: string, options: PlaceOptions): () => void {
  let over = false;
  let stop: (() => void) | undefined;
  const begin = (found: FamilyPlace | null | undefined) => { if (!over && found) stop = found.track(uri, options); };
  if (window.hoardPlace) begin(window.hoardPlace);
  else void place().then(begin);
  return () => { over = true; stop?.(); };
}
