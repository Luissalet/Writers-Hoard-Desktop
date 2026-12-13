"""Offline reference shelves: a ZIM file is searched and read in place, cited by paragraph, and joins library_search."""
from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'publishing'))
os.environ['HOARD_EVENTS'] = '0'
os.environ['BORGES_EMBED'] = 'none'
libzim_writer = pytest.importorskip('libzim.writer')
from borges import agent_tools
from borges.config import Config
from borges.indexer import Progress
from borges.services import Services
from borges.zim_source import paragraphs_of

ARTICLES = {
    'Faro_de_prueba': ('Faro de prueba', '<html><head><title>x</title><style>p{}</style></head><body><h1>Faro de prueba</h1>'
                       '<p>El faro de prueba se levanta sobre un acantilado de basalto.<sup class="reference">[1]</sup></p>'
                       '<h2>Historia</h2><p>Su linterna giratoria se encendió por primera vez en el invierno de 1851.</p>'
                       '<table class="navbox"><tr><td>ruido de navegación</td></tr></table>'
                       '<ul><li>Altura: 42 metros</li></ul></body></html>'),
    'Molino_de_prueba': ('Molino de prueba', '<html><body><p>El molino de prueba muele trigo con la fuerza del río.</p></body></html>'),
}


class _Item(libzim_writer.Item):
    def __init__(self, path, title, content):
        super().__init__()
        self.path, self.title, self.content = path, title, content

    def get_path(self):
        return self.path

    def get_title(self):
        return self.title

    def get_mimetype(self):
        return 'text/html'

    def get_contentprovider(self):
        return libzim_writer.StringProvider(self.content)

    def get_hints(self):
        return {libzim_writer.Hint.FRONT_ARTICLE: True}


@pytest.fixture()
def zim_file(tmp_path):
    target = tmp_path / 'prueba.zim'
    with libzim_writer.Creator(str(target)).config_indexing(True, 'spa') as creator:
        creator.set_mainpath('Faro_de_prueba')
        for path, (title, body) in ARTICLES.items():
            creator.add_item(_Item(path, title, body))
        for key, value in (('Title', 'Enciclopedia de prueba'), ('Language', 'spa'), ('Name', 'prueba'), ('Description', 'prueba'),
                           ('Creator', 'prueba'), ('Publisher', 'prueba'), ('Date', '2026-12-13')):
            creator.add_metadata(key, value)
    return target


@pytest.fixture()
def services(tmp_path):
    docs = tmp_path / 'docs'
    docs.mkdir()
    (docs / 'notas.md').write_text('# Notas\n\nUn faro aparece en el capítulo tres de la novela de prueba.\n', encoding='utf-8')
    svc = Services(Config(data_dir=tmp_path / 'data', embed_backend='none', watch=False, autostart=False))
    folder, _ = svc.collections.add('docs', str(docs), [], None, False, False)
    svc.indexer.index_collection(folder, Progress(collection_id=folder.id))
    yield svc
    svc.db.close()


def test_paragraphs_drop_references_and_navigation():
    paras = paragraphs_of(ARTICLES['Faro_de_prueba'][1].encode())
    texts = [p['text'] for p in paras]
    assert 'El faro de prueba se levanta sobre un acantilado de basalto.' in texts
    assert not any('[1]' in t or 'navegación' in t or 'p{}' in t for t in texts)
    assert paras[2]['kind'] == 'heading' and paras[3]['section'] == 'Historia'


def test_shelf_search_read_and_library_merge(services, zim_file):
    added = agent_tools.call_tool(services, 'library_reference_add', {'path': str(zim_file)})
    shelf = added['shelf']
    assert added['created'] and shelf['kind'] == 'zim' and shelf['name'] == 'Enciclopedia de prueba'
    again = agent_tools.call_tool(services, 'library_reference_add', {'path': str(zim_file)})
    assert not again['created'] and again['shelf']['id'] == shelf['id']
    services.zim_indexer.index_collection(services.collections.get(shelf['id']), Progress(collection_id=shelf['id']))
    listed = agent_tools.call_tool(services, 'library_references', {})['shelves']
    assert listed[0]['articles'] == 2 and listed[0]['fulltext'] is True and listed[0]['sync_status']['ok']

    found = agent_tools.call_tool(services, 'library_reference_search', {'q': 'linterna giratoria'})
    hit = found['hits'][0]
    assert hit['reference_path'] == 'Faro_de_prueba' and hit['paragraph'] == 4
    assert hit['citation'] == '[«Faro de prueba» · Enciclopedia de prueba · §4]' and '<mark>' in hit['snippet']

    read = agent_tools.call_tool(services, 'library_reference_read', {'collection_id': shelf['id'], 'path': hit['reference_path'], 'find': 'linterna'})
    assert read['first'] == 4 and read['text'].startswith('§4 Su linterna giratoria') and read['citation'].endswith('§4]')

    mixed = agent_tools.call_tool(services, 'library_search', {'q': 'faro de prueba', 'mode': 'bm25'})
    kinds = [h['source_kind'] for h in mixed['hits']]
    assert 'folder' in kinds and 'zim' in kinds
    only = agent_tools.call_tool(services, 'library_search', {'q': 'molino de prueba', 'source': 'zim'})
    assert only['hits'] and all(h['source_kind'] == 'zim' for h in only['hits'])
    assert only['hits'][0]['reference_path'] == 'Molino_de_prueba' and 'chunk_id' not in only['hits'][0]
    links_only = agent_tools.call_tool(services, 'library_search', {'q': 'faro de prueba', 'source': 'folder', 'mode': 'bm25'})
    assert all(h['source_kind'] == 'folder' for h in links_only['hits'])


def test_missing_file_is_refused_and_a_vanished_file_never_breaks_search(services, zim_file, tmp_path):
    with pytest.raises(Exception):
        agent_tools.call_tool(services, 'library_reference_add', {'path': str(tmp_path / 'nada.zim')})
    collection, _ = services.add_zim_source(str(zim_file))
    services.zim.forget(collection.id)
    zim_file.unlink()
    result = services.library_search('faro de prueba', 'bm25', 8)
    assert [h['source_kind'] for h in result['hits']] == ['folder']
    assert result['reference_errors'][0]['collection_id'] == collection.id
