import type { BridgeTool } from './schema';
// Native schemas frozen without engine imports at discovery time.
export const PUBLISHING_TOOLS: BridgeTool[] = [
  {
    "name": "library_search",
    "description": "Search your documents, past chats and saved links; exact citation, snippet. Busca documentos, chats, enlaces.\nHybrid BM25 + multilingual embeddings. Filter source='faustus' for chats, 'links' for saved links, 'zim' for offline encyclopedias and manuals (a few of their hits also join an unfiltered search), since/until for a date range; citations read «Title», p. 12 / file.md § Section / [chat «Title» · date · turno N] / [enlace «Title» · site].\nSinónimos: buscar, dónde leí, dónde escribí, qué dijimos, qué decidimos, apuntes, mis documentos, mis chats, conversaciones, cita, página, biblioteca, libro, tesis, notas, artículo.",
    "schema": {
      "properties": {
        "q": {
          "description": "What to look for, in the user's words (Spanish or English); at least 3 characters.",
          "maxLength": 500,
          "minLength": 3,
          "title": "Q",
          "type": "string"
        },
        "collection": {
          "anyOf": [
            {
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Restrict to one collection id (see library_collections).",
          "title": "Collection"
        },
        "mode": {
          "default": "hybrid",
          "description": "hybrid (default), bm25 (exact words) or dense (meaning).",
          "pattern": "^(hybrid|bm25|dense)$",
          "title": "Mode",
          "type": "string"
        },
        "limit": {
          "default": 8,
          "maximum": 30,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        },
        "source": {
          "anyOf": [
            {
              "pattern": "^(folder|faustus|links|zim)$",
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Restrict to one source kind: 'faustus' for the user's past conversations, 'links' for saved links (Links Hoard), 'folder' for documents, 'zim' for the offline reference shelves (offline Wikipedia, manuals).",
          "title": "Source"
        },
        "since": {
          "anyOf": [
            {
              "pattern": "^\\d{4}-\\d{2}-\\d{2}$",
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "ISO date (YYYY-MM-DD): only chats/documents dated on or after this.",
          "title": "Since"
        },
        "until": {
          "anyOf": [
            {
              "pattern": "^\\d{4}-\\d{2}-\\d{2}$",
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "ISO date (YYYY-MM-DD): only chats/documents dated on or before this.",
          "title": "Until"
        },
        "questions": {
          "default": true,
          "description": "Use the generated question keys (when the library has them) as extra rankings; false searches the passage text only.",
          "title": "Questions",
          "type": "boolean"
        },
        "exact": {
          "default": true,
          "description": "Also search the rare terms of the query verbatim (identifiers like voice_speak, CamelCase, ACRONYMS, tokens with digits, `backtick` or \"quoted\" text); each hit lists matched_terms. false skips that leg.",
          "title": "Exact",
          "type": "boolean"
        }
      },
      "required": [
        "q"
      ],
      "title": "SearchArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_read",
    "description": "Read the exact text of a page or section before quoting it. Keywords: leer página, cita textual, qué dice.\nRead the exact text of one page or section of a document (by page, section ordinal or a chunk_id from library_search), with prev/next pointers. Use it before quoting so the quote is verbatim.\nSinónimos: leer, página, sección, capítulo, pasaje, texto completo, cita textual, qué dice, manuscrito, libro, apuntes.",
    "schema": {
      "properties": {
        "document_id": {
          "description": "Document id from library_search or library_documents.",
          "minimum": 1,
          "title": "Document Id",
          "type": "integer"
        },
        "page": {
          "anyOf": [
            {
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Physical page number (PDF) or slide number (PPTX).",
          "title": "Page"
        },
        "section": {
          "anyOf": [
            {
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Section/chapter ordinal from the document outline.",
          "title": "Section"
        },
        "chunk_id": {
          "anyOf": [
            {
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "A chunk id from library_search: reads the page/section that contains it.",
          "title": "Chunk Id"
        },
        "max_chars": {
          "default": 6000,
          "description": "Truncate the returned text to this many characters.",
          "maximum": 40000,
          "minimum": 200,
          "title": "Max Chars",
          "type": "integer"
        }
      },
      "required": [
        "document_id"
      ],
      "title": "ReadArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_document",
    "description": "Metadata and outline (pages or sections with titles) of one document.\nFor a PDF it also gives page_methods: per page how the text was read (text_layer, ocr, vision or empty) and why.\nSinónimos: documento, índice, esquema, capítulos, páginas, libro, tesis, ficha.",
    "schema": {
      "properties": {
        "document_id": {
          "minimum": 1,
          "title": "Document Id",
          "type": "integer"
        }
      },
      "required": [
        "document_id"
      ],
      "title": "DocumentArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_documents",
    "description": "List indexed documents, optionally filtered by collection or by title/file name. Paginated with next_cursor.\nSinónimos: mis documentos, lista, biblioteca, archivos, libros, PDF, qué tengo, apuntes.",
    "schema": {
      "properties": {
        "collection": {
          "anyOf": [
            {
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Collection"
        },
        "q": {
          "default": "",
          "description": "Filter by title or file name (substring).",
          "maxLength": 200,
          "title": "Q",
          "type": "string"
        },
        "limit": {
          "default": 50,
          "maximum": 200,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        },
        "cursor": {
          "anyOf": [
            {
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "next_cursor from the previous page.",
          "title": "Cursor"
        }
      },
      "title": "DocumentsArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_collections",
    "description": "The folders (collections) that make up the library, with document and chunk counts.\nSinónimos: colecciones, carpetas, biblioteca, dónde están mis documentos.",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_status",
    "description": "Index health: embedding model state, counts, what is being indexed and the queue.\nSinónimos: estado, está indexando, modelo, cuántos documentos, progreso, biblioteca.",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_similar",
    "description": "Passages similar in meaning to a chunk, across the library. Keywords: parecido, dónde más, relacionado.\nPassages similar in meaning to a given chunk (from library_search), across the whole library. Good for 'where else did I write about this'.\nSinónimos: parecido, similar, relacionado, dónde más, otros pasajes, misma idea.",
    "schema": {
      "properties": {
        "chunk_id": {
          "description": "Chunk id from library_search.",
          "minimum": 1,
          "title": "Chunk Id",
          "type": "integer"
        },
        "limit": {
          "default": 8,
          "maximum": 30,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        }
      },
      "required": [
        "chunk_id"
      ],
      "title": "SimilarArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_reindex",
    "description": "Reindex one collection (only new or changed files; only when asked). Keywords: reindexar, actualizar índice.\nQueue a non-destructive reindex of one collection: only new or changed files are re-extracted; deleted files are purged. force_ocr=true re-reads every PDF page with OCR / vision instead of only the pages without a usable text layer. Only when the user asks.\nSinónimos: reindexar, actualizar, volver a indexar, refrescar, carpeta, colección.",
    "schema": {
      "properties": {
        "collection_id": {
          "minimum": 1,
          "title": "Collection Id",
          "type": "integer"
        },
        "force_ocr": {
          "default": false,
          "description": "PDFs only: send every page to OCR / vision instead of only the pages without a usable text layer. Slow; only when the text layer is known to be wrong.",
          "title": "Force Ocr",
          "type": "boolean"
        }
      },
      "required": [
        "collection_id"
      ],
      "title": "ReindexArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_add_collection",
    "description": "Add a folder to the library and index it (only when asked). Keywords: añadir carpeta, indexar, biblioteca.\nAdd a folder to the library (write). The path must exist on the user's PC; adding the same folder twice returns the existing collection without reindexing. Indexing of a new folder starts in the background. Only when the user asks.\nSinónimos: añadir carpeta, nueva colección, indexar carpeta, agregar documentos, biblioteca.",
    "schema": {
      "properties": {
        "path": {
          "description": "Absolute folder path on the user's PC; it must exist.",
          "maxLength": 2000,
          "minLength": 1,
          "title": "Path",
          "type": "string"
        },
        "name": {
          "default": "",
          "description": "Display name (defaults to the folder name).",
          "maxLength": 200,
          "title": "Name",
          "type": "string"
        },
        "include": {
          "description": "Include globs, e.g. ['**/*.pdf']; empty means every supported file.",
          "items": {
            "type": "string"
          },
          "maxItems": 50,
          "title": "Include",
          "type": "array"
        },
        "exclude": {
          "anyOf": [
            {
              "items": {
                "type": "string"
              },
              "maxItems": 50,
              "type": "array"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Exclude globs; omit for sensible defaults.",
          "title": "Exclude"
        },
        "watch": {
          "default": false,
          "description": "Reindex automatically when files change.",
          "title": "Watch",
          "type": "boolean"
        }
      },
      "required": [
        "path"
      ],
      "title": "AddCollectionArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "chats_recent",
    "description": "Recently indexed Faustus chats (title, date, project). Chats recientes indexados de Faustus.\nNewest first; use to browse before searching, or for 'what have we talked about lately'.\nSinónimos: chats recientes, conversaciones recientes, últimas charlas, qué hemos hablado, historial reciente.",
    "schema": {
      "properties": {
        "limit": {
          "default": 10,
          "maximum": 100,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        },
        "project": {
          "anyOf": [
            {
              "maxLength": 200,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Restrict to one Faustus project/folder name.",
          "title": "Project"
        }
      },
      "title": "ChatsRecentArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_question_keys",
    "description": "Do passages have generated question keys? Per-document report. Claves de pregunta del índice.\nCounts of chunks with keys, without keys (empty, model unavailable, never processed) and questions, for the library, one collection or one document; whether the question model answers; whether question keys are on.\nSinónimos: preguntas generadas, claves de pregunta, índice de preguntas, qué preguntas responde, cobertura, estado del índice.",
    "schema": {
      "properties": {
        "document_id": {
          "anyOf": [
            {
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Restrict the report to one document.",
          "title": "Document Id"
        },
        "collection_id": {
          "anyOf": [
            {
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Restrict the report to one collection.",
          "title": "Collection Id"
        }
      },
      "title": "QuestionKeysArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_generate_questions",
    "description": "Generate or regenerate the question keys of a document or collection (write). Generar preguntas por fragmento.\nA small local model writes 2-3 questions per passage; they become extra search keys that point to the passage. Skips silently and marks the chunks when the model is unreachable. At most max_chunks per call. Only when the user asks.\nSinónimos: generar preguntas, regenerar claves, preguntas por fragmento, mejorar la búsqueda, indexar preguntas.",
    "schema": {
      "properties": {
        "document_id": {
          "anyOf": [
            {
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Document to (re)generate the question keys for.",
          "title": "Document Id"
        },
        "collection_id": {
          "anyOf": [
            {
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Or a whole collection.",
          "title": "Collection Id"
        },
        "force": {
          "default": false,
          "description": "Regenerate chunks that already have keys; by default only chunks without keys (or whose earlier try found no model) are processed.",
          "title": "Force",
          "type": "boolean"
        },
        "max_chunks": {
          "default": 50,
          "description": "At most this many chunks per call (each is one model call); `remaining` says how many are left.",
          "maximum": 5000,
          "minimum": 1,
          "title": "Max Chunks",
          "type": "integer"
        }
      },
      "title": "GenerateQuestionsArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_question_keys_settings",
    "description": "Read or change the question-keys setting: on/off while indexing, local model and endpoint (write).\nOff by default. Omit all fields to read. Sinónimos: activar preguntas generadas, modelo de preguntas, configuración, claves de pregunta.",
    "schema": {
      "properties": {
        "enabled": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Generate question keys while indexing (default off). Omit every field to just read the setting.",
          "title": "Enabled"
        },
        "base_url": {
          "anyOf": [
            {
              "maxLength": 500,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "OpenAI-compatible endpoint of the local model (default the local Ollama, http://127.0.0.1:11434/v1).",
          "title": "Base Url"
        },
        "model": {
          "anyOf": [
            {
              "maxLength": 200,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Model name to ask for the questions; a small local one is enough.",
          "title": "Model"
        },
        "api_key": {
          "anyOf": [
            {
              "maxLength": 500,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Api Key"
        }
      },
      "title": "QuestionKeysSettingsArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "embed_texts",
    "description": "Embed texts into vectors with the family's multilingual model. Keywords: embeddings, vectores.\nTurn 1 to 512 texts into unit-length vectors (document or query side) with Borges's multilingual MiniLM model, the one embedding space of the family; the answer says `model` and `dim`: store both next to the vectors and re-embed when they change. For programs, not for reading.\nSinónimos: embeddings, vectores, incrustaciones, representar texto, similitud semántica, búsqueda semántica, modelo de lenguaje.",
    "schema": {
      "properties": {
        "texts": {
          "description": "1 to 512 texts; each is cut to 4000 characters.",
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "title": "Texts",
          "type": "array"
        },
        "kind": {
          "default": "document",
          "description": "document (default) or query: how each text is embedded.",
          "pattern": "^(document|query)$",
          "title": "Kind",
          "type": "string"
        },
        "normalize": {
          "default": true,
          "description": "Unit-length vectors. This model's vectors always are, and `normalized` says so.",
          "title": "Normalize",
          "type": "boolean"
        }
      },
      "required": [
        "texts"
      ],
      "title": "EmbedTextsArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "embed_status",
    "description": "State of the embedding model: ready, loading, downloading or disabled. Keywords: modelo de embeddings, listo.\nWhether `embed_texts` can answer now: backend, model, dimension, state (disabled, loading, downloading, ready, error), error and load time. Check before indexing a lot of text.\nSinónimos: estado del modelo, modelo de embeddings, está listo, cargando, descargando, dimensión, vectores.",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_references",
    "description": "Offline reference shelves: the ZIM files (offline Wikipedia, Wikibooks, manuals) in the library.\nEach shelf with its title, language, number of articles and whether it has a full-text index.\nSinónimos: enciclopedia sin conexión, Wikipedia offline, manuales, obras de referencia, Kiwix, ZIM, estantería de consulta.",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_reference_add",
    "description": "Add a ZIM file (offline Wikipedia, Wikibooks, manuals) as a read-only reference shelf (only when asked).\nThe file is read in place and never copied; adding the same file twice returns the existing shelf.\nSinónimos: añadir Wikipedia sin conexión, añadir ZIM, añadir enciclopedia, añadir manual offline, Kiwix.",
    "schema": {
      "properties": {
        "path": {
          "description": "Absolute path of a .zim file on the user's PC (e.g. an offline Wikipedia).",
          "maxLength": 2000,
          "minLength": 1,
          "title": "Path",
          "type": "string"
        },
        "name": {
          "default": "",
          "description": "Shelf name; defaults to the file's own title.",
          "maxLength": 200,
          "title": "Name",
          "type": "string"
        }
      },
      "required": [
        "path"
      ],
      "title": "ReferenceAddArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_reference_search",
    "description": "Look something up in the offline encyclopedias and manuals (ZIM shelves). Busca en la Wikipedia sin conexión.\nFull-text search inside each shelf's own index (titles when it has none); each hit has a snippet, the paragraph (§n) it comes from and its citation. Read it with library_reference_read before quoting.\nSinónimos: Wikipedia, enciclopedia, consultar, definición, historia de, dónde está, quién fue, manual, documentación sin conexión, referencia.",
    "schema": {
      "properties": {
        "q": {
          "description": "What to look up, in the language of the shelf when possible.",
          "maxLength": 500,
          "minLength": 3,
          "title": "Q",
          "type": "string"
        },
        "collection_id": {
          "anyOf": [
            {
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Restrict to one shelf (see library_references); omit for every shelf.",
          "title": "Collection Id"
        },
        "limit": {
          "default": 8,
          "maximum": 30,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        },
        "mode": {
          "default": "auto",
          "description": "auto: the file's full-text index when it has one, else article titles; title: article titles only.",
          "pattern": "^(auto|fulltext|title)$",
          "title": "Mode",
          "type": "string"
        }
      },
      "required": [
        "q"
      ],
      "title": "ReferenceSearchArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "library_reference_read",
    "description": "Read an article of an offline encyclopedia or manual as numbered paragraphs (§n) to quote and cite it.\nStarts at `paragraph`, or at the paragraph that best contains `find`; next_paragraph continues. Cite as [«Article» · shelf · §n].\nSinónimos: leer artículo, Wikipedia, enciclopedia, cita, párrafo, manual, documentación sin conexión.",
    "schema": {
      "properties": {
        "collection_id": {
          "description": "Shelf id from library_reference_search or library_references.",
          "minimum": 1,
          "title": "Collection Id",
          "type": "integer"
        },
        "path": {
          "default": "",
          "description": "reference_path of the article; empty reads the shelf's main page.",
          "maxLength": 2000,
          "title": "Path",
          "type": "string"
        },
        "paragraph": {
          "default": 1,
          "description": "First paragraph (§n) to return.",
          "minimum": 1,
          "title": "Paragraph",
          "type": "integer"
        },
        "find": {
          "default": "",
          "description": "Words to locate: reading starts at the paragraph that contains them best.",
          "maxLength": 500,
          "title": "Find",
          "type": "string"
        },
        "max_chars": {
          "default": 6000,
          "maximum": 40000,
          "minimum": 200,
          "title": "Max Chars",
          "type": "integer"
        }
      },
      "required": [
        "collection_id"
      ],
      "title": "ReferenceReadArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "save_link",
    "description": "Save a URL to the read-later library (idempotent; waits for the fetch).\nSave a URL to the read-later library. Idempotent on the normalized URL (strips tracking params and trailing slash): saving an already-saved page returns it unchanged with existing: true. Waits up to 10s for the background fetch so it can return the real title, site and excerpt; if the fetch is still pending or failed, that is reported instead of guessed.\nSinónimos: guarda esto, guardar enlace, para luego, guarda este artículo, marcador, guardar página",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "minLength": 1,
          "description": "The URL to save"
        },
        "tags": {
          "default": [],
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 40
          }
        },
        "note": {
          "default": "",
          "type": "string",
          "maxLength": 5000
        }
      },
      "required": [
        "url"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "list_links",
    "description": "List saved links by state, tag, site or date.\nList saved links, most recent first. state: unread (default), read, archived or all. Optional tag, site and since (an ISO date, an age like 7d or hace 2 horas, or hoy/ayer/esta semana). Paginated (limit up to 100).\nSinónimos: enlaces, lo que guardé, bandeja, qué tengo guardado, lista de lecturas, pendientes de leer",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "state": {
          "default": "unread",
          "type": "string",
          "enum": [
            "unread",
            "read",
            "archived",
            "all"
          ]
        },
        "tag": {
          "type": "string",
          "maxLength": 40
        },
        "site": {
          "type": "string",
          "maxLength": 200
        },
        "since": {
          "description": "since accepts epoch seconds, an ISO date or time (\"2026-09-25\", \"2026-09-25T10:30\"), an age (\"30m\", \"2h\", \"3d\", \"2w\", \"1mo\", \"hace 2 horas\", \"2 hours ago\"), or a word: hoy/today, ayer/yesterday, esta mañana/this morning, esta semana/this week, la semana pasada/last week, este mes/this month, el mes pasado/last month, última hora/last hour.",
          "type": "string",
          "maxLength": 40
        },
        "limit": {
          "default": 30,
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        },
        "cursor": {
          "default": 0,
          "description": "Offset for paging; use next_cursor from the previous call",
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "search_links",
    "description": "Full-text search over saved links.\nFull-text search over title, description, extracted content, notes and tags. Returns the same shape as list_links.\nSinónimos: buscar enlace, encontrar artículo, buscar en lo guardado, dónde leí, busca esto",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "q": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "limit": {
          "default": 30,
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        }
      },
      "required": [
        "q"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "read_link",
    "description": "Read a saved link's extracted text, paginated; summarize only from it.\nRead a saved link's extracted text, paginated by characters (max_chars, default 4000; offset to page further). Identify by id or url. Returns title, byline, site, the text slice, whether more remains, and highlights. Summarize only from this text, never from the title alone.\nSinónimos: leer artículo, texto del enlace, qué dice, contenido del artículo, léeme esto",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "offset": {
          "default": 0,
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "max_chars": {
          "default": 4000,
          "type": "integer",
          "minimum": 200,
          "maximum": 20000
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "read_link_paragraphs",
    "description": "Read saved article paragraphs with versioned reader anchors.\nReturns whole paragraphs paginated by index; offset counts paragraphs. IDs change when content changes.\nSinónimos: párrafos del artículo, pasajes, anclas, leer origen de una cita",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "offset": {
          "default": 0,
          "type": "integer",
          "minimum": 0,
          "maximum": 9007199254740991
        },
        "limit": {
          "default": 30,
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "ask_link",
    "description": "Ask a question about saved article text, with paragraph citations.\nUses the Hub model; returns sentences with exact quotes, reader_url anchors and source_version. Reports partial context, invalid quotes, unavailable model or changed text. Exact quote checks do not verify interpretation. Does not fetch or edit the article.\nSinónimos: preguntar al artículo, responder con citas, explicar este enlace, respuesta con párrafos",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "question": {
          "type": "string",
          "minLength": 1,
          "maxLength": 2000
        }
      },
      "required": [
        "question"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "tag_link",
    "description": "Add or remove labels only; this does not mark a link as favorite.\nUse id or url. Unlisted tags are left untouched. A tag named favorita is still just a label; use mark_link with state favorite to change actual favorite status.\nSinónimos: etiquetar, poner etiqueta, quitar etiqueta, clasificar enlace",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "add": {
          "default": [],
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 40
          }
        },
        "remove": {
          "default": [],
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 40
          }
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "edit_link",
    "description": "Edit a saved link's title, notes or tags; omitted fields stay unchanged.\nRead the current link first. tags_add/tags_remove preserve other labels.\nSinónimos: editar enlace, cambiar título, escribir notas, añadir etiquetas",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "title": {
          "type": "string",
          "maxLength": 500
        },
        "notes": {
          "type": "string",
          "maxLength": 20000
        },
        "tags": {
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 40
          }
        },
        "tags_add": {
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 40
          }
        },
        "tags_remove": {
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 40
          }
        },
        "archived": {
          "type": "boolean"
        },
        "favorite": {
          "type": "boolean"
        },
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        }
      },
      "additionalProperties": false
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "mark_link",
    "description": "Set actual read, archive or favorite status (not a tag).\nSet state to read, unread, archived or favorite; on/off toggles it (default true). To mark a link as favorite, use this tool with state favorite, not tag_link.\nSinónimos: marcar leído, marcar como leído, archivar, marcar favorito, destacar, marcar sin leer",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "state": {
          "type": "string",
          "enum": [
            "read",
            "unread",
            "archived",
            "favorite"
          ]
        },
        "on": {
          "default": true,
          "type": "boolean"
        }
      },
      "required": [
        "state"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "add_highlight",
    "description": "Save a verbatim quote from read_link, with an optional note. Identify the link by id or url.\nThe quote must appear in the extracted article text; read_link first. If extraction is pending or failed, do not invent a quote.\nSinónimos: subrayar, destacar texto, guardar cita, anotar frase",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "text": {
          "type": "string",
          "minLength": 1,
          "maxLength": 5000
        },
        "note": {
          "default": "",
          "type": "string",
          "maxLength": 2000
        }
      },
      "required": [
        "text"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "import_video_transcript",
    "description": "Import subtitles of a saved YouTube video into searchable text.\nDownloads available Spanish or English captions, not the video, and makes them available to read_link, search_links and highlights. Requires Python yt-dlp; reports when captions are unavailable. Identify the saved video by id or url.\nSinónimos: transcribir vídeo, leer subtítulos, importar transcripción, resumir vídeo de YouTube",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "link_digest",
    "description": "Links saved since a date or an age (\"7d\", \"esta semana\"), with excerpts, grouped by site. Weekly recap.\nSinónimos: resumen de la semana, qué guardé esta semana, digest, novedades guardadas",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "since": {
          "default": "7d",
          "description": "since accepts epoch seconds, an ISO date or time (\"2026-09-25\", \"2026-09-25T10:30\"), an age (\"30m\", \"2h\", \"3d\", \"2w\", \"1mo\", \"hace 2 horas\", \"2 hours ago\"), or a word: hoy/today, ayer/yesterday, esta mañana/this morning, esta semana/this week, la semana pasada/last week, este mes/this month, el mes pasado/last month, última hora/last hour.",
          "type": "string",
          "maxLength": 40
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "refetch_link",
    "description": "Re-download and re-extract a saved link's page.\nRe-download and re-extract a saved link's page (id or url). Use when fetch_status is failed or the page changed.\nSinónimos: reintentar descarga, actualizar artículo, volver a leer, refrescar enlace",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "delete_link",
    "description": "Permanently delete a saved link and its highlights (id or url). Irreversible; confirm with the user first.\nSinónimos: borrar enlace, eliminar artículo, quitar de la lista",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "watch_add",
    "description": "Follow a feed, a GitHub repository or a page for new things.\nFollow a URL for new things: an RSS/Atom feed, a GitHub repository (releases by default; github: tags|commits) or a plain page (text changes). Auto-detects the kind (a page that advertises a feed becomes a feed watch). kind list follows the repeated entries of a page without a feed (offers, products, posts) one by one, across `pages` next pages, stopping at the first page with nothing new; its selector is detected once (see watch_list_preview). Checked every every_min minutes (default 60); new entries become watch items and, with auto_save (default), saved links with the given tags. The first check is a baseline: existing entries are not 'new'.\nSinónimos: sigue este feed, avísame cuando, vigilar página, suscribirme, nuevas releases, cuando cambie, seguir repositorio",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "minLength": 1,
          "description": "Feed, GitHub repository or page URL"
        },
        "kind": {
          "default": "auto",
          "description": "list: a page without a feed whose repeated entries (offers, products, posts) become items one by one",
          "type": "string",
          "enum": [
            "auto",
            "feed",
            "github",
            "page",
            "list"
          ]
        },
        "name": {
          "default": "",
          "type": "string",
          "maxLength": 200
        },
        "every_min": {
          "default": 60,
          "type": "integer",
          "minimum": 5,
          "maximum": 10080
        },
        "tags": {
          "default": [],
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 40
          }
        },
        "auto_save": {
          "default": true,
          "type": "boolean"
        },
        "github": {
          "default": "releases",
          "type": "string",
          "enum": [
            "releases",
            "tags",
            "commits"
          ]
        },
        "selector": {
          "default": "",
          "description": "list only: CSS selector of the entries; empty = detected once and stored",
          "type": "string",
          "maxLength": 300
        },
        "pages": {
          "default": 3,
          "description": "list only: pages to follow (rel=next or a Siguiente/Next link); stops at the first page with nothing new",
          "type": "integer",
          "minimum": 1,
          "maximum": 10
        }
      },
      "required": [
        "url"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "watch_list_preview",
    "description": "Preview what a list watch would read on a page, without saving.\nFor a page without a feed (job offers, products, posts, listings): finds the repeated entries (or uses the CSS selector you give), follows up to `pages` next pages and returns the entries (title, url, summary), the selector it would store and the pages read. Use it before watch_add with kind list to check the entries are the right ones.\nSinónimos: probar lista, qué leería, vista previa vigía, raspar listado, ofertas de una página",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "minLength": 1,
          "description": "The page that lists the entries"
        },
        "selector": {
          "default": "",
          "description": "CSS selector of the entries; empty = detect",
          "type": "string",
          "maxLength": 300
        },
        "pages": {
          "default": 1,
          "type": "integer",
          "minimum": 1,
          "maximum": 10
        },
        "limit": {
          "default": 20,
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        }
      },
      "required": [
        "url"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "watch_list",
    "description": "List the watches with last check, error and item count.\nList the watches (feeds, GitHub repositories, pages) with kind, interval, last check, last error and item count.\nSinónimos: qué sigo, mis feeds, vigilancias, suscripciones, qué estoy siguiendo",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {}
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "watch_items",
    "description": "What the watches brought in: entries, releases, changes.\nWhat the watches brought in: new feed entries, releases and page changes, newest first. unread (default true) hides dismissed items; since is an ISO date; watch_id narrows to one watch. Each item has title, url, summary, published_at and the saved link_id when auto_save applied.\nSinónimos: novedades, qué hay nuevo, qué ha salido, últimas releases, cambios, lo que llegó",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "watch_id": {
          "type": "string"
        },
        "since": {
          "type": "string"
        },
        "unread": {
          "default": true,
          "type": "boolean"
        },
        "limit": {
          "default": 30,
          "type": "integer",
          "minimum": 1,
          "maximum": 200
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "watch_check",
    "description": "Check a watch now (or every due one) and return what was new.\nCheck a watch now (or every due watch when watch_id is omitted) instead of waiting for its schedule; returns what was new.\nSinónimos: comprueba ahora, actualiza el feed, mira si hay algo nuevo, refrescar vigilancias",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "watch_id": {
          "type": "string"
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "watch_dismiss",
    "description": "Mark a watch item as seen (or unseen with dismissed=false) so it leaves the unread list.\nSinónimos: visto, descartar novedad, marcar como leído, ya lo vi",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "item_id": {
          "type": "string"
        },
        "dismissed": {
          "default": true,
          "type": "boolean"
        }
      },
      "required": [
        "item_id"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "watch_remove",
    "description": "Stop following a watch (its items stay; saved links stay). Confirm with the user first.\nSinónimos: deja de seguir, quitar feed, cancelar suscripción, dejar de vigilar",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "watch_id": {
          "type": "string"
        }
      },
      "required": [
        "watch_id"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "highlights_to_cards",
    "description": "Turn saved highlights into Hypatia flashcards — subrayados a tarjetas, enviar a Hypatia\nSends highlights (default: every one not sent yet) to Hypatia through the hub as flashcards: front = the highlighted text, back = your note and the article title, source_ref = hoard://links/highlight/<id>. Each highlight goes once. Returns ok, status (ok, nothing_new, hub_down, hypatia_unavailable, hypatia_error, unknown_link), sent and skipped; never claims cards were made when status is not ok.\nSinónimos: pasar subrayados a tarjetas, flashcards de lo que leí, estudiar mis subrayados, mandar a Hypatia, tarjetas de lecturas, repasar lo subrayado",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "link_id": {
          "description": "Only the highlights of this saved link",
          "type": "string"
        },
        "url": {
          "description": "Only the highlights of the saved link with this URL",
          "type": "string"
        },
        "since": {
          "description": "since accepts epoch seconds, an ISO date or time (\"2026-09-25\", \"2026-09-25T10:30\"), an age (\"30m\", \"2h\", \"3d\", \"2w\", \"1mo\", \"hace 2 horas\", \"2 hours ago\"), or a word: hoy/today, ayer/yesterday, esta mañana/this morning, esta semana/this week, la semana pasada/last week, este mes/this month, el mes pasado/last month, última hora/last hour.",
          "type": "string"
        },
        "deck": {
          "default": "Lecturas",
          "description": "Hypatia deck (default \"Lecturas\")",
          "type": "string",
          "minLength": 1,
          "maxLength": 120
        },
        "resend": {
          "default": false,
          "description": "Send again highlights that already went; Hypatia does not duplicate a card",
          "type": "boolean"
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "resurface",
    "description": "What to read today from the saved-but-unread — para leer hoy, rescata enlaces\nPicks count links (default 3) worth reading now: unread for a while (older first), favourites, ones with highlights and topics the user reads weigh more; a read link with highlights comes back for a re-read after two weeks. Never the same link twice within 14 days (30 for a re-read). The list is the same all day and changes tomorrow; each item says why (reason).\nSinónimos: qué leo hoy, algo para leer, rescatar enlaces, lecturas pendientes, qué tengo sin leer, recomiéndame un artículo",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "count": {
          "type": "integer",
          "minimum": 1,
          "maximum": 10
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "reading_plan",
    "description": "Plan saved unread texts within your reading time — lecturas que caben en tus minutos\nUses known word counts and an assumed speed (default 200 words/minute), rounding each complete text up to a minute. Selects the fullest estimated budget up to max_items; ties favour favourites, fewer texts and older entries. Optional exact tag and site filters. Returns selected links, estimated/unused minutes and exclusions for missing text/counts or unsupported kinds. Does not fetch, mark read, reserve links or change daily resurfacing.\nSinónimos: tengo veinte minutos, plan de lectura, lecturas cortas, qué puedo leer en diez minutos, tiempo para leer, reading time budget",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "minutes": {
          "type": "integer",
          "minimum": 1,
          "maximum": 240,
          "description": "Available reading time in whole minutes."
        },
        "words_per_minute": {
          "default": 200,
          "description": "Your assumed reading speed; default 200 words/minute.",
          "type": "integer",
          "minimum": 50,
          "maximum": 1000
        },
        "max_items": {
          "default": 5,
          "type": "integer",
          "minimum": 1,
          "maximum": 20
        },
        "tag": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40
        },
        "site": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        }
      },
      "required": [
        "minutes"
      ],
      "additionalProperties": false
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "list_tags",
    "description": "List every tag in use (excluding archived links) with counts, most used first.\nSinónimos: etiquetas, qué etiquetas tengo, lista de etiquetas",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {}
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "media_download",
    "description": "Download video, audio or photos from a URL — descargar, bájame vídeo, audio, fotos.\nSaves content to disk (yt-dlp / gallery-dl), not save_link. format auto|video|audio|image; quality/max_height cap resolution; sections cut ranges; save_link bookmarks with tag descarga. Waits by default; returns absolute path and size. Success only if ok and files non-empty; running: media_status; failed: media_retry.\nSinónimos: descárgame esto, descarga este vídeo, bájame, bájate, guarda el vídeo, sácame el audio, pásalo a mp3, descargar de YouTube, descargar reel, descargar tweet, bajar música, guardar el vídeo en el disco, download video, Instagram fotos",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "minLength": 1,
          "description": "Link to the video, audio or post (YouTube, X, Instagram, TikTok, …)"
        },
        "format": {
          "default": "auto",
          "description": "auto: video, or photos when the post has no video; video: H.264/AAC MP4; audio: MP3; image: photo posts/carousels via gallery-dl",
          "type": "string",
          "enum": [
            "auto",
            "video",
            "audio",
            "image"
          ]
        },
        "quality": {
          "default": "best",
          "description": "Maximum video height: best, 1080, 720, 480, or an exact pixel height; combined with max_height the lower wins",
          "anyOf": [
            {
              "type": "string",
              "enum": [
                "360",
                "480",
                "720",
                "1080",
                "1440",
                "2160",
                "best"
              ]
            },
            {
              "type": "integer",
              "minimum": 144,
              "maximum": 4320
            }
          ]
        },
        "dir": {
          "description": "Absolute folder to save into (default: the configured downloads folder)",
          "type": "string",
          "maxLength": 1000
        },
        "dest_dir": {
          "description": "Alias of dir (the other family apps send both)",
          "type": "string",
          "maxLength": 1000
        },
        "sections": {
          "description": "Only these parts: [[start_s, end_s], ...] (at most 10, 0 <= start < end); several parts give one file each",
          "maxItems": 10,
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "number",
                "minimum": 0
              },
              {
                "type": "number",
                "exclusiveMinimum": 0
              }
            ],
            "items": false,
            "minItems": 2,
            "maxItems": 2
          }
        },
        "max_duration_s": {
          "description": "Refuse a video longer than this many seconds, before downloading",
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 604800
        },
        "max_height": {
          "description": "Cap the resolution (on top of quality: the lower wins)",
          "type": "integer",
          "minimum": 144,
          "maximum": 4320
        },
        "save_link": {
          "default": true,
          "description": "Also save the URL in the library with tag descarga and the caption",
          "type": "boolean"
        },
        "playlist": {
          "default": false,
          "description": "Download a whole playlist (up to max_items) instead of the single video",
          "type": "boolean"
        },
        "max_items": {
          "default": 50,
          "description": "Max playlist items when playlist is true",
          "type": "integer",
          "minimum": 1,
          "maximum": 500
        },
        "cookies_browser": {
          "description": "Browser whose login cookies to use (firefox, chrome, edge, brave…); default tries without, then each browser",
          "type": "string",
          "maxLength": 60
        },
        "wait": {
          "default": true,
          "description": "Wait for the download to finish (default true)",
          "type": "boolean"
        },
        "timeout_s": {
          "default": 150,
          "description": "Seconds to wait (default 150, under the assistant's 180 s call limit); past it the download keeps running and media_status follows it",
          "type": "integer",
          "minimum": 5,
          "maximum": 3600
        }
      },
      "required": [
        "url"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "media_status",
    "description": "Progress and result of media downloads — estado de las descargas, cómo va la descarga\nWith id: that download's status, progress, speed, eta and, when done, its files (absolute paths); wait_s (up to 150) blocks until it finishes or the time runs out. Without id: the most recent downloads (status filter: queued, downloading, processing, done, failed, cancelled, active or finished).\nSinónimos: cómo va la descarga, estado de la descarga, qué he descargado, descargas en curso, dónde se guardó, lista de descargas, ruta del archivo descargado",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "status": {
          "type": "string",
          "maxLength": 20
        },
        "limit": {
          "default": 10,
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        },
        "wait_s": {
          "default": 0,
          "description": "With id: wait up to this many seconds for the download to finish",
          "type": "integer",
          "minimum": 0,
          "maximum": 150
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "media_cancel",
    "description": "Cancel a queued or running media download — cancelar descarga, parar la descarga\nA waiting download is removed from the queue; the running one is stopped and its whole process tree killed. Partial files are cleaned up.\nSinónimos: cancela la descarga, para la descarga, detén la descarga, no la descargues, abortar descarga",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        }
      },
      "required": [
        "id"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "media_retry",
    "description": "Retry a failed or cancelled media download — reintentar descarga, volver a descargar\nPuts the same download back in the queue (same url, format, quality and folder) and, with wait (default true), waits for the result like media_download.\nSinónimos: reintenta la descarga, vuelve a descargarlo, inténtalo otra vez, descargar de nuevo",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "wait": {
          "default": true,
          "type": "boolean"
        },
        "timeout_s": {
          "default": 150,
          "type": "integer",
          "minimum": 5,
          "maximum": 3600
        }
      },
      "required": [
        "id"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "media_probe",
    "description": "Inspect a link before downloading (title, duration, qualities) — comprobar enlace, ver formatos\nAsks yt-dlp (or gallery-dl for photo posts) what is behind a URL without downloading: title, uploader, duration, available video heights, whether it is a playlist or a photo post. Needs the network.\nSinónimos: qué hay en este enlace, es un vídeo o fotos, qué calidades tiene, cuánto dura, ver información del vídeo, comprobar si se puede descargar",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "minLength": 1
        },
        "playlist": {
          "default": false,
          "type": "boolean"
        },
        "cookies_browser": {
          "type": "string",
          "maxLength": 60
        }
      },
      "required": [
        "url"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "media_info",
    "description": "What is behind a link, for other apps and for the assistant — información del enlace, metadatos del vídeo\nSame as media_probe plus the fields the family clients need: id, extractor, thumbnail (URL), subtitle_langs (manual and automatic captions, deduplicated), is_live, description (up to 2000 characters), heights, is_playlist and, for a photo post, photo_post: true. Does not download anything. Needs the network.\nSinónimos: información del vídeo, qué subtítulos tiene, miniatura del vídeo, metadatos del enlace, idiomas de los subtítulos, es un directo",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "minLength": 1
        },
        "playlist": {
          "default": false,
          "type": "boolean"
        },
        "cookies_browser": {
          "type": "string",
          "maxLength": 60
        }
      },
      "required": [
        "url"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "media_subtitles",
    "description": "Get the captions of a video as text with timing — subtítulos, transcripción de un vídeo\nReads the subtitles of a video without downloading it: langs (default es, en) in order of preference, the first language that has captions wins, manual captions before automatic ones. Returns text (continuous speech, rolling auto-caption repeats removed), lang, source (manual or auto) and cues [{start_s, end_s, text}]. Fails with a clear message when there are none, listing the languages that exist.\nSinónimos: dame los subtítulos, transcripción del vídeo de YouTube, qué dice el vídeo, resumen del vídeo sin descargarlo, texto del vídeo, subtítulos automáticos",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "minLength": 1
        },
        "langs": {
          "default": [
            "es",
            "en"
          ],
          "description": "Languages in order of preference",
          "minItems": 1,
          "maxItems": 10,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 20
          }
        },
        "cookies_browser": {
          "type": "string",
          "maxLength": 60
        }
      },
      "required": [
        "url"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "media_audio_for_asr",
    "description": "Download the audio of a link as mono 16 kHz WAV for speech to text — audio para transcribir\nLike media_download with format audio, but the file is a mono 16 kHz PCM WAV (what the speech-to-text engines read), kept in the downloads folder's asr subfolder and never saved as a library link. sections cuts parts, max_duration_s refuses a longer video. Waits up to timeout_s (default 150) and returns the download view; files[0].path is the WAV. If it is still running, follow it with media_status.\nSinónimos: audio para transcribir, sacar el audio en wav, audio para whisper, preparar el audio para el reconocimiento de voz",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "minLength": 1
        },
        "sections": {
          "description": "Only these parts: [[start_s, end_s], ...] (at most 10, 0 <= start < end); several parts give one file each",
          "maxItems": 10,
          "type": "array",
          "items": {
            "type": "array",
            "prefixItems": [
              {
                "type": "number",
                "minimum": 0
              },
              {
                "type": "number",
                "exclusiveMinimum": 0
              }
            ],
            "items": false,
            "minItems": 2,
            "maxItems": 2
          }
        },
        "max_duration_s": {
          "type": "number",
          "exclusiveMinimum": 0,
          "maximum": 604800
        },
        "cookies_browser": {
          "type": "string",
          "maxLength": 60
        },
        "wait": {
          "default": true,
          "type": "boolean"
        },
        "timeout_s": {
          "default": 150,
          "type": "integer",
          "minimum": 5,
          "maximum": 3600
        }
      },
      "required": [
        "url"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "media_tools",
    "description": "Show or update yt-dlp, gallery-dl and ffmpeg — herramientas de descarga, actualizar yt-dlp\nReports which of yt-dlp, gallery-dl and ffmpeg were found (path, version and how: env, PATH, sibling app folder, python module), the downloads folder and the install command when something is missing. update: true runs the updaters (yt-dlp -U or pip install -U) and returns the versions before and after.\nSinónimos: tengo yt-dlp, está instalado ffmpeg, actualizar yt-dlp, por qué no descarga, instalar el descargador, versión de yt-dlp, herramientas de descarga",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "update": {
          "default": false,
          "type": "boolean"
        },
        "tools": {
          "type": "array",
          "items": {
            "type": "string",
            "enum": [
              "ytdlp",
              "gallerydl"
            ]
          }
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "site_sessions",
    "description": "Which sites Links is signed in to for downloads — sesiones guardadas, iniciar sesión en YouTube/X/Instagram\nLists the browsers it can use (the system default first; choice auto follows the default) and the sites with a login button (YouTube, X, Instagram, Threads, TikTok, Facebook, Reddit, Twitch, Vimeo, Pinterest, SoundCloud, Bilibili, Patreon): whether Links holds a signed-in session for each, since when, the browser it uses and the login window if one is open (state: opening, waiting, signing, saved, capturing, closed, expired, failed). No cookie values are returned.\nSinónimos: con qué cuentas está conectado Links, sesiones de descarga, estoy logueado en YouTube, cookies de descargas",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {}
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "site_login",
    "description": "Open a sign-in window so downloads can use the account — iniciar sesión con YouTube, X, Instagram…\nOpens a window of the user's default browser when it is a Chromium one (Brave, Chrome, Edge, Vivaldi…; else the first installed) on the computer where Links runs, on that site's login page, with a browser profile of Links' own. The user signs in there themselves; Links saves the session on its own and closes the window (or call with finish: true once they say they are done). Use it after a download failed with login, then media_retry. Never ask the user for their password and never type it.\nSinónimos: inicia sesión en youtube para descargar, conéctate a mi cuenta de instagram, loguéate en X, usar mi cuenta para descargar",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "site": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40,
          "description": "Site id: youtube, x, instagram, threads, tiktok, facebook, reddit, twitch, vimeo, pinterest, soundcloud, bilibili, patreon"
        },
        "finish": {
          "default": false,
          "description": "The user says they finished: read the session now and close the window",
          "type": "boolean"
        },
        "cancel": {
          "default": false,
          "description": "Close the window without waiting",
          "type": "boolean"
        },
        "browser": {
          "description": "Browser to use from now on (a name from site_sessions browsers, or auto = the system default); omit to keep the current one",
          "type": "string",
          "maxLength": 40
        }
      },
      "required": [
        "site"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "site_logout",
    "description": "Forget Links' session on a site — cerrar sesión de YouTube/X/Instagram en Links\nDeletes that site's cookies from Links' browser profile and from the cookies file downloads use. The user's own browser is not touched.\nSinónimos: cierra la sesión de youtube en links, olvida mi cuenta de instagram, quita la sesión",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "site": {
          "type": "string",
          "minLength": 1,
          "maxLength": 40
        }
      },
      "required": [
        "site"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "read_post",
    "description": "Read a social post as text with the signed-in session — leer un tuit, leer un post de Instagram\nOpens the post (X, Instagram, Threads, TikTok, Facebook, Reddit or any page) in Links' browser profile, where the user signed in themselves with site_login, without a window, and returns author, text, the page description, the link card and the links it contains (t.co and other short links resolved). Only reads: nothing is posted or liked. A login wall fails with code LOGIN_NEEDED and the site to sign in to (then site_login).\nSinónimos: qué dice este tuit, lee este post, texto de la publicación, de qué repo habla este tuit, leer instagram",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "minLength": 8,
          "maxLength": 2000
        }
      },
      "required": [
        "url"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "media_delete",
    "description": "Remove a download record, optionally its files — borrar descarga, quitar archivo descargado\nRemoves the record from the downloads list. With delete_files: true AND confirm: true it also deletes the downloaded files from the disk (permanent, there is no recycle bin): confirm with the user first. A running download must be cancelled first.\nSinónimos: borra la descarga, elimina el archivo descargado, quita de la lista de descargas, borrar el vídeo descargado",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "delete_files": {
          "default": false,
          "type": "boolean"
        },
        "confirm": {
          "default": false,
          "type": "boolean"
        }
      },
      "required": [
        "id"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "link_video",
    "description": "Transcript (with timestamps) and key frames of a saved video link — transcripción del vídeo, fotogramas clave\nReturns what the background analysis obtained for a saved video: status (none, queued, running, done, partial, failed, no_source), the transcript (status, via, language, text, timed segments) and the key frames (index, t_s, time, reason and the absolute path of the JPEG). Identify the link by id or url. If the status is none or no_source, offer link_video_analyze. Quote only what is returned.\nSinónimos: qué dice el vídeo, transcripción del reel, resumen del vídeo, fotogramas, capturas del vídeo, subtítulos locales",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "segments": {
          "default": true,
          "description": "Include the timed segments",
          "type": "boolean"
        },
        "max_chars": {
          "default": 20000,
          "description": "Cut the transcript text at this many characters",
          "type": "integer",
          "minimum": 500,
          "maximum": 200000
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "link_video_analyze",
    "description": "Transcribe a saved video link and extract its key frames — analizar vídeo, transcribir reel\nQueues (or repeats) the analysis of a saved link: a transcript through the family speech-to-text service (or faster-whisper on the CPU when installed) and key frames by scene change. The media is a file given in path, a finished download of the link, or - with download: true - the video downloaded with the application downloader. Idempotent: a finished analysis of the same file is returned unchanged unless force is true. wait (default true) follows it up to timeout_s; if it is still running, call link_video later.\nSinónimos: transcribe este reel, analiza el vídeo, saca los fotogramas, transcribir vídeo guardado, subtítulos del vídeo, procesar vídeo",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "path": {
          "description": "Absolute path of a video or audio file to use as the source",
          "type": "string",
          "minLength": 1
        },
        "download": {
          "default": false,
          "description": "Allow downloading the video of this link when no file is at hand",
          "type": "boolean"
        },
        "force": {
          "default": false,
          "type": "boolean"
        },
        "language": {
          "type": "string",
          "maxLength": 10
        },
        "wait": {
          "default": true,
          "type": "boolean"
        },
        "timeout_s": {
          "default": 120,
          "type": "integer",
          "minimum": 5,
          "maximum": 1800
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "link_video_search",
    "description": "Search the spoken words of all analysed videos — buscar en transcripciones\nFull-text search over the transcripts of saved videos. Returns the matching lines with the link, the title and the time (seconds and m:ss) where they are said.\nSinónimos: qué vídeo dice, dónde dijo, buscar en los reels, buscar en las transcripciones, frase en un vídeo",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "limit": {
          "default": 20,
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        }
      },
      "required": [
        "query"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "video_digest",
    "description": "Watch a video for you and return a cheap text digest — digiere este vídeo, resume el vídeo del tweet\nDownloads a video link (X/Twitter, YouTube, reels, any yt-dlp site; or path = a local file for a saved link), transcribes it, splits the picture into segments, reads screen text by OCR and summarizes chapters with local models, all on the user's PC. Returns status and the text of level (default brief = card + chapter index) with token counts and the paths of the files (digest.md, frames, contact sheet). focus: what you are looking for, so the summary answers it. Idempotent; queued/running: call again later. force redoes it.\nSinónimos: mira este vídeo, de qué va el vídeo, resúmeme el vídeo, transcribe el tweet, vídeo largo, ver vídeo sin tokens",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "minLength": 1
        },
        "id": {
          "type": "string"
        },
        "path": {
          "description": "Absolute path of a local video/audio file to use as the source",
          "type": "string",
          "minLength": 1
        },
        "focus": {
          "description": "What you want from the video; the summary answers it and marks the chapters that matter",
          "type": "string",
          "maxLength": 500
        },
        "level": {
          "default": "brief",
          "type": "string",
          "enum": [
            "brief",
            "card",
            "index",
            "visual",
            "transcript",
            "full",
            "none"
          ]
        },
        "force": {
          "default": false,
          "type": "boolean"
        },
        "redo_media": {
          "default": false,
          "description": "With force: also download and transcribe again",
          "type": "boolean"
        },
        "language": {
          "description": "Spoken language hint for speech to text (es, en…)",
          "type": "string",
          "maxLength": 10
        },
        "wait": {
          "default": true,
          "type": "boolean"
        },
        "timeout_s": {
          "default": 600,
          "type": "integer",
          "minimum": 5,
          "maximum": 1800
        },
        "max_chars": {
          "default": 60000,
          "type": "integer",
          "minimum": 1000,
          "maximum": 400000
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "video_digest_read",
    "description": "Read one layer or one time span of a video digest — leer el digest, tramo del vídeo\nReturns the text of a finished digest: brief (card + chapter index), card, index, visual (every segment with literal screen text), sound (what the soundtrack sounds like, generated), transcript (literal, timed) or full. from/to (seconds or m:ss) cut the visual and transcript layers to that span, so a long video is read piece by piece.\nSinónimos: lee la transcripción, qué dice entre el minuto 3 y el 5, qué sale en pantalla, capa visual del vídeo",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "level": {
          "default": "brief",
          "type": "string",
          "enum": [
            "brief",
            "card",
            "index",
            "visual",
            "sound",
            "transcript",
            "full"
          ]
        },
        "from": {
          "type": [
            "string",
            "number"
          ]
        },
        "to": {
          "type": [
            "string",
            "number"
          ]
        },
        "max_chars": {
          "default": 60000,
          "type": "integer",
          "minimum": 1000,
          "maximum": 400000
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "video_ask",
    "description": "Ask a question about a digested video, answered with checked quotes — pregunta al vídeo\nThe local model answers from the transcript and the screen text (OCR) of one video; every sentence carries citations (s = speech, v = screen) with the time and a verbatim quote that the app checked against the source. Sentences whose quotes do not match are dropped. Needs a digest (video_digest) first.\nSinónimos: qué dice el vídeo sobre, en qué minuto habla de, pregúntale al vídeo, dónde explica",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "question": {
          "type": "string",
          "minLength": 1,
          "maxLength": 2000
        }
      },
      "required": [
        "question"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "video_find",
    "description": "Search what is said and shown in digested videos — buscar en vídeos, texto en pantalla\nFull-text search over transcripts, screen text (OCR) and the soundtrack readings of one video (id/url) or all of them. Each hit has the time, the line with the lines before and after, the screen text and its frame path, or the sound label (where: sound).\nSinónimos: en qué vídeo sale, busca en el vídeo, dónde aparece en pantalla, minuto en que dice",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "query": {
          "type": "string",
          "minLength": 1,
          "maxLength": 200
        },
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "limit": {
          "default": 20,
          "type": "integer",
          "minimum": 1,
          "maximum": 100
        }
      },
      "required": [
        "query"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "video_frame",
    "description": "The exact frame of a video at an instant — fotograma en el minuto, captura del vídeo\nExtracts the frame at t (seconds or m:ss) of a video whose digest exists and returns its absolute JPEG path, size and the tokens it would cost to look at. Use it only when the digest says the picture matters (a chart, a diagram, a UI).\nSinónimos: captura en el minuto, saca el fotograma, enséñame la imagen del segundo, frame del vídeo",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "url": {
          "type": "string"
        },
        "t": {
          "type": [
            "string",
            "number"
          ]
        },
        "width": {
          "default": 1024,
          "type": "integer",
          "minimum": 160,
          "maximum": 1920
        }
      },
      "required": [
        "t"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "video_digests",
    "description": "List the video digests and their state — digests de vídeo, vídeos digeridos\nThe latest digests: title, url, status, stage while running, focus, duration and the tokens of their brief level.\nSinónimos: qué vídeos he digerido, estado del digest, lista de vídeos resumidos",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "limit": {
          "default": 30,
          "type": "integer",
          "minimum": 1,
          "maximum": 200
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "audio_describe",
    "description": "Describe what a sound is — qué suena, identificar sonido, describir audio\nListens locally (CLAP + AudioSet, no cloud) to a file (path), a saved link (id) or a URL and says what it sounds like: closest descriptions of a calibrated vocabulary with z-score and verdict (strong z>=3, plausible, weak, no match), AudioSet labels, loudness and shape. Labels are estimates: report the verdict, not certainty. The first call loads the models (~1 min).\nSinónimos: qué suena aquí, qué es este ruido, identifica el sonido, de qué es este audio, describe el audio",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "path": {
          "description": "Absolute path of an audio or video file",
          "type": "string",
          "maxLength": 1000
        },
        "id": {
          "description": "A saved link that has a downloaded audio or video",
          "type": "string"
        },
        "url": {
          "description": "A link to download as audio when it is not saved yet",
          "type": "string"
        },
        "start": {
          "description": "Seconds: analyse from here",
          "type": "number",
          "minimum": 0
        },
        "end": {
          "description": "Seconds: analyse up to here",
          "type": "number",
          "minimum": 0
        },
        "top": {
          "default": 8,
          "type": "integer",
          "minimum": 1,
          "maximum": 20
        },
        "with_data": {
          "default": false,
          "description": "Add the numbers (z, cosine) next to the reading",
          "type": "boolean"
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "audio_match",
    "description": "Check if a sound matches a description — suena a, comprobar sonido, ¿es esto un…?\nHow well a file, link or URL matches your words ('a dog barking', 'epic orchestral music'): z-score against a calibrated vocabulary, its rank, a verdict (strong, plausible, weak, no match) and what it sounds like instead. alts are competing descriptions to choose between.\nSinónimos: suena a, es un ladrido, contiene música épica, comprueba si hay aplausos, coincide con",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "path": {
          "description": "Absolute path of an audio or video file",
          "type": "string",
          "maxLength": 1000
        },
        "id": {
          "description": "A saved link that has a downloaded audio or video",
          "type": "string"
        },
        "url": {
          "description": "A link to download as audio when it is not saved yet",
          "type": "string"
        },
        "start": {
          "description": "Seconds: analyse from here",
          "type": "number",
          "minimum": 0
        },
        "end": {
          "description": "Seconds: analyse up to here",
          "type": "number",
          "minimum": 0
        },
        "query": {
          "type": "string",
          "minLength": 2,
          "maxLength": 300
        },
        "alts": {
          "maxItems": 8,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 2,
            "maxLength": 300
          }
        },
        "with_data": {
          "default": false,
          "type": "boolean"
        }
      },
      "required": [
        "query"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "audio_find",
    "description": "Find a sound by description — buscar en el audio, en qué minuto suena\nGive query and a source (path, id or url): the best moments inside it with start/end and z. Without a source it searches the soundtracks already indexed by video digests (words, instant); deep: true also ranks the downloaded audio and video files by how much they sound like the query (slow, CPU).\nSinónimos: en qué momento suena, busca el sonido de, dónde hay un portazo, encuentra la música, localiza el efecto",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "path": {
          "description": "Absolute path of an audio or video file",
          "type": "string",
          "maxLength": 1000
        },
        "id": {
          "description": "A saved link that has a downloaded audio or video",
          "type": "string"
        },
        "url": {
          "description": "A link to download as audio when it is not saved yet",
          "type": "string"
        },
        "start": {
          "description": "Seconds: analyse from here",
          "type": "number",
          "minimum": 0
        },
        "end": {
          "description": "Seconds: analyse up to here",
          "type": "number",
          "minimum": 0
        },
        "query": {
          "type": "string",
          "minLength": 2,
          "maxLength": 300
        },
        "kind": {
          "default": "auto",
          "description": "event: a short hit; texture: a stretch; auto decides",
          "type": "string",
          "enum": [
            "auto",
            "event",
            "texture"
          ]
        },
        "top": {
          "default": 5,
          "type": "integer",
          "minimum": 1,
          "maximum": 20
        },
        "deep": {
          "default": false,
          "description": "No source: also rank the downloaded files with the audio model",
          "type": "boolean"
        },
        "with_data": {
          "default": false,
          "type": "boolean"
        }
      },
      "required": [
        "query"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "audio_timeline",
    "description": "Timeline of a soundtrack — música, efectos y ambiente por tramos\nSections with what plays in each (genre, mood, instruments, ambience, AudioSet), tagged events (hits, whooshes, footsteps, voice), loudness (LUFS, true peak, LRA), drops and pulse. Source: path, id or url; start/end zoom in; detail low|normal|high trades time for tags.\nSinónimos: qué música suena, línea de tiempo del audio, banda sonora, secciones del audio, efectos de sonido",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "path": {
          "description": "Absolute path of an audio or video file",
          "type": "string",
          "maxLength": 1000
        },
        "id": {
          "description": "A saved link that has a downloaded audio or video",
          "type": "string"
        },
        "url": {
          "description": "A link to download as audio when it is not saved yet",
          "type": "string"
        },
        "start": {
          "description": "Seconds: analyse from here",
          "type": "number",
          "minimum": 0
        },
        "end": {
          "description": "Seconds: analyse up to here",
          "type": "number",
          "minimum": 0
        },
        "detail": {
          "default": "normal",
          "type": "string",
          "enum": [
            "low",
            "normal",
            "high"
          ]
        },
        "with_data": {
          "default": false,
          "type": "boolean"
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "audio_measure",
    "description": "Measure an audio file — volumen, LUFS, picos, ruido, brillo\nNumbers without models (fast): integrated and short-term loudness, true peak, loudness range, noise floor, clipping, stereo width and correlation, brightness, bandwidth, attack, onsets per second. Source: path, id or url.\nSinónimos: cuánto volumen tiene, mide el audio, nivel de ruido, está saturado, picos del audio, loudness",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "path": {
          "description": "Absolute path of an audio or video file",
          "type": "string",
          "maxLength": 1000
        },
        "id": {
          "description": "A saved link that has a downloaded audio or video",
          "type": "string"
        },
        "url": {
          "description": "A link to download as audio when it is not saved yet",
          "type": "string"
        },
        "start": {
          "description": "Seconds: analyse from here",
          "type": "number",
          "minimum": 0
        },
        "end": {
          "description": "Seconds: analyse up to here",
          "type": "number",
          "minimum": 0
        },
        "music": {
          "default": false,
          "description": "Also tempo and beats",
          "type": "boolean"
        },
        "with_data": {
          "default": false,
          "type": "boolean"
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "map_site",
    "description": "List the pages of a website or section — mapear sitio, URLs de una web\nFinds URLs from robots.txt sitemaps, sitemap.xml (index and .gz too) and the start page's same-host links; include/exclude globs, path_prefix (default: the start URL's folder, \"/\" = whole site). Returns urls with title when known and saved (already in the library). Saves nothing; follow with crawl_site.\nSinónimos: mapa del sitio, sitemap, listar páginas de una web, qué páginas tiene este sitio, descubrir URLs",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "minLength": 1
        },
        "include": {
          "default": [],
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          }
        },
        "exclude": {
          "default": [],
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          }
        },
        "path_prefix": {
          "type": "string",
          "maxLength": 300
        },
        "limit": {
          "default": 200,
          "type": "integer",
          "minimum": 1,
          "maximum": 5000
        },
        "sitemaps": {
          "default": true,
          "type": "boolean"
        },
        "links": {
          "default": true,
          "type": "boolean"
        }
      },
      "required": [
        "url"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "crawl_site",
    "description": "Save a whole website or section as links — guardar un sitio entero\nStarts a background crawl (returns a job id at once): pages from sitemap/links, same host only, limit (default 50), depth, include/exclude, path_prefix; or an explicit urls list. Each page is extracted and saved as a normal link tagged site:<host> and crawl-<id>; saved URLs are skipped; robots.txt and Crawl-delay honoured. Poll crawl_status.\nSinónimos: guardar toda la documentación, descargar el sitio, rastrear web, copiar una web, guardar sección",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "url": {
          "type": "string",
          "minLength": 1
        },
        "urls": {
          "maxItems": 2000,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1
          }
        },
        "include": {
          "default": [],
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          }
        },
        "exclude": {
          "default": [],
          "maxItems": 50,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 200
          }
        },
        "path_prefix": {
          "type": "string",
          "maxLength": 300
        },
        "limit": {
          "default": 50,
          "type": "integer",
          "minimum": 1,
          "maximum": 500
        },
        "depth": {
          "type": "integer",
          "minimum": 0,
          "maximum": 5
        },
        "tags": {
          "default": [],
          "maxItems": 20,
          "type": "array",
          "items": {
            "type": "string",
            "minLength": 1,
            "maxLength": 40
          }
        },
        "delay_ms": {
          "default": 500,
          "type": "integer",
          "minimum": 0,
          "maximum": 10000
        },
        "concurrency": {
          "default": 2,
          "type": "integer",
          "minimum": 1,
          "maximum": 4
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "crawl_status",
    "description": "Progress, cancel or resume of site crawls — estado del rastreo\nWith id: job progress (found/done/saved/skipped/failed, current page, per-page results). Without id: the recent jobs. action cancel stops it; resume reruns an interrupted/cancelled one, fetching only what is not saved yet.\nSinónimos: progreso del rastreo, cancelar rastreo, reanudar guardado del sitio, cómo va el crawl",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string"
        },
        "action": {
          "default": "status",
          "type": "string",
          "enum": [
            "status",
            "cancel",
            "resume"
          ]
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "crawl_delete",
    "description": "Delete a site crawl's record — borrar un rastreo del historial\nRemoves a finished, cancelled, failed or interrupted crawl job from the history (crawl_status). Only the job record goes: the links it saved stay in the library with their site:/crawl- tags. A running job is refused; cancel it first with crawl_status action cancel.\nSinónimos: borrar rastreo, quitar del historial de rastreos, limpiar rastreos, eliminar trabajo de rastreo",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "id": {
          "type": "string",
          "minLength": 1
        }
      },
      "required": [
        "id"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "audio_realness",
    "description": "Real recording or synthesized? — ¿sonido real o generado?\nEstimates per 4 s window and overall whether the audio was recorded or pro-produced (p_real) or leans synthesized, with its weak calibration stated. A hint to check, not a proof; it misses code-made layers under a louder real mix.\nSinónimos: es real el audio, audio generado por IA, sonido sintetizado, grabación o sintético, detecta audio falso",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "path": {
          "description": "Absolute path of an audio or video file",
          "type": "string",
          "maxLength": 1000
        },
        "id": {
          "description": "A saved link that has a downloaded audio or video",
          "type": "string"
        },
        "url": {
          "description": "A link to download as audio when it is not saved yet",
          "type": "string"
        },
        "start": {
          "description": "Seconds: analyse from here",
          "type": "number",
          "minimum": 0
        },
        "end": {
          "description": "Seconds: analyse up to here",
          "type": "number",
          "minimum": 0
        },
        "ast": {
          "default": false,
          "description": "Also check AudioSet speech/music evidence",
          "type": "boolean"
        },
        "with_data": {
          "default": false,
          "type": "boolean"
        }
      }
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "audio_sheet",
    "description": "Picture of a soundtrack — hoja de sonido, espectrograma\nWrites a PNG (spectrogram, waveform, loudness, labelled events and sections) of a file, link or URL and returns its absolute path and size; open it only when the picture matters. start/end zoom; detail low|normal|high.\nSinónimos: espectrograma, dibuja el audio, forma de onda, hoja del audio, imagen del sonido",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "path": {
          "description": "Absolute path of an audio or video file",
          "type": "string",
          "maxLength": 1000
        },
        "id": {
          "description": "A saved link that has a downloaded audio or video",
          "type": "string"
        },
        "url": {
          "description": "A link to download as audio when it is not saved yet",
          "type": "string"
        },
        "start": {
          "description": "Seconds: analyse from here",
          "type": "number",
          "minimum": 0
        },
        "end": {
          "description": "Seconds: analyse up to here",
          "type": "number",
          "minimum": 0
        },
        "detail": {
          "default": "normal",
          "type": "string",
          "enum": [
            "low",
            "normal",
            "high"
          ]
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "audio_status",
    "description": "State of Sentidos, the listening engine — motor de sonido, preparar modelos\nSays whether the engine is installed, its models (CLAP, AudioSet; ~1.1 GB, downloaded once) are ready and the worker runs. action setup builds the environment and downloads the models in the background (poll with status); start / stop control the worker (it also starts on the first audio_* call and stops when idle).\nSinónimos: está listo el audio, instala sentidos, descarga los modelos de sonido, arranca el motor de audio",
    "schema": {
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "type": "object",
      "properties": {
        "action": {
          "default": "status",
          "type": "string",
          "enum": [
            "status",
            "setup",
            "start",
            "stop"
          ]
        }
      }
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "kafka_overview",
    "description": "Overdue and upcoming deadlines, documents to review, news. Mis papeles y plazos de un vistazo.\nOverdue, this week, next 30 days, later; documents and mails that need review; recent documents; notifications since the last visit.\nSinónimos: plazos, vencimientos, qué tengo pendiente, papeles, qué vence, resumen, avisos",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "kafka_status",
    "description": "Health: folders, mail, OCR, model pass, channels, scheduler, settings. Estado de Kafka.\nSinónimos: configuración, claves, canales de aviso, último escaneo, carpetas vigiladas",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "deadlines_list",
    "description": "List deadlines: overdue, upcoming, open, done. Lista de plazos y vencimientos.\nFilter by kind (payment, renewal, cancel_by, warranty_end, permanence_end, appeal, fine_discount, expiry, itv, tax, custom) and text.\nSinónimos: qué vence este mes, plazos de pago, renovaciones, multas pendientes, garantías",
    "schema": {
      "properties": {
        "filter": {
          "default": "upcoming",
          "enum": [
            "overdue",
            "upcoming",
            "open",
            "done",
            "all"
          ],
          "title": "Filter",
          "type": "string"
        },
        "days": {
          "default": 30,
          "description": "For 'upcoming': how many days ahead.",
          "maximum": 730,
          "minimum": 1,
          "title": "Days",
          "type": "integer"
        },
        "kind": {
          "default": "",
          "description": "One of payment, renewal, cancel_by, warranty_end, permanence_end, appeal, fine_discount, expiry, itv, tax, custom.",
          "maxLength": 30,
          "title": "Kind",
          "type": "string"
        },
        "text": {
          "default": "",
          "maxLength": 80,
          "title": "Text",
          "type": "string"
        },
        "source": {
          "default": "",
          "description": "Only deadlines another app keeps here (e.g. homehoard).",
          "maxLength": 40,
          "title": "Source",
          "type": "string"
        },
        "limit": {
          "default": 100,
          "maximum": 500,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        }
      },
      "title": "DeadlinesArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "deadline_get",
    "description": "One deadline with its basis, rule, evidence and document. Detalle de un plazo.\nSinónimos: cuándo vence, de dónde sale esta fecha, plazo concreto",
    "schema": {
      "properties": {
        "deadline": {
          "description": "Deadline id (t_…).",
          "maxLength": 60,
          "minLength": 1,
          "title": "Deadline",
          "type": "string"
        },
        "reveal": {
          "default": false,
          "description": "Show personal identifiers unmasked (only when the user asks for that exact number).",
          "title": "Reveal",
          "type": "boolean"
        }
      },
      "required": [
        "deadline"
      ],
      "title": "DeadlineRef",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "deadline_add",
    "description": "Add a deadline by hand or for another app (source + external_key upserts). Añadir un plazo.\nWith source and external_key (another app of the family, e.g. homehoard) adding again updates the same deadline: a new date reopens it; a title, reminders or date the user changed here and a deadline the user dismissed are kept. basis and rule are shown by deadline_explain.\nSinónimos: recuérdame, apunta una fecha, nuevo vencimiento, aviso, mantenimiento",
    "schema": {
      "properties": {
        "title": {
          "maxLength": 160,
          "minLength": 2,
          "title": "Title",
          "type": "string"
        },
        "date": {
          "default": "",
          "description": "YYYY-MM-DD",
          "title": "Date",
          "type": "string"
        },
        "due": {
          "default": "",
          "description": "YYYY-MM-DD: the same as date, under the name other family apps use. One of date or due is required.",
          "title": "Due",
          "type": "string"
        },
        "kind": {
          "default": "custom",
          "description": "One of payment, renewal, cancel_by, warranty_end, permanence_end, appeal, fine_discount, expiry, itv, tax, custom (the agenda kinds followup, maintenance, exam and the like are filed as custom).",
          "maxLength": 30,
          "title": "Kind",
          "type": "string"
        },
        "remind": {
          "anyOf": [
            {
              "items": {
                "type": "integer"
              },
              "type": "array"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Lead days before the date, e.g. [30, 7, 0]. Default depends on the kind.",
          "title": "Remind"
        },
        "doc": {
          "default": "",
          "description": "Document id it belongs to (optional).",
          "maxLength": 60,
          "title": "Doc",
          "type": "string"
        },
        "recurring": {
          "default": "none",
          "enum": [
            "none",
            "monthly",
            "yearly"
          ],
          "title": "Recurring",
          "type": "string"
        },
        "notes": {
          "default": "",
          "maxLength": 2000,
          "title": "Notes",
          "type": "string"
        },
        "note": {
          "default": "",
          "description": "The same as notes, under the name other family apps use.",
          "maxLength": 2000,
          "title": "Note",
          "type": "string"
        },
        "amount": {
          "anyOf": [
            {
              "minimum": 0,
              "type": "number"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Amount"
        },
        "source_ref": {
          "default": "",
          "description": "hoard://<app>/<kind>/<id> of the record in another app this deadline comes from. With the title it makes adding idempotent: the same pair updates the deadline.",
          "maxLength": 300,
          "title": "Source Ref",
          "type": "string"
        },
        "source": {
          "default": "",
          "description": "App id that owns this deadline (e.g. homehoard). With external_key: adding again updates it.",
          "maxLength": 40,
          "title": "Source",
          "type": "string"
        },
        "external_key": {
          "default": "",
          "description": "The owner app's stable key for this deadline; (source, external_key) never duplicates.",
          "maxLength": 160,
          "title": "External Key",
          "type": "string"
        },
        "basis": {
          "default": "",
          "description": "Why this date: the rule or legal basis the owner app applied (shown by deadline_explain).",
          "maxLength": 1500,
          "title": "Basis",
          "type": "string"
        },
        "rule": {
          "default": "",
          "description": "Short name of the rule or norm, e.g. «RITE IT 3.3» or «Recomendación».",
          "maxLength": 120,
          "title": "Rule",
          "type": "string"
        },
        "url": {
          "default": "",
          "description": "Link back to the thing in the owner app; used by notifications.",
          "maxLength": 500,
          "title": "Url",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "title"
      ],
      "title": "DeadlineAddArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "deadline_update_by_key",
    "description": "Close, reopen or reschedule a deadline another app keeps here, by its key. Plazo por clave externa.\nFor the owner app: state done/dismissed closes it, a new date reschedules it. A deadline the user dismissed stays.\nSinónimos: cerrar plazo de otra app, mantenimiento hecho, reprogramar, mover fecha",
    "schema": {
      "properties": {
        "source": {
          "description": "App id that owns the deadline (e.g. homehoard).",
          "maxLength": 40,
          "minLength": 1,
          "title": "Source",
          "type": "string"
        },
        "external_key": {
          "description": "The owner app's key for the deadline.",
          "maxLength": 160,
          "minLength": 1,
          "title": "External Key",
          "type": "string"
        },
        "date": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "YYYY-MM-DD: reschedule (a new occurrence: reopened, reminders start again).",
          "title": "Date"
        },
        "state": {
          "anyOf": [
            {
              "enum": [
                "open",
                "done",
                "dismissed"
              ],
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Close (done, dismissed) or reopen.",
          "title": "State"
        },
        "title": {
          "anyOf": [
            {
              "maxLength": 160,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Title"
        },
        "notes": {
          "anyOf": [
            {
              "maxLength": 2000,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Notes"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "source",
        "external_key"
      ],
      "title": "DeadlineKeyArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "deadline_update",
    "description": "Change a deadline: date, title, reminders, done, dismissed, snooze. Editar o cerrar un plazo.\nMarking a recurring deadline done moves it to its next occurrence.\nSinónimos: hecho, pagado, posponer, descartar, cambiar fecha, aplazar",
    "schema": {
      "properties": {
        "deadline": {
          "maxLength": 60,
          "minLength": 1,
          "title": "Deadline",
          "type": "string"
        },
        "date": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "YYYY-MM-DD",
          "title": "Date"
        },
        "title": {
          "anyOf": [
            {
              "maxLength": 160,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Title"
        },
        "remind": {
          "anyOf": [
            {
              "items": {
                "type": "integer"
              },
              "type": "array"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Remind"
        },
        "state": {
          "anyOf": [
            {
              "enum": [
                "open",
                "done",
                "dismissed"
              ],
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "State"
        },
        "snooze_days": {
          "anyOf": [
            {
              "maximum": 365,
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Move the date this many days from today (or from its date when later).",
          "title": "Snooze Days"
        },
        "notes": {
          "anyOf": [
            {
              "maxLength": 2000,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Notes"
        },
        "recurring": {
          "anyOf": [
            {
              "enum": [
                "none",
                "monthly",
                "yearly"
              ],
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Recurring"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "deadline"
      ],
      "title": "DeadlineUpdateArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "deadline_explain",
    "description": "Why a deadline has that date: basis, legal rule, evidence quote, page. Explicar un plazo.\nQuote the basis and the citation to the user; Kafka does not give legal advice.\nSinónimos: cómo se calcula, días hábiles, por qué esa fecha, fuente, artículo",
    "schema": {
      "properties": {
        "deadline": {
          "description": "Deadline id (t_…).",
          "maxLength": 60,
          "minLength": 1,
          "title": "Deadline",
          "type": "string"
        },
        "reveal": {
          "default": false,
          "description": "Show personal identifiers unmasked (only when the user asks for that exact number).",
          "title": "Reveal",
          "type": "boolean"
        }
      },
      "required": [
        "deadline"
      ],
      "title": "DeadlineRef",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "deadline_delete",
    "description": "Delete a deadline (confirm=true). Borrar un plazo.\nSinónimos: eliminar plazo, quitar vencimiento",
    "schema": {
      "properties": {
        "deadline": {
          "maxLength": 60,
          "minLength": 1,
          "title": "Deadline",
          "type": "string"
        },
        "confirm": {
          "default": false,
          "title": "Confirm",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "deadline"
      ],
      "title": "DeleteDeadlineArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "deadlines_from_minutes",
    "description": "Add a deadline per dated action item of meeting minutes. Plazos desde el acta de una reunión.\nReads the minutes from Funes through the family hub; items for someone else or without a date are skipped. Adding the same minutes again changes nothing. Own names go in the minutes.me setting.\nSinónimos: acta, reunión, tareas de la reunión, compromisos con fecha, acciones acordadas",
    "schema": {
      "properties": {
        "minutes_id": {
          "description": "Id of the minutes in Funes (funes.minutes.ready event, minutes_get).",
          "maxLength": 120,
          "minLength": 1,
          "title": "Minutes Id",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "minutes_id"
      ],
      "title": "MinutesArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "tax_pack",
    "description": "Build the income-tax folder of a year: documents, index, CSV, Ledger summary. Paquete de la renta.\nCopies (never moves) the year's tax office letters, payslips and withholding certificates, bank certificates, donations, rent, mortgage and loan papers and invoices tagged deducible into «Renta <year>» with index.md, documentos.csv and a zip, and lists the usual certificates that are missing. The fiscal year is the calendar year.\nSinónimos: declaración de la renta, IRPF, Hacienda, certificados, desgravaciones, gastos deducibles, preparar la renta",
    "schema": {
      "properties": {
        "year": {
          "anyOf": [
            {
              "maximum": 2100,
              "minimum": 1990,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Fiscal year (the calendar year in Spain). Default: the previous year.",
          "title": "Year"
        },
        "out_dir": {
          "default": "",
          "description": "Absolute folder to create «Renta <year>» in. Default: the workshop folder.",
          "maxLength": 1000,
          "title": "Out Dir",
          "type": "string"
        },
        "zip": {
          "default": true,
          "description": "Also write «Renta <year>.zip» next to the folder.",
          "title": "Zip",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "title": "TaxPackArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "document_link_tx",
    "description": "Link an invoice or receipt to its payment in Ledger; candidates when unsure. Enlazar factura con su pago.\nLooks the amount and date up in Ledger through the family hub; a single strong match is linked both ways, otherwise the candidates come back and tx_id picks one.\nSinónimos: a qué pago corresponde esta factura, conciliar factura con movimiento, buscar el cargo, justificante del gasto",
    "schema": {
      "properties": {
        "doc_id": {
          "description": "Document id (d_…) of an invoice or receipt with an amount and a date.",
          "maxLength": 60,
          "minLength": 1,
          "title": "Doc Id",
          "type": "string"
        },
        "tx_id": {
          "default": "",
          "description": "Ledger transaction to link (one of the candidates). Empty: look for it and link only a single strong match.",
          "maxLength": 60,
          "title": "Tx Id",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc_id"
      ],
      "title": "LinkTxArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "docs_list",
    "description": "List documents with filters: kind, issuer, year, state, text. Lista de documentos.\nSinónimos: facturas, contratos, pólizas, tickets, multas, notificaciones, mis papeles, buscar documento",
    "schema": {
      "properties": {
        "kind": {
          "default": "",
          "description": "One of invoice, receipt, bill, contract, insurance, warranty, tax, official_notice, fine, vehicle, identity, subscription, payslip, bank, manual, other.",
          "maxLength": 30,
          "title": "Kind",
          "type": "string"
        },
        "issuer": {
          "default": "",
          "maxLength": 80,
          "title": "Issuer",
          "type": "string"
        },
        "year": {
          "default": "",
          "maxLength": 4,
          "title": "Year",
          "type": "string"
        },
        "state": {
          "default": "",
          "description": "review, ok or archived. Empty: everything but archived.",
          "maxLength": 12,
          "title": "State",
          "type": "string"
        },
        "text": {
          "default": "",
          "description": "Matches title, issuer, reference, item, file name or mail subject.",
          "maxLength": 80,
          "title": "Text",
          "type": "string"
        },
        "doc_ids": {
          "anyOf": [
            {
              "items": {
                "type": "string"
              },
              "maxItems": 100,
              "type": "array"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Only these document ids (d_…), archived included; unknown ids are listed in missing.",
          "title": "Doc Ids"
        },
        "limit": {
          "default": 50,
          "maximum": 300,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        }
      },
      "title": "DocsListArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "doc_get",
    "description": "One document: fields, extracted facts with evidence, deadlines, series, page text. Detalle de un documento.\nFacts carry a citation [d_id · p. N]. Identifiers are masked unless reveal=true.\nSinónimos: abre este documento, qué dice, importe, emisor, fechas, texto de la página",
    "schema": {
      "properties": {
        "doc": {
          "description": "Document id (d_…).",
          "maxLength": 60,
          "minLength": 1,
          "title": "Doc",
          "type": "string"
        },
        "include_text": {
          "default": true,
          "description": "Include the page text (capped).",
          "title": "Include Text",
          "type": "boolean"
        },
        "pages": {
          "anyOf": [
            {
              "items": {
                "type": "integer"
              },
              "type": "array"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Only these page numbers.",
          "title": "Pages"
        },
        "reveal": {
          "default": false,
          "description": "Show personal identifiers unmasked (only when the user asks for that exact number).",
          "title": "Reveal",
          "type": "boolean"
        }
      },
      "required": [
        "doc"
      ],
      "title": "DocGetArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "doc_compare",
    "description": "Compare two archived documents with changed text and page citations. Comparar versiones de papeles.\nPass before and after document IDs. Optional before_pages/after_pages select physical pages. Aligns lines across page breaks, ignoring only whitespace and empty lines; preserves amounts and repeated rows. Returns ordered changes, same_text (null when equality cannot be established from empty page text), coverage and next_offset. Compare extracted text only: not visual differences or legal interpretation. Originals and deadlines unchanged.\nSinónimos: compare documents, diff, changed clauses, versions, comparar contratos, qué cambió, comparar recibos",
    "schema": {
      "properties": {
        "before": {
          "description": "Earlier archived document ID, d_…",
          "maxLength": 60,
          "minLength": 1,
          "title": "Before",
          "type": "string"
        },
        "after": {
          "description": "Later archived document ID, d_…",
          "maxLength": 60,
          "minLength": 1,
          "title": "After",
          "type": "string"
        },
        "before_pages": {
          "anyOf": [
            {
              "items": {
                "type": "integer"
              },
              "maxItems": 200,
              "type": "array"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Physical pages to compare from before; absent means all archived pages.",
          "title": "Before Pages"
        },
        "after_pages": {
          "anyOf": [
            {
              "items": {
                "type": "integer"
              },
              "maxItems": 200,
              "type": "array"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Physical pages to compare from after; absent means all archived pages.",
          "title": "After Pages"
        },
        "offset": {
          "default": 0,
          "description": "Zero-based change index; use next_offset for more.",
          "minimum": 0,
          "title": "Offset",
          "type": "integer"
        },
        "limit": {
          "default": 10,
          "description": "Maximum changes; output byte budget can return fewer, with next_offset.",
          "maximum": 30,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        },
        "reveal": {
          "default": false,
          "description": "Show personal identifiers only when the user explicitly requests them.",
          "title": "Reveal",
          "type": "boolean"
        }
      },
      "required": [
        "before",
        "after"
      ],
      "title": "DocCompareArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "kafka_dossier",
    "description": "Dossier for a question over filed sources: cited claims and contradictions. Expediente de una pregunta.\nReads each source's archived text (PDF, mail, text, csv tables, OCR) with fixed rules: relevant passages with [d_id · p. N · l. M] citations, claims (date, amount, duration, percent, obligation) and a cross-source synthesis. Incompatible values are listed side by side with their sources and never resolved; the conclusion separates agreement, conflict and open questions. No model text. Saves the dossier (dos_…).\nSinónimos: expediente, dossier, contrastar documentos, contradicciones, qué dicen los papeles, fechas distintas, importes que no cuadran, cruzar fuentes",
    "schema": {
      "properties": {
        "question": {
          "description": "The question the dossier answers, e.g. «¿cuándo y por cuánto se firma la renovación?»",
          "maxLength": 400,
          "minLength": 3,
          "title": "Question",
          "type": "string"
        },
        "doc_ids": {
          "anyOf": [
            {
              "items": {
                "type": "string"
              },
              "maxItems": 12,
              "type": "array"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Filed documents (d_…) to use as sources, 2 to 12 for a cross-check. Absent: the best full-text matches of the question.",
          "title": "Doc Ids"
        },
        "lang": {
          "default": "es",
          "description": "Language of the synthesis texts and open questions.",
          "enum": [
            "es",
            "en"
          ],
          "title": "Lang",
          "type": "string"
        },
        "max_passages": {
          "default": 6,
          "description": "Relevant passages kept per source.",
          "maximum": 12,
          "minimum": 1,
          "title": "Max Passages",
          "type": "integer"
        },
        "detail": {
          "default": "summary",
          "description": "summary: relevant claims only; full: every claim read from each source.",
          "enum": [
            "summary",
            "full"
          ],
          "title": "Detail",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "question"
      ],
      "title": "DossierArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "kafka_dossier_status",
    "description": "Is a dossier up to date? Lists dossiers or one with its stale sections. Estado del expediente.\nCompares the text hash each source had when the dossier was built with the one it has now: fresh, changed or missing. Without dossier it lists all of them. Read-only.\nSinónimos: expediente desactualizado, ha cambiado una fuente, dossier obsoleto, estado del expediente",
    "schema": {
      "properties": {
        "dossier": {
          "default": "",
          "description": "Dossier id (dos_…). Empty: list every dossier with its state.",
          "maxLength": 60,
          "title": "Dossier",
          "type": "string"
        },
        "detail": {
          "default": "state",
          "description": "state: only fresh/stale per source; summary or full: also the dossier content.",
          "enum": [
            "state",
            "summary",
            "full"
          ],
          "title": "Detail",
          "type": "string"
        }
      },
      "title": "DossierRef",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "kafka_dossier_refresh",
    "description": "Recompute only the sections of a dossier whose source changed. Actualizar expediente.\nRe-reads the changed sources, drops deleted ones, rebuilds synthesis and conclusion; unchanged sources are kept as they were.\nSinónimos: actualizar expediente, refrescar dossier, recalcular lo que cambió",
    "schema": {
      "properties": {
        "dossier": {
          "default": "",
          "description": "Dossier id (dos_…). Empty: list every dossier with its state.",
          "maxLength": 60,
          "title": "Dossier",
          "type": "string"
        },
        "detail": {
          "default": "state",
          "description": "state: only fresh/stale per source; summary or full: also the dossier content.",
          "enum": [
            "state",
            "summary",
            "full"
          ],
          "title": "Detail",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "title": "DossierRef",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "kafka_dossier_delete",
    "description": "Delete a dossier (derived data; the sources stay). Borrar expediente.\nNeeds confirm=true. Documents and their deadlines are not touched.\nSinónimos: borrar expediente, eliminar dossier",
    "schema": {
      "properties": {
        "dossier": {
          "description": "Dossier id (dos_…).",
          "maxLength": 60,
          "minLength": 1,
          "title": "Dossier",
          "type": "string"
        },
        "confirm": {
          "default": false,
          "description": "Must be true: the dossier (derived data only) is removed; sources are untouched.",
          "title": "Confirm",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "dossier"
      ],
      "title": "DossierDeleteArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "kafka_requirements_diff",
    "description": "Clauses added, removed or modified between two versions, with affected claims. Qué requisitos cambiaron.\nAligns clauses by number (cláusula, artículo, N.) then by text similarity; for each change returns both texts with citations, the word changes and the dates, amounts, durations or obligations that differ. Works for two sources too. Archived text only; no legal reading.\nSinónimos: qué cambió, requisitos nuevos, cláusulas modificadas, comparar versiones del contrato, qué requisitos han cambiado",
    "schema": {
      "properties": {
        "before": {
          "description": "Earlier version or first source, d_…",
          "maxLength": 60,
          "minLength": 1,
          "title": "Before",
          "type": "string"
        },
        "after": {
          "description": "Later version or second source, d_…",
          "maxLength": 60,
          "minLength": 1,
          "title": "After",
          "type": "string"
        },
        "lang": {
          "default": "es",
          "description": "Language of the displayed values.",
          "enum": [
            "es",
            "en"
          ],
          "title": "Lang",
          "type": "string"
        },
        "offset": {
          "default": 0,
          "description": "Zero-based change index; use next_offset for more.",
          "minimum": 0,
          "title": "Offset",
          "type": "integer"
        },
        "limit": {
          "default": 30,
          "description": "Maximum clause changes returned.",
          "maximum": 100,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        }
      },
      "required": [
        "before",
        "after"
      ],
      "title": "RequirementsDiffArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "doc_search",
    "description": "Full-text search over every page, with snippets and citations. Buscar en los documentos.\nQuote only what the snippets say and cite them as [d_id · p. N].\nSinónimos: busca, encuentra, dónde pone, cuánto pagué, número de póliza, buscar en mis papeles",
    "schema": {
      "properties": {
        "query": {
          "maxLength": 200,
          "minLength": 2,
          "title": "Query",
          "type": "string"
        },
        "kind": {
          "default": "",
          "maxLength": 30,
          "title": "Kind",
          "type": "string"
        },
        "issuer": {
          "default": "",
          "maxLength": 80,
          "title": "Issuer",
          "type": "string"
        },
        "year": {
          "default": "",
          "maxLength": 4,
          "title": "Year",
          "type": "string"
        },
        "state": {
          "default": "",
          "maxLength": 12,
          "title": "State",
          "type": "string"
        },
        "doc_ids": {
          "anyOf": [
            {
              "items": {
                "type": "string"
              },
              "maxItems": 100,
              "type": "array"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Search only inside these documents (d_…), e.g. the manuals of one appliance.",
          "title": "Doc Ids"
        },
        "limit": {
          "default": 10,
          "maximum": 50,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        },
        "reveal": {
          "default": false,
          "description": "Show personal identifiers unmasked (only when the user asks for that exact number).",
          "title": "Reveal",
          "type": "boolean"
        }
      },
      "required": [
        "query"
      ],
      "title": "SearchArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "doc_add_file",
    "description": "File a document from an absolute path on this computer (PDF, image, .eml, text). Archivar un fichero.\nAccepts PDF, image, .eml, .txt, .html, .docx and .pptx. System folders and credential files are refused. Identical content is filed once.\nSinónimos: añade este PDF, sube esta factura, guarda este documento, importar",
    "schema": {
      "properties": {
        "path": {
          "description": "Absolute path of a PDF, image, .eml, .txt, .html, .docx or .pptx on this computer.",
          "maxLength": 1000,
          "minLength": 3,
          "title": "Path",
          "type": "string"
        },
        "kind": {
          "default": "",
          "description": "Kind to file it as, when the caller knows it (e.g. manual for an instruction manual); kept like a user edit. One of invoice, receipt, bill, contract, insurance, warranty, tax, official_notice, fine, vehicle, identity, subscription, payslip, bank, manual, other.",
          "maxLength": 30,
          "title": "Kind",
          "type": "string"
        },
        "item": {
          "default": "",
          "description": "The product or thing the document is about (optional); kept like a user edit.",
          "maxLength": 160,
          "title": "Item",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "path"
      ],
      "title": "AddFileArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "doc_add_text",
    "description": "File a document pasted as text. Archivar un texto pegado.\nSinónimos: pegar texto, guardar este correo, nota",
    "schema": {
      "properties": {
        "title": {
          "default": "",
          "maxLength": 160,
          "title": "Title",
          "type": "string"
        },
        "text": {
          "description": "The document as plain text.",
          "maxLength": 200000,
          "minLength": 10,
          "title": "Text",
          "type": "string"
        },
        "kind": {
          "default": "",
          "description": "Kind to file it as, when the caller knows it (e.g. manual for an instruction manual); kept like a user edit. One of invoice, receipt, bill, contract, insurance, warranty, tax, official_notice, fine, vehicle, identity, subscription, payslip, bank, manual, other.",
          "maxLength": 30,
          "title": "Kind",
          "type": "string"
        },
        "item": {
          "default": "",
          "description": "The product or thing the document is about (optional); kept like a user edit.",
          "maxLength": 160,
          "title": "Item",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "text"
      ],
      "title": "AddTextArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "doc_update",
    "description": "Correct a document: title, kind, issuer, ref, amount, dates, item, tags, notes, warranty. Editar documento.\nWhat you fix is kept when the document is re-read, and its deadlines are recomputed.\nSinónimos: corrige el importe, cambia el emisor, es una factura, garantía de 2 años, archivar",
    "schema": {
      "properties": {
        "doc": {
          "maxLength": 60,
          "minLength": 1,
          "title": "Doc",
          "type": "string"
        },
        "title": {
          "anyOf": [
            {
              "maxLength": 160,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Title"
        },
        "kind": {
          "anyOf": [
            {
              "maxLength": 30,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Kind"
        },
        "issuer": {
          "anyOf": [
            {
              "maxLength": 160,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Issuer"
        },
        "ref": {
          "anyOf": [
            {
              "maxLength": 60,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Ref"
        },
        "amount": {
          "anyOf": [
            {
              "minimum": 0,
              "type": "number"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Amount"
        },
        "issue_date": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "YYYY-MM-DD",
          "title": "Issue Date"
        },
        "period_from": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "YYYY-MM-DD",
          "title": "Period From"
        },
        "period_to": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "YYYY-MM-DD",
          "title": "Period To"
        },
        "item": {
          "anyOf": [
            {
              "maxLength": 160,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Item"
        },
        "tags": {
          "anyOf": [
            {
              "items": {
                "type": "string"
              },
              "type": "array"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Tags"
        },
        "notes": {
          "anyOf": [
            {
              "maxLength": 4000,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Notes"
        },
        "state": {
          "anyOf": [
            {
              "enum": [
                "review",
                "ok",
                "archived"
              ],
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "State"
        },
        "warranty_years": {
          "anyOf": [
            {
              "exclusiveMinimum": 0,
              "maximum": 10,
              "type": "number"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Legal guarantee for this purchase, in years (default 3).",
          "title": "Warranty Years"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "title": "DocUpdateArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "doc_reprocess",
    "description": "Re-read a document with the current rules (optionally the local model). Reprocesar documento.\nSinónimos: vuelve a leer, recalcula plazos, revisar extracción",
    "schema": {
      "properties": {
        "doc": {
          "maxLength": 60,
          "minLength": 1,
          "title": "Doc",
          "type": "string"
        },
        "llm": {
          "default": false,
          "description": "Also ask the local model when the rules leave the document in review.",
          "title": "Llm",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "title": "ReprocessArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "doc_delete",
    "description": "Delete a document and its deadlines (confirm=true). Borrar documento.\nThe stored file goes too unless another document uses the same content.\nSinónimos: eliminar, quitar, borrar papel",
    "schema": {
      "properties": {
        "doc": {
          "maxLength": 60,
          "minLength": 1,
          "title": "Doc",
          "type": "string"
        },
        "confirm": {
          "default": false,
          "title": "Confirm",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "title": "DeleteDocArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "extract_preview",
    "description": "What Kafka would extract from a text (kind, issuer, amounts, dates, deadlines); saves nothing. Vista previa.\nSinónimos: qué plazos tiene este texto, probar extracción, analizar sin guardar",
    "schema": {
      "properties": {
        "text": {
          "description": "The document text.",
          "maxLength": 100000,
          "minLength": 6,
          "title": "Text",
          "type": "string"
        },
        "subject": {
          "default": "",
          "maxLength": 300,
          "title": "Subject",
          "type": "string"
        },
        "from_address": {
          "default": "",
          "maxLength": 200,
          "title": "From Address",
          "type": "string"
        },
        "received": {
          "default": "",
          "description": "YYYY-MM-DD the document arrived (base date when it states none).",
          "title": "Received",
          "type": "string"
        },
        "reveal": {
          "default": false,
          "title": "Reveal",
          "type": "boolean"
        }
      },
      "required": [
        "text"
      ],
      "title": "PreviewArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "warranty_check",
    "description": "Active warranties (legal guarantee) for a product or shop, with days left. Comprobar garantía.\nLegal guarantee for goods: 3 years from delivery (RDL 7/2021).\nSinónimos: ¿sigue en garantía?, garantía de, cuánto le queda, compré, devolución, reclamar",
    "schema": {
      "properties": {
        "text": {
          "default": "",
          "description": "Product or shop. Empty: every active warranty.",
          "maxLength": 120,
          "title": "Text",
          "type": "string"
        },
        "include_expired": {
          "default": false,
          "title": "Include Expired",
          "type": "boolean"
        }
      },
      "title": "WarrantyArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "series_list",
    "description": "Documents of the same contract, policy or subscription across periods. Series de documentos.\nSinónimos: mi seguro cada año, histórico de recibos, suscripciones, evolución",
    "schema": {
      "properties": {
        "kind": {
          "default": "",
          "maxLength": 30,
          "title": "Kind",
          "type": "string"
        },
        "issuer": {
          "default": "",
          "maxLength": 80,
          "title": "Issuer",
          "type": "string"
        }
      },
      "title": "SeriesArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "price_history",
    "description": "Amounts of a series over time with the % change between periods. Histórico de precios.\nSinónimos: cuánto sube, subida de la prima, precio de la luz, evolución del precio, cuota",
    "schema": {
      "properties": {
        "series": {
          "default": "",
          "description": "Series id (r_…).",
          "maxLength": 60,
          "title": "Series",
          "type": "string"
        },
        "issuer": {
          "default": "",
          "description": "Or an issuer name: every series of that issuer.",
          "maxLength": 80,
          "title": "Issuer",
          "type": "string"
        }
      },
      "title": "PriceArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "mail_scan",
    "description": "Read paperwork mail now (or search back N days / a query) and file its attachments. Leer el correo ya.\nSinónimos: revisa el correo, importar facturas del correo, busca en el correo, adjuntos",
    "schema": {
      "properties": {
        "since_days": {
          "anyOf": [
            {
              "maximum": 730,
              "minimum": 1,
              "type": "integer"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "How far back to read (default: the configured window).",
          "title": "Since Days"
        },
        "query": {
          "default": "",
          "description": "Optional search, e.g. an issuer or a word.",
          "maxLength": 200,
          "title": "Query",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "title": "ScanArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "mail_list",
    "description": "Mails Kafka read: to review (maybe), with documents (doc), noise. Correos leídos y dudosos.\nSinónimos: correos dudosos, qué correos ha leído, adjuntos, revisión",
    "schema": {
      "properties": {
        "kind": {
          "default": "maybe",
          "enum": [
            "maybe",
            "doc",
            "noise",
            "all"
          ],
          "title": "Kind",
          "type": "string"
        },
        "state": {
          "default": "all",
          "enum": [
            "new",
            "filed",
            "ignored",
            "all"
          ],
          "title": "State",
          "type": "string"
        },
        "limit": {
          "default": 30,
          "maximum": 300,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        },
        "reveal": {
          "default": false,
          "title": "Reveal",
          "type": "boolean"
        }
      },
      "title": "MailListArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "mail_accept",
    "description": "File a doubtful mail (attachments or body) as documents. Aceptar correo dudoso.\nSinónimos: sí es un documento, archivar este correo",
    "schema": {
      "properties": {
        "message_id": {
          "maxLength": 300,
          "minLength": 3,
          "title": "Message Id",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "message_id"
      ],
      "title": "MailRef",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "mail_ignore",
    "description": "Ignore a doubtful mail. Ignorar correo dudoso.\nSinónimos: no es un papel, descartar correo",
    "schema": {
      "properties": {
        "message_id": {
          "maxLength": 300,
          "minLength": 3,
          "title": "Message Id",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "message_id"
      ],
      "title": "MailRef",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "mail_status",
    "description": "Which mail account Kafka reads (Faustus) and whether it answers. Estado del correo.\nSinónimos: cuenta de correo, conexión, Faustus",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "folders_list",
    "description": "Watched folders (the inbox and any added) and the last scan. Carpetas vigiladas.\nSinónimos: carpeta de entrada, inbox, dónde dejo los papeles",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "folder_add",
    "description": "Watch a folder: new files are filed, nothing is moved or deleted. Vigilar una carpeta.\nDrive roots, the profile folder and system folders are refused.\nSinónimos: añade carpeta, escanear carpeta, Descargas",
    "schema": {
      "properties": {
        "path": {
          "description": "Absolute path of an existing folder.",
          "maxLength": 1000,
          "minLength": 2,
          "title": "Path",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "path"
      ],
      "title": "FolderArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "folder_remove",
    "description": "Stop watching a folder (its files are untouched). Dejar de vigilar una carpeta.\nSinónimos: quitar carpeta",
    "schema": {
      "properties": {
        "path": {
          "description": "Absolute path of an existing folder.",
          "maxLength": 1000,
          "minLength": 2,
          "title": "Path",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "path"
      ],
      "title": "FolderArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "folder_scan",
    "description": "Scan the watched folders now. Escanear carpetas ya.\nSinónimos: busca documentos nuevos, revisa la carpeta",
    "schema": {
      "properties": {
        "folder": {
          "default": "",
          "description": "One watched folder; empty scans all.",
          "maxLength": 1000,
          "title": "Folder",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "title": "FolderScanArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "phileas_sync",
    "description": "Create warranties from delivered parcels in Phileas's Hoard. Garantías de compras entregadas.\nSinónimos: paquetes entregados, compras, sincronizar envíos, garantía legal 3 años",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "title": "Empty",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "notifications_list",
    "description": "Notifications sent (newest first). Avisos enviados.\nSinónimos: historial de avisos, qué me has avisado",
    "schema": {
      "properties": {
        "limit": {
          "default": 30,
          "maximum": 300,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        }
      },
      "title": "LimitArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "notify_status",
    "description": "Notification channels: toast, hub, ntfy, Telegram, email. Canales de aviso.\nSinónimos: avisos, notificaciones, Telegram, correo, ntfy",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "notify_test",
    "description": "Send a test notification through one channel. Probar un canal de aviso.\nSinónimos: prueba de aviso, comprobar notificación",
    "schema": {
      "properties": {
        "channel": {
          "enum": [
            "toast",
            "hub",
            "ntfy",
            "telegram",
            "email"
          ],
          "title": "Channel",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "channel"
      ],
      "title": "ChannelArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "telegram_find_chat_id",
    "description": "Find and save the Telegram chat id after writing to the bot. Buscar chat de Telegram.\nSinónimos: configurar Telegram",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "title": "Empty",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "settings_set",
    "description": "Change settings: reminders per kind, warranty years, region, price alert, intervals. Cambiar ajustes.\nSinónimos: avisarme antes, días de antelación, comunidad autónoma, festivos, idioma, intervalo",
    "schema": {
      "properties": {
        "values": {
          "additionalProperties": true,
          "description": "Setting key -> value. See kafka_status → settings for the keys.",
          "title": "Values",
          "type": "object"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "values"
      ],
      "title": "SettingsArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "secret_set",
    "description": "Store a key (Telegram, ntfy, SMTP, Faustus folder). Guardar una clave.\nSinónimos: token de Telegram, tema de ntfy, contraseña SMTP",
    "schema": {
      "properties": {
        "name": {
          "enum": [
            "FAUSTUS_DIR",
            "TELEGRAM_TOKEN",
            "TELEGRAM_CHAT_ID",
            "NTFY_TOPIC",
            "NTFY_TOKEN",
            "SMTP_HOST",
            "SMTP_PORT",
            "SMTP_USER",
            "SMTP_PASSWORD",
            "SMTP_FROM",
            "SMTP_TO"
          ],
          "title": "Name",
          "type": "string"
        },
        "value": {
          "default": "",
          "description": "Empty clears it.",
          "maxLength": 2000,
          "title": "Value",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "name"
      ],
      "title": "SecretArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "scheduler_status",
    "description": "Background jobs: lanes, queue, last scans and reminders. Estado del planificador.\nSinónimos: tareas en segundo plano",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "runs_list",
    "description": "Recent folder scans, mail scans and syncs with their result. Últimas ejecuciones.\nSinónimos: historial de escaneos, errores",
    "schema": {
      "properties": {
        "limit": {
          "default": 30,
          "maximum": 300,
          "minimum": 1,
          "title": "Limit",
          "type": "integer"
        }
      },
      "title": "LimitArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "housekeeping_run",
    "description": "Archive old closed deadlines, roll recurring ones, tidy series and caches. Mantenimiento.\nSinónimos: limpiar, ordenar, archivar plazos hechos",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "title": "Empty",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_merge",
    "description": "Merge PDFs into one, optionally only some pages of each. Unir PDF en uno solo.\nInputs are absolute paths or document ids (d_…); order matters. Writes «<first>_unido.pdf» next to the first file (never overwrites). file_result=true also files the result in Kafka.\nSinónimos: une estos pdf, junta los pdf, juntar documentos, combinar pdf, unir facturas en un solo pdf",
    "schema": {
      "properties": {
        "output": {
          "default": "",
          "description": "Absolute path of the result file. Default: next to the source with a suffix, or in the workshop folder for stored documents.",
          "maxLength": 1000,
          "title": "Output",
          "type": "string"
        },
        "out_dir": {
          "default": "",
          "description": "Absolute folder for the result instead of the default one.",
          "maxLength": 1000,
          "title": "Out Dir",
          "type": "string"
        },
        "file_result": {
          "default": false,
          "description": "Also file each resulting PDF in Kafka as a new document and return its id (doc_ids).",
          "title": "File Result",
          "type": "boolean"
        },
        "files": {
          "description": "PDFs to join, in order: absolute paths or document ids (d_…).",
          "items": {
            "type": "string"
          },
          "maxItems": 300,
          "minItems": 2,
          "title": "Files",
          "type": "array"
        },
        "ranges": {
          "anyOf": [
            {
              "items": {
                "type": "string"
              },
              "type": "array"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Optional, same length as files: pages to take from each, e.g. ['', '1-3', '2,5-']. Empty string: all pages.",
          "title": "Ranges"
        },
        "password": {
          "default": "",
          "description": "Password for protected inputs (used in memory only).",
          "title": "Password",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "files"
      ],
      "title": "PdfMergeArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_split",
    "description": "Split a PDF: one file per page, per range or every N pages. Dividir un PDF en varios.\nWrites the parts into a new folder «<name>_dividido» next to the source.\nSinónimos: divide el pdf, sepáralo por páginas, trocea el pdf, un pdf por página, parte el documento en dos",
    "schema": {
      "properties": {
        "file": {
          "description": "PDF: absolute path or document id (d_…).",
          "maxLength": 1000,
          "minLength": 3,
          "title": "File",
          "type": "string"
        },
        "mode": {
          "default": "ranges",
          "description": "pages: one file per page. ranges: one file per comma-separated range. every: one file per N pages.",
          "enum": [
            "pages",
            "ranges",
            "every"
          ],
          "title": "Mode",
          "type": "string"
        },
        "ranges": {
          "default": "",
          "description": "For mode=ranges, e.g. '1-3,4-6,7-' (also last, -1, odd, even).",
          "maxLength": 500,
          "title": "Ranges",
          "type": "string"
        },
        "every": {
          "default": 1,
          "description": "For mode=every: pages per file.",
          "maximum": 10000,
          "minimum": 1,
          "title": "Every",
          "type": "integer"
        },
        "password": {
          "default": "",
          "description": "Password of the PDF if it is protected.",
          "title": "Password",
          "type": "string"
        },
        "out_dir": {
          "default": "",
          "description": "Absolute folder for the files. Default: a new folder «<name>_dividido» next to the source.",
          "maxLength": 1000,
          "title": "Out Dir",
          "type": "string"
        },
        "file_result": {
          "default": false,
          "description": "Also file each part in Kafka as a new document (doc_ids).",
          "title": "File Result",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "file"
      ],
      "title": "PdfSplitArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_pages",
    "description": "Extract, delete, rotate or reorder the pages of a PDF. Extraer, quitar, girar o reordenar páginas.\naction=extract keeps the given pages; delete removes them; rotate turns them (default all) 90, 180 or 270 degrees clockwise; reorder takes the full new order. Pages: '1-3,5,8-', 'last', '-1', 'odd', 'even'.\nSinónimos: quita la página 3, borra páginas del pdf, saca las páginas 2 a 5, gira el pdf, rota la página, pon las páginas en otro orden, invierte el pdf",
    "schema": {
      "properties": {
        "output": {
          "default": "",
          "description": "Absolute path of the result file. Default: next to the source with a suffix, or in the workshop folder for stored documents.",
          "maxLength": 1000,
          "title": "Output",
          "type": "string"
        },
        "out_dir": {
          "default": "",
          "description": "Absolute folder for the result instead of the default one.",
          "maxLength": 1000,
          "title": "Out Dir",
          "type": "string"
        },
        "file_result": {
          "default": false,
          "description": "Also file each resulting PDF in Kafka as a new document and return its id (doc_ids).",
          "title": "File Result",
          "type": "boolean"
        },
        "action": {
          "description": "extract: keep only these pages. delete: remove these pages. rotate: turn these pages (default all). reorder: new order of all pages.",
          "enum": [
            "extract",
            "delete",
            "rotate",
            "reorder"
          ],
          "title": "Action",
          "type": "string"
        },
        "file": {
          "description": "PDF: absolute path or document id (d_…).",
          "maxLength": 1000,
          "minLength": 3,
          "title": "File",
          "type": "string"
        },
        "pages": {
          "default": "",
          "description": "Pages as '1-3,5,8-', 'last', '-1' (the last), 'odd', 'even'. Needed for extract and delete.",
          "maxLength": 500,
          "title": "Pages",
          "type": "string"
        },
        "degrees": {
          "default": 90,
          "description": "For rotate: 90, 180 or 270 clockwise (-90 turns left).",
          "title": "Degrees",
          "type": "integer"
        },
        "order": {
          "default": "",
          "description": "For reorder: every page once in the new order, e.g. '3,1,2,4-6', or 'reverse'.",
          "maxLength": 1000,
          "title": "Order",
          "type": "string"
        },
        "password": {
          "default": "",
          "description": "Password of the PDF if it is protected.",
          "title": "Password",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "action",
        "file"
      ],
      "title": "PdfPagesArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_compress",
    "description": "Shrink a PDF (Ghostscript if installed, else built-in), optionally under a size. Comprimir PDF.\ntarget_mb tries stronger settings until the file fits and says when it cannot. Presets: screen, ebook, printer, prepress. Writes «<name>_comprimido.pdf».\nSinónimos: comprime el pdf, que pese menos de 2 MB, reduce el tamaño del pdf, el pdf es muy grande, aligera el documento, para enviarlo por correo",
    "schema": {
      "properties": {
        "output": {
          "default": "",
          "description": "Absolute path of the result file. Default: next to the source with a suffix, or in the workshop folder for stored documents.",
          "maxLength": 1000,
          "title": "Output",
          "type": "string"
        },
        "out_dir": {
          "default": "",
          "description": "Absolute folder for the result instead of the default one.",
          "maxLength": 1000,
          "title": "Out Dir",
          "type": "string"
        },
        "file_result": {
          "default": false,
          "description": "Also file each resulting PDF in Kafka as a new document and return its id (doc_ids).",
          "title": "File Result",
          "type": "boolean"
        },
        "file": {
          "description": "PDF: absolute path or document id (d_…).",
          "maxLength": 1000,
          "minLength": 3,
          "title": "File",
          "type": "string"
        },
        "preset": {
          "default": "ebook",
          "description": "Strength: screen (smallest) < ebook < printer < prepress (best quality).",
          "enum": [
            "screen",
            "ebook",
            "printer",
            "prepress"
          ],
          "title": "Preset",
          "type": "string"
        },
        "target_mb": {
          "anyOf": [
            {
              "exclusiveMinimum": 0,
              "maximum": 2000,
              "type": "number"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Try stronger settings until the file is at most this many MB; reports when that is impossible.",
          "title": "Target Mb"
        },
        "engine": {
          "default": "auto",
          "description": "auto: Ghostscript when installed, else the built-in compressor.",
          "enum": [
            "auto",
            "ghostscript",
            "pypdf"
          ],
          "title": "Engine",
          "type": "string"
        },
        "password": {
          "default": "",
          "description": "Password of the PDF if it is protected.",
          "title": "Password",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "file"
      ],
      "title": "PdfCompressArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_protect",
    "description": "Put a password on a PDF (AES-256) or remove it. Proteger con contraseña o quitársela a un PDF.\nThe password is never returned or stored. unprotect needs the current password. Writes «_protegido» or «_sin_clave».\nSinónimos: ponle contraseña, protege el pdf, cifra el documento, quítale la contraseña, desbloquea el pdf, quita la clave",
    "schema": {
      "properties": {
        "output": {
          "default": "",
          "description": "Absolute path of the result file. Default: next to the source with a suffix, or in the workshop folder for stored documents.",
          "maxLength": 1000,
          "title": "Output",
          "type": "string"
        },
        "out_dir": {
          "default": "",
          "description": "Absolute folder for the result instead of the default one.",
          "maxLength": 1000,
          "title": "Out Dir",
          "type": "string"
        },
        "file_result": {
          "default": false,
          "description": "Also file each resulting PDF in Kafka as a new document and return its id (doc_ids).",
          "title": "File Result",
          "type": "boolean"
        },
        "action": {
          "description": "protect: encrypt with AES-256. unprotect: remove the password (needs the current one).",
          "enum": [
            "protect",
            "unprotect"
          ],
          "title": "Action",
          "type": "string"
        },
        "file": {
          "description": "PDF: absolute path or document id (d_…).",
          "maxLength": 1000,
          "minLength": 3,
          "title": "File",
          "type": "string"
        },
        "password": {
          "description": "protect: the password to set. unprotect: the current password. Never repeated back.",
          "minLength": 1,
          "title": "Password",
          "type": "string"
        },
        "owner_password": {
          "default": "",
          "description": "protect: optional separate owner password (default: the same).",
          "title": "Owner Password",
          "type": "string"
        },
        "current_password": {
          "default": "",
          "description": "protect: password the input already has, if any.",
          "title": "Current Password",
          "type": "string"
        },
        "allow_print": {
          "default": true,
          "description": "protect: allow printing.",
          "title": "Allow Print",
          "type": "boolean"
        },
        "allow_copy": {
          "default": true,
          "description": "protect: allow copying text.",
          "title": "Allow Copy",
          "type": "boolean"
        },
        "allow_modify": {
          "default": true,
          "description": "protect: allow editing.",
          "title": "Allow Modify",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "action",
        "file",
        "password"
      ],
      "title": "PdfProtectArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_watermark",
    "description": "Stamp a text watermark on the pages of a PDF. Marca de agua de texto en un PDF.\nDiagonal by default; opacity, angle, size, colour and pages are adjustable. Writes «<name>_marca.pdf».\nSinónimos: marca de agua, ponle CONFIDENCIAL, sello de borrador, texto diagonal en cada página",
    "schema": {
      "properties": {
        "output": {
          "default": "",
          "description": "Absolute path of the result file. Default: next to the source with a suffix, or in the workshop folder for stored documents.",
          "maxLength": 1000,
          "title": "Output",
          "type": "string"
        },
        "out_dir": {
          "default": "",
          "description": "Absolute folder for the result instead of the default one.",
          "maxLength": 1000,
          "title": "Out Dir",
          "type": "string"
        },
        "file_result": {
          "default": false,
          "description": "Also file each resulting PDF in Kafka as a new document and return its id (doc_ids).",
          "title": "File Result",
          "type": "boolean"
        },
        "file": {
          "description": "PDF: absolute path or document id (d_…).",
          "maxLength": 1000,
          "minLength": 3,
          "title": "File",
          "type": "string"
        },
        "text": {
          "description": "Watermark text, e.g. CONFIDENCIAL.",
          "maxLength": 200,
          "minLength": 1,
          "title": "Text",
          "type": "string"
        },
        "opacity": {
          "default": 0.3,
          "description": "0.02 to 1 (default 0.3).",
          "maximum": 1.0,
          "minimum": 0.02,
          "title": "Opacity",
          "type": "number"
        },
        "angle": {
          "default": 45,
          "description": "Degrees counter-clockwise (default 45, diagonal; 0 is horizontal).",
          "maximum": 360,
          "minimum": -360,
          "title": "Angle",
          "type": "number"
        },
        "font_size": {
          "default": 60,
          "description": "Size in points; long texts are shrunk to fit the page.",
          "maximum": 400,
          "minimum": 6,
          "title": "Font Size",
          "type": "number"
        },
        "color": {
          "default": "gris",
          "description": "gris, rojo, azul, negro, verde, naranja or a code like #808080.",
          "maxLength": 20,
          "title": "Color",
          "type": "string"
        },
        "pages": {
          "default": "",
          "description": "Pages to mark (default all), e.g. '1-3,last'.",
          "maxLength": 500,
          "title": "Pages",
          "type": "string"
        },
        "password": {
          "default": "",
          "description": "Password of the PDF if it is protected.",
          "title": "Password",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "file",
        "text"
      ],
      "title": "PdfWatermarkArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_info",
    "description": "Pages, sizes, password, metadata and whether a PDF has text. Información y metadatos de un PDF.\nRead-only. Tells if it is scanned (no text layer) and if it needs a password.\nSinónimos: cuántas páginas tiene, qué tamaño tiene, quién es el autor, está protegido, es un escaneo, propiedades del pdf",
    "schema": {
      "properties": {
        "file": {
          "description": "PDF: absolute path or document id (d_…).",
          "maxLength": 1000,
          "minLength": 3,
          "title": "File",
          "type": "string"
        },
        "password": {
          "default": "",
          "description": "Password of the PDF if it is protected.",
          "title": "Password",
          "type": "string"
        }
      },
      "required": [
        "file"
      ],
      "title": "PdfInfoArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_metadata_set",
    "description": "Set the title, author, subject or keywords of a PDF. Cambiar metadatos de un PDF.\nOmit a field to keep it; an empty string clears it. Writes «<name>_metadatos.pdf».\nSinónimos: cámbiale el título al pdf, pon el autor, edita las propiedades, palabras clave",
    "schema": {
      "properties": {
        "output": {
          "default": "",
          "description": "Absolute path of the result file. Default: next to the source with a suffix, or in the workshop folder for stored documents.",
          "maxLength": 1000,
          "title": "Output",
          "type": "string"
        },
        "out_dir": {
          "default": "",
          "description": "Absolute folder for the result instead of the default one.",
          "maxLength": 1000,
          "title": "Out Dir",
          "type": "string"
        },
        "file_result": {
          "default": false,
          "description": "Also file each resulting PDF in Kafka as a new document and return its id (doc_ids).",
          "title": "File Result",
          "type": "boolean"
        },
        "file": {
          "description": "PDF: absolute path or document id (d_…).",
          "maxLength": 1000,
          "minLength": 3,
          "title": "File",
          "type": "string"
        },
        "title": {
          "anyOf": [
            {
              "maxLength": 300,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "New title (empty string clears it; omit to keep).",
          "title": "Title"
        },
        "author": {
          "anyOf": [
            {
              "maxLength": 300,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "New author (empty string clears it; omit to keep).",
          "title": "Author"
        },
        "subject": {
          "anyOf": [
            {
              "maxLength": 300,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "New subject (empty string clears it; omit to keep).",
          "title": "Subject"
        },
        "keywords": {
          "anyOf": [
            {
              "maxLength": 500,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "New keywords, comma separated (empty string clears them; omit to keep).",
          "title": "Keywords"
        },
        "password": {
          "default": "",
          "description": "Password of the PDF if it is protected.",
          "title": "Password",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "file"
      ],
      "title": "PdfMetadataArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_from_images",
    "description": "Make a PDF from images (JPG, PNG, WEBP, HEIC), one per page. Pasar fotos a PDF.\nPage size A4, Letter or fit; margin; photo orientation is honoured. A folder means all its images in name order.\nSinónimos: pasa estas fotos a pdf, junta las imágenes en un pdf, escaneos a pdf, hazme un pdf con estas capturas",
    "schema": {
      "properties": {
        "output": {
          "default": "",
          "description": "Absolute path of the result file. Default: next to the source with a suffix, or in the workshop folder for stored documents.",
          "maxLength": 1000,
          "title": "Output",
          "type": "string"
        },
        "out_dir": {
          "default": "",
          "description": "Absolute folder for the result instead of the default one.",
          "maxLength": 1000,
          "title": "Out Dir",
          "type": "string"
        },
        "file_result": {
          "default": false,
          "description": "Also file each resulting PDF in Kafka as a new document and return its id (doc_ids).",
          "title": "File Result",
          "type": "boolean"
        },
        "images": {
          "description": "Images in page order: absolute paths, document ids or a folder (its images, in natural name order).",
          "items": {
            "type": "string"
          },
          "maxItems": 500,
          "minItems": 1,
          "title": "Images",
          "type": "array"
        },
        "page_size": {
          "default": "A4",
          "description": "Page size, or fit: each page takes its image's size.",
          "enum": [
            "A4",
            "Letter",
            "fit"
          ],
          "title": "Page Size",
          "type": "string"
        },
        "margin_mm": {
          "default": 10,
          "description": "Margin around each image in millimetres.",
          "maximum": 100,
          "minimum": 0,
          "title": "Margin Mm",
          "type": "number"
        },
        "orientation": {
          "default": "auto",
          "description": "auto: landscape for wide images.",
          "enum": [
            "auto",
            "portrait",
            "landscape"
          ],
          "title": "Orientation",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "images"
      ],
      "title": "PdfFromImagesArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_from_office",
    "description": "Convert Word, ODT or RTF documents to PDF (Word or LibreOffice). Convertir un Word a PDF.\nUses Microsoft Word on Windows when installed, otherwise LibreOffice; says clearly when neither exists. Writes «<name>.pdf» next to the source.\nSinónimos: convierte el word a pdf, pasa el docx a pdf, guarda el documento como pdf, de doc a pdf",
    "schema": {
      "properties": {
        "output": {
          "default": "",
          "description": "Absolute path of the result file. Default: next to the source with a suffix, or in the workshop folder for stored documents.",
          "maxLength": 1000,
          "title": "Output",
          "type": "string"
        },
        "out_dir": {
          "default": "",
          "description": "Absolute folder for the result instead of the default one.",
          "maxLength": 1000,
          "title": "Out Dir",
          "type": "string"
        },
        "file_result": {
          "default": false,
          "description": "Also file each resulting PDF in Kafka as a new document and return its id (doc_ids).",
          "title": "File Result",
          "type": "boolean"
        },
        "file": {
          "description": "A .docx, .doc, .odt or .rtf file: absolute path or document id (d_…).",
          "maxLength": 1000,
          "minLength": 3,
          "title": "File",
          "type": "string"
        },
        "engine": {
          "default": "auto",
          "description": "auto: Word on Windows when installed, else LibreOffice.",
          "enum": [
            "auto",
            "word",
            "libreoffice"
          ],
          "title": "Engine",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "file"
      ],
      "title": "PdfFromOfficeArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_to_images",
    "description": "Render PDF pages as PNG or JPG images. Pasar páginas de un PDF a imágenes.\nWrites into a new folder «<name>_imagenes». dpi 36-600 (default 150).\nSinónimos: pdf a png, pdf a jpg, exporta las páginas como imágenes, saca una foto de cada página",
    "schema": {
      "properties": {
        "file": {
          "description": "PDF: absolute path or document id (d_…).",
          "maxLength": 1000,
          "minLength": 3,
          "title": "File",
          "type": "string"
        },
        "pages": {
          "default": "",
          "description": "Pages to render (default all), e.g. '1-3'.",
          "maxLength": 500,
          "title": "Pages",
          "type": "string"
        },
        "format": {
          "default": "png",
          "description": "Image format of each page.",
          "enum": [
            "png",
            "jpg"
          ],
          "title": "Format",
          "type": "string"
        },
        "dpi": {
          "default": 150,
          "description": "Resolution (default 150).",
          "maximum": 600,
          "minimum": 36,
          "title": "Dpi",
          "type": "integer"
        },
        "quality": {
          "default": 90,
          "description": "JPEG quality.",
          "maximum": 100,
          "minimum": 10,
          "title": "Quality",
          "type": "integer"
        },
        "password": {
          "default": "",
          "description": "Password of the PDF if it is protected.",
          "title": "Password",
          "type": "string"
        },
        "out_dir": {
          "default": "",
          "description": "Absolute folder. Default: a new folder «<name>_imagenes» next to the source.",
          "maxLength": 1000,
          "title": "Out Dir",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "file"
      ],
      "title": "PdfToImagesArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "images_compress",
    "description": "Compress PNG, JPEG and WEBP images under a size limit, single or folder. Comprimir imágenes.\nCopies, never touches the originals: lossless first, then fewer colours or lower quality, then smaller size. lossless_only reports what cannot fit. A folder goes to «<folder>_comprimidas»; a file to «<name>_comprimida».\nSinónimos: comprime las imágenes, que cada png pese menos de 5 MB, reduce el tamaño de las fotos, las fotos pesan mucho, optimiza los png",
    "schema": {
      "properties": {
        "sources": {
          "description": "Image files (PNG, JPEG, WEBP), document ids or folders: absolute paths.",
          "items": {
            "type": "string"
          },
          "maxItems": 500,
          "minItems": 1,
          "title": "Sources",
          "type": "array"
        },
        "limit_mb": {
          "anyOf": [
            {
              "exclusiveMinimum": 0,
              "maximum": 10000,
              "type": "number"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Maximum size of each image in MB (1 MB = 1024 KB).",
          "title": "Limit Mb"
        },
        "limit_kb": {
          "anyOf": [
            {
              "exclusiveMinimum": 0,
              "maximum": 10000000,
              "type": "number"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "description": "Maximum size of each image in KB (use this or limit_mb).",
          "title": "Limit Kb"
        },
        "recursive": {
          "default": true,
          "description": "Folders: include subfolders.",
          "title": "Recursive",
          "type": "boolean"
        },
        "lossless_only": {
          "default": false,
          "description": "Never lower quality or size: images that stay above the limit are reported as failed.",
          "title": "Lossless Only",
          "type": "boolean"
        },
        "skip_small": {
          "default": false,
          "description": "Leave images already under the limit alone (not copied).",
          "title": "Skip Small",
          "type": "boolean"
        },
        "out_dir": {
          "default": "",
          "description": "Absolute output folder. Default: «<folder>_comprimidas» next to a folder, or «<name>_comprimida» next to a file. An existing file there is skipped.",
          "maxLength": 1000,
          "title": "Out Dir",
          "type": "string"
        },
        "time_limit_s": {
          "default": 70,
          "description": "Stop after this many seconds and say what is left (0: no limit); repeat with the same out_dir to continue.",
          "maximum": 3600,
          "minimum": 0,
          "title": "Time Limit S",
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "sources"
      ],
      "title": "ImagesCompressArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "doc_extract",
    "description": "Text of a file, scans too: PDF, image, Office, html, eml. Leer un documento, con OCR si es escaneo.\nStateless: nothing is filed in Kafka. Returns kind, title, text, units (page, section, slide, sheet), needs_ocr, notes and pages_ocr; pages without a text layer are read with OCR (ocr=auto|off|force). A long scan answers a job_id: follow it with ocr_status.\nSinónimos: extrae el texto, lee este pdf escaneado, OCR, leer una foto de un documento, texto de un word, contenido del fichero",
    "schema": {
      "properties": {
        "path": {
          "description": "Absolute path of the file to read: PDF, image, docx, odt, pptx, xlsx, epub, rtf, html, eml or text.",
          "maxLength": 1000,
          "minLength": 3,
          "title": "Path",
          "type": "string"
        },
        "ocr": {
          "default": "auto",
          "description": "auto: OCR only the pages without a text layer. off: never. force: every page.",
          "enum": [
            "auto",
            "off",
            "force"
          ],
          "title": "Ocr",
          "type": "string"
        },
        "max_pages": {
          "default": 400,
          "description": "Read at most this many pages.",
          "maximum": 2000,
          "minimum": 1,
          "title": "Max Pages",
          "type": "integer"
        },
        "lang": {
          "default": "es",
          "description": "Language of the text for OCR (es, en, fr, pt, it, de, ca).",
          "maxLength": 10,
          "title": "Lang",
          "type": "string"
        },
        "wait_s": {
          "default": 150,
          "description": "Wait up to this many seconds (clamped to 150) for the result; past it the answer is the running job (job_id, status): follow it with ocr_status.",
          "maximum": 3600,
          "minimum": 0,
          "title": "Wait S",
          "type": "number"
        }
      },
      "required": [
        "path"
      ],
      "title": "DocExtractArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "ocr_image",
    "description": "OCR of one image: its text, and the lines with boxes on request. Leer el texto de una imagen.\nSpanish by default. 503 ocr_unavailable (with an install hint) when no engine is installed.\nSinónimos: reconocer texto, captura de pantalla, foto de un ticket, texto de una imagen, OCR",
    "schema": {
      "properties": {
        "path": {
          "description": "Absolute path of the image (PNG, JPEG, WEBP, HEIC, BMP, TIFF, GIF).",
          "maxLength": 1000,
          "minLength": 3,
          "title": "Path",
          "type": "string"
        },
        "lang": {
          "default": "es",
          "description": "Language of the text (es, en, fr, pt, it, de, ca).",
          "maxLength": 10,
          "title": "Lang",
          "type": "string"
        },
        "blocks": {
          "default": false,
          "description": "Also return every recognised line with its box and confidence.",
          "title": "Blocks",
          "type": "boolean"
        }
      },
      "required": [
        "path"
      ],
      "title": "OcrImageArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "ocr_pdf",
    "description": "OCR of the pages of a PDF, without its text layer. Reconocer el texto de un PDF escaneado.\nRuns as a job: wait_s up to 150 s, then the running job comes back; follow it with ocr_status. pages is e.g. '1-5,9'.\nSinónimos: pdf escaneado, ocr de las páginas, texto de un escaneo, reconocimiento de texto",
    "schema": {
      "properties": {
        "path": {
          "description": "Absolute path of the PDF.",
          "maxLength": 1000,
          "minLength": 3,
          "title": "Path",
          "type": "string"
        },
        "pages": {
          "default": "",
          "description": "Pages to recognise, e.g. '1-5,9' (default: the first max_pages).",
          "maxLength": 500,
          "title": "Pages",
          "type": "string"
        },
        "dpi": {
          "default": 200,
          "description": "Resolution the pages are rendered at before OCR.",
          "maximum": 400,
          "minimum": 72,
          "title": "Dpi",
          "type": "integer"
        },
        "lang": {
          "default": "es",
          "description": "Language of the text (es, en, fr, pt, it, de, ca).",
          "maxLength": 10,
          "title": "Lang",
          "type": "string"
        },
        "max_pages": {
          "default": 40,
          "description": "Recognise at most this many pages.",
          "maximum": 400,
          "minimum": 1,
          "title": "Max Pages",
          "type": "integer"
        },
        "wait_s": {
          "default": 150,
          "description": "Wait up to this many seconds (clamped to 150); past it the answer is the running job.",
          "maximum": 3600,
          "minimum": 0,
          "title": "Wait S",
          "type": "number"
        }
      },
      "required": [
        "path"
      ],
      "title": "OcrPdfArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "ocr_status",
    "description": "The OCR engine, or a doc_extract / ocr_pdf job. Estado del OCR y de sus trabajos.\nWithout job_id: {available, backend, languages, reason?}. With a job_id: that job, waiting up to wait_s (max 150 s) for it to finish.\nSinónimos: motor de OCR, ¿hay OCR instalado?, seguir un trabajo, cómo va el escaneo",
    "schema": {
      "properties": {
        "job_id": {
          "default": "",
          "description": "A doc_extract or ocr_pdf job. Empty: report the OCR engine instead.",
          "maxLength": 80,
          "title": "Job Id",
          "type": "string"
        },
        "wait_s": {
          "default": 0,
          "description": "With a job_id: wait up to this many seconds (clamped to 150) for it to finish.",
          "maximum": 3600,
          "minimum": 0,
          "title": "Wait S",
          "type": "number"
        }
      },
      "title": "OcrStatusArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_open",
    "description": "Kafka PDF doc_open. Operación PDF doc_open.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "password": {
          "description": "User or owner password for encrypted files.",
          "type": "string"
        },
        "path": {
          "type": "string",
          "description": "Absolute path to a PDF, or use doc for a filed Kafka document."
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_list",
    "description": "Kafka PDF doc_list. Operación PDF doc_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        }
      },
      "required": [],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_info",
    "description": "Kafka PDF doc_info. Operación PDF doc_info.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_close",
    "description": "Kafka PDF doc_close. Operación PDF doc_close.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "discard_changes": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_save",
    "description": "Kafka PDF doc_save. Operación PDF doc_save.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "full": {
          "description": "Force a full rewrite (or, with false, an incremental update).",
          "type": "boolean"
        },
        "path": {
          "description": "Save as this file. Omit to save in place.",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_set_info",
    "description": "Kafka PDF doc_set_info. Operación PDF doc_set_info.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "key": {
          "type": "string"
        },
        "value": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "key",
        "value"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_render",
    "description": "Kafka PDF page_render. Operación PDF page_render.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "dpi": {
          "maximum": 600,
          "minimum": 1,
          "type": "number"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        }
      },
      "required": [
        "doc",
        "page"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_text_extract",
    "description": "Kafka PDF text_extract. Operación PDF text_extract.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers to extract (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_text_find",
    "description": "Kafka PDF text_find. Operación PDF text_find.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "limit": {
          "description": "Maximum matches (default 500).",
          "minimum": 1,
          "type": "integer"
        },
        "query": {
          "minLength": 1,
          "type": "string"
        }
      },
      "required": [
        "doc",
        "query"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_rotate",
    "description": "Kafka PDF page_rotate. Operación PDF page_rotate.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "degrees": {
          "type": "integer"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "orientation": {
          "enum": [
            "all",
            "landscape",
            "portrait"
          ],
          "type": "string"
        },
        "pages": {
          "description": "1-based page numbers to rotate (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "subset": {
          "enum": [
            "all",
            "even",
            "odd"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "degrees"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_delete",
    "description": "Kafka PDF page_delete. Operación PDF page_delete.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers to delete.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "pages"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_move",
    "description": "Kafka PDF page_move. Operación PDF page_move.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers to move.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "to": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "pages",
        "to"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_insert_blank",
    "description": "Kafka PDF page_insert_blank. Operación PDF page_insert_blank.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "at": {
          "minimum": 1,
          "type": "integer"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "height": {
          "description": "Points.",
          "type": "number"
        },
        "width": {
          "description": "Points.",
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "at"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_insert_file",
    "description": "Kafka PDF page_insert_file. Operación PDF page_insert_file.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "at": {
          "minimum": 1,
          "type": "integer"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers of the source file (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path",
        "at"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_extract",
    "description": "Kafka PDF page_extract. Operación PDF page_extract.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "delete": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "open": {
          "description": "Also open the result as a new document (default: only when out is omitted).",
          "type": "boolean"
        },
        "out": {
          "description": "File to write. Omit to open the result as a new unsaved document instead.",
          "type": "string"
        },
        "out_dir": {
          "type": "string"
        },
        "pages": {
          "description": "1-based page numbers to extract.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "separate": {
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "pages"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_combine",
    "description": "Kafka PDF doc_combine. Operación PDF doc_combine.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "open": {
          "description": "Also open the result as a new document (default: only when out is omitted).",
          "type": "boolean"
        },
        "out": {
          "description": "File to write. Omit to open the result as a new unsaved document instead.",
          "type": "string"
        },
        "pages": {
          "items": {
            "type": [
              "string",
              "null"
            ]
          },
          "type": "array"
        },
        "paths": {
          "items": {
            "type": "string"
          },
          "minItems": 2,
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "paths"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_split",
    "description": "Kafka PDF doc_split. Operación PDF doc_split.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "before": {
          "description": "1-based page numbers that start a new part.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "bookmarks": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "every": {
          "minimum": 1,
          "type": "integer"
        },
        "max_mb": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "out_dir": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "out_dir"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_bookmark_list",
    "description": "Kafka PDF bookmark_list. Operación PDF bookmark_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_bookmark_add",
    "description": "Kafka PDF bookmark_add. Operación PDF bookmark_add.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "parent": {
          "description": "Parent bookmark (omit for the top level): 1-based positions from the top level, e.g. [2, 1] = the first child of the second bookmark.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "type": "array"
        },
        "position": {
          "description": "1-based position among the parent's children (default: last).",
          "minimum": 1,
          "type": "integer"
        },
        "title": {
          "minLength": 1,
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "title",
        "page"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_bookmark_rename",
    "description": "Kafka PDF bookmark_rename. Operación PDF bookmark_rename.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "path": {
          "description": "The bookmark: 1-based positions from the top level, e.g. [2, 1] = the first child of the second bookmark.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "type": "array"
        },
        "title": {
          "minLength": 1,
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path",
        "title"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_bookmark_delete",
    "description": "Kafka PDF bookmark_delete. Operación PDF bookmark_delete.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "path": {
          "description": "The bookmark: 1-based positions from the top level, e.g. [2, 1] = the first child of the second bookmark.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_bookmark_move",
    "description": "Kafka PDF bookmark_move. Operación PDF bookmark_move.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "parent": {
          "description": "New parent (omit for the top level): 1-based positions from the top level, e.g. [2, 1] = the first child of the second bookmark.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "type": "array"
        },
        "path": {
          "description": "The bookmark to move: 1-based positions from the top level, e.g. [2, 1] = the first child of the second bookmark.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "type": "array"
        },
        "position": {
          "description": "1-based position among the new parent's children, counted after the bookmark is removed (default: last).",
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_bookmark_set_page",
    "description": "Kafka PDF bookmark_set_page. Operación PDF bookmark_set_page.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "description": "The bookmark: 1-based positions from the top level, e.g. [2, 1] = the first child of the second bookmark.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path",
        "page"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_number",
    "description": "Kafka PDF page_number. Operación PDF page_number.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "from": {
          "minimum": 1,
          "type": "integer"
        },
        "prefix": {
          "type": "string"
        },
        "start": {
          "description": "Number of the first page in the range (default 1).",
          "minimum": 1,
          "type": "integer"
        },
        "style": {
          "description": "Numbering style (default decimal; none = prefix only).",
          "enum": [
            "decimal",
            "upper-roman",
            "lower-roman",
            "upper-alpha",
            "lower-alpha",
            "none"
          ],
          "type": "string"
        },
        "to": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "from",
        "to"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_fields",
    "description": "Kafka PDF form_fields. Operación PDF form_fields.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_fill",
    "description": "Kafka PDF form_fill. Operación PDF form_fill.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "values": {
          "description": "Field name → value.",
          "type": "object"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "values"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_reset",
    "description": "Kafka PDF form_reset. Operación PDF form_reset.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "fields": {
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_add_field",
    "description": "Kafka PDF form_add_field. Operación PDF form_add_field.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "caption": {
          "description": "Button label.",
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "editable": {
          "description": "Combo box accepts typed text.",
          "type": "boolean"
        },
        "export": {
          "description": "Radio button export value (default Choice1).",
          "type": "string"
        },
        "group": {
          "description": "Radio group to join.",
          "type": "string"
        },
        "multi_select": {
          "type": "boolean"
        },
        "multiline": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "options": {
          "description": "Combo box / list box items.",
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "type": {
          "enum": [
            "text",
            "date",
            "checkbox",
            "radio",
            "combo",
            "list",
            "button",
            "image",
            "signature"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "type",
        "rect"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_stamp_custom",
    "description": "Kafka PDF stamp_custom. Operación PDF stamp_custom.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "at": {
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "author": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "file_page": {
          "minimum": 1,
          "type": "integer"
        },
        "name": {
          "type": "string"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "path",
        "at"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_set_image",
    "description": "Kafka PDF form_set_image. Operación PDF form_set_image.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "type": "string"
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "field",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_set_props",
    "description": "Kafka PDF form_set_props. Operación PDF form_set_props.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "align": {
          "enum": [
            "left",
            "center",
            "right"
          ],
          "type": "string"
        },
        "appearance": {
          "description": "Appearance tab: border, fill, text_color (#RRGGBB, a name or \"none\"), width (1 thin, 2 medium, 3 thick), style (solid, dashed, beveled, inset, underline), font (helvetica, times, courier).",
          "type": "object"
        },
        "calculate": {
          "description": "Calculate tab: {\"op\": \"sum\"|\"product\"|\"average\"|\"min\"|\"max\", \"fields\": [\"a\", \"b\"]}, {\"notation\": \"Price * Qty\"} (simplified field notation), or \"none\"."
        },
        "default": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "description": "The field's current name.",
          "type": "string"
        },
        "flags": {
          "additionalProperties": {
            "type": "boolean"
          },
          "type": "object"
        },
        "font_size": {
          "minimum": 0,
          "type": "number"
        },
        "format": {
          "description": "Format tab: {\"type\": \"number\", \"decimals\": 2, \"currency\": \"$\", \"separator\": 0-4, \"negative\": 0-3}, {\"type\": \"percent\"}, {\"type\": \"date\"|\"time\", \"pattern\": \"mm/dd/yyyy\"}, {\"type\": \"zip\"|\"zip4\"|\"phone\"|\"ssn\"}, {\"type\": \"mask\", \"mask\": \"AA-9999\"}, or \"none\"."
        },
        "locked": {
          "description": "Lock the field's properties (only unlocking is accepted while locked).",
          "type": "boolean"
        },
        "max_length": {
          "minimum": 0,
          "type": "integer"
        },
        "multiline": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "options": {
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "read_only": {
          "type": "boolean"
        },
        "rect": {
          "description": "Move/resize: points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "required": {
          "type": "boolean"
        },
        "tooltip": {
          "type": "string"
        },
        "validate": {
          "description": "Validate tab: {\"min\": 0, \"max\": 100} (either may be left out) or \"none\"."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "field"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_tab_order",
    "description": "Kafka PDF form_tab_order. Operación PDF form_tab_order.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "type": "string"
        },
        "move": {
          "enum": [
            "earlier",
            "later"
          ],
          "type": "string"
        },
        "order": {
          "enum": [
            "row",
            "column",
            "structure",
            "annotations"
          ],
          "type": "string"
        },
        "pages": {
          "description": "1-based page numbers to set (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_export_data",
    "description": "Kafka PDF doc_export_data. Operación PDF doc_export_data.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "path": {
          "type": "string"
        },
        "what": {
          "enum": [
            "all",
            "comments",
            "fields"
          ],
          "type": "string"
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_import_data",
    "description": "Kafka PDF doc_import_data. Operación PDF doc_import_data.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_delete_field",
    "description": "Kafka PDF form_delete_field. Operación PDF form_delete_field.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "field"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_redact_mark",
    "description": "Kafka PDF redact_mark. Operación PDF redact_mark.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "author": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "fill": {
          "description": "#RRGGBB or a colour name.",
          "type": "string"
        },
        "find": {
          "minLength": 1,
          "type": "string"
        },
        "overlay": {
          "type": "string"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "pages": {
          "description": "1-based page numbers to search or mark (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "pattern": {
          "enum": [
            "phone",
            "email",
            "credit-card",
            "ssn",
            "date"
          ],
          "type": "string"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "whole_pages": {
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_redact_apply",
    "description": "Kafka PDF redact_apply. Operación PDF redact_apply.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers whose marks to apply (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_redact_clear",
    "description": "Kafka PDF redact_clear. Operación PDF redact_clear.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_hidden_info",
    "description": "Kafka PDF doc_hidden_info. Operación PDF doc_hidden_info.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_remove_hidden",
    "description": "Kafka PDF doc_remove_hidden. Operación PDF doc_remove_hidden.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "categories": {
          "items": {
            "enum": [
              "metadata",
              "attachments",
              "comments",
              "form-fields",
              "hidden-text",
              "hidden-layers",
              "bookmarks",
              "links-actions-scripts",
              "private-data"
            ],
            "type": "string"
          },
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_printers",
    "description": "Kafka PDF printers. Operación PDF printers.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        }
      },
      "required": [],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_print",
    "description": "Kafka PDF doc_print. Operación PDF doc_print.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "auto_rotate": {
          "type": "boolean"
        },
        "binding": {
          "enum": [
            "left",
            "right"
          ],
          "type": "string"
        },
        "booklet_subset": {
          "enum": [
            "both",
            "front",
            "back"
          ],
          "type": "string"
        },
        "border": {
          "type": "boolean"
        },
        "collate": {
          "type": "boolean"
        },
        "comments_forms": {
          "enum": [
            "document",
            "document-and-markups",
            "document-and-stamps",
            "form-fields-only"
          ],
          "type": "string"
        },
        "copies": {
          "maximum": 999,
          "minimum": 1,
          "type": "integer"
        },
        "cut_marks": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "duplex": {
          "enum": [
            "off",
            "long-edge",
            "short-edge"
          ],
          "type": "string"
        },
        "grayscale": {
          "type": "boolean"
        },
        "layout": {
          "enum": [
            "fit",
            "actual",
            "shrink",
            "custom",
            "multiple",
            "booklet",
            "poster"
          ],
          "type": "string"
        },
        "order": {
          "enum": [
            "horizontal",
            "horizontal-reversed",
            "vertical",
            "vertical-reversed"
          ],
          "type": "string"
        },
        "orientation": {
          "enum": [
            "auto",
            "portrait",
            "landscape"
          ],
          "type": "string"
        },
        "overlap": {
          "minimum": 0,
          "type": "number"
        },
        "pages": {
          "type": "string"
        },
        "paper": {
          "type": "string"
        },
        "path": {
          "type": "string"
        },
        "per_sheet": {
          "maximum": 256,
          "minimum": 1,
          "type": "integer"
        },
        "printer": {
          "type": "string"
        },
        "reverse": {
          "type": "boolean"
        },
        "scale": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "subset": {
          "enum": [
            "all",
            "odd",
            "even"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_content_list",
    "description": "Kafka PDF content_list. Operación PDF content_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_add_text",
    "description": "Kafka PDF page_add_text. Operación PDF page_add_text.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "align": {
          "enum": [
            "left",
            "center",
            "right",
            "justify"
          ],
          "type": "string"
        },
        "at": {
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "bold": {
          "type": "boolean"
        },
        "color": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "font": {
          "enum": [
            "helvetica",
            "times",
            "courier"
          ],
          "type": "string"
        },
        "italic": {
          "type": "boolean"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "size": {
          "maximum": 500,
          "minimum": 1,
          "type": "number"
        },
        "text": {
          "minLength": 1,
          "type": "string"
        },
        "width": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "text"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_add_image",
    "description": "Kafka PDF page_add_image. Operación PDF page_add_image.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "type": "string"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_content_update",
    "description": "Kafka PDF content_update. Operación PDF content_update.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "align": {
          "enum": [
            "left",
            "center",
            "right",
            "justify"
          ],
          "type": "string"
        },
        "bold": {
          "type": "boolean"
        },
        "color": {
          "type": "string"
        },
        "crop": {
          "items": {
            "maximum": 0.49,
            "minimum": 0,
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "flip_h": {
          "type": "boolean"
        },
        "flip_v": {
          "type": "boolean"
        },
        "font": {
          "enum": [
            "helvetica",
            "times",
            "courier"
          ],
          "type": "string"
        },
        "image": {
          "description": "Replace the picture with this file.",
          "type": "string"
        },
        "index": {
          "minimum": 1,
          "type": "integer"
        },
        "italic": {
          "type": "boolean"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "rotate": {
          "type": "integer"
        },
        "size": {
          "maximum": 500,
          "minimum": 1,
          "type": "number"
        },
        "text": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "index"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_content_delete",
    "description": "Kafka PDF content_delete. Operación PDF content_delete.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "index": {
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "index"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_link_list",
    "description": "Kafka PDF link_list. Operación PDF link_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_link_add",
    "description": "Kafka PDF link_add. Operación PDF link_add.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "color": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "highlight": {
          "enum": [
            "none",
            "invert",
            "outline",
            "inset"
          ],
          "type": "string"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "to_page": {
          "minimum": 1,
          "type": "integer"
        },
        "url": {
          "type": "string"
        },
        "visible": {
          "type": "boolean"
        },
        "width": {
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "rect"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_link_edit",
    "description": "Kafka PDF link_edit. Operación PDF link_edit.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "color": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "highlight": {
          "enum": [
            "none",
            "invert",
            "outline",
            "inset"
          ],
          "type": "string"
        },
        "index": {
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "to_page": {
          "minimum": 1,
          "type": "integer"
        },
        "url": {
          "type": "string"
        },
        "visible": {
          "type": "boolean"
        },
        "width": {
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "index"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_link_delete",
    "description": "Kafka PDF link_delete. Operación PDF link_delete.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "index": {
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "index"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_links_from_urls",
    "description": "Kafka PDF links_from_urls. Operación PDF links_from_urls.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_links_remove",
    "description": "Kafka PDF links_remove. Operación PDF links_remove.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_comment_list",
    "description": "Kafka PDF comment_list. Operación PDF comment_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "description": "Only this page.",
          "minimum": 1,
          "type": "integer"
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_comment_add",
    "description": "Kafka PDF comment_add. Operación PDF comment_add.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "all": {
          "description": "Mark every match of `find` on the page, not just the first.",
          "type": "boolean"
        },
        "at": {
          "description": "[x, y] in points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "author": {
          "type": "string"
        },
        "color": {
          "description": "#RRGGBB or a name: yellow, red, orange, green, blue, purple, pink, black, gray, white.",
          "type": "string"
        },
        "contents": {
          "description": "The comment text (what a text box shows).",
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "dynamic": {
          "type": "boolean"
        },
        "fill": {
          "description": "#RRGGBB or a name: yellow, red, orange, green, blue, purple, pink, black, gray, white.",
          "type": "string"
        },
        "find": {
          "description": "Text on the page to mark up (case-insensitive).",
          "type": "string"
        },
        "font_size": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "from": {
          "description": "[x, y] in points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "icon": {
          "description": "note: Comment, Note, Help, Insert, Key, NewParagraph, Paragraph; attachment: PushPin, Paperclip, Graph, Tag.",
          "type": "string"
        },
        "knee": {
          "description": "[x, y] in points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "opacity": {
          "maximum": 1,
          "minimum": 0,
          "type": "number"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "description": "attachment: the file to attach.",
          "type": "string"
        },
        "points": {
          "items": {
            "description": "[x, y] in points from the top-left of the displayed page.",
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "minItems": 2,
          "type": "array"
        },
        "quads": {
          "items": {
            "items": {
              "type": "number"
            },
            "maxItems": 8,
            "minItems": 8,
            "type": "array"
          },
          "type": "array"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "stamp": {
          "type": "string"
        },
        "strokes": {
          "items": {
            "items": {
              "description": "[x, y] in points from the top-left of the displayed page.",
              "items": {
                "type": "number"
              },
              "maxItems": 2,
              "minItems": 2,
              "type": "array"
            },
            "type": "array"
          },
          "type": "array"
        },
        "to": {
          "description": "[x, y] in points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "type": {
          "enum": [
            "note",
            "highlight",
            "underline",
            "strikeout",
            "squiggly",
            "replace",
            "rectangle",
            "oval",
            "line",
            "arrow",
            "ink",
            "textbox",
            "stamp",
            "polygon",
            "cloud",
            "polyline",
            "callout",
            "caret",
            "attachment"
          ],
          "type": "string"
        },
        "width": {
          "description": "Line width in points.",
          "minimum": 0,
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "type"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_comment_reply",
    "description": "Kafka PDF comment_reply. Operación PDF comment_reply.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "author": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "id": {
          "description": "The comment's id (from comment_list).",
          "type": "string"
        },
        "index": {
          "description": "1-based position on the page, as comment_list reports.",
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "description": "With `index`, instead of `id`.",
          "minimum": 1,
          "type": "integer"
        },
        "text": {
          "minLength": 1,
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "text"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_comment_set_status",
    "description": "Kafka PDF comment_set_status. Operación PDF comment_set_status.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "author": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "id": {
          "description": "The comment's id (from comment_list).",
          "type": "string"
        },
        "index": {
          "description": "1-based position on the page, as comment_list reports.",
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "description": "With `index`, instead of `id`.",
          "minimum": 1,
          "type": "integer"
        },
        "status": {
          "enum": [
            "none",
            "accepted",
            "rejected",
            "cancelled",
            "completed"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "status"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_sign_list",
    "description": "Kafka PDF sign_list. Operación PDF sign_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_sign_id_create",
    "description": "Kafka PDF sign_id_create. Operación PDF sign_id_create.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "country": {
          "description": "Two-letter country code.",
          "type": "string"
        },
        "email": {
          "type": "string"
        },
        "key": {
          "enum": [
            "rsa2048",
            "rsa3072",
            "rsa4096",
            "p256"
          ],
          "type": "string"
        },
        "name": {
          "minLength": 1,
          "type": "string"
        },
        "organization": {
          "type": "string"
        },
        "password": {
          "minLength": 6,
          "type": "string"
        },
        "path": {
          "description": "The .p12 file to write.",
          "type": "string"
        },
        "unit": {
          "type": "string"
        },
        "years": {
          "maximum": 50,
          "minimum": 1,
          "type": "integer"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "name",
        "password",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_sign_keychain_ids",
    "description": "Kafka PDF sign_keychain_ids. Operación PDF sign_keychain_ids.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        }
      },
      "required": [],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_sign_document",
    "description": "Kafka PDF sign_document. Operación PDF sign_document.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "certify": {
          "enum": [
            "no_changes",
            "form_fill",
            "comments"
          ],
          "type": "string"
        },
        "contact": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "type": "string"
        },
        "id": {
          "description": "Path of the digital ID (.p12 / .pfx).",
          "type": "string"
        },
        "location": {
          "type": "string"
        },
        "out": {
          "description": "Where to save the signed document.",
          "type": "string"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "password": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "description": "Optional in Writer: when absent, Writer sends one naming itself and the tool."
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        }
      },
      "required": [
        "doc",
        "id",
        "out"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_sign_trust",
    "description": "Kafka PDF sign_trust. Operación PDF sign_trust.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "clear": {
          "type": "boolean"
        },
        "password": {
          "type": "string"
        },
        "paths": {
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_comment_mark",
    "description": "Kafka PDF comment_mark. Operación PDF comment_mark.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "author": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "id": {
          "description": "The comment's id (from comment_list).",
          "type": "string"
        },
        "index": {
          "description": "1-based position on the page, as comment_list reports.",
          "minimum": 1,
          "type": "integer"
        },
        "marked": {
          "description": "Default true.",
          "type": "boolean"
        },
        "page": {
          "description": "With `index`, instead of `id`.",
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_comment_lock",
    "description": "Kafka PDF comment_lock. Operación PDF comment_lock.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "id": {
          "description": "The comment's id (from comment_list).",
          "type": "string"
        },
        "index": {
          "description": "1-based position on the page, as comment_list reports.",
          "minimum": 1,
          "type": "integer"
        },
        "locked": {
          "description": "Default true.",
          "type": "boolean"
        },
        "page": {
          "description": "With `index`, instead of `id`.",
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_comments_hide",
    "description": "Kafka PDF comments_hide. Operación PDF comments_hide.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "hidden": {
          "description": "Default true.",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_comments_summarize",
    "description": "Kafka PDF comments_summarize. Operación PDF comments_summarize.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "open": {
          "description": "Also open the result as a new document (default: only when out is omitted).",
          "type": "boolean"
        },
        "out": {
          "description": "File to write. Omit to open the result as a new unsaved document instead.",
          "type": "string"
        },
        "sort": {
          "enum": [
            "page",
            "author",
            "date",
            "type"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_comment_edit",
    "description": "Kafka PDF comment_edit. Operación PDF comment_edit.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "color": {
          "description": "#RRGGBB or a name: yellow, red, orange, green, blue, purple, pink, black, gray, white.",
          "type": "string"
        },
        "contents": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "id": {
          "description": "The comment's id (from comment_list).",
          "type": "string"
        },
        "index": {
          "description": "1-based position on the page, as comment_list reports.",
          "minimum": 1,
          "type": "integer"
        },
        "move": {
          "description": "[x, y] in points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "opacity": {
          "maximum": 1,
          "minimum": 0,
          "type": "number"
        },
        "page": {
          "description": "With `index`, instead of `id`.",
          "minimum": 1,
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "width": {
          "minimum": 0,
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_comment_delete",
    "description": "Kafka PDF comment_delete. Operación PDF comment_delete.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "id": {
          "description": "The comment's id (from comment_list).",
          "type": "string"
        },
        "index": {
          "description": "1-based position on the page, as comment_list reports.",
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "description": "With `index`, instead of `id`.",
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_protect",
    "description": "Kafka PDF doc_protect. Operación PDF doc_protect.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "accessibility": {
          "description": "Allow screen readers to read the text (default true).",
          "type": "boolean"
        },
        "changes": {
          "description": "Default none.",
          "enum": [
            "none",
            "pages",
            "fill-sign",
            "comment-fill-sign",
            "any-except-extract"
          ],
          "type": "string"
        },
        "compatibility": {
          "description": "Default aes-256 (Acrobat X and later).",
          "enum": [
            "aes-256",
            "aes-128",
            "rc4-128",
            "rc4-40"
          ],
          "type": "string"
        },
        "copy": {
          "description": "Allow copying text and images (default false).",
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "encrypt_metadata": {
          "description": "Default true.",
          "type": "boolean"
        },
        "open_password": {
          "minLength": 1,
          "type": "string"
        },
        "permissions_password": {
          "minLength": 1,
          "type": "string"
        },
        "printing": {
          "description": "Default high.",
          "enum": [
            "none",
            "low",
            "high"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_unprotect",
    "description": "Kafka PDF doc_unprotect. Operación PDF doc_unprotect.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_replace",
    "description": "Kafka PDF page_replace. Operación PDF page_replace.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "from_pages": {
          "description": "1-based page numbers of the other file, in order (default: its first pages).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "pages": {
          "description": "1-based page numbers to replace.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "path": {
          "description": "A file path (relative to --root when set).",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "pages",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_duplicate",
    "description": "Kafka PDF page_duplicate. Operación PDF page_duplicate.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers to duplicate.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "pages"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_set_box",
    "description": "Kafka PDF page_set_box. Operación PDF page_set_box.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "box": {
          "enum": [
            "crop",
            "trim",
            "bleed",
            "art",
            "media"
          ],
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "margins": {
          "items": {
            "minimum": 0,
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "pages": {
          "description": "1-based page numbers to change (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_header_footer",
    "description": "Kafka PDF doc_header_footer. Operación PDF doc_header_footer.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "color": {
          "description": "#RRGGBB or a colour name.",
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "font_size": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "footer_center": {
          "type": "string"
        },
        "footer_left": {
          "type": "string"
        },
        "footer_right": {
          "type": "string"
        },
        "header_center": {
          "type": "string"
        },
        "header_left": {
          "type": "string"
        },
        "header_right": {
          "type": "string"
        },
        "margins": {
          "description": "Top, bottom, left, right in points (default 36, 36, 72, 72).",
          "items": {
            "minimum": 0,
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "pages": {
          "description": "1-based page numbers to mark (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "replace": {
          "type": "boolean"
        },
        "start_number": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_watermark",
    "description": "Kafka PDF doc_watermark. Operación PDF doc_watermark.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "behind": {
          "type": "boolean"
        },
        "color": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "file": {
          "type": "string"
        },
        "file_page": {
          "minimum": 1,
          "type": "integer"
        },
        "font_size": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "opacity": {
          "maximum": 1,
          "minimum": 0,
          "type": "number"
        },
        "pages": {
          "description": "1-based page numbers to mark (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "replace": {
          "type": "boolean"
        },
        "rotation": {
          "type": "number"
        },
        "scale": {
          "exclusiveMinimum": 0,
          "maximum": 1,
          "type": "number"
        },
        "text": {
          "minLength": 1,
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_background",
    "description": "Kafka PDF doc_background. Operación PDF doc_background.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "color": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "file": {
          "type": "string"
        },
        "file_page": {
          "minimum": 1,
          "type": "integer"
        },
        "opacity": {
          "maximum": 1,
          "minimum": 0,
          "type": "number"
        },
        "pages": {
          "description": "1-based page numbers to fill (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "replace": {
          "type": "boolean"
        },
        "scale": {
          "exclusiveMinimum": 0,
          "maximum": 1,
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_remove_marks",
    "description": "Kafka PDF doc_remove_marks. Operación PDF doc_remove_marks.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "kind": {
          "enum": [
            "header_footer",
            "watermark",
            "background"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "kind"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_export_images",
    "description": "Kafka PDF doc_export_images. Operación PDF doc_export_images.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "dpi": {
          "maximum": 1200,
          "minimum": 18,
          "type": "number"
        },
        "folder": {
          "type": "string"
        },
        "format": {
          "enum": [
            "png",
            "jpeg",
            "tiff"
          ],
          "type": "string"
        },
        "pages": {
          "description": "1-based page numbers to export (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "quality": {
          "description": "JPEG quality (default 85).",
          "maximum": 100,
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "folder"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_accessibility_check",
    "description": "Kafka PDF accessibility_check. Operación PDF accessibility_check.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "all": {
          "description": "Include rules that are off by default (colour contrast).",
          "type": "boolean"
        },
        "categories": {
          "items": {
            "enum": [
              "document",
              "page_content",
              "forms",
              "alternate_text",
              "tables",
              "lists",
              "headings"
            ],
            "type": "string"
          },
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers for the page rules (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "rules": {
          "items": {
            "type": "string"
          },
          "type": "array"
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_accessibility_report",
    "description": "Kafka PDF accessibility_report. Operación PDF accessibility_report.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "all": {
          "type": "boolean"
        },
        "categories": {
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers for the page rules (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "path": {
          "type": "string"
        },
        "rules": {
          "items": {
            "type": "string"
          },
          "type": "array"
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_accessibility_fix",
    "description": "Kafka PDF accessibility_fix. Operación PDF accessibility_fix.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "rule": {
          "enum": [
            "primary-language",
            "title",
            "tab-order"
          ],
          "type": "string"
        },
        "value": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "rule"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_accessibility_figures",
    "description": "Kafka PDF accessibility_figures. Operación PDF accessibility_figures.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_accessibility_set_alt",
    "description": "Kafka PDF accessibility_set_alt. Operación PDF accessibility_set_alt.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "alt": {
          "type": "string"
        },
        "decorative": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "figure": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "figure"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_merge_data",
    "description": "Kafka PDF form_merge_data. Operación PDF form_merge_data.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "path": {
          "type": "string"
        },
        "paths": {
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "paths",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_js_run",
    "description": "Kafka PDF js_run. Operación PDF js_run.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "description": "Run as this button's Mouse Up event.",
          "type": "string"
        },
        "script": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "script"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_js_document_scripts",
    "description": "Kafka PDF js_document_scripts. Operación PDF js_document_scripts.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_js_set_document_script",
    "description": "Kafka PDF js_set_document_script. Operación PDF js_set_document_script.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "name": {
          "minLength": 1,
          "type": "string"
        },
        "script": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "name"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_set_script",
    "description": "Kafka PDF form_set_script. Operación PDF form_set_script.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "event": {
          "enum": [
            "keystroke",
            "format",
            "validate",
            "calculate",
            "mouse_up"
          ],
          "type": "string"
        },
        "field": {
          "type": "string"
        },
        "script": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "field",
        "event"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_export_office",
    "description": "Kafka PDF doc_export_office. Operación PDF doc_export_office.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_pdfa_verify",
    "description": "Kafka PDF pdfa_verify. Operación PDF pdfa_verify.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "level": {
          "description": "Default 2b.",
          "enum": [
            "2b",
            "3b"
          ],
          "type": "string"
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_pdfa_convert",
    "description": "Kafka PDF pdfa_convert. Operación PDF pdfa_convert.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "level": {
          "enum": [
            "2b",
            "3b"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_action_list",
    "description": "Kafka PDF action_list. Operación PDF action_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        }
      },
      "required": [],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_action_run",
    "description": "Kafka PDF action_run. Operación PDF action_run.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "action": {
          "type": "string"
        },
        "folder": {
          "type": "string"
        },
        "paths": {
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "type": "array"
        },
        "steps": {
          "items": {
            "properties": {
              "arg": {
                "type": "string"
              },
              "step": {
                "type": "string"
              }
            },
            "required": [
              "step"
            ],
            "type": "object"
          },
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "paths",
        "folder"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_compare",
    "description": "Kafka PDF doc_compare. Operación PDF doc_compare.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "limit": {
          "description": "List at most this many changes (default 500).",
          "minimum": 1,
          "type": "integer"
        },
        "other": {
          "description": "The older document (from doc_open).",
          "type": "integer"
        },
        "visual": {
          "description": "Also compare how pages look (page n with page n): regions that differ visually.",
          "type": "boolean"
        }
      },
      "required": [
        "doc",
        "other"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_compare_report",
    "description": "Kafka PDF doc_compare_report. Operación PDF doc_compare_report.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "other": {
          "type": "integer"
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "other",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_compare_mark",
    "description": "Kafka PDF doc_compare_mark. Operación PDF doc_compare_mark.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "other": {
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "other"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_detect_fields",
    "description": "Kafka PDF form_detect_fields. Operación PDF form_detect_fields.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "add": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers to look at (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_actions",
    "description": "Kafka PDF form_actions. Operación PDF form_actions.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "type": "string"
        }
      },
      "required": [
        "doc",
        "field"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_form_set_actions",
    "description": "Kafka PDF form_set_actions. Operación PDF form_set_actions.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "actions": {
          "items": {
            "properties": {
              "hide": {
                "items": {
                  "type": "string"
                },
                "type": "array"
              },
              "javascript": {
                "type": "string"
              },
              "menu": {
                "type": "string"
              },
              "page": {
                "minimum": 1,
                "type": "integer"
              },
              "reset": {
                "items": {
                  "type": "string"
                },
                "type": "array"
              },
              "show": {
                "items": {
                  "type": "string"
                },
                "type": "array"
              },
              "submit": {
                "type": "string"
              },
              "trigger": {
                "enum": [
                  "mouse_up",
                  "mouse_down",
                  "mouse_enter",
                  "mouse_exit",
                  "on_focus",
                  "on_blur"
                ],
                "type": "string"
              },
              "url": {
                "type": "string"
              }
            },
            "required": [
              "trigger"
            ],
            "type": "object"
          },
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "field",
        "actions"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_js_enabled",
    "description": "Kafka PDF js_enabled. Operación PDF js_enabled.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "enabled": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_ocr_recognize",
    "description": "Kafka PDF ocr_recognize. Operación PDF ocr_recognize.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "dpi": {
          "description": "Resolution pages are read at (default 300; a scanned page is read at most at its own resolution).",
          "maximum": 600,
          "minimum": 72,
          "type": "number"
        },
        "language": {
          "description": "Document language (default en).",
          "enum": [
            "en"
          ],
          "type": "string"
        },
        "pages": {
          "description": "1-based page numbers to recognise (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "skip_text_pages": {
          "description": "Leave pages that already contain text alone (default true).",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_ocr_recognize_files",
    "description": "Kafka PDF ocr_recognize_files. Operación PDF ocr_recognize_files.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "dpi": {
          "maximum": 600,
          "minimum": 72,
          "type": "number"
        },
        "folder": {
          "type": "string"
        },
        "language": {
          "enum": [
            "en"
          ],
          "type": "string"
        },
        "paths": {
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "paths",
        "folder"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_ocr_status",
    "description": "Kafka PDF ocr_status. Operación PDF ocr_status.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        }
      },
      "required": [],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_export_all_images",
    "description": "Kafka PDF doc_export_all_images. Operación PDF doc_export_all_images.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "folder": {
          "type": "string"
        },
        "min_size": {
          "description": "Skip images smaller than this many pixels on their shorter side (default 0).",
          "minimum": 0,
          "type": "integer"
        },
        "pages": {
          "description": "1-based page numbers whose images to export (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "folder"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_export_text",
    "description": "Kafka PDF doc_export_text. Operación PDF doc_export_text.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers to export (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_fill_sign_add",
    "description": "Kafka PDF fill_sign_add. Operación PDF fill_sign_add.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "at": {
          "description": "[x, y] in points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "author": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "text": {
          "minLength": 1,
          "type": "string"
        },
        "type": {
          "enum": [
            "text",
            "check",
            "cross",
            "dot",
            "line",
            "date",
            "signature",
            "initials"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "type",
        "at"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_create",
    "description": "Kafka PDF doc_create. Operación PDF doc_create.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "from": {
          "enum": [
            "blank",
            "images",
            "text"
          ],
          "type": "string"
        },
        "height": {
          "minimum": 3,
          "type": "number"
        },
        "name": {
          "description": "Name for the new document (default derived from the source).",
          "type": "string"
        },
        "pages": {
          "maximum": 10000,
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "type": "string"
        },
        "paths": {
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "type": "array"
        },
        "text": {
          "type": "string"
        },
        "width": {
          "minimum": 3,
          "type": "number"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "from"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_reduce",
    "description": "Kafka PDF doc_reduce. Operación PDF doc_reduce.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_initial_view",
    "description": "Kafka PDF doc_initial_view. Operación PDF doc_initial_view.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "binding": {
          "enum": [
            "left",
            "right"
          ],
          "type": "string"
        },
        "center_window": {
          "type": "boolean"
        },
        "display_title": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "fit_window": {
          "type": "boolean"
        },
        "full_screen": {
          "type": "boolean"
        },
        "hide_menubar": {
          "type": "boolean"
        },
        "hide_toolbar": {
          "type": "boolean"
        },
        "hide_window_ui": {
          "type": "boolean"
        },
        "language": {
          "type": "string"
        },
        "layout": {
          "enum": [
            "default",
            "single",
            "continuous",
            "two_up",
            "two_up_continuous",
            "two_up_cover",
            "two_up_continuous_cover"
          ],
          "type": "string"
        },
        "magnification": {},
        "navigation": {
          "enum": [
            "page",
            "bookmarks",
            "pages",
            "attachments",
            "layers"
          ],
          "type": "string"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_audit_space",
    "description": "Kafka PDF doc_audit_space. Operación PDF doc_audit_space.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_text_lines",
    "description": "Kafka PDF text_lines. Operación PDF text_lines.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        }
      },
      "required": [
        "doc",
        "page"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_page_images",
    "description": "Kafka PDF page_images. Operación PDF page_images.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        }
      },
      "required": [
        "doc",
        "page"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_image_edit",
    "description": "Kafka PDF image_edit. Operación PDF image_edit.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "action": {
          "enum": [
            "move",
            "rotate",
            "flip_horizontal",
            "flip_vertical",
            "replace",
            "delete"
          ],
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "image": {
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "type": "string"
        },
        "quarters": {
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "image",
        "action"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_image_save",
    "description": "Kafka PDF image_save. Operación PDF image_save.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "image": {
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "type": "string"
        }
      },
      "required": [
        "doc",
        "page",
        "image",
        "path"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_text_paragraphs",
    "description": "Kafka PDF text_paragraphs. Operación PDF text_paragraphs.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        }
      },
      "required": [
        "doc",
        "page"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_text_edit",
    "description": "Kafka PDF text_edit. Operación PDF text_edit.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "align": {
          "enum": [
            "left",
            "center",
            "right",
            "justify"
          ],
          "type": "string"
        },
        "bold": {
          "type": "boolean"
        },
        "char_spacing": {
          "description": "Points.",
          "type": "number"
        },
        "color": {
          "description": "#rrggbb",
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "dx": {
          "description": "Paragraph only: move right by this many points (negative: left).",
          "type": "number"
        },
        "dy": {
          "description": "Paragraph only: move up by this many points (negative: down).",
          "type": "number"
        },
        "font": {
          "enum": [
            "helvetica",
            "times",
            "courier"
          ],
          "type": "string"
        },
        "italic": {
          "type": "boolean"
        },
        "line": {
          "minimum": 1,
          "type": "integer"
        },
        "line_spacing": {
          "description": "Multiple of the font size (1.2 is ordinary).",
          "type": "number"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "paragraph": {
          "minimum": 1,
          "type": "integer"
        },
        "scale": {
          "description": "Horizontal scale in percent.",
          "type": "number"
        },
        "size": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "text": {
          "type": "string"
        },
        "underline": {
          "type": "boolean"
        },
        "width": {
          "description": "Paragraph only: rewrap to this width in points (dragging the box's edge).",
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_revisions",
    "description": "Kafka PDF doc_revisions. Operación PDF doc_revisions.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_open_revision",
    "description": "Kafka PDF doc_open_revision. Operación PDF doc_open_revision.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "revision": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "revision"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_optimize",
    "description": "Kafka PDF doc_optimize. Operación PDF doc_optimize.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "color": {
          "type": "object"
        },
        "discard": {
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "discard_alternate_images": {
          "type": "boolean"
        },
        "discard_print_settings": {
          "type": "boolean"
        },
        "discard_tags": {
          "type": "boolean"
        },
        "discard_thumbnails": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "flate_unencoded": {
          "type": "boolean"
        },
        "gray": {
          "type": "object"
        },
        "path": {
          "type": "string"
        },
        "remove_invalid_links": {
          "type": "boolean"
        },
        "remove_unreferenced_dests": {
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_doc_flatten",
    "description": "Kafka PDF doc_flatten. Operación PDF doc_flatten.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "comments": {
          "description": "Default true.",
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "fields": {
          "description": "Default true.",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_edit_undo",
    "description": "Kafka PDF edit_undo. Operación PDF edit_undo.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_edit_redo",
    "description": "Kafka PDF edit_redo. Operación PDF edit_redo.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_command_list",
    "description": "Kafka PDF command_list. Operación PDF command_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_workflow",
    "description": "Edit a filed PDF in one saved workflow. Editar párrafos y páginas de un PDF.\nUse an existing Kafka PDF id (d_…) or revision (pc_…). actions is an ordered list of {tool, arguments}. The source is copied, edits are saved as a new PDF, and an artifact receipt links it to the document. Original files are preserved.\nSinónimos: editar texto de un PDF, cambiar párrafo, insertar páginas, girar páginas, componer documento",
    "schema": {
      "type": "object",
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$"
        },
        "actions": {
          "type": "array",
          "minItems": 1,
          "maxItems": 20,
          "items": {
            "type": "object",
            "properties": {
              "tool": {
                "type": "string"
              },
              "arguments": {
                "type": "object"
              }
            },
            "required": [
              "tool",
              "arguments"
            ],
            "additionalProperties": false
          }
        },
        "confirm": {
          "type": "boolean",
          "description": "Required for destructive actions."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "actions"
      ],
      "additionalProperties": false
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_status",
    "description": "Owned PDF engine and live operation discovery. Motor PDF incorporado y operaciones.\nKafka builds and runs its own PDF worker from incorporated source. Historical CLI paths are preserved as data and ignored for execution.\nSinónimos: motor PDF editable local",
    "schema": {
      "type": "object",
      "properties": {
        "discover": {
          "type": "boolean",
          "default": true
        }
      },
      "additionalProperties": false
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_artifacts",
    "description": "List PDF revisions and receipt hashes linked to a Kafka document. Ver revisiones PDF.\nPass doc=d_… or pc_…; omit doc to list the 100 newest receipts.\nSinónimos: revisiones de PDF, recibos de edición",
    "schema": {
      "type": "object",
      "properties": {
        "doc": {
          "type": "string"
        }
      },
      "additionalProperties": false
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "printcraft_catalog",
    "description": "Inspect all 123 owned PDF operation schemas. Consultar catálogo del motor PDF.\nReturns the JSON schemas used by API, UI and MCP dispatch. The historical printcraft_* names remain aliases.\nSinónimos: descubrir herramientas PDF, schemas PDF",
    "schema": {
      "type": "object",
      "properties": {},
      "additionalProperties": false
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_open",
    "description": "Kafka PDF doc_open. Operación PDF doc_open.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "password": {
          "description": "User or owner password for encrypted files.",
          "type": "string"
        },
        "path": {
          "type": "string",
          "description": "Absolute path to a PDF, or use doc for a filed Kafka document."
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_list",
    "description": "Kafka PDF doc_list. Operación PDF doc_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        }
      },
      "required": [],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_info",
    "description": "Kafka PDF doc_info. Operación PDF doc_info.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_close",
    "description": "Kafka PDF doc_close. Operación PDF doc_close.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "discard_changes": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_save",
    "description": "Kafka PDF doc_save. Operación PDF doc_save.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "full": {
          "description": "Force a full rewrite (or, with false, an incremental update).",
          "type": "boolean"
        },
        "path": {
          "description": "Save as this file. Omit to save in place.",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_set_info",
    "description": "Kafka PDF doc_set_info. Operación PDF doc_set_info.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "key": {
          "type": "string"
        },
        "value": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "key",
        "value"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_render",
    "description": "Kafka PDF page_render. Operación PDF page_render.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "dpi": {
          "maximum": 600,
          "minimum": 1,
          "type": "number"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        }
      },
      "required": [
        "doc",
        "page"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_text_extract",
    "description": "Kafka PDF text_extract. Operación PDF text_extract.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers to extract (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_text_find",
    "description": "Kafka PDF text_find. Operación PDF text_find.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "limit": {
          "description": "Maximum matches (default 500).",
          "minimum": 1,
          "type": "integer"
        },
        "query": {
          "minLength": 1,
          "type": "string"
        }
      },
      "required": [
        "doc",
        "query"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_rotate",
    "description": "Kafka PDF page_rotate. Operación PDF page_rotate.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "degrees": {
          "type": "integer"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "orientation": {
          "enum": [
            "all",
            "landscape",
            "portrait"
          ],
          "type": "string"
        },
        "pages": {
          "description": "1-based page numbers to rotate (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "subset": {
          "enum": [
            "all",
            "even",
            "odd"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "degrees"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_delete",
    "description": "Kafka PDF page_delete. Operación PDF page_delete.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers to delete.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "pages"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_move",
    "description": "Kafka PDF page_move. Operación PDF page_move.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers to move.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "to": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "pages",
        "to"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_insert_blank",
    "description": "Kafka PDF page_insert_blank. Operación PDF page_insert_blank.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "at": {
          "minimum": 1,
          "type": "integer"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "height": {
          "description": "Points.",
          "type": "number"
        },
        "width": {
          "description": "Points.",
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "at"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_insert_file",
    "description": "Kafka PDF page_insert_file. Operación PDF page_insert_file.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "at": {
          "minimum": 1,
          "type": "integer"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers of the source file (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path",
        "at"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_extract",
    "description": "Kafka PDF page_extract. Operación PDF page_extract.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "delete": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "open": {
          "description": "Also open the result as a new document (default: only when out is omitted).",
          "type": "boolean"
        },
        "out": {
          "description": "File to write. Omit to open the result as a new unsaved document instead.",
          "type": "string"
        },
        "out_dir": {
          "type": "string"
        },
        "pages": {
          "description": "1-based page numbers to extract.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "separate": {
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "pages"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_combine",
    "description": "Kafka PDF doc_combine. Operación PDF doc_combine.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "open": {
          "description": "Also open the result as a new document (default: only when out is omitted).",
          "type": "boolean"
        },
        "out": {
          "description": "File to write. Omit to open the result as a new unsaved document instead.",
          "type": "string"
        },
        "pages": {
          "items": {
            "type": [
              "string",
              "null"
            ]
          },
          "type": "array"
        },
        "paths": {
          "items": {
            "type": "string"
          },
          "minItems": 2,
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "paths"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_split",
    "description": "Kafka PDF doc_split. Operación PDF doc_split.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "before": {
          "description": "1-based page numbers that start a new part.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "bookmarks": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "every": {
          "minimum": 1,
          "type": "integer"
        },
        "max_mb": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "out_dir": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "out_dir"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_bookmark_list",
    "description": "Kafka PDF bookmark_list. Operación PDF bookmark_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_bookmark_add",
    "description": "Kafka PDF bookmark_add. Operación PDF bookmark_add.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "parent": {
          "description": "Parent bookmark (omit for the top level): 1-based positions from the top level, e.g. [2, 1] = the first child of the second bookmark.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "type": "array"
        },
        "position": {
          "description": "1-based position among the parent's children (default: last).",
          "minimum": 1,
          "type": "integer"
        },
        "title": {
          "minLength": 1,
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "title",
        "page"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_bookmark_rename",
    "description": "Kafka PDF bookmark_rename. Operación PDF bookmark_rename.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "path": {
          "description": "The bookmark: 1-based positions from the top level, e.g. [2, 1] = the first child of the second bookmark.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "type": "array"
        },
        "title": {
          "minLength": 1,
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path",
        "title"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_bookmark_delete",
    "description": "Kafka PDF bookmark_delete. Operación PDF bookmark_delete.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "path": {
          "description": "The bookmark: 1-based positions from the top level, e.g. [2, 1] = the first child of the second bookmark.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_bookmark_move",
    "description": "Kafka PDF bookmark_move. Operación PDF bookmark_move.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "parent": {
          "description": "New parent (omit for the top level): 1-based positions from the top level, e.g. [2, 1] = the first child of the second bookmark.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "type": "array"
        },
        "path": {
          "description": "The bookmark to move: 1-based positions from the top level, e.g. [2, 1] = the first child of the second bookmark.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "type": "array"
        },
        "position": {
          "description": "1-based position among the new parent's children, counted after the bookmark is removed (default: last).",
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_bookmark_set_page",
    "description": "Kafka PDF bookmark_set_page. Operación PDF bookmark_set_page.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "description": "The bookmark: 1-based positions from the top level, e.g. [2, 1] = the first child of the second bookmark.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path",
        "page"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_number",
    "description": "Kafka PDF page_number. Operación PDF page_number.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "from": {
          "minimum": 1,
          "type": "integer"
        },
        "prefix": {
          "type": "string"
        },
        "start": {
          "description": "Number of the first page in the range (default 1).",
          "minimum": 1,
          "type": "integer"
        },
        "style": {
          "description": "Numbering style (default decimal; none = prefix only).",
          "enum": [
            "decimal",
            "upper-roman",
            "lower-roman",
            "upper-alpha",
            "lower-alpha",
            "none"
          ],
          "type": "string"
        },
        "to": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "from",
        "to"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_fields",
    "description": "Kafka PDF form_fields. Operación PDF form_fields.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_fill",
    "description": "Kafka PDF form_fill. Operación PDF form_fill.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "values": {
          "description": "Field name → value.",
          "type": "object"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "values"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_reset",
    "description": "Kafka PDF form_reset. Operación PDF form_reset.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "fields": {
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_add_field",
    "description": "Kafka PDF form_add_field. Operación PDF form_add_field.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "caption": {
          "description": "Button label.",
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "editable": {
          "description": "Combo box accepts typed text.",
          "type": "boolean"
        },
        "export": {
          "description": "Radio button export value (default Choice1).",
          "type": "string"
        },
        "group": {
          "description": "Radio group to join.",
          "type": "string"
        },
        "multi_select": {
          "type": "boolean"
        },
        "multiline": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "options": {
          "description": "Combo box / list box items.",
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "type": {
          "enum": [
            "text",
            "date",
            "checkbox",
            "radio",
            "combo",
            "list",
            "button",
            "image",
            "signature"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "type",
        "rect"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_stamp_custom",
    "description": "Kafka PDF stamp_custom. Operación PDF stamp_custom.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "at": {
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "author": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "file_page": {
          "minimum": 1,
          "type": "integer"
        },
        "name": {
          "type": "string"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "path",
        "at"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_set_image",
    "description": "Kafka PDF form_set_image. Operación PDF form_set_image.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "type": "string"
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "field",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_set_props",
    "description": "Kafka PDF form_set_props. Operación PDF form_set_props.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "align": {
          "enum": [
            "left",
            "center",
            "right"
          ],
          "type": "string"
        },
        "appearance": {
          "description": "Appearance tab: border, fill, text_color (#RRGGBB, a name or \"none\"), width (1 thin, 2 medium, 3 thick), style (solid, dashed, beveled, inset, underline), font (helvetica, times, courier).",
          "type": "object"
        },
        "calculate": {
          "description": "Calculate tab: {\"op\": \"sum\"|\"product\"|\"average\"|\"min\"|\"max\", \"fields\": [\"a\", \"b\"]}, {\"notation\": \"Price * Qty\"} (simplified field notation), or \"none\"."
        },
        "default": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "description": "The field's current name.",
          "type": "string"
        },
        "flags": {
          "additionalProperties": {
            "type": "boolean"
          },
          "type": "object"
        },
        "font_size": {
          "minimum": 0,
          "type": "number"
        },
        "format": {
          "description": "Format tab: {\"type\": \"number\", \"decimals\": 2, \"currency\": \"$\", \"separator\": 0-4, \"negative\": 0-3}, {\"type\": \"percent\"}, {\"type\": \"date\"|\"time\", \"pattern\": \"mm/dd/yyyy\"}, {\"type\": \"zip\"|\"zip4\"|\"phone\"|\"ssn\"}, {\"type\": \"mask\", \"mask\": \"AA-9999\"}, or \"none\"."
        },
        "locked": {
          "description": "Lock the field's properties (only unlocking is accepted while locked).",
          "type": "boolean"
        },
        "max_length": {
          "minimum": 0,
          "type": "integer"
        },
        "multiline": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "options": {
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "read_only": {
          "type": "boolean"
        },
        "rect": {
          "description": "Move/resize: points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "required": {
          "type": "boolean"
        },
        "tooltip": {
          "type": "string"
        },
        "validate": {
          "description": "Validate tab: {\"min\": 0, \"max\": 100} (either may be left out) or \"none\"."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "field"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_tab_order",
    "description": "Kafka PDF form_tab_order. Operación PDF form_tab_order.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "type": "string"
        },
        "move": {
          "enum": [
            "earlier",
            "later"
          ],
          "type": "string"
        },
        "order": {
          "enum": [
            "row",
            "column",
            "structure",
            "annotations"
          ],
          "type": "string"
        },
        "pages": {
          "description": "1-based page numbers to set (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_export_data",
    "description": "Kafka PDF doc_export_data. Operación PDF doc_export_data.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "path": {
          "type": "string"
        },
        "what": {
          "enum": [
            "all",
            "comments",
            "fields"
          ],
          "type": "string"
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_import_data",
    "description": "Kafka PDF doc_import_data. Operación PDF doc_import_data.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_delete_field",
    "description": "Kafka PDF form_delete_field. Operación PDF form_delete_field.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "field"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_redact_mark",
    "description": "Kafka PDF redact_mark. Operación PDF redact_mark.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "author": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "fill": {
          "description": "#RRGGBB or a colour name.",
          "type": "string"
        },
        "find": {
          "minLength": 1,
          "type": "string"
        },
        "overlay": {
          "type": "string"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "pages": {
          "description": "1-based page numbers to search or mark (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "pattern": {
          "enum": [
            "phone",
            "email",
            "credit-card",
            "ssn",
            "date"
          ],
          "type": "string"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "whole_pages": {
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_redact_apply",
    "description": "Kafka PDF redact_apply. Operación PDF redact_apply.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers whose marks to apply (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_redact_clear",
    "description": "Kafka PDF redact_clear. Operación PDF redact_clear.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_hidden_info",
    "description": "Kafka PDF doc_hidden_info. Operación PDF doc_hidden_info.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_remove_hidden",
    "description": "Kafka PDF doc_remove_hidden. Operación PDF doc_remove_hidden.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "categories": {
          "items": {
            "enum": [
              "metadata",
              "attachments",
              "comments",
              "form-fields",
              "hidden-text",
              "hidden-layers",
              "bookmarks",
              "links-actions-scripts",
              "private-data"
            ],
            "type": "string"
          },
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_printers",
    "description": "Kafka PDF printers. Operación PDF printers.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        }
      },
      "required": [],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_print",
    "description": "Kafka PDF doc_print. Operación PDF doc_print.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "auto_rotate": {
          "type": "boolean"
        },
        "binding": {
          "enum": [
            "left",
            "right"
          ],
          "type": "string"
        },
        "booklet_subset": {
          "enum": [
            "both",
            "front",
            "back"
          ],
          "type": "string"
        },
        "border": {
          "type": "boolean"
        },
        "collate": {
          "type": "boolean"
        },
        "comments_forms": {
          "enum": [
            "document",
            "document-and-markups",
            "document-and-stamps",
            "form-fields-only"
          ],
          "type": "string"
        },
        "copies": {
          "maximum": 999,
          "minimum": 1,
          "type": "integer"
        },
        "cut_marks": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "duplex": {
          "enum": [
            "off",
            "long-edge",
            "short-edge"
          ],
          "type": "string"
        },
        "grayscale": {
          "type": "boolean"
        },
        "layout": {
          "enum": [
            "fit",
            "actual",
            "shrink",
            "custom",
            "multiple",
            "booklet",
            "poster"
          ],
          "type": "string"
        },
        "order": {
          "enum": [
            "horizontal",
            "horizontal-reversed",
            "vertical",
            "vertical-reversed"
          ],
          "type": "string"
        },
        "orientation": {
          "enum": [
            "auto",
            "portrait",
            "landscape"
          ],
          "type": "string"
        },
        "overlap": {
          "minimum": 0,
          "type": "number"
        },
        "pages": {
          "type": "string"
        },
        "paper": {
          "type": "string"
        },
        "path": {
          "type": "string"
        },
        "per_sheet": {
          "maximum": 256,
          "minimum": 1,
          "type": "integer"
        },
        "printer": {
          "type": "string"
        },
        "reverse": {
          "type": "boolean"
        },
        "scale": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "subset": {
          "enum": [
            "all",
            "odd",
            "even"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_content_list",
    "description": "Kafka PDF content_list. Operación PDF content_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_add_text",
    "description": "Kafka PDF page_add_text. Operación PDF page_add_text.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "align": {
          "enum": [
            "left",
            "center",
            "right",
            "justify"
          ],
          "type": "string"
        },
        "at": {
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "bold": {
          "type": "boolean"
        },
        "color": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "font": {
          "enum": [
            "helvetica",
            "times",
            "courier"
          ],
          "type": "string"
        },
        "italic": {
          "type": "boolean"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "size": {
          "maximum": 500,
          "minimum": 1,
          "type": "number"
        },
        "text": {
          "minLength": 1,
          "type": "string"
        },
        "width": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "text"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_add_image",
    "description": "Kafka PDF page_add_image. Operación PDF page_add_image.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "type": "string"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_content_update",
    "description": "Kafka PDF content_update. Operación PDF content_update.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "align": {
          "enum": [
            "left",
            "center",
            "right",
            "justify"
          ],
          "type": "string"
        },
        "bold": {
          "type": "boolean"
        },
        "color": {
          "type": "string"
        },
        "crop": {
          "items": {
            "maximum": 0.49,
            "minimum": 0,
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "flip_h": {
          "type": "boolean"
        },
        "flip_v": {
          "type": "boolean"
        },
        "font": {
          "enum": [
            "helvetica",
            "times",
            "courier"
          ],
          "type": "string"
        },
        "image": {
          "description": "Replace the picture with this file.",
          "type": "string"
        },
        "index": {
          "minimum": 1,
          "type": "integer"
        },
        "italic": {
          "type": "boolean"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "rotate": {
          "type": "integer"
        },
        "size": {
          "maximum": 500,
          "minimum": 1,
          "type": "number"
        },
        "text": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "index"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_content_delete",
    "description": "Kafka PDF content_delete. Operación PDF content_delete.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "index": {
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "index"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_link_list",
    "description": "Kafka PDF link_list. Operación PDF link_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_link_add",
    "description": "Kafka PDF link_add. Operación PDF link_add.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "color": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "highlight": {
          "enum": [
            "none",
            "invert",
            "outline",
            "inset"
          ],
          "type": "string"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "to_page": {
          "minimum": 1,
          "type": "integer"
        },
        "url": {
          "type": "string"
        },
        "visible": {
          "type": "boolean"
        },
        "width": {
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "rect"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_link_edit",
    "description": "Kafka PDF link_edit. Operación PDF link_edit.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "color": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "highlight": {
          "enum": [
            "none",
            "invert",
            "outline",
            "inset"
          ],
          "type": "string"
        },
        "index": {
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "to_page": {
          "minimum": 1,
          "type": "integer"
        },
        "url": {
          "type": "string"
        },
        "visible": {
          "type": "boolean"
        },
        "width": {
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "index"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_link_delete",
    "description": "Kafka PDF link_delete. Operación PDF link_delete.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "index": {
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "index"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_links_from_urls",
    "description": "Kafka PDF links_from_urls. Operación PDF links_from_urls.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_links_remove",
    "description": "Kafka PDF links_remove. Operación PDF links_remove.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_comment_list",
    "description": "Kafka PDF comment_list. Operación PDF comment_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "description": "Only this page.",
          "minimum": 1,
          "type": "integer"
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_comment_add",
    "description": "Kafka PDF comment_add. Operación PDF comment_add.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "all": {
          "description": "Mark every match of `find` on the page, not just the first.",
          "type": "boolean"
        },
        "at": {
          "description": "[x, y] in points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "author": {
          "type": "string"
        },
        "color": {
          "description": "#RRGGBB or a name: yellow, red, orange, green, blue, purple, pink, black, gray, white.",
          "type": "string"
        },
        "contents": {
          "description": "The comment text (what a text box shows).",
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "dynamic": {
          "type": "boolean"
        },
        "fill": {
          "description": "#RRGGBB or a name: yellow, red, orange, green, blue, purple, pink, black, gray, white.",
          "type": "string"
        },
        "find": {
          "description": "Text on the page to mark up (case-insensitive).",
          "type": "string"
        },
        "font_size": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "from": {
          "description": "[x, y] in points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "icon": {
          "description": "note: Comment, Note, Help, Insert, Key, NewParagraph, Paragraph; attachment: PushPin, Paperclip, Graph, Tag.",
          "type": "string"
        },
        "knee": {
          "description": "[x, y] in points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "opacity": {
          "maximum": 1,
          "minimum": 0,
          "type": "number"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "description": "attachment: the file to attach.",
          "type": "string"
        },
        "points": {
          "items": {
            "description": "[x, y] in points from the top-left of the displayed page.",
            "items": {
              "type": "number"
            },
            "maxItems": 2,
            "minItems": 2,
            "type": "array"
          },
          "minItems": 2,
          "type": "array"
        },
        "quads": {
          "items": {
            "items": {
              "type": "number"
            },
            "maxItems": 8,
            "minItems": 8,
            "type": "array"
          },
          "type": "array"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "stamp": {
          "type": "string"
        },
        "strokes": {
          "items": {
            "items": {
              "description": "[x, y] in points from the top-left of the displayed page.",
              "items": {
                "type": "number"
              },
              "maxItems": 2,
              "minItems": 2,
              "type": "array"
            },
            "type": "array"
          },
          "type": "array"
        },
        "to": {
          "description": "[x, y] in points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "type": {
          "enum": [
            "note",
            "highlight",
            "underline",
            "strikeout",
            "squiggly",
            "replace",
            "rectangle",
            "oval",
            "line",
            "arrow",
            "ink",
            "textbox",
            "stamp",
            "polygon",
            "cloud",
            "polyline",
            "callout",
            "caret",
            "attachment"
          ],
          "type": "string"
        },
        "width": {
          "description": "Line width in points.",
          "minimum": 0,
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "type"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_comment_reply",
    "description": "Kafka PDF comment_reply. Operación PDF comment_reply.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "author": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "id": {
          "description": "The comment's id (from comment_list).",
          "type": "string"
        },
        "index": {
          "description": "1-based position on the page, as comment_list reports.",
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "description": "With `index`, instead of `id`.",
          "minimum": 1,
          "type": "integer"
        },
        "text": {
          "minLength": 1,
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "text"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_comment_set_status",
    "description": "Kafka PDF comment_set_status. Operación PDF comment_set_status.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "author": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "id": {
          "description": "The comment's id (from comment_list).",
          "type": "string"
        },
        "index": {
          "description": "1-based position on the page, as comment_list reports.",
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "description": "With `index`, instead of `id`.",
          "minimum": 1,
          "type": "integer"
        },
        "status": {
          "enum": [
            "none",
            "accepted",
            "rejected",
            "cancelled",
            "completed"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "status"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_sign_list",
    "description": "Kafka PDF sign_list. Operación PDF sign_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_sign_id_create",
    "description": "Kafka PDF sign_id_create. Operación PDF sign_id_create.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "country": {
          "description": "Two-letter country code.",
          "type": "string"
        },
        "email": {
          "type": "string"
        },
        "key": {
          "enum": [
            "rsa2048",
            "rsa3072",
            "rsa4096",
            "p256"
          ],
          "type": "string"
        },
        "name": {
          "minLength": 1,
          "type": "string"
        },
        "organization": {
          "type": "string"
        },
        "password": {
          "minLength": 6,
          "type": "string"
        },
        "path": {
          "description": "The .p12 file to write.",
          "type": "string"
        },
        "unit": {
          "type": "string"
        },
        "years": {
          "maximum": 50,
          "minimum": 1,
          "type": "integer"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "name",
        "password",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_sign_keychain_ids",
    "description": "Kafka PDF sign_keychain_ids. Operación PDF sign_keychain_ids.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        }
      },
      "required": [],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_sign_document",
    "description": "Kafka PDF sign_document. Operación PDF sign_document.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "certify": {
          "enum": [
            "no_changes",
            "form_fill",
            "comments"
          ],
          "type": "string"
        },
        "contact": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "type": "string"
        },
        "id": {
          "description": "Path of the digital ID (.p12 / .pfx).",
          "type": "string"
        },
        "location": {
          "type": "string"
        },
        "out": {
          "description": "Where to save the signed document.",
          "type": "string"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "password": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "description": "Optional in Writer: when absent, Writer sends one naming itself and the tool."
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        }
      },
      "required": [
        "doc",
        "id",
        "out"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_sign_trust",
    "description": "Kafka PDF sign_trust. Operación PDF sign_trust.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "clear": {
          "type": "boolean"
        },
        "password": {
          "type": "string"
        },
        "paths": {
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_comment_mark",
    "description": "Kafka PDF comment_mark. Operación PDF comment_mark.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "author": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "id": {
          "description": "The comment's id (from comment_list).",
          "type": "string"
        },
        "index": {
          "description": "1-based position on the page, as comment_list reports.",
          "minimum": 1,
          "type": "integer"
        },
        "marked": {
          "description": "Default true.",
          "type": "boolean"
        },
        "page": {
          "description": "With `index`, instead of `id`.",
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_comment_lock",
    "description": "Kafka PDF comment_lock. Operación PDF comment_lock.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "id": {
          "description": "The comment's id (from comment_list).",
          "type": "string"
        },
        "index": {
          "description": "1-based position on the page, as comment_list reports.",
          "minimum": 1,
          "type": "integer"
        },
        "locked": {
          "description": "Default true.",
          "type": "boolean"
        },
        "page": {
          "description": "With `index`, instead of `id`.",
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_comments_hide",
    "description": "Kafka PDF comments_hide. Operación PDF comments_hide.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "hidden": {
          "description": "Default true.",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_comments_summarize",
    "description": "Kafka PDF comments_summarize. Operación PDF comments_summarize.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "open": {
          "description": "Also open the result as a new document (default: only when out is omitted).",
          "type": "boolean"
        },
        "out": {
          "description": "File to write. Omit to open the result as a new unsaved document instead.",
          "type": "string"
        },
        "sort": {
          "enum": [
            "page",
            "author",
            "date",
            "type"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_comment_edit",
    "description": "Kafka PDF comment_edit. Operación PDF comment_edit.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "color": {
          "description": "#RRGGBB or a name: yellow, red, orange, green, blue, purple, pink, black, gray, white.",
          "type": "string"
        },
        "contents": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "id": {
          "description": "The comment's id (from comment_list).",
          "type": "string"
        },
        "index": {
          "description": "1-based position on the page, as comment_list reports.",
          "minimum": 1,
          "type": "integer"
        },
        "move": {
          "description": "[x, y] in points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "opacity": {
          "maximum": 1,
          "minimum": 0,
          "type": "number"
        },
        "page": {
          "description": "With `index`, instead of `id`.",
          "minimum": 1,
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "width": {
          "minimum": 0,
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_comment_delete",
    "description": "Kafka PDF comment_delete. Operación PDF comment_delete.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "id": {
          "description": "The comment's id (from comment_list).",
          "type": "string"
        },
        "index": {
          "description": "1-based position on the page, as comment_list reports.",
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "description": "With `index`, instead of `id`.",
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_protect",
    "description": "Kafka PDF doc_protect. Operación PDF doc_protect.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "accessibility": {
          "description": "Allow screen readers to read the text (default true).",
          "type": "boolean"
        },
        "changes": {
          "description": "Default none.",
          "enum": [
            "none",
            "pages",
            "fill-sign",
            "comment-fill-sign",
            "any-except-extract"
          ],
          "type": "string"
        },
        "compatibility": {
          "description": "Default aes-256 (Acrobat X and later).",
          "enum": [
            "aes-256",
            "aes-128",
            "rc4-128",
            "rc4-40"
          ],
          "type": "string"
        },
        "copy": {
          "description": "Allow copying text and images (default false).",
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "encrypt_metadata": {
          "description": "Default true.",
          "type": "boolean"
        },
        "open_password": {
          "minLength": 1,
          "type": "string"
        },
        "permissions_password": {
          "minLength": 1,
          "type": "string"
        },
        "printing": {
          "description": "Default high.",
          "enum": [
            "none",
            "low",
            "high"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_unprotect",
    "description": "Kafka PDF doc_unprotect. Operación PDF doc_unprotect.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_replace",
    "description": "Kafka PDF page_replace. Operación PDF page_replace.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "from_pages": {
          "description": "1-based page numbers of the other file, in order (default: its first pages).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "pages": {
          "description": "1-based page numbers to replace.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "path": {
          "description": "A file path (relative to --root when set).",
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "pages",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_duplicate",
    "description": "Kafka PDF page_duplicate. Operación PDF page_duplicate.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers to duplicate.",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "pages"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_set_box",
    "description": "Kafka PDF page_set_box. Operación PDF page_set_box.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "box": {
          "enum": [
            "crop",
            "trim",
            "bleed",
            "art",
            "media"
          ],
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "margins": {
          "items": {
            "minimum": 0,
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "pages": {
          "description": "1-based page numbers to change (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_header_footer",
    "description": "Kafka PDF doc_header_footer. Operación PDF doc_header_footer.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "color": {
          "description": "#RRGGBB or a colour name.",
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "font_size": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "footer_center": {
          "type": "string"
        },
        "footer_left": {
          "type": "string"
        },
        "footer_right": {
          "type": "string"
        },
        "header_center": {
          "type": "string"
        },
        "header_left": {
          "type": "string"
        },
        "header_right": {
          "type": "string"
        },
        "margins": {
          "description": "Top, bottom, left, right in points (default 36, 36, 72, 72).",
          "items": {
            "minimum": 0,
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "pages": {
          "description": "1-based page numbers to mark (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "replace": {
          "type": "boolean"
        },
        "start_number": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_watermark",
    "description": "Kafka PDF doc_watermark. Operación PDF doc_watermark.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "behind": {
          "type": "boolean"
        },
        "color": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "file": {
          "type": "string"
        },
        "file_page": {
          "minimum": 1,
          "type": "integer"
        },
        "font_size": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "opacity": {
          "maximum": 1,
          "minimum": 0,
          "type": "number"
        },
        "pages": {
          "description": "1-based page numbers to mark (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "replace": {
          "type": "boolean"
        },
        "rotation": {
          "type": "number"
        },
        "scale": {
          "exclusiveMinimum": 0,
          "maximum": 1,
          "type": "number"
        },
        "text": {
          "minLength": 1,
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_background",
    "description": "Kafka PDF doc_background. Operación PDF doc_background.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "color": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "file": {
          "type": "string"
        },
        "file_page": {
          "minimum": 1,
          "type": "integer"
        },
        "opacity": {
          "maximum": 1,
          "minimum": 0,
          "type": "number"
        },
        "pages": {
          "description": "1-based page numbers to fill (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "replace": {
          "type": "boolean"
        },
        "scale": {
          "exclusiveMinimum": 0,
          "maximum": 1,
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_remove_marks",
    "description": "Kafka PDF doc_remove_marks. Operación PDF doc_remove_marks.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "kind": {
          "enum": [
            "header_footer",
            "watermark",
            "background"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "kind"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_export_images",
    "description": "Kafka PDF doc_export_images. Operación PDF doc_export_images.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "dpi": {
          "maximum": 1200,
          "minimum": 18,
          "type": "number"
        },
        "folder": {
          "type": "string"
        },
        "format": {
          "enum": [
            "png",
            "jpeg",
            "tiff"
          ],
          "type": "string"
        },
        "pages": {
          "description": "1-based page numbers to export (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "quality": {
          "description": "JPEG quality (default 85).",
          "maximum": 100,
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "folder"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_accessibility_check",
    "description": "Kafka PDF accessibility_check. Operación PDF accessibility_check.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "all": {
          "description": "Include rules that are off by default (colour contrast).",
          "type": "boolean"
        },
        "categories": {
          "items": {
            "enum": [
              "document",
              "page_content",
              "forms",
              "alternate_text",
              "tables",
              "lists",
              "headings"
            ],
            "type": "string"
          },
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers for the page rules (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "rules": {
          "items": {
            "type": "string"
          },
          "type": "array"
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_accessibility_report",
    "description": "Kafka PDF accessibility_report. Operación PDF accessibility_report.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "all": {
          "type": "boolean"
        },
        "categories": {
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers for the page rules (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "path": {
          "type": "string"
        },
        "rules": {
          "items": {
            "type": "string"
          },
          "type": "array"
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_accessibility_fix",
    "description": "Kafka PDF accessibility_fix. Operación PDF accessibility_fix.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "rule": {
          "enum": [
            "primary-language",
            "title",
            "tab-order"
          ],
          "type": "string"
        },
        "value": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "rule"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_accessibility_figures",
    "description": "Kafka PDF accessibility_figures. Operación PDF accessibility_figures.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_accessibility_set_alt",
    "description": "Kafka PDF accessibility_set_alt. Operación PDF accessibility_set_alt.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "alt": {
          "type": "string"
        },
        "decorative": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "figure": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "figure"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_merge_data",
    "description": "Kafka PDF form_merge_data. Operación PDF form_merge_data.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "path": {
          "type": "string"
        },
        "paths": {
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "paths",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_js_run",
    "description": "Kafka PDF js_run. Operación PDF js_run.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "description": "Run as this button's Mouse Up event.",
          "type": "string"
        },
        "script": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "script"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_js_document_scripts",
    "description": "Kafka PDF js_document_scripts. Operación PDF js_document_scripts.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_js_set_document_script",
    "description": "Kafka PDF js_set_document_script. Operación PDF js_set_document_script.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "name": {
          "minLength": 1,
          "type": "string"
        },
        "script": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "name"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_set_script",
    "description": "Kafka PDF form_set_script. Operación PDF form_set_script.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "event": {
          "enum": [
            "keystroke",
            "format",
            "validate",
            "calculate",
            "mouse_up"
          ],
          "type": "string"
        },
        "field": {
          "type": "string"
        },
        "script": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "field",
        "event"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_export_office",
    "description": "Kafka PDF doc_export_office. Operación PDF doc_export_office.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_pdfa_verify",
    "description": "Kafka PDF pdfa_verify. Operación PDF pdfa_verify.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "level": {
          "description": "Default 2b.",
          "enum": [
            "2b",
            "3b"
          ],
          "type": "string"
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_pdfa_convert",
    "description": "Kafka PDF pdfa_convert. Operación PDF pdfa_convert.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "level": {
          "enum": [
            "2b",
            "3b"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_action_list",
    "description": "Kafka PDF action_list. Operación PDF action_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        }
      },
      "required": [],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_action_run",
    "description": "Kafka PDF action_run. Operación PDF action_run.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "action": {
          "type": "string"
        },
        "folder": {
          "type": "string"
        },
        "paths": {
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "type": "array"
        },
        "steps": {
          "items": {
            "properties": {
              "arg": {
                "type": "string"
              },
              "step": {
                "type": "string"
              }
            },
            "required": [
              "step"
            ],
            "type": "object"
          },
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "paths",
        "folder"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_compare",
    "description": "Kafka PDF doc_compare. Operación PDF doc_compare.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "limit": {
          "description": "List at most this many changes (default 500).",
          "minimum": 1,
          "type": "integer"
        },
        "other": {
          "description": "The older document (from doc_open).",
          "type": "integer"
        },
        "visual": {
          "description": "Also compare how pages look (page n with page n): regions that differ visually.",
          "type": "boolean"
        }
      },
      "required": [
        "doc",
        "other"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_compare_report",
    "description": "Kafka PDF doc_compare_report. Operación PDF doc_compare_report.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "other": {
          "type": "integer"
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "other",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_compare_mark",
    "description": "Kafka PDF doc_compare_mark. Operación PDF doc_compare_mark.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "other": {
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "other"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_detect_fields",
    "description": "Kafka PDF form_detect_fields. Operación PDF form_detect_fields.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "add": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers to look at (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_actions",
    "description": "Kafka PDF form_actions. Operación PDF form_actions.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "type": "string"
        }
      },
      "required": [
        "doc",
        "field"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_form_set_actions",
    "description": "Kafka PDF form_set_actions. Operación PDF form_set_actions.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "actions": {
          "items": {
            "properties": {
              "hide": {
                "items": {
                  "type": "string"
                },
                "type": "array"
              },
              "javascript": {
                "type": "string"
              },
              "menu": {
                "type": "string"
              },
              "page": {
                "minimum": 1,
                "type": "integer"
              },
              "reset": {
                "items": {
                  "type": "string"
                },
                "type": "array"
              },
              "show": {
                "items": {
                  "type": "string"
                },
                "type": "array"
              },
              "submit": {
                "type": "string"
              },
              "trigger": {
                "enum": [
                  "mouse_up",
                  "mouse_down",
                  "mouse_enter",
                  "mouse_exit",
                  "on_focus",
                  "on_blur"
                ],
                "type": "string"
              },
              "url": {
                "type": "string"
              }
            },
            "required": [
              "trigger"
            ],
            "type": "object"
          },
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "field": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "field",
        "actions"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_js_enabled",
    "description": "Kafka PDF js_enabled. Operación PDF js_enabled.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "enabled": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_ocr_recognize",
    "description": "Kafka PDF ocr_recognize. Operación PDF ocr_recognize.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "dpi": {
          "description": "Resolution pages are read at (default 300; a scanned page is read at most at its own resolution).",
          "maximum": 600,
          "minimum": 72,
          "type": "number"
        },
        "language": {
          "description": "Document language (default en).",
          "enum": [
            "en"
          ],
          "type": "string"
        },
        "pages": {
          "description": "1-based page numbers to recognise (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "skip_text_pages": {
          "description": "Leave pages that already contain text alone (default true).",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_ocr_recognize_files",
    "description": "Kafka PDF ocr_recognize_files. Operación PDF ocr_recognize_files.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "dpi": {
          "maximum": 600,
          "minimum": 72,
          "type": "number"
        },
        "folder": {
          "type": "string"
        },
        "language": {
          "enum": [
            "en"
          ],
          "type": "string"
        },
        "paths": {
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "type": "array"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "paths",
        "folder"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_ocr_status",
    "description": "Kafka PDF ocr_status. Operación PDF ocr_status.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        }
      },
      "required": [],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_export_all_images",
    "description": "Kafka PDF doc_export_all_images. Operación PDF doc_export_all_images.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "folder": {
          "type": "string"
        },
        "min_size": {
          "description": "Skip images smaller than this many pixels on their shorter side (default 0).",
          "minimum": 0,
          "type": "integer"
        },
        "pages": {
          "description": "1-based page numbers whose images to export (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "folder"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_export_text",
    "description": "Kafka PDF doc_export_text. Operación PDF doc_export_text.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "pages": {
          "description": "1-based page numbers to export (default: all).",
          "items": {
            "minimum": 1,
            "type": "integer"
          },
          "minItems": 1,
          "type": "array"
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_fill_sign_add",
    "description": "Kafka PDF fill_sign_add. Operación PDF fill_sign_add.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "at": {
          "description": "[x, y] in points from the top-left of the displayed page.",
          "items": {
            "type": "number"
          },
          "maxItems": 2,
          "minItems": 2,
          "type": "array"
        },
        "author": {
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "text": {
          "minLength": 1,
          "type": "string"
        },
        "type": {
          "enum": [
            "text",
            "check",
            "cross",
            "dot",
            "line",
            "date",
            "signature",
            "initials"
          ],
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "type",
        "at"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_create",
    "description": "Kafka PDF doc_create. Operación PDF doc_create.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "from": {
          "enum": [
            "blank",
            "images",
            "text"
          ],
          "type": "string"
        },
        "height": {
          "minimum": 3,
          "type": "number"
        },
        "name": {
          "description": "Name for the new document (default derived from the source).",
          "type": "string"
        },
        "pages": {
          "maximum": 10000,
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "type": "string"
        },
        "paths": {
          "items": {
            "type": "string"
          },
          "minItems": 1,
          "type": "array"
        },
        "text": {
          "type": "string"
        },
        "width": {
          "minimum": 3,
          "type": "number"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Optional Kafka document id (d_…) or prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "from"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_reduce",
    "description": "Kafka PDF doc_reduce. Operación PDF doc_reduce.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "path": {
          "type": "string"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_initial_view",
    "description": "Kafka PDF doc_initial_view. Operación PDF doc_initial_view.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "binding": {
          "enum": [
            "left",
            "right"
          ],
          "type": "string"
        },
        "center_window": {
          "type": "boolean"
        },
        "display_title": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "fit_window": {
          "type": "boolean"
        },
        "full_screen": {
          "type": "boolean"
        },
        "hide_menubar": {
          "type": "boolean"
        },
        "hide_toolbar": {
          "type": "boolean"
        },
        "hide_window_ui": {
          "type": "boolean"
        },
        "language": {
          "type": "string"
        },
        "layout": {
          "enum": [
            "default",
            "single",
            "continuous",
            "two_up",
            "two_up_continuous",
            "two_up_cover",
            "two_up_continuous_cover"
          ],
          "type": "string"
        },
        "magnification": {},
        "navigation": {
          "enum": [
            "page",
            "bookmarks",
            "pages",
            "attachments",
            "layers"
          ],
          "type": "string"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_audit_space",
    "description": "Kafka PDF doc_audit_space. Operación PDF doc_audit_space.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_text_lines",
    "description": "Kafka PDF text_lines. Operación PDF text_lines.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        }
      },
      "required": [
        "doc",
        "page"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_page_images",
    "description": "Kafka PDF page_images. Operación PDF page_images.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        }
      },
      "required": [
        "doc",
        "page"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_image_edit",
    "description": "Kafka PDF image_edit. Operación PDF image_edit.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "action": {
          "enum": [
            "move",
            "rotate",
            "flip_horizontal",
            "flip_vertical",
            "replace",
            "delete"
          ],
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "image": {
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "type": "string"
        },
        "quarters": {
          "type": "integer"
        },
        "rect": {
          "items": {
            "type": "number"
          },
          "maxItems": 4,
          "minItems": 4,
          "type": "array"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page",
        "image",
        "action"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_image_save",
    "description": "Kafka PDF image_save. Operación PDF image_save.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "image": {
          "minimum": 1,
          "type": "integer"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "path": {
          "type": "string"
        }
      },
      "required": [
        "doc",
        "page",
        "image",
        "path"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_text_paragraphs",
    "description": "Kafka PDF text_paragraphs. Operación PDF text_paragraphs.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        }
      },
      "required": [
        "doc",
        "page"
      ],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_text_edit",
    "description": "Kafka PDF text_edit. Operación PDF text_edit.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "align": {
          "enum": [
            "left",
            "center",
            "right",
            "justify"
          ],
          "type": "string"
        },
        "bold": {
          "type": "boolean"
        },
        "char_spacing": {
          "description": "Points.",
          "type": "number"
        },
        "color": {
          "description": "#rrggbb",
          "type": "string"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "dx": {
          "description": "Paragraph only: move right by this many points (negative: left).",
          "type": "number"
        },
        "dy": {
          "description": "Paragraph only: move up by this many points (negative: down).",
          "type": "number"
        },
        "font": {
          "enum": [
            "helvetica",
            "times",
            "courier"
          ],
          "type": "string"
        },
        "italic": {
          "type": "boolean"
        },
        "line": {
          "minimum": 1,
          "type": "integer"
        },
        "line_spacing": {
          "description": "Multiple of the font size (1.2 is ordinary).",
          "type": "number"
        },
        "page": {
          "minimum": 1,
          "type": "integer"
        },
        "paragraph": {
          "minimum": 1,
          "type": "integer"
        },
        "scale": {
          "description": "Horizontal scale in percent.",
          "type": "number"
        },
        "size": {
          "exclusiveMinimum": 0,
          "type": "number"
        },
        "text": {
          "type": "string"
        },
        "underline": {
          "type": "boolean"
        },
        "width": {
          "description": "Paragraph only: rewrap to this width in points (dragging the box's edge).",
          "type": "number"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "page"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_revisions",
    "description": "Kafka PDF doc_revisions. Operación PDF doc_revisions.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_open_revision",
    "description": "Kafka PDF doc_open_revision. Operación PDF doc_open_revision.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "revision": {
          "minimum": 1,
          "type": "integer"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "revision"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_optimize",
    "description": "Kafka PDF doc_optimize. Operación PDF doc_optimize.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "color": {
          "type": "object"
        },
        "discard": {
          "items": {
            "type": "string"
          },
          "type": "array"
        },
        "discard_alternate_images": {
          "type": "boolean"
        },
        "discard_print_settings": {
          "type": "boolean"
        },
        "discard_tags": {
          "type": "boolean"
        },
        "discard_thumbnails": {
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "flate_unencoded": {
          "type": "boolean"
        },
        "gray": {
          "type": "object"
        },
        "path": {
          "type": "string"
        },
        "remove_invalid_links": {
          "type": "boolean"
        },
        "remove_unreferenced_dests": {
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "path"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_doc_flatten",
    "description": "Kafka PDF doc_flatten. Operación PDF doc_flatten.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "comments": {
          "description": "Default true.",
          "type": "boolean"
        },
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "fields": {
          "description": "Default true.",
          "type": "boolean"
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_edit_undo",
    "description": "Kafka PDF edit_undo. Operación PDF edit_undo.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_edit_redo",
    "description": "Kafka PDF edit_redo. Operación PDF edit_redo.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc"
      ],
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_command_list",
    "description": "Kafka PDF command_list. Operación PDF command_list.\nOwned Kafka PDF operation. Pass doc as a Kafka document id (d_…) or a prior revision (pc_…). Saved PDFs are new workshop outputs with receipts. Existing text editing may not preserve every font or script; verify the exported PDF.\nSinónimos: PDF editable, taller de PDF",
    "schema": {
      "additionalProperties": false,
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(?:d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$",
          "description": "Kafka document id (d_…) or a prior PDF artifact id (pc_…)."
        }
      },
      "required": [],
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_workflow",
    "description": "Edit a filed PDF in one saved workflow. Editar párrafos y páginas de un PDF.\nUse an existing Kafka PDF id (d_…) or revision (pc_…). actions is an ordered list of {tool, arguments}. The source is copied, edits are saved as a new PDF, and an artifact receipt links it to the document. Original files are preserved.\nSinónimos: editar texto de un PDF, cambiar párrafo, insertar páginas, girar páginas, componer documento",
    "schema": {
      "type": "object",
      "properties": {
        "doc": {
          "type": "string",
          "pattern": "^(d_[0-9a-z]{6,}|pc_[0-9a-f]{12})$"
        },
        "actions": {
          "type": "array",
          "minItems": 1,
          "maxItems": 20,
          "items": {
            "type": "object",
            "properties": {
              "tool": {
                "type": "string"
              },
              "arguments": {
                "type": "object"
              }
            },
            "required": [
              "tool",
              "arguments"
            ],
            "additionalProperties": false
          }
        },
        "confirm": {
          "type": "boolean",
          "description": "Required for destructive actions."
        },
        "reason": {
          "type": "string",
          "minLength": 3,
          "maxLength": 300,
          "description": "Required. Why you are making this change, in one sentence the person can read in the history (3-300 characters). Optional in Writer: when absent, Writer sends one naming itself and the tool."
        }
      },
      "required": [
        "doc",
        "actions"
      ],
      "additionalProperties": false
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_engine_status",
    "description": "Owned PDF engine and live operation discovery. Motor PDF incorporado y operaciones.\nKafka builds and runs its own PDF worker from incorporated source. Historical CLI paths are preserved as data and ignored for execution.\nSinónimos: motor PDF editable local",
    "schema": {
      "type": "object",
      "properties": {
        "discover": {
          "type": "boolean",
          "default": true
        }
      },
      "additionalProperties": false
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_artifacts",
    "description": "List PDF revisions and receipt hashes linked to a Kafka document. Ver revisiones PDF.\nPass doc=d_… or pc_…; omit doc to list the 100 newest receipts.\nSinónimos: revisiones de PDF, recibos de edición",
    "schema": {
      "type": "object",
      "properties": {
        "doc": {
          "type": "string"
        }
      },
      "additionalProperties": false
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "pdf_catalog",
    "description": "Inspect all 123 owned PDF operation schemas. Consultar catálogo del motor PDF.\nReturns the JSON schemas used by API, UI and MCP dispatch. The historical printcraft_* names remain aliases.\nSinónimos: descubrir herramientas PDF, schemas PDF",
    "schema": {
      "type": "object",
      "properties": {},
      "additionalProperties": false
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_publications",
    "description": "List locally catalogued editable publications.",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_create_publication",
    "description": "Create an editable native Gutenberg publication.",
    "schema": {
      "properties": {
        "title": {
          "maxLength": 160,
          "minLength": 1,
          "title": "Title",
          "type": "string"
        },
        "pages": {
          "default": 4,
          "maximum": 300,
          "minimum": 1,
          "title": "Pages",
          "type": "integer"
        },
        "preset": {
          "default": "A4",
          "title": "Preset",
          "type": "string"
        },
        "facing_pages": {
          "default": false,
          "title": "Facing Pages",
          "type": "boolean"
        },
        "margins": {
          "default": 36,
          "maximum": 200,
          "minimum": 0,
          "title": "Margins",
          "type": "number"
        },
        "colour_space": {
          "default": "RGB",
          "title": "Colour Space",
          "type": "string"
        }
      },
      "required": [
        "title"
      ],
      "title": "CreateArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_designcraft_catalog",
    "description": "Discover every native Gutenberg MCP schema and engine command.",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_designcraft_cli",
    "description": "Run any documented Gutenberg CLI command with literal argv and no shell.",
    "schema": {
      "properties": {
        "command": {
          "maxLength": 40,
          "minLength": 1,
          "title": "Command",
          "type": "string"
        },
        "argv": {
          "items": {
            "type": "string"
          },
          "maxItems": 200,
          "title": "Argv",
          "type": "array"
        },
        "timeout_s": {
          "default": 120,
          "maximum": 600,
          "minimum": 1,
          "title": "Timeout S",
          "type": "number"
        }
      },
      "required": [
        "command"
      ],
      "title": "NativeCliArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_designcraft_session",
    "description": "Dispatch native Gutenberg MCP tools for a publication in a persistent saved session.",
    "schema": {
      "properties": {
        "publication_id": {
          "title": "Publication Id",
          "type": "string"
        },
        "actions": {
          "items": {
            "additionalProperties": true,
            "type": "object"
          },
          "maxItems": 100,
          "minItems": 1,
          "title": "Actions",
          "type": "array"
        },
        "session_id": {
          "anyOf": [
            {
              "maxLength": 100,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Session Id"
        }
      },
      "required": [
        "publication_id",
        "actions"
      ],
      "title": "EditArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_inspect_publication",
    "description": "Read native pages, stories, parent pages, layers and swatches.",
    "schema": {
      "properties": {
        "publication_id": {
          "title": "Publication Id",
          "type": "string"
        }
      },
      "required": [
        "publication_id"
      ],
      "title": "PublicationArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_get_story",
    "description": "Read a complete native story by its Gutenberg story ID.",
    "schema": {
      "properties": {
        "publication_id": {
          "title": "Publication Id",
          "type": "string"
        },
        "story_id": {
          "minimum": 0,
          "title": "Story Id",
          "type": "integer"
        }
      },
      "required": [
        "publication_id",
        "story_id"
      ],
      "title": "StoryArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_assign_parent",
    "description": "Apply a native Gutenberg parent page to a publication page.",
    "schema": {
      "properties": {
        "publication_id": {
          "title": "Publication Id",
          "type": "string"
        },
        "page": {
          "minimum": 0,
          "title": "Page",
          "type": "integer"
        },
        "parent": {
          "anyOf": [
            {
              "maxLength": 40,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Parent"
        }
      },
      "required": [
        "publication_id",
        "page"
      ],
      "title": "ParentArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_create_cmyk_swatch",
    "description": "Create a native CMYK process-color swatch in the Gutenberg document.",
    "schema": {
      "properties": {
        "publication_id": {
          "title": "Publication Id",
          "type": "string"
        },
        "name": {
          "maxLength": 80,
          "minLength": 1,
          "title": "Name",
          "type": "string"
        },
        "c": {
          "maximum": 100,
          "minimum": 0,
          "title": "C",
          "type": "number"
        },
        "m": {
          "maximum": 100,
          "minimum": 0,
          "title": "M",
          "type": "number"
        },
        "y": {
          "maximum": 100,
          "minimum": 0,
          "title": "Y",
          "type": "number"
        },
        "k": {
          "maximum": 100,
          "minimum": 0,
          "title": "K",
          "type": "number"
        }
      },
      "required": [
        "publication_id",
        "name",
        "c",
        "m",
        "y",
        "k"
      ],
      "title": "SwatchArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_designcraft_raw_session",
    "description": "Dispatch the complete Gutenberg MCP surface in a stable session_id.",
    "schema": {
      "properties": {
        "session_id": {
          "maxLength": 100,
          "minLength": 1,
          "title": "Session Id",
          "type": "string"
        },
        "actions": {
          "items": {
            "additionalProperties": true,
            "type": "object"
          },
          "maxItems": 100,
          "minItems": 1,
          "title": "Actions",
          "type": "array"
        }
      },
      "required": [
        "session_id",
        "actions"
      ],
      "title": "RawSessionArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_undo",
    "description": "Restore the last agent edit snapshot if the native document has not changed externally.",
    "schema": {
      "properties": {
        "publication_id": {
          "title": "Publication Id",
          "type": "string"
        }
      },
      "required": [
        "publication_id"
      ],
      "title": "PublicationArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_render_page",
    "description": "Render a native Gutenberg page preview PNG.",
    "schema": {
      "properties": {
        "publication_id": {
          "title": "Publication Id",
          "type": "string"
        },
        "page": {
          "minimum": 0,
          "title": "Page",
          "type": "integer"
        },
        "scale": {
          "default": 1,
          "maximum": 4,
          "minimum": 0.25,
          "title": "Scale",
          "type": "number"
        }
      },
      "required": [
        "publication_id",
        "page"
      ],
      "title": "PageArgs",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_export_pdf",
    "description": "Export a publication as a native Gutenberg PDF or an RGB raster PDF.",
    "schema": {
      "properties": {
        "publication_id": {
          "title": "Publication Id",
          "type": "string"
        },
        "scale": {
          "default": 1.5,
          "description": "Raster render scale; ignored by the native renderer.",
          "maximum": 4,
          "minimum": 0.5,
          "title": "Scale",
          "type": "number"
        },
        "renderer": {
          "default": "raster",
          "enum": [
            "native",
            "raster"
          ],
          "title": "Renderer",
          "type": "string"
        }
      },
      "required": [
        "publication_id"
      ],
      "title": "PdfArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_link_source",
    "description": "Connect a publication to an owned source record through HoardLink.",
    "schema": {
      "properties": {
        "publication_id": {
          "title": "Publication Id",
          "type": "string"
        },
        "source_ref": {
          "maxLength": 1000,
          "minLength": 10,
          "title": "Source Ref",
          "type": "string"
        }
      },
      "required": [
        "publication_id",
        "source_ref"
      ],
      "title": "LinkArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_engine_catalog",
    "description": "Discover every native Gutenberg MCP schema and engine command.",
    "schema": {
      "description": "A tool without arguments.",
      "properties": {},
      "title": "Empty",
      "type": "object"
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_engine_cli",
    "description": "Run any documented Gutenberg CLI command with literal argv and no shell.",
    "schema": {
      "properties": {
        "command": {
          "maxLength": 40,
          "minLength": 1,
          "title": "Command",
          "type": "string"
        },
        "argv": {
          "items": {
            "type": "string"
          },
          "maxItems": 200,
          "title": "Argv",
          "type": "array"
        },
        "timeout_s": {
          "default": 120,
          "maximum": 600,
          "minimum": 1,
          "title": "Timeout S",
          "type": "number"
        }
      },
      "required": [
        "command"
      ],
      "title": "NativeCliArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_engine_session",
    "description": "Dispatch native Gutenberg MCP tools for a publication in a persistent saved session.",
    "schema": {
      "properties": {
        "publication_id": {
          "title": "Publication Id",
          "type": "string"
        },
        "actions": {
          "items": {
            "additionalProperties": true,
            "type": "object"
          },
          "maxItems": 100,
          "minItems": 1,
          "title": "Actions",
          "type": "array"
        },
        "session_id": {
          "anyOf": [
            {
              "maxLength": 100,
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Session Id"
        }
      },
      "required": [
        "publication_id",
        "actions"
      ],
      "title": "EditArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_engine_raw_session",
    "description": "Dispatch the complete Gutenberg MCP surface in a stable session_id.",
    "schema": {
      "properties": {
        "session_id": {
          "maxLength": 100,
          "minLength": 1,
          "title": "Session Id",
          "type": "string"
        },
        "actions": {
          "items": {
            "additionalProperties": true,
            "type": "object"
          },
          "maxItems": 100,
          "minItems": 1,
          "title": "Actions",
          "type": "array"
        }
      },
      "required": [
        "session_id",
        "actions"
      ],
      "title": "RawSessionArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "gutenberg_open_editor",
    "description": "Open this publication in Gutenberg's incorporated complete desktop editor.",
    "schema": {
      "properties": {
        "publication_id": {
          "title": "Publication Id",
          "type": "string"
        }
      },
      "required": [
        "publication_id"
      ],
      "title": "PublicationArgs",
      "type": "object"
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "borges_search_all",
    "description": "Search active library, saved articles and paperwork, preserving each native citation. Never enables modules.",
    "schema": {
      "type": "object",
      "properties": {
        "q": {
          "type": "string",
          "minLength": 3,
          "maxLength": 200
        },
        "limit": {
          "type": "integer",
          "minimum": 1,
          "maximum": 30,
          "default": 8
        }
      },
      "required": [
        "q"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "wh_publishing_modules",
    "description": "List Writer library, reading, paperwork and publishing switches and data locations without starting engines.",
    "schema": {
      "type": "object",
      "properties": {}
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "wh_publishing_module_set",
    "description": "Explicitly enable/disable one incorporated Writer module. All default OFF. Disabling closes its engine.",
    "schema": {
      "type": "object",
      "properties": {
        "module": {
          "type": "string",
          "enum": [
            "library",
            "links",
            "paperwork",
            "publishing"
          ]
        },
        "enabled": {
          "type": "boolean"
        },
        "automatic": {
          "type": "boolean",
          "description": "Explicitly enable background collectors, watches and recovery. OFF by default."
        }
      },
      "required": [
        "module",
        "enabled"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "borges_modules",
    "description": "List Writer library, reading, paperwork and publishing switches and data locations without starting engines.",
    "schema": {
      "type": "object",
      "properties": {}
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "borges_set_module",
    "description": "Explicitly enable/disable one incorporated Writer module. All default OFF. Disabling closes its engine.",
    "schema": {
      "type": "object",
      "properties": {
        "module": {
          "type": "string",
          "enum": [
            "library",
            "links",
            "paperwork",
            "publishing"
          ]
        },
        "enabled": {
          "type": "boolean"
        },
        "automatic": {
          "type": "boolean",
          "description": "Explicitly enable background collectors, watches and recovery. OFF by default."
        }
      },
      "required": [
        "module",
        "enabled"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "wh_publishing_link_project",
    "description": "Persist a Writer project reference to a native library, reading, paperwork or publishing object/output.\nRetains its native ID and ownership; copies no source data.",
    "schema": {
      "type": "object",
      "properties": {
        "projectId": {
          "type": "string",
          "minLength": 1
        },
        "module": {
          "type": "string",
          "enum": [
            "library",
            "links",
            "paperwork",
            "publishing"
          ]
        },
        "kind": {
          "type": "string",
          "minLength": 1
        },
        "object_id": {
          "type": "string",
          "minLength": 1
        },
        "title": {
          "type": "string"
        },
        "artifact": {
          "type": "object"
        }
      },
      "required": [
        "projectId",
        "module",
        "kind",
        "object_id"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "wh_publishing_project_results",
    "description": "List native source objects and publishing outputs linked to a Writer project. Does not enable engines.",
    "schema": {
      "type": "object",
      "properties": {
        "projectId": {
          "type": "string",
          "minLength": 1
        }
      },
      "required": [
        "projectId"
      ]
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "wh_publishing_external_hoards",
    "description": "Connection state of Links Hoard and Kafka's Hoard, the apps behind Writer's reading/links and paperwork modules: address, running, version and Hoard Hub state. Never starts anything. Estado de Links y Kafka.",
    "schema": {
      "type": "object",
      "properties": {}
    },
    "writes": false,
    "group": "research",
    "timeoutMs": 600000
  },
  {
    "name": "wh_publishing_external_start",
    "description": "Start Links Hoard (module links) or Kafka's Hoard (module paperwork) through Hoard Hub and wait until it answers. Use when a reading or paperwork call reports hoard_offline. Arrancar Links o Kafka.",
    "schema": {
      "type": "object",
      "properties": {
        "module": {
          "type": "string",
          "enum": [
            "links",
            "paperwork"
          ]
        },
        "wait_s": {
          "type": "number",
          "minimum": 1,
          "maximum": 90,
          "default": 25
        }
      },
      "required": [
        "module"
      ]
    },
    "writes": true,
    "group": "research",
    "timeoutMs": 600000
  }
];
export const PUBLISHING_ANNOTATIONS: Record<string, { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; [key: string]: unknown }> = {
  "library_search": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_read": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_document": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_documents": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_collections": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_similar": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_reindex": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_add_collection": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "chats_recent": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_question_keys": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_generate_questions": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_question_keys_settings": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "embed_texts": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "embed_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_references": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_reference_add": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_reference_search": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "library_reference_read": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "save_link": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "list_links": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "search_links": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "read_link": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "read_link_paragraphs": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "ask_link": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": true
  },
  "tag_link": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "edit_link": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "mark_link": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "add_highlight": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "import_video_transcript": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "link_digest": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "refetch_link": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "delete_link": {
    "readOnlyHint": false,
    "destructiveHint": true,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "watch_add": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "watch_list_preview": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "watch_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "watch_items": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "watch_check": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "watch_dismiss": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "watch_remove": {
    "readOnlyHint": false,
    "destructiveHint": true,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "highlights_to_cards": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "resurface": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "reading_plan": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "list_tags": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "media_download": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": true
  },
  "media_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "media_cancel": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "media_retry": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": true
  },
  "media_probe": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "media_info": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "media_subtitles": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "media_audio_for_asr": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": true
  },
  "media_tools": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": true
  },
  "site_sessions": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "site_login": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": true
  },
  "site_logout": {
    "readOnlyHint": false,
    "destructiveHint": true,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "read_post": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "media_delete": {
    "readOnlyHint": false,
    "destructiveHint": true,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "link_video": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "link_video_analyze": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "link_video_search": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "video_digest": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "video_digest_read": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "video_ask": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "video_find": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "video_frame": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "video_digests": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "audio_describe": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "audio_match": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "audio_find": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "audio_timeline": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "audio_measure": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "map_site": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "crawl_site": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": true
  },
  "crawl_status": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "crawl_delete": {
    "readOnlyHint": false,
    "destructiveHint": true,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "audio_realness": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "audio_sheet": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "audio_status": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "kafka_overview": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "kafka_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "deadlines_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "deadline_get": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "deadline_add": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "deadline_update_by_key": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "deadline_update": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "deadline_explain": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "deadline_delete": {
    "readOnlyHint": false,
    "destructiveHint": true,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "deadlines_from_minutes": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true,
    "draftSafeHint": true
  },
  "tax_pack": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": true
  },
  "document_link_tx": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "docs_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "doc_get": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "doc_compare": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "kafka_dossier": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "kafka_dossier_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "kafka_dossier_refresh": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "kafka_dossier_delete": {
    "readOnlyHint": false,
    "destructiveHint": true,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "kafka_requirements_diff": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "doc_search": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "doc_add_file": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "doc_add_text": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "doc_update": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "doc_reprocess": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "doc_delete": {
    "readOnlyHint": false,
    "destructiveHint": true,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "extract_preview": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "warranty_check": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "series_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "price_history": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "mail_scan": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "mail_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "mail_accept": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "mail_ignore": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "mail_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "folders_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "folder_add": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "folder_remove": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "folder_scan": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "phileas_sync": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "notifications_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "notify_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "notify_test": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": true
  },
  "telegram_find_chat_id": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": true
  },
  "settings_set": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "secret_set": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "scheduler_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "runs_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "housekeeping_run": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_merge": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "pdf_split": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "pdf_pages": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "pdf_compress": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "pdf_protect": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_watermark": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "pdf_info": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_metadata_set": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "pdf_from_images": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "pdf_from_office": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "pdf_to_images": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "images_compress": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false,
    "draftSafeHint": true
  },
  "doc_extract": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "ocr_image": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "ocr_pdf": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "ocr_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_doc_open": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_doc_info": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_doc_close": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_save": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_set_info": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_page_render": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_text_extract": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_text_find": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_page_rotate": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_page_delete": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_page_move": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_page_insert_blank": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_page_insert_file": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_page_extract": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_combine": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_split": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_bookmark_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_bookmark_add": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_bookmark_rename": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_bookmark_delete": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_bookmark_move": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_bookmark_set_page": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_page_number": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_form_fields": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_form_fill": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_form_reset": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_form_add_field": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_stamp_custom": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_form_set_image": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_form_set_props": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_form_tab_order": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_export_data": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_doc_import_data": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_form_delete_field": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_redact_mark": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_redact_apply": {
    "readOnlyHint": false,
    "destructiveHint": true,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_redact_clear": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_hidden_info": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_doc_remove_hidden": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_printers": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_doc_print": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_content_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_page_add_text": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_page_add_image": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_content_update": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_content_delete": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_link_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_link_add": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_link_edit": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_link_delete": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_links_from_urls": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_links_remove": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_comment_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_comment_add": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_comment_reply": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_comment_set_status": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_sign_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_sign_id_create": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_sign_keychain_ids": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_sign_document": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_sign_trust": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_comment_mark": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_comment_lock": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_comments_hide": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_comments_summarize": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_comment_edit": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_comment_delete": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_protect": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_unprotect": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_page_replace": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_page_duplicate": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_page_set_box": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_header_footer": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_watermark": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_background": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_remove_marks": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_export_images": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_accessibility_check": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_accessibility_report": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_accessibility_fix": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_accessibility_figures": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_accessibility_set_alt": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_form_merge_data": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_js_run": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_js_document_scripts": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_js_set_document_script": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_form_set_script": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_export_office": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_pdfa_verify": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_pdfa_convert": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_action_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_action_run": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_compare": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_doc_compare_report": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_compare_mark": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_form_detect_fields": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_form_actions": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_form_set_actions": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_js_enabled": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_ocr_recognize": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_ocr_recognize_files": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_ocr_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_doc_export_all_images": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_export_text": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_fill_sign_add": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_create": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_reduce": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_initial_view": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_audit_space": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_text_lines": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_page_images": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_image_edit": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_image_save": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_text_paragraphs": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_text_edit": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_revisions": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_open_revision": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_optimize": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_doc_flatten": {
    "readOnlyHint": false,
    "destructiveHint": true,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_edit_undo": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_edit_redo": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_command_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_workflow": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "printcraft_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_artifacts": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "printcraft_catalog": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_doc_open": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_doc_info": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_doc_close": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_save": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_set_info": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_page_render": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_text_extract": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_text_find": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_page_rotate": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_page_delete": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_page_move": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_page_insert_blank": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_page_insert_file": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_page_extract": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_combine": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_split": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_bookmark_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_bookmark_add": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_bookmark_rename": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_bookmark_delete": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_bookmark_move": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_bookmark_set_page": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_page_number": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_form_fields": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_form_fill": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_form_reset": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_form_add_field": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_stamp_custom": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_form_set_image": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_form_set_props": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_form_tab_order": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_export_data": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_doc_import_data": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_form_delete_field": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_redact_mark": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_redact_apply": {
    "readOnlyHint": false,
    "destructiveHint": true,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_redact_clear": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_hidden_info": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_doc_remove_hidden": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_printers": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_doc_print": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_content_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_page_add_text": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_page_add_image": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_content_update": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_content_delete": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_link_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_link_add": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_link_edit": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_link_delete": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_links_from_urls": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_links_remove": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_comment_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_comment_add": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_comment_reply": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_comment_set_status": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_sign_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_sign_id_create": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_sign_keychain_ids": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_sign_document": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_sign_trust": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_comment_mark": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_comment_lock": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_comments_hide": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_comments_summarize": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_comment_edit": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_comment_delete": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_protect": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_unprotect": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_page_replace": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_page_duplicate": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_page_set_box": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_header_footer": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_watermark": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_background": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_remove_marks": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_export_images": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_accessibility_check": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_accessibility_report": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_accessibility_fix": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_accessibility_figures": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_accessibility_set_alt": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_form_merge_data": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_js_run": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_js_document_scripts": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_js_set_document_script": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_form_set_script": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_export_office": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_pdfa_verify": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_pdfa_convert": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_action_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_action_run": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_compare": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_doc_compare_report": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_compare_mark": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_form_detect_fields": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_form_actions": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_form_set_actions": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_js_enabled": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_ocr_recognize": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_ocr_recognize_files": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_ocr_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_doc_export_all_images": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_export_text": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_fill_sign_add": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_create": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_reduce": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_initial_view": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_audit_space": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_text_lines": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_page_images": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_image_edit": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_image_save": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_text_paragraphs": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_text_edit": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_revisions": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_open_revision": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_optimize": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_doc_flatten": {
    "readOnlyHint": false,
    "destructiveHint": true,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_edit_undo": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_edit_redo": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_command_list": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_workflow": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "pdf_engine_status": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_artifacts": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "pdf_catalog": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "gutenberg_publications": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "gutenberg_create_publication": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "gutenberg_designcraft_catalog": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "gutenberg_designcraft_cli": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "gutenberg_designcraft_session": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "gutenberg_inspect_publication": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "gutenberg_get_story": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "gutenberg_assign_parent": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "gutenberg_create_cmyk_swatch": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "gutenberg_designcraft_raw_session": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "gutenberg_undo": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "gutenberg_render_page": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "gutenberg_export_pdf": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "gutenberg_link_source": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "gutenberg_engine_catalog": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "gutenberg_engine_cli": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "gutenberg_engine_session": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "gutenberg_engine_raw_session": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "gutenberg_open_editor": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false,
    "openWorldHint": false
  },
  "borges_search_all": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "wh_publishing_modules": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": false
  },
  "wh_publishing_module_set": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false
  },
  "borges_modules": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": false
  },
  "borges_set_module": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": false
  },
  "wh_publishing_link_project": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true
  },
  "wh_publishing_project_results": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true
  },
  "wh_publishing_external_hoards": {
    "readOnlyHint": true,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  },
  "wh_publishing_external_start": {
    "readOnlyHint": false,
    "destructiveHint": false,
    "idempotentHint": true,
    "openWorldHint": false
  }
};
