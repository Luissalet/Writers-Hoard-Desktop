"""Library search modes, ranking, snapshot validation and reversible offline fallback."""
from __future__ import annotations

import hashlib
import json
import os
import sys
import threading
import time
from pathlib import Path
from urllib.parse import quote

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'publishing'))
os.environ['HOARD_EVENTS'] = '0'
os.environ['BORGES_EMBED'] = 'none'
from borges.agent_tools import call_tool
from borges.config import Config
from borges.indexer import Progress
from borges.hoard_link import _famsvc
from borges.mopple_shadow import LOG_NAME, Shadow, doc_id_of
from borges.services import Services

FILES = {
    'harbour.md': '# Harbour\n\nThe lighthouse keeper counted zebraquark lanterns every night along the harbour wall.\n',
    'mill.md': '# Mill\n\nThe old mill ground zebraquark grain while the river ran high in spring.\n',
    'garden.md': '# Garden\n\nTomatoes and beans grew along the fence in the long summer.\n',
}
SECRET_TEXT = ('lighthouse keeper', 'harbour wall', 'old mill ground', 'Tomatoes and beans')


def expected_uri(doc_id) -> str:  # the importer's rule, written out independently of the module under test
    return 'hoard://borges/document/' + quote(str(doc_id), safe='')


class FakeMopple:
    def __init__(self, hits=None, envelope=None, raises=None):
        self.hits, self.envelope, self.raises = hits, envelope, raises
        self.calls: list[dict] = []
        self.gate = threading.Event()
        self.gate.set()

    def __call__(self, query, limit, timeout_s):
        self.calls.append({'query': query, 'limit': limit, 'timeout_s': timeout_s})
        self.gate.wait(5)
        if self.raises:
            raise self.raises
        return self.envelope if self.envelope is not None else {'ok': True, 'via': 'mopple', 'result': {'ok': True, 'hits': self.hits or []}}


@pytest.fixture()
def svc(tmp_path):
    docs = tmp_path / 'docs'
    docs.mkdir()
    for name, text in FILES.items():
        (docs / name).write_text(text, encoding='utf-8')
    services = Services(Config(data_dir=tmp_path / 'data', embed_backend='none', watch=False, autostart=False))
    collection, _ = services.collections.add('docs', str(docs), [], None, False, False)
    services.indexer.index_collection(collection, Progress(collection_id=collection.id))
    yield services
    services.shadow.close()
    services.db.close()


def search(svc, q='zebraquark', **extra):
    return call_tool(svc, 'library_search', {'q': q, 'mode': 'bm25', **extra})


def stable(result):  # the search's own timing changes between two identical calls
    return {k: v for k, v in result.items() if k != 'took_ms'}


def log_rows(directory):
    path = Path(directory) / LOG_NAME
    return [json.loads(line) for line in path.read_text(encoding='utf-8').splitlines()] if path.exists() else []


def use(svc, fake, backend='shadow'):
    svc.shadow._recall = fake
    svc.set_knowledge_backend(backend)


def test_default_is_local_and_touches_nothing(svc):
    fake = FakeMopple()
    svc.shadow._recall = fake
    assert svc.knowledge_backend() == 'local'
    assert search(svc)['count'] >= 2
    assert fake.calls == [] and svc.shadow._thread is None and not (svc.config.data_dir / LOG_NAME).exists()
    knowledge = svc.status()['knowledge']
    assert knowledge['effective'] == 'local' and knowledge['comparisons'] == 0


