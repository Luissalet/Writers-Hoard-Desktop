import { useEffect, useRef } from 'react';

/** A page of a novel: paragraphs, set as in a book. `sounding` is the one being read aloud, and it is kept in sight. */
export function Prose({ text, sounding }: { text: string; sounding?: number }) {
  const spoken = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (sounding !== undefined) spoken.current?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }, [sounding]);
  return <>{text.split(/\n+/).filter(Boolean).map((line, index) => <p key={index} ref={index === sounding ? spoken : undefined} data-sounding={index === sounding || undefined}>{line}</p>)}</>;
}
