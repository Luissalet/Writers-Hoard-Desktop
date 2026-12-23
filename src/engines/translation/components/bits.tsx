// Small pieces of the screen: a text with its marks, one text turned into
// another, a field that saves when it is left, and a menu.
import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { diffText } from '@/engines/writings/proposals/diff';
import { readMarked } from '@/services/translation/markup';
import { findForms } from '@/services/translation/terms';
import { added, field, removed } from './ui';

/** A light text: its emphasis, its notes as a small mark, and the decided words ready to be touched. */
export function Marked({ text, forms }: { text: string; forms?: readonly string[] }): ReactNode {
  const runs = readMarked(text), plain = runs.map((r) => r.kind === 'text' ? r.text : '').join(''), hits = forms?.length ? findForms(plain, forms) : [];
  const starts = runs.reduce<number[]>((list, run) => [...list, list.at(-1)! + (run.kind === 'text' ? run.text.length : 0)], [0]);
  return runs.map((run, i) => {
    if (run.kind === 'break') return <br key={i} />;
    if (run.kind === 'atom') return <sup key={i} className="text-text-dim" aria-hidden="true">*</sup>;
    const pieces: ReactNode[] = [];
    let cursor = 0;
    for (const hit of hits) {
      const start = Math.max(0, hit.start - starts[i]), end = Math.min(run.text.length, hit.end - starts[i]);
      if (end <= start) continue;
      if (start > cursor) pieces.push(run.text.slice(cursor, start));
      pieces.push(<span key={start} data-term="" className="border-b border-transparent hover:border-accent-gold group-data-[on]/sentence:border-border-hover">{run.text.slice(start, end)}</span>);
      cursor = end;
    }
    if (cursor < run.text.length) pieces.push(run.text.slice(cursor));
    let node: ReactNode = pieces;
    if (run.italic) node = <em>{node}</em>;
    if (run.bold) node = <strong>{node}</strong>;
    return <span key={i}>{node}</span>;
  });
}

/** One text turned into another, word by word. */
export function Changed({ from, to }: { from: string; to: string }): ReactNode {
  const out: ReactNode[] = [];
  let at = 0;
  for (const hunk of diffText(from, to)) {
    if (hunk.start > at) out.push(from.slice(at, hunk.start));
    if (hunk.end > hunk.start) out.push(<del key={`d${hunk.start}`} className={removed}>{from.slice(hunk.start, hunk.end)}</del>);
    if (hunk.text) out.push(<ins key={`i${hunk.start}`} className={added}>{hunk.text}</ins>);
    at = hunk.end;
  }
  if (at < from.length) out.push(from.slice(at));
  return out;
}

const ROOM = 48;
/** A version of a sentence with what sets it apart from the current one; in a long sentence, only the part that changes. */
export function Versus({ from, to }: { from: string; to: string }): ReactNode {
  const hunks = diffText(from, to);
  if (!hunks.length || hunks.reduce((n, h) => n + h.text.length, 0) > to.length * 0.5) return to;
  const out: ReactNode[] = [], long = to.length > 120, first = hunks[0].start, last = hunks.at(-1)!.end;
  let at = long && first > ROOM ? from.indexOf(' ', first - ROOM) + 1 : 0;
  if (at) out.push('… ');
  for (const hunk of hunks) {
    out.push(from.slice(at, hunk.start));
    if (hunk.text) out.push(<span key={hunk.start} className="text-accent-gold">{hunk.text}</span>);
    at = hunk.end;
  }
  const rest = from.slice(last), end = long && rest.length > ROOM ? rest.lastIndexOf(' ', ROOM) : -1;
  return [...out, end > 0 ? `${rest.slice(0, end)} …` : rest];
}

/** A field that saves when it is left, and follows what others write while nobody is typing in it. */
export function Field({ value, onSave, label, placeholder, lang, lines = 1, className = '' }: { value: string; onSave: (text: string) => void; label: string; placeholder?: string; lang?: string; lines?: number; className?: string }) {
  const [draft, setDraft] = useState(value), [known, setKnown] = useState(value);
  if (value !== known) { setKnown(value); if (draft === known) setDraft(value); }
  const save = () => { const text = draft.trim(); if (text !== value.trim()) onSave(text); };
  return <textarea className={`${field} block max-h-80 w-full resize-none field-sizing-content ${className}`} value={draft} rows={lines} lang={lang} aria-label={label} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} onBlur={save}
    onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setDraft(value); } else if (e.key === 'Enter' && (lines === 1 || e.ctrlKey || e.metaKey)) { e.preventDefault(); e.currentTarget.blur(); } }} />;
}

export interface MenuItem { label: string; detail?: string; onSelect: () => void; disabled?: boolean }
/** A button and what it opens, under it. */
export function Menu({ label, children, items, className }: { label: string; children: ReactNode; items: readonly MenuItem[]; className: string }) {
  const [open, setOpen] = useState(false), button = useRef<HTMLButtonElement>(null), menu = useRef<HTMLDivElement>(null), id = useId();
  useLayoutEffect(() => {
    if (!open) return;
    const at = button.current!.getBoundingClientRect(), node = menu.current!;
    node.style.top = `${at.bottom + 4}px`;
    node.style.left = `${Math.max(8, Math.min(at.left, innerWidth - node.offsetWidth - 8))}px`;
    node.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!menu.current?.contains(event.target as Node) && !button.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  const keys = (event: KeyboardEvent) => {
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (event.key === 'Escape' || event.key === 'Tab') { event.stopPropagation(); setOpen(false); button.current?.focus(); }
    else if (step) { event.preventDefault(); const list = [...menu.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')]; list[(list.indexOf(document.activeElement as HTMLButtonElement) + step + list.length) % list.length]?.focus(); }
  };
  return (
    <>
      <button ref={button} type="button" className={className} aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={label} title={label} onClick={() => setOpen((now) => !now)}>{children}</button>
      {open && createPortal(<div ref={menu} id={id} role="menu" aria-label={label} onKeyDown={keys} className="fixed z-50 min-w-52 max-w-[calc(100vw-16px)] rounded-lg border border-border bg-surface p-1.5 shadow-2xl">{items.map((item) => (
        <button key={item.label} type="button" role="menuitem" disabled={item.disabled} className="flex w-full items-center justify-between gap-4 rounded-md px-2.5 py-1.5 text-left text-sm text-text-primary outline-none transition hover:bg-elevated focus-visible:bg-elevated disabled:opacity-40"
          onClick={() => { setOpen(false); button.current?.focus(); item.onSelect(); }}>{item.label}{item.detail && <span className="text-xs text-text-dim">{item.detail}</span>}</button>
      ))}</div>, document.body)}
    </>
  );
}