def test_the_host_can_name_the_default_and_a_stored_value_wins(svc, monkeypatch):
    """Writer Desktop passes WRITER_KNOWLEDGE_DEFAULT=shadow to its worker: the library compares from the first search
    unless the user stored a value. Unknown values read as local."""
    assert svc.knowledge_backend() == 'local'
    monkeypatch.setenv('WRITER_KNOWLEDGE_DEFAULT', 'shadow')
    assert svc.knowledge_backend() == 'shadow'
    assert svc.knowledge_summary()['backend'] == 'shadow' and svc.knowledge_summary()['effective'] == 'shadow'
    monkeypatch.setenv('WRITER_KNOWLEDGE_DEFAULT', 'everything')
    assert svc.knowledge_backend() == 'local'
    monkeypatch.setenv('WRITER_KNOWLEDGE_DEFAULT', 'shadow')
    svc.set_knowledge_backend('local')
    assert svc.knowledge_backend() == 'local'
    svc.set_knowledge_backend('shadow')
    monkeypatch.delenv('WRITER_KNOWLEDGE_DEFAULT')
    assert svc.knowledge_backend() == 'shadow'


def test_shadow_returns_exactly_the_local_answer_and_records_a_comparison(svc):
    before = search(svc)
    ids = list(dict.fromkeys(str(h['document_id']) for h in before['hits']))
    fake = FakeMopple(hits=[{'uri': expected_uri(i), 'kind': 'document'} for i in ids])
    use(svc, fake)
    after = search(svc)
    assert stable(after) == stable(before)
    assert svc.shadow.drain()
    (row,) = log_rows(svc.config.data_dir)
    assert 'query' not in row and row['query_sha'] == hashlib.sha256(b'zebraquark').hexdigest()[:12] and row['query_len'] == 10
    assert row['local_ids'] == ids and row['mopple_ids'] == ids
    assert row['overlap_at_k'] == 1.0 and row['missing_in_mopple'] == [] and row['missing_in_local'] == [] and row['error'] == ''
    assert row['k'] == 8 and row['filtered'] is False and row['local_ms'] >= 0 and row['mopple_ms'] >= 0
    assert len(fake.calls) == 1 and fake.calls[0]['timeout_s'] > 0
    summary = call_tool(svc, 'library_status', {})['knowledge']
    assert summary['effective'] == 'shadow' and summary['comparisons'] == 1 and summary['mean_overlap'] == 1.0
    assert summary['errors'] == 0 and summary['mopple_reachable'] is True and summary['dropped'] == 0


def test_id_mapping_follows_the_importer_rule(svc):
    ids = list(dict.fromkeys(str(h['document_id']) for h in search(svc)['hits']))
    odd = 'd_a/b c%1'
    assert doc_id_of(expected_uri(odd)) == odd and doc_id_of(expected_uri(ids[0])) == ids[0]
    hits = [{'uri': expected_uri(odd)}, {'uri': 'hoard://borges/collection/1'}, {'uri': 'hoard://kafka/document/x1'}, {'uri': expected_uri(ids[0])}]
    use(svc, FakeMopple(hits=hits))
    search(svc)
    assert svc.shadow.drain()
    (row,) = log_rows(svc.config.data_dir)
    assert row['mopple_ids'] == [odd, ids[0]]  # another app's document is ignored
    assert row['unmapped_mopple_uris'] == ['hoard://borges/collection/1']
    assert row['missing_in_local'] == [odd] and row['missing_in_mopple'] == [i for i in ids if i != ids[0]]


def test_mopple_down_never_changes_the_answer_and_is_recorded(svc):
    before = search(svc)
    use(svc, FakeMopple(envelope={'ok': False, 'kind': 'hub_down', 'error': 'no hub', 'via': 'mopple'}))
    assert stable(search(svc)) == stable(before)
    assert svc.shadow.drain()
    (row,) = log_rows(svc.config.data_dir)
    assert row['error'] == 'hub_down' and row['overlap_at_k'] is None and row['mopple_ids'] == []
    summary = svc.status()['knowledge']
    assert summary['errors'] == 1 and summary['last_error'] == 'hub_down' and summary['mopple_reachable'] is False
    assert summary['mean_overlap'] is None


def test_a_raising_client_is_recorded_not_raised(svc):
    use(svc, FakeMopple(raises=RuntimeError('boom')))
    assert search(svc)['count'] >= 2
    assert svc.shadow.drain()
    assert 'RuntimeError' in log_rows(svc.config.data_dir)[0]['error'] and svc.status()['knowledge']['errors'] == 1


