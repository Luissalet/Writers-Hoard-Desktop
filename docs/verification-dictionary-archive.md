# Base dictionary archival through the bridge — task2327

Source `a6a5be43519fab222f89f0bf172686a805a1f65b` was approved at revision1 and integrated without push over `5f6d80d5`. The integration matched six approved blobs and preserved4691 other tracked paths and remote refs under the merge lock. The later visual language work has its [own acceptance record](verification-dictionary-glyphs.md).

`wh_dictionary_archive({projectId?,dictionaryId,expectedVersion})` archives one Shared base language through the normal `removeDictionary` operation. The complete language, words, identities, script mapping and settings remain in Document archive. The response names `scope: "base"`, the project, dictionary and exact `archiveId`. Read the current version using `wh_dictionary_get` or `wh_dictionary_search` first.

Restoration already exists: use `wh_archive_restore({projectId,ids:[archiveId]})` or the Archive UI. Undo of the archive call restores that same durable copy through the normal archive restore operation. It does not restore a Project snapshot or replace later sibling languages, project prose or manuscript content. An occupied language ID leaves both newer content and the archived copy intact. A consumed Undo receipt does not select a later archive of the same language.

This action targets Base. A supplied `eraId` is retained by normal argument coercion so the handler can refuse it with the existing era APIs explained, rather than silently treating it as Base. Use `wh_world_era_document_hide`, `wh_world_era_versions` and `wh_world_era_document_restore` for an era. The action adds no second era archive or restore API, permission, confirmation or operational service.

## Storage and receipt

Languages are embedded in `Project.dictionaries`, not separate Dexie rows. `wh_delete`'s row registry and generic row Undo are therefore not used. The handler resolves the normal project, reads the Base dictionary and compares its content version inside a transaction. It calls the existing removal/archive operation and identifies the single new archive by an ID-set difference inside that same transaction. It does not infer the copy from a timestamp or the newest archive after the transaction.

The audit entry records the owner, language identity and archive ID. Its Undo branch matches that receipt's project, source ID and kind, then delegates to `restoreArchivedDocument`. The existing restore validates dependencies and ID availability, restores only the metadata item and consumes the receipt after success. A failure creating the archive rolls back removal.

## Verification and attribution

The original `testDictionaryArchive` reached the public dispatcher after creating two languages with existing tools. The expected archive call failed with `unknown-tool`, and the test checked that Project and archive data stayed exact. The Source-before receipt pins the unchanged product and this actual failure. SourceGO was then recorded by Root before implementation.

The focused suite passes nine scenarios: public complete snapshot and sibling preservation; catalogue and existing project scoping; stale word version, wrong project and supplied era/null target without effects; archive-write failure rollback; Unicode words/override/senses and public list/restore/search; Base archival preserving existing era hide/restore; Undo preserving later work; consumed/wrong-owner/wrong-entity receipts; occupied ID retaining its copy and normal retry; and omitted project ID using the active project. Some related assertions are grouped in one reported scenario. All use a private focused renderer and the normal dispatcher, not genuine stdio transport.

The existing `testDocumentArchive` retains its eight prior scenarios and invokes the new suite, with17 reported passes. Its original assertions were not weakened. The Source-before test is retained separately, so extending the fixture does not rewrite the original RED. Expected injected failure and occupied-ID exceptions are logged, not suppressed.

Preparation failures remain separate: PowerShell treated an existing esbuild warning on stderr as `NativeCommandError`; the next Python wrapper wrote the functional failure and exit1 correctly, then failed printing that warning's Unicode triangle to a cp1252 console. A later corrected UTF-8 wrapper preserves those earlier files. The first post-change run also failed a real test expectation: it assumed unknown schema keys would be rejected, but the existing coercer drops them. Declaring `eraId` locally preserves the supplied target for the handler's explicit Base refusal. The global argument policy was not changed. Existing `import.meta` build warnings remain in the logs.

`verify:quick` completed with exit0 after the final runtime changes: renderer and Electron types, shipping lint and conformance (34 engines,64 engine tables,6723 locale keys). Babel's existing large-generated-file notices remain in the log. No general gate or unchanged product test was repeated merely for this documentation.

## Independent transport and recovery acceptance

Root read revision1 before reviewing all six paths and running the focused nine scenarios independently, exit0. The frozen product and4633 inputs of its independent compilation matched. The author's focused nine, full Archive17 (including those nine) and quick results remain separately attributed.

The real bridge completed22MCP calls and23IPC replies through stdio → authenticated HTTP → executor → IPC → dispatcher → Dexie. Two distinct keys created/read/edited languages and words, checked derived spelling and override, and refused stale versions, another project and an explicit era without changing stored state. Receipt-specific HTTP Undo restored the language while preserving later sibling and project-description edits. Replaying consumed Undo did not select a later archive; existing MCP archive restore also succeeded. Both keys were revoked and returned401, both adapters exited0 without stderr, and the private bridge/window closed. Its own projects and archives ended at0/0; other tables are not claimed empty.

The first Native run stopped at a fixture comparison: the IPC object retained optional `undefined` properties that the MCP JSON payload omits. The second comparison uses the JSON representation at that boundary and still compares every defined value, identity and full payload. Both runs and cleanup outcomes are retained; product source did not change for that correction.

Root exported the normal project ZIP from the Native library with the newly archived language and active sibling. The17957-byte ZIP, SHA256 `dcb5d7178efb39bec9ca484822edcc201cf79a29780054fa89a6515ed0310916`, retained project, dictionary, word and archive identities and the complete payload. In real Brave, normal Home import showed that same archived copy. Restore through the Archive UI consumed it and recovered both languages. After a full reload, the original word IDs and mapping matched: `ala` derived `ⴰⵍⴰ`, `ama` retained `Ω`, meanings remained exact, and the sibling retained its later description. Settings preserved `sh` and supplementary Unicode in the complete mapping.

These are two private libraries connected by an explicit ZIP transfer. No direct MCP-to-Brave IndexedDB connection or named MCP tool `wh_undo` is claimed; the real Undo call used the normal authenticated HTTP endpoint. The earlier UI archive/restore baseline is not substituted for this new-transport acceptance. A screenshot immediately after cold load timed out; the final `writer-mcp-restored.jpg` exists and was inspected. The own tab closed and Vite49668/session40652 ended on requested CtrlC (EOF1), with ports63397/63456 absent and the app lease released.
