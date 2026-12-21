import { AlignVerticalJustifyCenter } from 'lucide-react';
import type { FocusPrefs } from './chapterPage';

const COPY = {
  es: { dim: 'Qué se ve', none: 'Toda la página', paragraph: 'El párrafo', sentence: 'La frase', typewriter: 'La línea se queda quieta' },
  en: { dim: 'What shows', none: 'Whole page', paragraph: 'Paragraph', sentence: 'Sentence', typewriter: 'The line holds still' },
};

/** How the page behaves while there is nothing else on screen. */
export default function FocusControls({ prefs, onChange, locale }: { prefs: FocusPrefs; onChange: (prefs: FocusPrefs) => void; locale: 'es' | 'en' }) {
  const copy = COPY[locale];
  return <>
    <div className="h-seg" role="group" aria-label={copy.dim}>
      {(['none', 'paragraph', 'sentence'] as const).map(dim => <button key={dim} type="button" aria-pressed={prefs.dim === dim} onClick={() => onChange({ ...prefs, dim })}>{copy[dim]}</button>)}
    </div>
    <button type="button" className="h-btn h-btn-0 h-btn-i" aria-pressed={prefs.typewriter} title={copy.typewriter} aria-label={copy.typewriter} onClick={() => onChange({ ...prefs, typewriter: !prefs.typewriter })}><AlignVerticalJustifyCenter size={15} aria-hidden="true" /></button>
  </>;
}
