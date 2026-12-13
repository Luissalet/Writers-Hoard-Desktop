"""Offline reference shelves: ZIM files (offline Wikipedia, Wikibooks, technical manuals) as read-only collections.

A collection of kind `zim` points at one `.zim` file on disk (`config.path`). Nothing is copied or re-indexed: a
Wikipedia dump holds millions of articles and already ships its own full-text index, so Borges searches and reads
the file in place. `ZimShelf.search` asks the file's full-text index (or its title index when the file has no
full-text one) and returns hits shaped like library hits (`source_kind="zim"`, `reference_path`, citation, snippet);
`ZimShelf.read` turns one article into numbered paragraphs (§1, §2…) so a quote can be cited exactly as
`[«Title» · shelf · §n]`. `library_search` merges a few of these hits into its own answer, which is how the family's
federated search and every assistant reach the encyclopedia without leaving the machine.
"""

from __future__ import annotations

import html
import logging
import os
import re
import threading
import time
from html.parser import HTMLParser
from pathlib import Path

from .hoard_link.docs import textsearch
from .indexer import Progress
from .store import Collection, CollectionStore

log = logging.getLogger("borges.zim")

KIND = "zim"
SNIPPET_CHARS = 240
MAX_PARAGRAPHS = 4000
MAX_ARTICLE_BYTES = 8_000_000
SNIPPET_CANDIDATES = 12  # articles whose text is read to pick the best paragraph for the snippet


class ZimError(RuntimeError):
    """The file is missing, is not a ZIM file, or the ZIM reader is not installed."""


def _libzim():
    try:
        from libzim.reader import Archive
        from libzim.search import Query, Searcher
        from libzim.suggestion import SuggestionSearcher
    except ImportError as error:  # pragma: no cover - the requirement is pinned
        raise ZimError("The ZIM reader (python package libzim) is not installed in Writer's library runtime.") from error
    return Archive, Query, Searcher, SuggestionSearcher


def _results(search, limit: int) -> list[str]:
    """Paths of the first `limit` results (libzim 4 spells it get_results, older releases getResults)."""
    getter = getattr(search, "get_results", None) or getattr(search, "getResults")
    return [str(path) for path in getter(0, limit)]


def zim_unique_key(path: str) -> str:
    return "zim://" + os.path.normcase(os.path.abspath(path)).replace("\\", "/")


def clean_path(path: str) -> str:
    return (path or "").strip().strip('"').strip("'").strip()


# ---------------------------------------------------------------------------
# HTML -> numbered paragraphs
# ---------------------------------------------------------------------------

BLOCK = {"p", "li", "dd", "dt", "blockquote", "pre", "figcaption", "caption", "tr", "h1", "h2", "h3", "h4", "h5", "h6"}
HEADINGS = {"h1", "h2", "h3", "h4", "h5", "h6"}
SKIP = {"script", "style", "noscript", "template", "head", "title", "svg", "button", "nav"}
SKIP_CLASS = re.compile(r"\b(mw-ref|reference|mw-editsection|noprint|navbox|metadata|mw-empty-elt|hatnote)\b")
VOID = {"br", "img", "hr", "meta", "link", "input", "wbr", "source", "col", "area", "base", "embed", "param", "track"}