def test_a_slow_mopple_does_not_delay_the_answer(svc):
    fake = FakeMopple()
    fake.gate.clear()  # Mopple hangs until released
    use(svc, fake)
    started = time.perf_counter()
    for _ in range(3):
        assert search(svc)['count'] >= 2
    assert time.perf_counter() - started < 2.0
    fake.gate.set()
    assert svc.shadow.drain()
    assert len(log_rows(svc.config.data_dir)) == 3


def test_faustus_chats_are_not_compared(svc):
    fake = FakeMopple()
    use(svc, fake)
    search(svc, source='faustus')
    assert svc.shadow.drain()
    assert fake.calls == [] and log_rows(svc.config.data_dir) == []
    search(svc, source='folder')
    assert svc.shadow.drain()
    assert len(fake.calls) == 1 and log_rows(svc.config.data_dir)[0]['filtered'] is True


def test_the_queue_is_bounded_and_drops_when_full(tmp_path):
    fake = FakeMopple()
    fake.gate.clear()
    shadow = Shadow(tmp_path, fake, queue_size=2)
    started = time.perf_counter()
    accepted = [shadow.submit(f'q{i}', ['1'], 1.0) for i in range(12)]
    assert time.perf_counter() - started < 1.0  # submit never waits for the worker
    assert 2 <= sum(accepted) <= 3 and accepted.count(False) >= 9
    assert shadow.summary('shadow')['dropped'] == accepted.count(False)
    fake.gate.set()
    assert shadow.drain()
    assert len(log_rows(tmp_path)) == sum(accepted)
    shadow.close()


def test_the_log_holds_ids_and_numbers_never_document_text(svc):
    use(svc, FakeMopple(hits=[{'uri': expected_uri(1), 'title': 'Hit Title Text', 'text': 'hit body text'}]))
    for query in ('zebraquark', 'lighthouse', 'tomatoes'):
        search(svc, query)
    assert svc.shadow.drain()
    raw = (svc.config.data_dir / LOG_NAME).read_text(encoding='utf-8')
    rows = log_rows(svc.config.data_dir)
    assert len(rows) == 3
    for row in rows:
        assert set(row) == {'ts', 'query_sha', 'query_len', 'filtered', 'local_ids', 'mopple_ids', 'overlap_at_k', 'k', 'missing_in_mopple',
                            'missing_in_local', 'unmapped_mopple_uris', 'local_ms', 'mopple_ms', 'error'}
    for query in ('zebraquark', 'lighthouse', 'tomatoes'):
        assert query not in raw                                      # the query text is never persisted, only its short hash
    for leak in (*SECRET_TEXT, 'harbour.md', 'mill.md', 'garden.md', 'Hit Title', 'hit body', 'Harbour', 'Garden'):
        assert leak not in raw


def test_the_log_is_capped(tmp_path):
    shadow = Shadow(tmp_path, FakeMopple(), max_lines=5)
    for i in range(260):
        shadow._append({'i': i})
    rows = log_rows(tmp_path)
    assert len(rows) <= 205 and rows[-1] == {'i': 259} and len(rows) >= 5


def test_the_backend_setting_is_validated(svc, monkeypatch):
    assert svc.knowledge_backend() == 'local'
    for value in ('shadow', 'mopple', 'local'):
        assert svc.set_knowledge_backend(value) == value
    for bad in ('both', '', None, 1):
        with pytest.raises(ValueError):
            svc.set_knowledge_backend(bad)
    assert svc.knowledge_backend() == 'local'
    svc.db.set_setting('knowledge.backend', 'garbage')
    assert svc.knowledge_backend() == 'local' and svc.knowledge_summary()['effective'] == 'local'
    svc.set_knowledge_backend('mopple')
    monkeypatch.setattr(_famsvc, 'call_tool', lambda *a, **k: {'ok': False})
    summary = svc.status()['knowledge']
    assert summary['backend'] == summary['effective'] == 'mopple'


