"""Use Mopple's rankings only for the same library snapshot and verifiable Writer passages."""

from __future__ import annotations

import hashlib
import math
from typing import NamedTuple

from .hoard_link import _famsvc
from .mopple_shadow import COMPARED_SOURCES, TIMEOUT_S
from .queries import Queries


class Ranking(NamedTuple):
    passages: list[tuple[int, float]]
    mode: str
    dense_available: bool
    excluded: set[int]


def _digest(queries: Queries) -> str:
    """Same ordered rows as the writer-library importer. Chats and ZIM shelves stay local."""
    with queries.db.lock:
        rows = queries.db.conn.execute(
            """SELECT d.id, d.collection_id, d.hash, d.chunks FROM documents d
               JOIN collections c ON c.id=d.collection_id WHERE c.kind IN ('folder', 'links') ORDER BY d.id"""
        ).fetchall()
    lines = (f"{doc}:{collection}:{digest or ''}:{chunks}" for doc, collection, digest, chunks in rows)
    return hashlib.sha256("\n".join(lines).encode()).hexdigest()


def rank(queries: Queries, q: str, mode: str, limit: int, collection_id: int | None = None,
         source: str | None = None, since: str | None = None, until: str | None = None) -> Ranking | None:
    """Return original chunk ids, mode and model availability. None means search locally, [] is a valid ranking."""
    filters = {"collection_id": collection_id, "source": source, "since": since, "until": until}
    args = {"query": q, "mode": mode, "limit": limit, "expected_digest": _digest(queries),
            **{k: v for k, v in filters.items() if v is not None}}
    reply = _famsvc.call_tool(_famsvc.owner_of("know"), "mopple_library_search", args, timeout_s=TIMEOUT_S)
    data = reply.get("data") if reply.get("ok") else None
    if not isinstance(data, dict) or data.get("ready") is not True:
        return None
    hits = data.get("hits")
    if (not isinstance(hits, list) or len(hits) > limit or data.get("mode") not in (mode, "bm25")
            or not isinstance(data.get("dense_available"), bool)):
        return None
    excluded = data.get("excluded_document_ids", [])
    if not isinstance(excluded, list) or not all(type(doc) is int for doc in excluded):
        return None
    if any(not isinstance(hit, dict) or type(hit.get("chunk_id")) is not int or not 0 < hit["chunk_id"] < 2**63
           or type(hit.get("document_id")) is not int
           or not isinstance(hit.get("score"), (int, float)) or not math.isfinite(hit["score"]) for hit in hits):
        return None
    rows = queries.chunks_by_ids([hit["chunk_id"] for hit in hits])
    ranking = []
    for hit in hits:
        row = rows.get(hit["chunk_id"])
        if (not row or row["document_id"] != hit["document_id"] or row["source_kind"] not in COMPARED_SOURCES
                or (source and row["source_kind"] != source)
                or (collection_id is not None and row["collection_id"] != collection_id)
                or hashlib.sha256(row["text"].encode()).hexdigest() != hit.get("text_hash")):
            return None
        if row["document_id"] not in excluded:
            ranking.append((hit["chunk_id"], hit["score"]))
    return Ranking(ranking, data["mode"], data["dense_available"], set(excluded))
