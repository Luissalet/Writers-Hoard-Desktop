"""The windowless embedding service answers the family's embed tools exactly like the library, and nothing else."""
from __future__ import annotations

import json
import os
import sys
import threading
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'publishing'))
os.environ['HOARD_EVENTS'] = '0'
from borges import agent_tools, embed_service
from borges.embedder import FakeEmbedder


def _post(url, body):
    req = urllib.request.Request(url, data=json.dumps(body).encode(), method='POST',
                                 headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            return res.status, json.loads(res.read())
    except urllib.error.HTTPError as exc:
        return exc.code, json.loads(exc.read())


def _get(url):
    with urllib.request.urlopen(url, timeout=10) as res:
        return res.status, json.loads(res.read())


def test_service_serves_the_library_embed_tools_with_the_same_vectors(tmp_path, monkeypatch):
    monkeypatch.setenv('BORGES_MODELS_DIR', str(tmp_path))
    services = embed_service.make_services('fake')
    server = embed_service.serve('127.0.0.1', 0, services)
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base = 'http://127.0.0.1:%d' % server.server_address[1]
    try:
        status, health = _get(base + '/api/health')
        assert status == 200 and health['service'] == 'borges-embed' and health['ready'] is True
        status, catalog = _get(base + '/api/agent/tools')
        assert [t['name'] for t in catalog['tools']] == ['embed_texts', 'embed_status']
        status, res = _post(base + '/api/agent/call', {'name': 'embed_texts', 'arguments': {'texts': ['uno dos', 'tres'], 'kind': 'document'}})
        assert status == 200 and res['dim'] == 32 and len(res['vectors']) == 2 and res['normalized'] is True
        # The library's own function, on the library's own embedder class, gives the same vectors.
        library = agent_tools.run_embed_texts(embed_service.EmbedServices(FakeEmbedder()), agent_tools.EmbedTextsArgs(texts=['uno dos', 'tres']))
        assert res['vectors'] == library['vectors'] and res['model'] == library['model']
        status, query = _post(base + '/api/agent/embed_texts', {'texts': ['tres'], 'kind': 'query'})
        assert status == 200 and query['vectors'][0] == res['vectors'][1]
        status, state = _post(base + '/api/agent/call', {'name': 'embed_status', 'arguments': {}})
        assert status == 200 and state['state'] == 'ready' and state['served_by'] == 'borges-embed'
        status, err = _post(base + '/api/agent/call', {'name': 'library_search', 'arguments': {'query': 'x'}})
        assert status == 404 and 'unknown tool' in err['error']
        status, err = _post(base + '/api/agent/call', {'name': 'embed_texts', 'arguments': {'texts': ['x'] * 513}})
        assert status == 400 and err['code'] == 'too_many_texts'
    finally:
        server.shutdown()
        server.server_close()


def test_default_model_cache_is_the_librarys(monkeypatch, tmp_path):
    monkeypatch.delenv('BORGES_MODELS_DIR', raising=False)
    monkeypatch.setenv('APPDATA', str(tmp_path))
    assert embed_service.default_models_dir() == tmp_path / 'writers-hoard' / 'publishing' / 'data' / 'library' / 'models'
    services = embed_service.make_services()
    assert services.embedder.model == 'sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2'
