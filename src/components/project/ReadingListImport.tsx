import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import { useLocaleStore } from '@/stores/localeStore';
import { filePack } from '@/services/evidencePack';
import { loadReadingList, readingLists, readingPreview, type ReadingListSummary, type ReadingPreview } from '@/services/readingListEvidence';

const button = 'inline-flex items-center gap-2 rounded-lg border border-border px-3 py-2 hover:border-accent-gold focus-visible:outline-accent-gold disabled:opacity-50';
const field = 'w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2 focus-visible:outline-accent-gold';
const reasons: Record<string, [string, string]> = {
  unavailable: ['Fuente no disponible', 'Source unavailable'],
  revision: ['Revisión no disponible', 'Revision unavailable'],
  locator: ['Pasaje no encontrado', 'Passage not found'],
  select_passage: ['Elige un pasaje en Mopple', 'Choose a passage in Mopple'],
  empty: ['Sin texto', 'No text'],
  too_long: ['El texto supera el límite de una cita', 'Text exceeds the quote limit'],
  uri_too_long: ['Dirección demasiado larga', 'Address too long'],
  locator_too_long: ['Localizador demasiado largo', 'Locator too long'],
  pack_limit: ['Divide la lista en dos', 'Split the list'],
};

export default function ReadingListImport({ projectId }: { projectId: string }) {
  const es = useLocaleStore(state => state.locale) === 'es';
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [lists, setLists] = useState<ReadingListSummary[]>();
  const [selected, setSelected] = useState('');
  const [preview, setPreview] = useState<ReadingPreview>();
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState('');
  function reset() {
    setError(''); setReceipt(''); setPreview(undefined); setSelected('');
  }
  async function refresh() {
    reset(); setBusy(true); setLists(undefined);
    try { setLists(await readingLists()); }
    catch { setError(es ? 'No se pudieron leer las listas. Comprueba el Hub y Mopple o pega el paquete.' : 'Cannot read lists. Check the Hub and Mopple or paste the pack.'); }
    finally { setBusy(false); }
  }
  async function show(id: string, pasted?: string) {
    reset(); setSelected(id);
    if (!id && pasted === undefined) return;
    setBusy(true);
    try {
      const result = pasted === undefined ? await loadReadingList(id) : readingPreview(JSON.parse(pasted));
      setPreview(result);
      setPicked(new Set(result.pack.claims.map((_, index) => index)));
    } catch {
      setError(es ? 'No se pudo abrir la lista. Actualízala o pega el paquete de evidencias completo.' : 'Cannot open list. Refresh or paste the complete evidence pack.');
    } finally { setBusy(false); }
  }
  async function save() {
    if (!preview || !picked.size) return;
    setBusy(true); setError(''); setReceipt('');
    const { pack } = preview;
    const claims = pack.claims.filter((_, index) => picked.has(index));
    const sources = pack.sources.filter(s => claims.some(claim => claim.sourceId === s.id));
    try {
      const result = await filePack(projectId, { ...pack, sources, claims });
      const added = result.claims.filter(row => row.created).length;
      const reused = result.claims.length - added;
      setReceipt(es ? `Pasajes añadidos · ${added}. Ya guardados · ${reused}.` : `Passages added · ${added}. Already saved · ${reused}.`);
    } catch {
      setError(es ? 'No se guardaron los pasajes. Vuelve a intentarlo.' : 'Passages were not saved. Try again.');
    } finally { setBusy(false); }
  }
  const claims = preview?.pack.claims ?? [];
  return <div className="space-y-3 text-sm text-text-primary" data-testid="reading-import">
    <button type="button" className={button} aria-expanded={open} disabled={busy}
      onClick={() => { setOpen(!open); if (!open) void refresh(); }}>
      <BookOpen size={16} aria-hidden />{es ? 'Importar desde Mopple' : 'Import from Mopple'}
    </button>
    {open && <div className="space-y-3 rounded-lg border border-border p-3">
      <div className="flex flex-wrap items-end gap-2">
        <label className="min-w-0 flex-1 space-y-1">
          <span>{es ? 'Lista de lectura' : 'Reading list'}</span>
          <select className={field} disabled={busy || !lists?.length} value={selected} onChange={event => void show(event.target.value)}>
            <option value="">{lists?.length === 0 ? (es ? 'No hay listas' : 'No lists') : (es ? 'Elige una lista' : 'Choose a list')}</option>
            {lists?.map(list => <option key={list.id} value={list.id}>{list.name} ({list.count})</option>)}
          </select>
        </label>
        <button type="button" className={button} disabled={busy} onClick={() => void refresh()}>{es ? 'Actualizar' : 'Refresh'}</button>
      </div>
      <details>
        <summary className="cursor-pointer text-accent-gold">{es ? 'Pegar paquete de evidencias' : 'Paste evidence pack'}</summary>
        <form className="mt-2 space-y-2" onSubmit={event => {
          event.preventDefault();
          void show('', String(new FormData(event.currentTarget).get('pack')));
        }}>
          <textarea name="pack" className={field} aria-label={es ? 'Paquete de Mopple' : 'Mopple pack'} required rows={3} />
          <button type="submit" className={button} disabled={busy}>{es ? 'Vista previa' : 'Preview'}</button>
        </form>
      </details>
      {error && <p role="alert">{error}</p>}
      {busy && <p role="status">{es ? 'Procesando…' : 'Working…'}</p>}
      {preview && <>
        {preview.pack.title && <p className="break-words font-medium">{preview.pack.title}</p>}
        {!!preview.skipped.length && <details className="text-text-secondary">
          <summary className="cursor-pointer">{es ? 'Referencias omitidas' : 'Skipped references'} ({preview.skipped.length})</summary>
          <ul className="max-h-40 overflow-auto">{preview.skipped.map((row, i) =>
            <li className="break-words" key={i}>{row.title} · {(reasons[row.reason] ?? reasons.unavailable)[es ? 0 : 1]}</li>)}</ul>
        </details>}
        {!claims.length ? <p>{es ? 'No hay pasajes disponibles.' : 'No passages available.'}</p> : <>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={picked.size === claims.length} disabled={busy}
              onChange={event => { setReceipt(''); setPicked(new Set(event.target.checked ? claims.map((_, i) => i) : [])); }} />
            {es ? 'Seleccionar todo' : 'Select all'}
          </label>
          <ul className="max-h-72 divide-y divide-border overflow-auto">
            {claims.map((claim, index) => {
              const source = preview.pack.sources.find(row => row.id === claim.sourceId)!;
              const revision = source.familySource?.revision;
              return <li key={index}><label className="flex cursor-pointer items-start gap-3 py-3">
                <input type="checkbox" className="mt-1" checked={picked.has(index)} disabled={busy} onChange={() => {
                  const next = new Set(picked);
                  if (next.has(index)) next.delete(index); else next.add(index);
                  setPicked(next); setReceipt('');
                }} />
                <span className="min-w-0 break-words">
                  <span className="font-medium">{[source.title, claim.locator].filter(Boolean).join(' · ')}</span>
                  {revision && <span className="ml-2 text-xs text-text-dim" title={revision}>
                    Rev. {revision.replace(/^sha256:([a-f0-9]{10})[a-f0-9]{54}$/i, '$1…')}
                  </span>}
                  <span className="mt-1 block max-h-36 overflow-auto whitespace-pre-wrap text-text-secondary">{claim.quote}</span>
                </span>
              </label></li>;
            })}
          </ul>
          <button type="button" className={button} disabled={busy || !picked.size} onClick={() => void save()}>
            {es ? 'Guardar pasajes' : 'Save passages'} ({picked.size})
          </button>
          {receipt && <p role="status">{receipt}</p>}
        </>}
      </>}
    </div>}
  </div>;
}
