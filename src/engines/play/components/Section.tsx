import type { ReactNode } from 'react';

/** A titled group of the panel beside a game. */
export default function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="space-y-1"><h3 className="text-xs font-semibold text-text-muted">{title}</h3>{children}</section>;
}
/** One thing that is known, with where it comes from under it. */
export function Known({ title, lines = [], foot }: { title?: string; lines?: readonly string[]; foot?: string }) {
  return (
    <div className="space-y-0.5 rounded-lg bg-elevated px-3 py-2 text-sm">
      {title && <p className="text-text-primary">{title}</p>}
      {lines.map((line, index) => <p key={index} className="text-text-muted">{line}</p>)}
      {foot && <p className="text-xs text-text-dim">{foot}</p>}
    </div>
  );
}
