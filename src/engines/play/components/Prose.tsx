/** A page of a novel: paragraphs, set as in a book. `sounding` is the one being read aloud. */
export function Prose({ text, sounding }: { text: string; sounding?: number }) {
  return <>{text.split(/\n+/).filter(Boolean).map((line, index) => <p key={index} data-sounding={index === sounding || undefined}>{line}</p>)}</>;
}