def remote_hit(svc, name):
    row = svc.db.conn.execute(
        'SELECT c.* FROM chunks c JOIN documents d ON c.document_id=d.id WHERE d.rel_path=?', (name,)
    ).fetchone()
    return {'document_id': row['document_id'], 'chunk_id': row['id'], 'score': 0.9,
            'text_hash': hashlib.sha256(row['text'].encode()).hexdigest()}


def response(*hits, mode='bm25', **fields):
    return {'ok': True, 'data': {'ready': True, 'mode': mode, 'dense_available': mode != 'bm25', 'hits': list(hits), **fields}}


def test_mopple_serves_passages_and_writer_owns_the_citation(svc, monkeypatch):
    monkeypatch.setenv('WRITER_KNOWLEDGE_DEFAULT', 'mopple')
    hit = remote_hit(svc, 'garden.md')
    rows = svc.db.conn.execute('SELECT id,collection_id,hash,chunks FROM documents ORDER BY id')
    digest = hashlib.sha256('\n'.join(':'.join(map(str, row)) for row in rows).encode()).hexdigest()
    def call(owner, tool, args, timeout_s):
        assert (owner, tool) == ('mopple', 'mopple_library_search')
        assert args == {'query': 'zebraquark', 'mode': 'hybrid', 'limit': 40, 'collection_id': 1, 'source': 'folder',
                        'since': '2025-01-01', 'until': '2026-01-01', 'expected_digest': digest}
        return response(hit, mode='hybrid')
    monkeypatch.setattr(_famsvc, 'call_tool', call)
    result = call_tool(svc, 'library_search', {'q': 'zebraquark', 'collection': 1, 'source': 'folder',
                                               'since': '2025-01-01', 'until': '2026-01-01'})
    assert result['backend'] == 'mopple' and result['mode'] == 'hybrid'
    assert [h['chunk_id'] for h in result['hits']] == [hit['chunk_id']]
    assert result['hits'][0]['citation'] and 'Tomatoes' in result['hits'][0]['snippet']
    read = call_tool(svc, 'library_read', {'document_id': hit['document_id'], 'chunk_id': hit['chunk_id']})
    assert 'Tomatoes' in str(read)
    assert svc.shadow._thread is None


def test_mopple_empty_is_authoritative_and_chats_are_local(svc, monkeypatch):
    svc.set_knowledge_backend('mopple')
    monkeypatch.setattr(_famsvc, 'call_tool', lambda *a, **k: response())
    assert search(svc)['hits'] == []
    monkeypatch.setattr(_famsvc, 'call_tool', lambda *a, **k: pytest.fail('A private search left the library'))
    assert search(svc, source='faustus')['backend'] == 'local'
    assert search(svc, source='zim')['hits'] == []
    assert search(svc, collection=1, source='links')['hits'] == []
    svc.set_knowledge_backend('local')
    assert search(svc)['count'] == 2


@pytest.mark.parametrize('bad', [
    {'ok': False}, response(ready=False), response({'chunk_id': 9}), response(hits=None), response(mode='unknown'),
])
def test_mopple_failure_uses_local_index(svc, monkeypatch, bad):
    before = search(svc)
    svc.set_knowledge_backend('mopple')
    monkeypatch.setattr(_famsvc, 'call_tool', lambda *a, **k: bad)
    assert stable(search(svc)) == stable(before)


@pytest.mark.parametrize('change', [{'chunk_id': 555}, {'document_id': 555}, {'text_hash': 'stale'}])
def test_mopple_rejects_mismatched_citations(svc, monkeypatch, change):
    svc.set_knowledge_backend('mopple')
    hit = {**remote_hit(svc, 'garden.md'), **change}
    monkeypatch.setattr(_famsvc, 'call_tool', lambda *a, **k: response(hit))
    result = search(svc)
    assert result['backend'] == 'local' and result['count'] == 2


def test_mopple_index_does_not_load_a_second_model(svc, monkeypatch):
    svc.set_knowledge_backend('mopple')
    monkeypatch.setattr(svc.embedder, 'ensure_loaded', lambda: pytest.fail('unexpected local model load'))
    svc.indexer.index_collection(svc.collections.get(1), Progress(collection_id=1))


