import { useRef } from 'react';
import { MAX_SHARE, MIN_SHARE } from './paneShare';

/** The line between the two panes: dragged, or moved with the arrows; pressed twice, half and half. */
export default function PaneDivider({ value, onChange, label }: { value: number; onChange: (value: number) => void; label: string }) {
  const held = useRef(false);
  return <div role="separator" tabIndex={0} aria-orientation="vertical" aria-label={label} title={label} aria-valuemin={MIN_SHARE} aria-valuemax={MAX_SHARE} aria-valuenow={value} data-testid="workspace-resize" className="wh-divider"
    onPointerDown={event => { if (event.button) return; held.current = true; event.currentTarget.setPointerCapture(event.pointerId); event.preventDefault(); event.currentTarget.focus({ preventScroll: true }); }}
    onPointerMove={event => { const box = held.current && event.currentTarget.closest('[data-workspace-grid]')?.getBoundingClientRect(); if (box) onChange((event.clientX - box.left) / box.width * 100); }}
    onPointerUp={() => { held.current = false; }} onPointerCancel={() => { held.current = false; }}
    onDoubleClick={() => onChange(50)}
    onKeyDown={event => { const next = ({ ArrowLeft: value - 2, ArrowRight: value + 2, Home: MIN_SHARE, End: MAX_SHARE, Enter: 50 } as Record<string, number>)[event.key]; if (next === undefined) return; event.preventDefault(); onChange(next); }} />;
}
