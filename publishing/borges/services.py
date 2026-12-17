"""Wiring of database, stores, embedder, indexer, worker and watcher."""

from __future__ import annotations

import logging
import shutil
import threading
import time
from pathlib import Path

from . import __version__
from .config import Config
from .db import Database
from .embedder import make_embedder
from .hoard_link import _famsvc, paths
from .hoard_link.tokens import read_or_create_token
from .faustus_source import FaustusIndexer, FaustusScheduler
from .indexer import Indexer
from .links_source import LinksIndexer
from .mopple_shadow import BACKENDS as KNOWLEDGE_BACKENDS, COMPARED_SOURCES, SETTING as KNOWLEDGE_SETTING
from .mopple_shadow import Shadow, default_backend as knowledge_default, effective as knowledge_effective, validate_backend
from .queries import Queries
from .question_keys import QuestionKeys
from .search import Search
from .store import CollectionStore, DocumentStore
from .watcher import Watcher
from .worker import IndexWorker
from .zim_source import KIND as ZIM_KIND, ZimIndexer, ZimShelf, zim_unique_key

REFERENCE_SHARE = 3  # at most this many offline-reference hits ride in a library search that is not restricted to them

log = logging.getLogger("borges")


class Services:
    def __init__(self, config: Config):
        self.config = config
        self.started_at = time.time()
        config.data_dir.mkdir(parents=True, exist_ok=True)
        self.token = read_or_create_token(config.token_path)  # stable across restarts: a second instance must not rotate it
        self.db = Database(config.db_path)
        self.collections = CollectionStore(self.db)
        self.documents = DocumentStore(self.db)
        self.queries = Queries(self.db)
        self.embedder = make_embedder(config.embed_backend, config.model_name, config.model_cache, config.embed_providers)
        self.question_keys = QuestionKeys(self.db, self.embedder)
        self.search = Search(self.db, self.documents, self.queries, self.embedder, collections=self.collections, question_keys=self.question_keys)
        self.question_keys.on_change = self.search.invalidate
        self.indexer = Indexer(self.collections, self.documents, self.embedder, on_change=self.search.invalidate,
                               question_keys=self.question_keys, remote_collection=self._remote_collection)
        self.faustus_indexer = FaustusIndexer(self.collections, self.documents, self.indexer, on_change=self.search.invalidate)
        self.links_indexer = LinksIndexer(self.collections, self.documents, self.indexer, on_change=self.search.invalidate)
        self.zim = ZimShelf(self.collections)
        self.zim_indexer = ZimIndexer(self.collections, self.zim)
        self.worker = IndexWorker({"folder": self.indexer, "faustus": self.faustus_indexer, "links": self.links_indexer,
                                   ZIM_KIND: self.zim_indexer}, self.collections)
        self.watcher = Watcher(self.worker.enqueue)
        self.faustus_scheduler = FaustusScheduler(self.collections, self.worker)
        self.shadow = Shadow(config.data_dir)  # idle unless knowledge.backend is shadow
        self._model_status: tuple[float, dict] | None = None
        self._preload: threading.Thread | None = None

    # ---------- lifecycle ----------
    def start(self) -> None:
        self.worker.start()
        stale = self.documents.count_stale()
        if stale:
            log.info("%d documents need updated indexing; startup will reindex them", stale)
        if self.config.autostart or (stale and not self.config.defer_stale):
            self._start_indexing()
        if self.config.watch:
            self.watcher.sync(self.collections.list())
        if self.config.autostart:
            self.faustus_scheduler.start()

    def wait_for_embedder(self, timeout: float) -> bool:
        """True once the embedding model is loaded, waiting up to `timeout` seconds for a load or download that is running (or
        starting one). A model that failed to load stays False at once."""
        if self.embedder.ready():
            return True
        loader = self._preload if self._preload is not None and self._preload.is_alive() else None
        if loader is None:
            loader = threading.Thread(target=self.embedder.ensure_loaded, name="borges-model", daemon=True)
            loader.start()
        loader.join(timeout)
        return self.embedder.ready()

    def _warm_up(self) -> None:
        if self.embedder.ensure_loaded():
            self.search.invalidate()

    def _start_indexing(self) -> None:
        if self.knowledge_backend() != "mopple" and not (self._preload and self._preload.is_alive()):
            self._preload = threading.Thread(target=self._warm_up, name="borges-model", daemon=True)
            self._preload.start()
        self.worker.enqueue_all()

    def stop(self) -> None:
        def preload():
            if self._preload is not None and self._preload.is_alive():self._preload.join()
        def scheduler():
            self.shadow.close()  # never raises; part of the first step so the step count stays the same
            self.faustus_scheduler.stop()
        steps=(scheduler,self.watcher.stop,self.worker.stop,preload,self.db.close)
        completed=getattr(self,'_stop_completed',0)
        while completed<len(steps):
            steps[completed]()
            completed+=1;self._stop_completed=completed

    # ---------- collections ----------
    def add_collection(self, name: str, path: str, include: list[str], exclude: list[str] | None, watch: bool, code: bool):
        path = paths.clean_user_path(path)  # Explorer's "Copy as path" arrives quoted
        if Path(path).is_dir():  # a missing folder keeps the store's own message
            problem = paths.unsafe_folder(path, data_dir=self.config.data_dir, lang="en")
            if problem:
                raise ValueError(f"This folder cannot be indexed: {problem}.")
        collection, created = self.collections.add(name, path, include, exclude, watch, code)
        if created:
            self.worker.enqueue(collection.id)
        if self.config.watch:
            self.watcher.sync(self.collections.list())
        return collection

    def update_collection(self, collection_id: int, patch: dict):
        collection = self.collections.update(collection_id, patch)
        if collection is None:
            return None
        if self.config.watch:
            self.watcher.sync(self.collections.list())
        if collection.enabled and any(k in patch and patch[k] is not None for k in ("include", "exclude", "code")):
            self.worker.enqueue(collection.id)
        return collection

    def remove_collection(self, collection_id: int) -> bool:
        self.worker.cancel(collection_id)
        self.zim.forget(collection_id)
        removed = self.collections.remove(collection_id)
        if removed:
            self.search.invalidate()
            if self.config.watch:
                self.watcher.sync(self.collections.list())
        return removed

    def reindex(self, collection_id: int, force_ocr: bool = False) -> bool:
        """`force_ocr`: every PDF page of the collection goes to OCR / vision, not just the pages without a text layer."""
        collection = self.collections.get(collection_id)
        if collection is None:
            raise LookupError("Collection not found.")
        return self.worker.enqueue(collection_id, force_ocr=force_ocr)

    # ---------- sources (Faustus, and any future non-folder source) ----------
    def add_faustus_source(self, name: str, config: dict, enabled: bool = True):
        from .faustus_source import faustus_unique_key

        collection, created = self.collections.add_source("faustus", name, faustus_unique_key(config.get("base_url", "")), config, enabled)
        if created:
            self.worker.enqueue(collection.id)
        return collection

    def add_links_source(self, name: str, config: dict, enabled: bool = True):
        """A Links Hoard source: through the hub proxy unless `base_url` (+ `token`) points at it directly."""
        from .links_source import links_unique_key

        collection, created = self.collections.add_source("links", name or "Mis enlaces", links_unique_key(config.get("base_url", "")), config, enabled)
        if created:
            self.worker.enqueue(collection.id)
        return collection

    def add_zim_source(self, path: str, name: str = "", enabled: bool = True):
        """An offline reference shelf: one `.zim` file (offline Wikipedia, Wikibooks, manuals) read in place, never copied.
        Adding the same file twice returns the existing shelf."""
        info = ZimShelf.describe(path)
        config = {k: info[k] for k in ("path", "title", "language", "articles", "fulltext", "bytes", "date", "description")}
        collection, created = self.collections.add_source(ZIM_KIND, (name or "").strip() or info["title"], zim_unique_key(info["path"]), config, enabled)
        if created:
            self.worker.enqueue(collection.id)
        return collection, created

    def library_search(self, q: str, mode: str = "hybrid", limit: int = 10, collection_id: int | None = None, source: str | None = None,
                       since: str | None = None, until: str | None = None, questions: bool = True, exact: bool = True) -> dict:
        """The library's search plus the offline reference shelves. `source='zim'` (or a shelf's collection id) searches only
        the shelves; with no source a few shelf hits (REFERENCE_SHARE) join the library's own; any other source leaves them out.
        A shelf that fails never breaks the library's answer: its error rides in `reference_errors`."""
        shelves = {c.id for c in self.zim.shelves()}
        only = source == ZIM_KIND or (collection_id is not None and collection_id in shelves)
        if only:
            if len(q.strip()) < 3:
                raise ValueError("The query needs at least 3 characters.")
            result = {"query": q.strip(), "mode": mode, "hits": [], "dense_available": self.embedder.ready(), "exact_terms": [], "took_ms": 0.0, "backend": "local"}
        else:
            result = self.search.search(q, mode, limit, collection_id, source=source, since=since, until=until,
                                        questions=questions, exact=exact, mopple=self.knowledge_backend() == "mopple")
        if not shelves or since or until or (source not in (None, ZIM_KIND)) or (collection_id is not None and not only):
            return result
        share = limit if only else min(REFERENCE_SHARE, max(1, limit // 3))
        try:
            reference = self.zim.search(q, share, collection_id if only else None)
        except Exception as error:  # noqa: BLE001 - the shelves never break the library's own answer
            result["reference_errors"] = [{"error": str(error)[:300]}]
            return result
        refs = reference["hits"][:share]
        local = result["hits"]
        result["hits"] = refs if only else local[: max(0, limit - len(refs))] + refs
        result["reference_hits"] = len(refs)
        if reference["errors"]:
            result["reference_errors"] = reference["errors"]
        result["took_ms"] = round(float(result.get("took_ms") or 0) + reference["took_ms"], 1)
        return result

    def update_source(self, collection_id: int, name: str | None, config_patch: dict, enabled: bool | None, kinds=("faustus", "links", ZIM_KIND)):
        collection = self.collections.get(collection_id)
        if collection is None or collection.kind not in kinds:
            return None
        if config_patch:
            collection = self.collections.update_config(collection_id, config_patch)
        patch = {}
        if name is not None:
            patch["name"] = name
        if enabled is not None:
            patch["enabled"] = enabled
        if patch:
            collection = self.collections.update(collection_id, patch)
        return collection

    def update_faustus_source(self, collection_id: int, name: str | None, config_patch: dict, enabled: bool | None):
        return self.update_source(collection_id, name, config_patch, enabled, kinds=("faustus",))

    def sync_source(self, collection_id: int) -> bool:
        """Manual 'sync now' for a source; identical machinery to a folder reindex."""
        return self.reindex(collection_id)

    # ---------- knowledge backend ----------
    def _remote_collection(self, collection_id: int) -> bool:
        if self.knowledge_backend() != "mopple":
            return False
        collection = self.collections.get(collection_id)
        return bool(collection and collection.kind in COMPARED_SOURCES)

    def knowledge_backend(self) -> str:
        """The stored value; without one, the host's default (`local` unless `WRITER_KNOWLEDGE_DEFAULT` says otherwise).
        Anything unknown reads as `local`."""
        value = self.db.get_setting(KNOWLEDGE_SETTING, None)
        if value is None:
            return knowledge_default()
        return value if isinstance(value, str) and value in KNOWLEDGE_BACKENDS else "local"

    def set_knowledge_backend(self, value) -> str:
        """Validate and store the flag; a value outside local, shadow, mopple raises ValueError and nothing is stored."""
        previous = self.knowledge_backend()
        self.db.set_setting(KNOWLEDGE_SETTING, validate_backend(value))
        if previous != value:
            self._model_status = None
            if previous == "mopple" and self.config.autostart:
                self._start_indexing()
        return self.knowledge_backend()

    def knowledge_summary(self) -> dict:
        return self.shadow.summary(self.knowledge_backend())

    def observe_search(self, query: str, result: dict, *, limit: int, source: str | None = None, filtered: bool = False) -> bool:
        """After a search has its answer: in shadow, queue the same query to Mopple to compare (a no-op in local). Never raises."""
        try:
            if knowledge_effective(self.knowledge_backend()) != "shadow" or (source is not None and source not in COMPARED_SOURCES):
                return False
            hits = [h for h in result.get("hits", []) if h.get("source_kind", "folder") in COMPARED_SOURCES]
            ids = list(dict.fromkeys(str(h["document_id"]) for h in hits if h.get("document_id") is not None))
            return self.shadow.submit(query, ids, float(result.get("took_ms") or 0.0), filtered=filtered, limit=limit)
        except Exception:  # noqa: BLE001 - the shadow never touches the answer
            return False

    # ---------- status ----------
    def model_status(self, *, fresh: bool = False) -> dict:
        if self.knowledge_backend() != "mopple":
            return self.embedder.status()
        # The library polls /status. A status probe only reads model state and never embeds a text.
        now = time.monotonic()
        if not fresh and self._model_status and now - self._model_status[0] < 10:
            return self._model_status[1]
        reply = _famsvc.call_tool(_famsvc.owner_of("know"), "embed_status", {}, timeout_s=2)
        remote = reply.get("data") if reply.get("ok") else None
        if isinstance(remote, dict):
            status = {"backend": "mopple", "model": remote.get("model"), "dim": remote.get("dim"),
                      "state": "ready" if remote.get("ready") else "not_loaded", "error": None, "load_seconds": None}
        else:
            status = self.embedder.status()
        self._model_status = time.monotonic(), status
        return status

    def status(self) -> dict:
        counts = self.documents.counts()
        try:
            disk_free = shutil.disk_usage(self.config.data_dir).free
        except OSError:
            disk_free = None
        try:
            db_bytes = self.config.db_path.stat().st_size
        except OSError:
            db_bytes = 0
        model = self.model_status()
        pending = self.documents.count_without_embedding(self.embedder.model, local_only=self.knowledge_backend() == "mopple") if self.embedder.model else 0
        return {
            "service": "borges-hoard",
            "version": __version__,
            "data_dir": str(self.config.data_dir),
            "db_bytes": db_bytes,
            "disk_free_bytes": disk_free,
            "model": model,
            "chunks_pending_embedding": pending,
            "question_keys": self.question_keys.status(probe=False),
            "reindex_needed": self.documents.count_stale(),
            "worker": self.worker.status(),
            "watching": self.watcher.watching(),
            "watch_error": self.watcher.error,
            "counts": {"documents": counts["documents"], "chunks": counts["chunks"], "errors": counts["errors"], "needs_ocr": counts["needs_ocr"]},
            "collections": counts["collections"],
            "knowledge": self.knowledge_summary(),
            "started_at": self.started_at,
        }
