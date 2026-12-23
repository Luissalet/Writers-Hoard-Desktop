import { AlignVerticalJustifyCenter } from 'lucide-react';
import type { FocusPrefs } from './chapterPage';

const COPY = {
  es: { dim: 'Qué se ve', none: 'Todo', paragraph: 'Párrafo', sentence: 'Frase', typewriter: 'La línea que escribes no se mueve' },
  en: { dim: 'What shows', none: 'All', paragraph: 'Paragraph', sentence: 'Sentence', typewriter: 'The line you write holds still' },
};
const look = (on: boolean) => on ? 'text-accent-gold bg-accent-gold/10' : 'text-text-muted hover:text-text-primary hover:bg-elevated';

/** How the page behaves while there is nothing else on screen. */
export default function FocusControls({ prefs, onChange, locale }: { prefs: FocusPrefs; onChange: (prefs: FocusPrefs) => void; locale: 'es' | 'en' }) {
  const copy = COPY[locale];
  return <>
    <div className="flex items-center overflow-hidden rounded-lg border border-border" role="group" aria-label={copy.dim} title={copy.dim}>
      {(['none', 'paragraph', 'sentence'] as const).map(dim => <button key={dim} type="button" aria-pressed={prefs.dim === dim} onClick={() => onChange({ ...prefs, dim })} className={`px-2.5 py-1.5 text-xs transition ${look(prefs.dim === dim)}`}>{copy[dim]}</button>)}
    </div>
    <button type="button" aria-pressed={prefs.typewriter} title={copy.typewriter} aria-label={copy.typewriter} onClick={() => onChange({ ...prefs, typewriter: !prefs.typewriter })} className={`rounded-lg border p-1.5 transition ${prefs.typewriter ? 'border-accent-gold/40 bg-accent-gold/10 text-accent-gold' : 'border-border text-text-muted hover:bg-elevated hover:text-text-primary'}`}><AlignVerticalJustifyCenter size={15} aria-hidden="true" /></button>
  </>;
}