class _Paragraphs(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.blocks: list[dict] = []
        self.buf: list[str] = []
        self.kind = "p"
        self.section = ""
        self.skip_tag: str | None = None
        self.skip_depth = 0

    def _flush(self):
        text = re.sub(r"\s+", " ", "".join(self.buf)).strip(" |")
        self.buf = []
        if text and len(self.blocks) < MAX_PARAGRAPHS:
            if self.kind == "heading":
                self.section = text
            self.blocks.append({"kind": self.kind, "text": text, "section": self.section if self.kind != "heading" else text})
        self.kind = "p"

    def handle_starttag(self, tag, attrs):
        if self.skip_tag:
            if tag == self.skip_tag and tag not in VOID:
                self.skip_depth += 1
            return
        cls = dict(attrs).get("class") or ""
        if tag in SKIP or ((tag in ("sup", "span", "div", "table", "ol", "ul") and SKIP_CLASS.search(cls))):
            if tag not in VOID:
                self.skip_tag, self.skip_depth = tag, 1
            return
        if tag in BLOCK:
            self._flush()
            self.kind = "heading" if tag in HEADINGS else "p"
        elif tag in ("td", "th"):
            self.buf.append(" | ")
        elif tag == "br":
            self.buf.append(" ")

    def handle_endtag(self, tag):
        if self.skip_tag:
            if tag == self.skip_tag:
                self.skip_depth -= 1
                if self.skip_depth <= 0:
                    self.skip_tag = None
            return
        if tag in BLOCK:
            self._flush()

    def handle_data(self, data):
        if not self.skip_tag:
            self.buf.append(data)

    def close(self):
        super().close()
        self._flush()


def paragraphs_of(content: bytes | str, mimetype: str = "text/html") -> list[dict]:
    """Numbered blocks of an article: `n` (1-based), `kind` (p | heading), `section` (last heading) and `text`."""
    text = content.decode("utf-8", "replace") if isinstance(content, (bytes, bytearray, memoryview)) else str(content)
    if "html" not in (mimetype or "") and "<" not in text[:200]:
        blocks = [{"kind": "p", "text": t.strip(), "section": ""} for t in re.split(r"\n\s*\n", text) if t.strip()]
    else:
        parser = _Paragraphs()
        parser.feed(text)
        parser.close()
        blocks = parser.blocks
    return [{"n": i + 1, **b} for i, b in enumerate(blocks[:MAX_PARAGRAPHS])]


def cite(title: str, shelf: str, n: int | None = None) -> str:
    return f"[«{title}» · {shelf}" + (f" · §{n}]" if n else "]")


# ---------------------------------------------------------------------------
# the shelf
# ---------------------------------------------------------------------------


class ZimShelf:
    """Opens each ZIM file once (re-opened when the file changes) and answers search and read for every `zim` collection."""

    def __init__(self, collections: CollectionStore):
        self.collections = collections
        self._open: dict[int, tuple[str, float, object]] = {}
        self._lock = threading.Lock()

    # ---------- files ----------
    def archive(self, collection: Collection):
        Archive = _libzim()[0]
        path = clean_path(collection.config.get("path", ""))
        try:
            mtime = os.path.getmtime(path)
        except OSError as error:
            raise ZimError(f"The ZIM file of «{collection.name}» is not there any more: {path}") from error
        with self._lock:
            cached = self._open.get(collection.id)
            if cached and cached[0] == path and cached[1] == mtime:
                return cached[2]
            try:
                archive = Archive(path)
            except Exception as error:
                raise ZimError(f"{path} could not be opened as a ZIM file: {error}") from error
            self._open[collection.id] = (path, mtime, archive)
            return archive

    def forget(self, collection_id: int) -> None:
        with self._lock:
            self._open.pop(collection_id, None)

    @staticmethod
    def describe(path: str) -> dict:
        """What a ZIM file holds, read from its metadata, without adding it."""
        Archive = _libzim()[0]
        path = clean_path(path)
        if not path:
            raise ValueError("Give the path of a .zim file.")
        if not Path(path).is_file():
            raise ValueError(f"No file at {path}.")
        try:
            archive = Archive(path)
        except Exception as error:
            raise ValueError(f"{path} is not a readable ZIM file: {error}") from error

        def meta(key: str) -> str:
            try:
                return bytes(archive.get_metadata(key)).decode("utf-8", "replace").strip() if key in archive.metadata_keys else ""
            except Exception:
                return ""
        return {"path": str(Path(path).resolve()), "title": meta("Title") or Path(path).stem, "language": meta("Language"),
                "description": meta("Description"), "creator": meta("Creator"), "date": meta("Date"), "name": meta("Name"),
                "articles": int(archive.article_count), "fulltext": bool(archive.has_fulltext_index),
                "title_index": bool(archive.has_title_index), "bytes": Path(path).stat().st_size}

    def shelves(self, collection_id: int | None = None) -> list[Collection]:
        items = [c for c in self.collections.list_by_kind(KIND) if c.enabled]
        if collection_id is not None:
            items = [c for c in items if c.id == collection_id]
        return items

    # ---------- reading ----------
    def _entry(self, archive, path: str):
        path = (path or "").lstrip("/")
        if not archive.has_entry_by_path(path):
            raise LookupError(f"No article at «{path}» in this ZIM file.")
        entry = archive.get_entry_by_path(path)
        for _ in range(8):
            if not entry.is_redirect:
                break
            entry = entry.get_redirect_entry()
        return entry

    def _article(self, archive, path: str) -> tuple[object, list[dict]]:
        entry = self._entry(archive, path)
        item = entry.get_item()
        if item.size > MAX_ARTICLE_BYTES:
            raise ZimError(f"«{entry.title}» is too large to read ({item.size} bytes).")
        mimetype = item.mimetype or ""
        if not (mimetype.startswith("text/") or "html" in mimetype):
            raise ZimError(f"«{entry.path}» is not a text article ({mimetype}).")
        return entry, paragraphs_of(bytes(item.content), mimetype)

    def read(self, collection_id: int, path: str = "", paragraph: int = 1, max_chars: int = 6000, find: str = "") -> dict:
        collection = self._collection(collection_id)
        archive = self.archive(collection)
        if not path:
            entry = archive.main_entry
            path = (entry.get_redirect_entry() if entry.is_redirect else entry).path
        entry, paras = self._article(archive, path)
        start = max(1, paragraph)
        if find.strip():
            terms = [t.lower() for t in textsearch.query_terms(find)]
            best = max(paras, key=lambda p: sum(p["text"].lower().count(t) for t in terms), default=None)
            if best and terms and any(t in best["text"].lower() for t in terms):
                start = best["n"]
        chosen, used = [], 0
        for p in paras[start - 1:]:
            if chosen and used + len(p["text"]) > max_chars:
                break
            chosen.append(p)
            used += len(p["text"])
        last = chosen[-1]["n"] if chosen else start - 1
        text = "\n\n".join((f"## {p['text']}" if p["kind"] == "heading" else f"§{p['n']} {p['text']}") for p in chosen)
        return {
            "collection_id": collection.id, "shelf": collection.name, "path": entry.path, "title": entry.title,
            "paragraphs": chosen, "text": text, "total_paragraphs": len(paras), "first": start, "last": last,
            "next_paragraph": last + 1 if last < len(paras) else None,
            "citation": cite(entry.title, collection.name, chosen[0]["n"] if chosen and chosen[0]["kind"] != "heading" else None),
            "cite_as": cite(entry.title, collection.name)[:-1] + " · §n]",
            "language": collection.config.get("language", ""),
        }

    def _collection(self, collection_id: int) -> Collection:
        collection = self.collections.get(collection_id)
        if collection is None or collection.kind != KIND:
            raise LookupError(f"Reference shelf {collection_id} does not exist.")
        return collection

    # ---------- search ----------
    def search(self, q: str, limit: int = 8, collection_id: int | None = None, mode: str = "auto") -> dict:
        """Hits across the enabled shelves (or one), best first per shelf, interleaved. `mode`: auto (full text when the file
        has it, else titles), fulltext or title."""
        _, Query, Searcher, SuggestionSearcher = _libzim()
        started = time.perf_counter()
        q = (q or "").strip()
        terms = textsearch.query_terms(q)
        per_shelf: list[list[dict]] = []
        errors: list[dict] = []
        for collection in self.shelves(collection_id):
            try:
                archive = self.archive(collection)
                use_fulltext = mode == "fulltext" or (mode == "auto" and archive.has_fulltext_index)
                if use_fulltext and archive.has_fulltext_index:
                    paths = _results(Searcher(archive).search(Query().set_query(q)), limit)
                    how = "fulltext"
                else:
                    paths = _results(SuggestionSearcher(archive).suggest(q), limit)
                    how = "title"
                hits = []
                for rank, path in enumerate(paths):
                    hit = self._hit(collection, archive, path, terms, rank, how, read_text=rank < SNIPPET_CANDIDATES)
                    if hit and all(h["reference_path"] != hit["reference_path"] for h in hits):
                        hits.append(hit)
                per_shelf.append(hits)
            except Exception as error:  # one broken file must not hide the others or the library
                log.warning("zim search in %s: %s", collection.name, error)
                errors.append({"collection_id": collection.id, "shelf": collection.name, "error": str(error)[:300]})
        merged: list[dict] = []
        for depth in range(limit):
            for hits in per_shelf:
                if depth < len(hits):
                    merged.append(hits[depth])
        return {"query": q, "hits": merged[:limit], "errors": errors, "took_ms": round((time.perf_counter() - started) * 1000, 1)}

    def _hit(self, collection: Collection, archive, path: str, terms: list[str], rank: int, how: str, read_text: bool) -> dict | None:
        try:
            entry = self._entry(archive, path)
        except LookupError:
            return None
        snippet, n, section = "", None, ""
        if read_text:
            try:
                _, paras = self._article(archive, entry.path)
                body = [p for p in paras if p["kind"] != "heading"]
                low = [t.lower() for t in terms]
                best = max(body, key=lambda p: sum(p["text"].lower().count(t) for t in low), default=None) if body else None
                if best is not None:
                    if not any(t in best["text"].lower() for t in low):
                        best = body[0]
                    n, section = best["n"], best["section"]
                    snippet = textsearch.highlight(best["text"], terms, window=SNIPPET_CHARS)
            except Exception:
                snippet = ""
        return {
            "collection_id": collection.id, "collection": collection.name, "source_kind": KIND, "kind": "zim",
            "title": entry.title, "rel_path": entry.path, "reference_path": entry.path, "paragraph": n,
            "section": section or None, "score": round(1.0 / (60 + rank + 1), 6), "matched_by": how,
            "citation": cite(entry.title, collection.name, n), "snippet": snippet or html.escape(entry.title),
            "chunk_id": f"zim:{collection.id}:{entry.path}",
        }


# ---------------------------------------------------------------------------
# "indexer": a ZIM shelf is never copied into the index; a sync just re-checks the file
# ---------------------------------------------------------------------------


class ZimIndexer:
    def __init__(self, collections: CollectionStore, shelf: ZimShelf, on_change=None):
        self.collections = collections
        self.shelf = shelf
        self.on_change = on_change or (lambda: None)

    def index_collection(self, collection: Collection, progress: Progress, cancel: threading.Event | None = None) -> Progress:
        progress.phase = "scanning"
        progress.started_at = time.time()
        try:
            self.shelf.forget(collection.id)
            info = ZimShelf.describe(collection.config.get("path", ""))
            self.collections.update_config(collection.id, {k: info[k] for k in ("title", "language", "articles", "fulltext", "bytes", "date")})
            self.collections.mark_indexed(collection.id)
            self.collections.set_sync_status(collection.id, {"last_run": time.time(), "ok": True, "articles": info["articles"],
                                                              "fulltext": info["fulltext"], "last_error": None})
            progress.files_total = progress.files_done = 1
            progress.phase = "done"
        except Exception as error:
            progress.phase = "error"
            progress.message = f"{type(error).__name__}: {error}"
            self.collections.set_sync_status(collection.id, {"last_run": time.time(), "ok": False, "last_error": progress.message})
        finally:
            progress.finished_at = time.time()
            self.on_change()
        return progress
