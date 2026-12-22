/** A page of a novel: paragraphs, set as in a book. */
export function Prose({ text }: { text: string }) {
  return <>{text.split(/\n+/).filter(Boolean).map((line, index) => <p key={index}>{line}</p>)}</>;
}
