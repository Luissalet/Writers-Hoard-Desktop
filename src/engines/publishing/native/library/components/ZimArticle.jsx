import React, { useEffect, useState } from "react";
import { api } from "../api.js";
import { markTerms } from "../format.js";
import { Marked } from "./ui.jsx";

const WINDOW = 12000;

/**
 * Side panel for an offline reference hit (a ZIM shelf): the article as numbered paragraphs (§n), opened at the hit's
 * paragraph, with the citation of each paragraph one click away. `target` = { collection_id, reference_path, paragraph, title, collection, terms }.
 */
export default function ZimArticle({ target, onClose }) {
  const [article, setArticle] = useState(null);
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(null);

  const load = (paragraph) => {
    setError(null);
    api.zimArticle(target.collection_id, { path: target.reference_path, paragraph, max_chars: WINDOW })
      .then(setArticle)
      .catch((e) => setError(e.message));
  };

  useEffect(() => {
    setArticle(null);
    if (target) load(Math.max(1, (target.paragraph || 1) - 2));
  }, [target]);

  const cite = (n) => `[«${article.title}» · ${article.shelf} · §${n}]`;
  const copy = async (n) => {
    try {
      await navigator.clipboard.writeText(cite(n));
      setCopied(n);
    } catch {
      setCopied(null);
    }
  };

  if (!target) return null;
  return (
    <aside className="side flex max-h-[calc(100dvh-2rem)] flex-col md:sticky md:top-4" aria-label="Artículo de consulta" data-testid="zim-article">
      <div className="flex items-start gap-3 border-b p-4" style={{ borderColor: "var(--line)" }}>
        <div className="min-w-0 flex-1">
          <div className="cite truncate text-[14px]">{article?.title || target.title}</div>
          <div className="help truncate">{target.collection} · consulta sin conexión</div>
        </div>
        <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Cerrar artículo">Cerrar</button>
      </div>
      <div className="flex items-center gap-2 border-b px-4 py-2 text-[12px]" style={{ borderColor: "var(--line)" }}>
        <button type="button" className="btn btn-sm" disabled={!article || article.first <= 1} onClick={() => load(Math.max(1, article.first - 20))}>← Anterior</button>
        <span className="num flex-1 text-center">{article ? `§${article.first}–${article.last} de ${article.total_paragraphs}` : "…"}</span>
        <button type="button" className="btn btn-sm" disabled={!article?.next_paragraph} onClick={() => load(article.next_paragraph)}>Siguiente →</button>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-5">
        {error && <p className="help" role="alert">{error}</p>}
        {!article && !error && <p className="help">Cargando…</p>}
        {article?.paragraphs.map((p) =>
          p.kind === "heading" ? (
            <h3 key={p.n} className="mb-2 mt-4 text-[14px] font-semibold">{p.text}</h3>
          ) : (
            <p key={p.n} className="passage mb-3" style={p.n === target.paragraph ? { background: "#fdf3dc", boxShadow: "0 0 0 3px #fdf3dc" } : undefined}>
              <button type="button" className="btn-link num mr-2 text-[11px]" title={`Copiar la cita ${cite(p.n)}`} onClick={() => copy(p.n)}>
                {copied === p.n ? "copiada" : `§${p.n}`}
              </button>
              <Marked pieces={markTerms(p.text, target.terms)} />
            </p>
          ),
        )}
      </div>
    </aside>
  );
}
