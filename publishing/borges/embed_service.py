"""The family's embedding service without Writer's window: ``python -m borges.embed_service``.

Borges's library lives inside Writer and only answers while Writer is open. Faustus, Coase, Hypatia, Vitruvius and
Mopple embed through the family service ``embed`` (owner ``borges``), so with Writer closed they had no search by
meaning. This process serves the same two tools, ``embed_texts`` and ``embed_status``, with the same code and the same
model as the library (:mod:`borges.agent_tools`, :mod:`borges.embedder`, the default multilingual MiniLM, CPU), so its
vectors are the library's vectors. It never opens the library database nor reads any document: it only loads the
model (from the library's own model cache, read-only) and turns the texts it is sent into vectors.

The Hub starts it without a window, keeps it alive, and sends the ``embed`` tools to it whenever Borges does not
answer (see ``compatibility/borges-embed/faustus-plugin.json``).

Environment: ``BORGES_EMBED_HOST`` (127.0.0.1), ``BORGES_EMBED_PORT`` (8767), ``BORGES_MODELS_DIR`` (the library's
model cache), ``BORGES_MODEL`` and ``BORGES_EMBED_PROVIDERS`` as in the library.
"""

from __future__ import annotations

import json
import logging
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from .agent_tools import EmbedTextsArgs, run_embed_status, run_embed_texts
from .config import DEFAULT_MODEL
from .embedder import make_embedder

SERVICE = "borges-embed"
DEFAULT_PORT = 8767
TOOLS = ("embed_texts", "embed_status")
log = logging.getLogger("borges.embed_service")


def default_models_dir() -> Path:
    """The library's model cache inside Writer's profile, so the model is never downloaded twice."""
    configured = os.environ.get("BORGES_MODELS_DIR")
    if configured:
        return Path(configured).expanduser()
    base = Path(os.environ.get("APPDATA") or Path.home() / ".config")
    return base / "writers-hoard" / "publishing" / "data" / "library" / "models"


class EmbedServices:
    """The two things :func:`run_embed_texts` needs from the library's ``Services``: the embedder and the wait."""

    def __init__(self, embedder: Any):
        self.embedder = embedder
        self._loader: threading.Thread | None = None
        self._lock = threading.Lock()

    def preload(self) -> None:
        with self._lock:
            if self._loader is None or not self._loader.is_alive():
                self._loader = threading.Thread(target=self.embedder.ensure_loaded, name="borges-embed-model", daemon=True)
                self._loader.start()

    def wait_for_embedder(self, timeout: float) -> bool:
        if self.embedder.ready():
            return True
        self.preload()
        loader = self._loader
        if loader is not None:
            loader.join(timeout)
        return self.embedder.ready()


def make_services(backend: str | None = None) -> EmbedServices:
    providers = tuple(p.strip() for p in (os.environ.get("BORGES_EMBED_PROVIDERS") or "").split(",") if p.strip())
    embedder = make_embedder(backend or os.environ.get("BORGES_EMBED", "auto") or "auto",
                             os.environ.get("BORGES_MODEL") or DEFAULT_MODEL, default_models_dir(), providers)
    return EmbedServices(embedder)


def catalog() -> list[dict[str, Any]]:
    """The library's own catalogue entries of the two tools (same names, descriptions and schemas)."""
    from .agent_tools import tool_catalog

    return [entry for entry in tool_catalog() if entry.get("name") in TOOLS]


def call(services: EmbedServices, name: str, arguments: dict[str, Any]) -> tuple[int, dict[str, Any]]:
    """Run one tool: ``(http_status, body)``. Errors keep the library's codes (``embedder_loading``, ``too_many_texts``...)."""
    if name not in TOOLS:
        return 404, {"ok": False, "error": f"unknown tool: {name}", "tools": list(TOOLS)}
    try:
        if name == "embed_status":
            return 200, {**run_embed_status(services, None), "served_by": SERVICE}
        args = EmbedTextsArgs.model_validate(arguments if isinstance(arguments, dict) else {})
        return 200, run_embed_texts(services, args)
    except Exception as exc:  # noqa: BLE001 - every failure is an answer, never a dropped connection
        status = int(getattr(exc, "status", 0) or (400 if type(exc).__name__ == "ValidationError" else 500))
        return status, {"ok": False, "error": str(getattr(exc, "message", "") or exc), "code": getattr(exc, "code", None),
                        "hint": getattr(exc, "hint", None)}


class Handler(BaseHTTPRequestHandler):
    services: EmbedServices
    server_version = "BorgesEmbed/1"

    def log_message(self, fmt: str, *args: Any) -> None:  # quiet: the Hub's log keeps only what matters
        log.debug(fmt, *args)

    def _json(self, status: int, body: Any) -> None:
        data = json.dumps(body).encode("utf-8")
        try:
            self.send_response(status)
            self.send_header("Content-Type", "application/json")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        except ConnectionError:  # a probe that stopped waiting: nothing to answer, nothing to report
            self.close_connection = True

    def _body(self) -> dict[str, Any]:
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0:
            return {}
        try:
            value = json.loads(self.rfile.read(length).decode("utf-8"))
        except ValueError:
            return {}
        return value if isinstance(value, dict) else {}

    def do_GET(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0]
        if path in ("/api/health", "/health"):
            status = self.services.embedder.status()
            return self._json(200, {"ok": True, "service": SERVICE, "model": status.get("model"),
                                    "state": status.get("state"), "dim": status.get("dim"),
                                    "ready": self.services.embedder.ready(), "tools": list(TOOLS)})
        if path == "/api/agent/tools":
            return self._json(200, {"tools": catalog()})
        return self._json(404, {"ok": False, "error": "not found"})

    def do_POST(self) -> None:  # noqa: N802
        path = self.path.split("?", 1)[0]
        body = self._body()
        if path == "/api/agent/call":
            status, result = call(self.services, str(body.get("name") or body.get("tool") or ""), body.get("arguments") or {})
            return self._json(status, result)
        if path.startswith("/api/agent/") and path.rsplit("/", 1)[-1] in TOOLS:
            status, result = call(self.services, path.rsplit("/", 1)[-1], body)
            return self._json(status, result)
        return self._json(404, {"ok": False, "error": "not found"})


def serve(host: str | None = None, port: int | None = None, services: EmbedServices | None = None) -> ThreadingHTTPServer:
    handler = type("BoundHandler", (Handler,), {"services": services or make_services()})
    server = ThreadingHTTPServer((host or os.environ.get("BORGES_EMBED_HOST") or "127.0.0.1",
                                  int(port if port is not None else os.environ.get("BORGES_EMBED_PORT") or DEFAULT_PORT)), handler)
    server.daemon_threads = True
    return server


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
    services = make_services()
    server = serve(services=services)
    services.preload()   # the model loads while health already answers
    log.info("embedding service on http://%s:%d (model cache %s)", *server.server_address[:2], default_models_dir())
    try:
        server.serve_forever()
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