def test_shared_embeddings_and_local_index_reactivation(svc, monkeypatch):
    svc.set_knowledge_backend('mopple')
    monkeypatch.setattr(svc.embedder, 'model', 'old-local-model')
    assert svc.documents.count_without_embedding('old-local-model') == 3
    calls = []
    def call(owner, tool, args, timeout_s):
        assert owner == 'mopple'
        calls.append(tool)
        if tool == 'embed_texts':
            assert args == {'texts': ['example'], 'kind': 'query', 'normalize': True}
            return {'ok': True, 'data': {'model': 'shared', 'dim': 2, 'vectors': [[1, 0]], 'normalized': True}}
        return {'ok': True, 'data': {'model': 'shared', 'dim': 2, 'ready': True}}
    monkeypatch.setattr(_famsvc, 'call_tool', call)
    assert svc.status()['model']['state'] == 'ready'
    assert svc.status()['chunks_pending_embedding'] == 0 and calls == ['embed_status']
    assert call_tool(svc, 'embed_status', {})['model'] == 'shared'
    assert call_tool(svc, 'embed_texts', {'texts': ['example'], 'kind': 'query'})['vectors'] == [[1, 0]]
    monkeypatch.setattr(svc, '_start_indexing', lambda: calls.append('index'))
    svc.set_knowledge_backend('local')
    assert 'index' not in calls
    svc.set_knowledge_backend('mopple')
    monkeypatch.setattr(svc.config, 'autostart', True)
    svc.set_knowledge_backend('shadow')
    assert calls[-1] == 'index' and svc.status()['chunks_pending_embedding'] == 3


def test_remote_silence_applies_to_local_exact_terms(svc, monkeypatch):
    svc.set_knowledge_backend('mopple')
    hit = remote_hit(svc, 'garden.md')
    monkeypatch.setattr(_famsvc, 'call_tool', lambda *a, **k: response(excluded_document_ids=[hit['document_id']]))
    assert search(svc, '"Tomatoes and beans"')['hits'] == []


def test_rest_routes_set_the_flag_and_shadow_the_search(tmp_path):
    from fastapi.testclient import TestClient
    from borges.main import create_app

    docs = tmp_path / 'docs'
    docs.mkdir()
    for name, text in FILES.items():
        (docs / name).write_text(text, encoding='utf-8')
    config = Config(data_dir=tmp_path / 'data', embed_backend='none', watch=False, autostart=False)
    app = create_app(config)
    with TestClient(app, base_url=f'http://127.0.0.1:{config.port}') as client:
        svc = app.state.services
        collection, _ = svc.collections.add('docs', str(docs), [], None, False, False)
        svc.indexer.index_collection(collection, Progress(collection_id=collection.id))
        headers = {'Authorization': 'Bearer ' + svc.token}
        assert client.get('/api/knowledge/settings', headers=headers).json()['backend'] == 'local'
        for bad in ({'backend': 'bogus'}, {}, {'backend': 'shadow', 'extra': 1}):
            assert client.put('/api/knowledge/settings', json=bad, headers=headers).status_code in (400, 422)
        assert svc.knowledge_backend() == 'local'
        before = client.get('/api/search', params={'q': 'zebraquark', 'mode': 'bm25'}, headers=headers).json()
        fake = FakeMopple()
        svc.shadow._recall = fake
        answer = client.put('/api/knowledge/settings', json={'backend': 'shadow'}, headers=headers)
        assert answer.status_code == 200 and answer.json()['effective'] == 'shadow'
        after = client.get('/api/search', params={'q': 'zebraquark', 'mode': 'bm25'}, headers=headers).json()
        assert stable(after) == stable(before)
        assert svc.shadow.drain() and len(fake.calls) == 1
        status = client.get('/api/status', headers=headers).json()
        assert status['knowledge']['comparisons'] == 1 and status['knowledge']['backend'] == 'shadow'
