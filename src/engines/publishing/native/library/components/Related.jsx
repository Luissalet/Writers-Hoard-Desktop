import React from "react";
import { useFamilyOpen, useFamilyRelated } from "@/components/family/useFamilyOpen";

/**
 * «Relacionado en la familia» for a library document: what the other apps hold
 * about it. Only the document's title is sent to the family's memory, never its
 * text. The library's own documents are left out (this view already shows them).
 */
export default function Related({ documentId, title }) {
  const uri = `hoard://borges/document/${encodeURIComponent(String(documentId))}`;
  const { state, hits, retry } = useFamilyRelated({ title, uri, excludeApps: ["borges"] });
  const open = useFamilyOpen();
  if (state === "idle") return null;
  return (
    <section className="panel-white mt-4" aria-label="Relacionado en la familia" data-family-related={state}>
      <h2 className="mb-2 text-[14px] font-semibold">Relacionado en la familia</h2>
      {state === "loading" && <p className="help" role="status">Buscando…</p>}
      {state === "empty" && <p className="help" role="status">Nada relacionado en las otras apps.</p>}
      {(state === "down" || state === "unavailable") && (
        <p className="help" role="status">
          {state === "down" ? "La memoria de la familia no está en marcha." : "No se pudo consultar la memoria de la familia."}{" "}
          <button type="button" className="btn-link" onClick={retry}>Reintentar</button>
        </p>
      )}
      {state === "ready" && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {hits.map((hit) => (
            <li key={`${hit.uri}#${hit.locator || ""}`} style={{ padding: "6px 0", borderTop: "1px solid var(--line)" }}>
              <button type="button" className="btn-link text-[13px]" data-family-uri={hit.uri} onClick={() => open(hit.uri, hit.locator)}>
                <span className="chip" style={{ marginRight: 6 }}>{hit.appName}</span>
                {hit.title || `${hit.kind} ${hit.uri.split("/").pop()}`}
              </button>
              {hit.snippet && <p className="help text-[12px]" style={{ margin: "2px 0 0" }}>{hit.snippet}</p>}
            </li>
          ))}
        </ul>
      )}
      <p className="help mt-2 text-[11px]">Solo se envía el título del documento.</p>
    </section>
  );
}
