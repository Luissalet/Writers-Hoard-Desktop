// Isolated Electron profiles make these persistence, rollback and failure tests
// repeatable without touching the installed Writer's database or microphone.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const electron = require('electron');
const { preparationTimeoutMs } = require('./focused-browser-deadline.cjs');
const focusedPreparationMs = preparationTimeoutMs();
const root = path.resolve(__dirname, '..');
const tableContextCheck = spawnSync(process.execPath, ['scripts/run-editor-table-context-tests.mjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 150000 });
if (tableContextCheck.status !== 0 || tableContextCheck.error) process.exit(tableContextCheck.status ?? 1);
const liveContentCheck = spawnSync(process.execPath, ['tests/local-tool-live-content.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 60000 });
if (liveContentCheck.status !== 0 || liveContentCheck.error) process.exit(liveContentCheck.status ?? 1);
const autosaveCheck = spawnSync(process.execPath, ['tests/local-tool-autosave.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 120000 + focusedPreparationMs });
if (autosaveCheck.status !== 0 || autosaveCheck.error) process.exit(autosaveCheck.status ?? 1);
const presenceCheck = spawnSync(process.execPath, ['tests/local-tool-presence.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 60000 });
if (presenceCheck.status !== 0 || presenceCheck.error) process.exit(presenceCheck.status ?? 1);
const imageFormatsCheck = spawnSync(process.execPath, ['tests/local-tool-image-formats.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 60000 });
if (imageFormatsCheck.status !== 0 || imageFormatsCheck.error) process.exit(imageFormatsCheck.status ?? 1);
const imageCellsCheck = spawnSync(process.execPath, ['tests/local-tool-image-cells.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 60000 });
if (imageCellsCheck.status !== 0 || imageCellsCheck.error) process.exit(imageCellsCheck.status ?? 1);
const tableHeaderCheck = spawnSync(process.execPath, ['tests/local-tool-table-header.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 60000 });
if (tableHeaderCheck.status !== 0 || tableHeaderCheck.error) process.exit(tableHeaderCheck.status ?? 1);
const tableHeightCheck = spawnSync(process.execPath, ['tests/local-tool-table-height.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 60000 });
if (tableHeightCheck.status !== 0 || tableHeightCheck.error) process.exit(tableHeightCheck.status ?? 1);
const tablePasteCheck = spawnSync(process.execPath, ['tests/local-tool-table-paste.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 60000 });
if (tablePasteCheck.status !== 0 || tablePasteCheck.error) process.exit(tablePasteCheck.status ?? 1);
const imageRelayCheck = spawnSync(process.execPath, ['tests/local-tool-image-relay.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 60000 });
if (imageRelayCheck.status !== 0 || imageRelayCheck.error) process.exit(imageRelayCheck.status ?? 1);
const presenceSourceCheck = spawnSync(process.execPath, ['scripts/run-local-tool-presence-portability.cjs', `presence-source-${Date.now().toString(36)}-${process.pid}`, 'source'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 300000 });
if (presenceSourceCheck.status !== 0 || presenceSourceCheck.error) process.exit(presenceSourceCheck.status ?? 1);
const openDocumentCheck = spawnSync(process.execPath, ['tests/local-tool-open-documents.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 120000 });
if (openDocumentCheck.status !== 0 || openDocumentCheck.error) process.exit(openDocumentCheck.status ?? 1);
const convergenceContractCheck = spawnSync(process.execPath, ['tests/local-tool-convergence.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 120000 });
if (convergenceContractCheck.status !== 0 || convergenceContractCheck.error) process.exit(convergenceContractCheck.status ?? 1);
const runtimeFormatCheck = spawnSync(process.execPath, ['--test', 'tests/local-runtime-format.mjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (runtimeFormatCheck.status !== 0 || runtimeFormatCheck.error) process.exit(runtimeFormatCheck.status ?? 1);
const runtimeColdCheck = spawnSync(process.execPath, ['tests/local-runtime-packages-native/run.cjs', 'cold', `vvd-runtime-${Date.now().toString(36)}-${process.pid}`], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 660000 });
if (runtimeColdCheck.status !== 0 || runtimeColdCheck.error) process.exit(runtimeColdCheck.status ?? 1);
const finiteKernelsCheck = spawnSync(process.execPath, ['tests/worldgen-finite-kernels.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (finiteKernelsCheck.status !== 0 || finiteKernelsCheck.error) process.exit(finiteKernelsCheck.status ?? 1);
const finiteConsumersCheck = spawnSync(process.execPath, ['tests/worldgen-finite-consumers.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (finiteConsumersCheck.status !== 0 || finiteConsumersCheck.error) process.exit(finiteConsumersCheck.status ?? 1);
const cartographyReaderCheck = spawnSync(process.execPath, ['tests/worldgen-cartography-reader.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 300000 + 4 * focusedPreparationMs });
if (cartographyReaderCheck.status !== 0 || cartographyReaderCheck.error) process.exit(cartographyReaderCheck.status ?? 1);
const domainAnchorsCheck = spawnSync(process.execPath, ['--experimental-strip-types', '--test', 'tests/worldgen-domain-anchors.test.mjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (domainAnchorsCheck.status !== 0 || domainAnchorsCheck.error) process.exit(domainAnchorsCheck.status ?? 1);
const domainWorkflowsCheck = spawnSync(electron, ['scripts/run-worldgen-domain-tests.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 240000 });
if (domainWorkflowsCheck.status !== 0 || domainWorkflowsCheck.error) process.exit(domainWorkflowsCheck.status ?? 1);
const blockSchemasCheck = spawnSync(process.execPath, ['tests/local-tool-block-schemas.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (blockSchemasCheck.status !== 0 || blockSchemasCheck.error) process.exit(blockSchemasCheck.status ?? 1);
const manifestCheck = spawnSync(process.execPath, ['tests/ai-bridge-manifest.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (manifestCheck.status !== 0) process.exit(manifestCheck.status ?? 1);
const assetFileCheck = spawnSync(process.execPath, ['tests/local-tool-asset-files.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (assetFileCheck.status !== 0) process.exit(assetFileCheck.status ?? 1);
const richProseCheck = spawnSync(process.execPath, ['tests/local-tool-rich-prose.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (richProseCheck.status !== 0) process.exit(richProseCheck.status ?? 1);
const placeImageCheck = spawnSync(process.execPath, ['tests/worldgen-place-icons.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (placeImageCheck.status !== 0) process.exit(placeImageCheck.status ?? 1);
const placeImageAuditCheck = spawnSync(electron, ['tests/worldgen-place-icons.node.cjs', '--audit'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (placeImageAuditCheck.status !== 0 || placeImageAuditCheck.error) process.exit(placeImageAuditCheck.status ?? 1);
const placeImageSheetCheck = spawnSync(electron, ['tests/review-worldgen-place-icons.native.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (placeImageSheetCheck.status !== 0 || placeImageSheetCheck.error) process.exit(placeImageSheetCheck.status ?? 1);
const placeCatalogCheck = spawnSync(process.execPath, ['tests/worldgen-place-icon-catalog.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (placeCatalogCheck.status !== 0 || placeCatalogCheck.error) process.exit(placeCatalogCheck.status ?? 1);
const placeCatalogAuditCheck = spawnSync(electron, ['tests/worldgen-place-icon-catalog.node.cjs', '--audit'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (placeCatalogAuditCheck.status !== 0 || placeCatalogAuditCheck.error) process.exit(placeCatalogAuditCheck.status ?? 1);
const placeCatalogWorkerCheck = spawnSync(electron, ['tests/worldgen-place-icon-catalog.node.cjs', '--worker'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (placeCatalogWorkerCheck.status !== 0 || placeCatalogWorkerCheck.error) process.exit(placeCatalogWorkerCheck.status ?? 1);
const reviewPlaceCatalogCheck = spawnSync(process.execPath, ['tests/review-place-icon-catalog-pure.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (reviewPlaceCatalogCheck.status !== 0 || reviewPlaceCatalogCheck.error) process.exit(reviewPlaceCatalogCheck.status ?? 1);
const ownedEvolutionCheck = spawnSync(process.execPath, ['tests/local-tool-block-evolution.node.mjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (ownedEvolutionCheck.status !== 0) process.exit(ownedEvolutionCheck.status ?? 1);
const boardMediaAuditCheck = spawnSync(electron, ['tests/board-media.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (boardMediaAuditCheck.status !== 0 || boardMediaAuditCheck.error) process.exit(boardMediaAuditCheck.status ?? 1);
const boardFileAuditCheck = spawnSync(electron, ['tests/board-file-import.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (boardFileAuditCheck.status !== 0 || boardFileAuditCheck.error) process.exit(boardFileAuditCheck.status ?? 1);
const localePureCheck = spawnSync(process.execPath, ['tests/local-tool-locale.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (localePureCheck.status !== 0 || localePureCheck.error) process.exit(localePureCheck.status ?? 1);
const localeNativeCheck = spawnSync(electron, ['tests/local-tool-locale.node.cjs', '--native'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (localeNativeCheck.status !== 0 || localeNativeCheck.error) process.exit(localeNativeCheck.status ?? 1);
const tutorialPureCheck = spawnSync(process.execPath, ['tests/local-tool-tutorials.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (tutorialPureCheck.status !== 0 || tutorialPureCheck.error) process.exit(tutorialPureCheck.status ?? 1);
const tutorialNativeCheck = spawnSync(electron, ['tests/local-tool-tutorials.node.cjs', '--native'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (tutorialNativeCheck.status !== 0 || tutorialNativeCheck.error) process.exit(tutorialNativeCheck.status ?? 1);
const contextMenuPureCheck = spawnSync(process.execPath, ['tests/local-tool-context-menus.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (contextMenuPureCheck.status !== 0 || contextMenuPureCheck.error) process.exit(contextMenuPureCheck.status ?? 1);
const contextMenuNativeCheck = spawnSync(electron, ['tests/local-tool-context-menus.native.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (contextMenuNativeCheck.status !== 0 || contextMenuNativeCheck.error) process.exit(contextMenuNativeCheck.status ?? 1);
const cardExportNativeCheck = spawnSync(electron, ['tests/codex-entry-export.native.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (cardExportNativeCheck.status !== 0 || cardExportNativeCheck.error) process.exit(cardExportNativeCheck.status ?? 1);
const besideAuthorCheck = spawnSync(process.execPath, ['tests/local-tool-beside.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (besideAuthorCheck.status !== 0 || besideAuthorCheck.error) process.exit(besideAuthorCheck.status ?? 1);
const referencePathAuthorCheck = spawnSync(process.execPath, ['tests/local-tool-reference-path.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (referencePathAuthorCheck.status !== 0 || referencePathAuthorCheck.error) process.exit(referencePathAuthorCheck.status ?? 1);
const referencePathNativeCheck = spawnSync(electron, ['tests/local-tool-reference-path.native.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 240000 });
if (referencePathNativeCheck.status !== 0 || referencePathNativeCheck.error) process.exit(referencePathNativeCheck.status ?? 1);
const iconAuthorCheck = spawnSync(process.execPath, ['tests/local-tool-icons.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (iconAuthorCheck.status !== 0 || iconAuthorCheck.error) process.exit(iconAuthorCheck.status ?? 1);
const iconSvgCheck = spawnSync(process.execPath, ['tests/local-tool-icon-svg.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (iconSvgCheck.status !== 0 || iconSvgCheck.error) process.exit(iconSvgCheck.status ?? 1);
const iconSvgGeometryCheck = spawnSync(process.execPath, ['tests/local-tool-icon-svg-geometry.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (iconSvgGeometryCheck.status !== 0 || iconSvgGeometryCheck.error) process.exit(iconSvgGeometryCheck.status ?? 1);
const defaultsAuthorCheck = spawnSync(process.execPath, ['tests/local-tool-defaults.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (defaultsAuthorCheck.status !== 0 || defaultsAuthorCheck.error) process.exit(defaultsAuthorCheck.status ?? 1);
const themeAuthorCheck = spawnSync(process.execPath, ['tests/local-tool-theme.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true });
if (themeAuthorCheck.status !== 0 || themeAuthorCheck.error) process.exit(themeAuthorCheck.status ?? 1);
const mcpResultValuesCheck = spawnSync(process.execPath, ['tests/mcp-result-values.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 240000 });
if (mcpResultValuesCheck.status !== 0 || mcpResultValuesCheck.error) process.exit(mcpResultValuesCheck.status ?? 1);
const iconNativeCheck = spawnSync(electron, ['tests/local-tool-icons.native.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 240000 });
if (iconNativeCheck.status !== 0 || iconNativeCheck.error) process.exit(iconNativeCheck.status ?? 1);
const iconSvgNativeCheck = spawnSync(electron, ['tests/local-tool-icon-svg.native.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 240000 });
if (iconSvgNativeCheck.status !== 0 || iconSvgNativeCheck.error) process.exit(iconSvgNativeCheck.status ?? 1);
const defaultsNativeCheck = spawnSync(electron, ['tests/local-tool-defaults.native.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 240000 });
if (defaultsNativeCheck.status !== 0 || defaultsNativeCheck.error) process.exit(defaultsNativeCheck.status ?? 1);
const themeNativeCheck = spawnSync(electron, ['tests/local-tool-theme.native.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 240000 });
if (themeNativeCheck.status !== 0 || themeNativeCheck.error) process.exit(themeNativeCheck.status ?? 1);
const modelPresentationCheck = spawnSync(electron, ['tests/model-animation-presentation.runner.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 300000 });
if (modelPresentationCheck.status !== 0 || modelPresentationCheck.error) process.exit(modelPresentationCheck.status ?? 1);
const modelPresentationNativeCheck = spawnSync(electron, ['tests/model-animation-presentation.native.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 300000 });
if (modelPresentationNativeCheck.status !== 0 || modelPresentationNativeCheck.error) process.exit(modelPresentationNativeCheck.status ?? 1);
const modelPresentationExtraCheck = spawnSync(electron, ['tests/model-animation-presentation-extra.runner.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 360000 });
if (modelPresentationExtraCheck.status !== 0 || modelPresentationExtraCheck.error) process.exit(modelPresentationExtraCheck.status ?? 1);
const focusAuthorCheck = spawnSync(process.execPath, ['tests/local-tool-focus.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (focusAuthorCheck.status !== 0 || focusAuthorCheck.error) process.exit(focusAuthorCheck.status ?? 1);
const focusControllerCheck = spawnSync(process.execPath, ['tests/local-tool-focus-controller.node.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (focusControllerCheck.status !== 0 || focusControllerCheck.error) process.exit(focusControllerCheck.status ?? 1);
const focusNativeCheck = spawnSync(electron, ['tests/local-tool-focus.native.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (focusNativeCheck.status !== 0 || focusNativeCheck.error) process.exit(focusNativeCheck.status ?? 1);
const tableRowsNativeCheck = spawnSync(electron, ['tests/table-row-order.native.cjs'], { cwd: root, stdio: 'inherit', windowsHide: true, timeout: 280000 });
if (tableRowsNativeCheck.status !== 0 || tableRowsNativeCheck.error) process.exit(tableRowsNativeCheck.status ?? 1);
const suites = [
  ['local-tool-collaborative-rich.table-selection.tsx', 'testTableSelectionControls', 120000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-collaborative-rich.tables.tsx', 'testMountedMovedTableSupport', 120000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-collaborative-rich.tables.tsx', 'testMountedFixedTables', 120000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-collaborative-rich.tables.tsx', 'testPassiveTablePreview', 120000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-tables.source.browser.ts', 'testSourceFixedTables', 120000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-tables.source.browser.ts', 'testSourceTableScopes', 120000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-collaborative-rich.table-axes.tsx', 'testMountedTableAxes', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-table-axes.source.browser.ts', 'testSourceTableAxes', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-collaborative-rich.table-width.tsx', 'testMountedTableWidths', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-table-width.source.browser.ts', 'testSourceTableWidths', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-images.source.browser.ts', 'testSourceImages', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-image-alignment.source.browser.ts', 'testSourceImageAlignment', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-image-formats.source.browser.ts', 'testSourceImageFormats', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-image-cells.source.browser.ts', 'testSourceImageCells', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-table-selection.source.browser.tsx', 'testSourceTableSelection', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-table-header.source.browser.ts', 'testSourceTableHeader', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-table-height.source.browser.ts', 'testSourceTableHeight', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-table-cut.source.browser.tsx', 'testSourceTableCut', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-table-paste.source.browser.tsx', 'testSourceTablePaste', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-table-image-clipboard.source.browser.tsx', 'testSourceTableImageClipboard', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-block-empty-item.browser.tsx', 'testEmptyItemEnter', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-block-empty-item.mcp.browser.tsx', 'testEmptyItemMcp', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-block-empty-item.positions.browser.tsx', 'testEmptyItemPositions', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-rich-save-status.browser.tsx', 'testRichSaveStatus', 60000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-block-editor.browser.tsx', 'testBlockEditor', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-figures.source.browser.ts', 'testSourceFigures', 200000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-block-editor.browser.tsx', 'testEmptyBlockEditor', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-block-editor.browser.tsx', 'testBlockCompositionOrder', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-collaborative-rich.binding.ts', 'testCollaborativeRichBinding', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-collaborative-rich.extensions.ts', 'testCollaborativeRichExtensions', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-collaborative-rich.baseline.tsx', 'testCollaborativeRichBaseline', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-collaborative-rich.initial-authority.tsx', 'testCollaborativeRichInitialAuthority', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-open-document-fields.layout.browser.tsx', 'testLocalToolOpenDocumentFields', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-open-document-fields.layout.browser.tsx', 'testLocalToolOpenDocumentsUnavailable', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-published-scope.browser.tsx', 'testLocalToolPublishedExpiredScope', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-published-document-fields.browser.tsx', 'testLocalToolPublishedDocumentFields', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-published-document-fields.browser.tsx', 'testLocalToolPublishedUnavailable', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-published-document-fields.browser.tsx', 'testLocalToolPublishedFieldsExample', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-open-documents-recovery.browser.tsx', 'testLocalToolOpenDocumentsQueryRecovery', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-convergence-controls.layout.browser.tsx', 'testLocalToolConvergenceControlsLayout', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-convergence.persistence.browser.ts', 'testLocalToolConvergencePersistence', 240000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-source-additive.browser.ts', 'testSourceAdditivePinAndRead', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-source-additive.browser.ts', 'testSourceAdditivePromotion', 120000, 'scripts/run-codex-properties-ui.cjs'],
  ['table-row-order.pure.ts', 'testTableRowOrderPure', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['table-row-order.browser.tsx', 'testTableRowOrderContracts', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['table-row-order.browser.tsx', 'testTableRowOrderUi', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['table-row-order-portability.browser.ts', 'testTableRowOrderPortable', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['table-row-order.native.renderer.ts', 'testTableRowOrderTrustedPointer', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-parity-batch.browser.tsx', 'testParityQueuedTableUndo', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-focus.browser.tsx', 'testLocalToolFocusShell', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-focus.browser.tsx', 'testLocalToolFocusHook', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['place-link-search.browser.tsx', 'testPlaceLinkSearchMatching', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['place-link-search.browser.tsx', 'testPlaceLinkSearchUi', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['place-link-search.browser.tsx', 'testPlaceLinkSearchScopes', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['world-zone-intensity.browser.tsx', 'testWorldZoneIntensityModel', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['world-zone-intensity.browser.tsx', 'testWorldZoneIntensityCanvas', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['world-zone-intensity.browser.tsx', 'testWorldZoneIntensityUi', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['world-zone-intensity.browser.tsx', 'testWorldZoneIntensityMapCommit', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['world-zone-intensity.browser.tsx', 'testWorldZoneIntensityBridge', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-theme.browser.tsx', 'testLocalToolThemeAll', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-defaults.browser.tsx', 'testLocalToolDefaultsAll', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-defaults-hook.browser.tsx', 'testLocalToolDefaultsHookAll', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-defaults-layout.browser.tsx', 'testLocalToolDefaultsLayout', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-defaults-portability.browser.ts', 'testLocalToolDefaultsPortability', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-icon-svg.browser.tsx', 'testLocalToolIconSvgAll', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-icons.browser.tsx', 'testLocalToolIconsAll', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-reference-path.browser.tsx', 'testLocalToolReferencePathAll', 240000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-beside.browser.tsx', 'testLocalToolBesideAll', 240000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-beside.browser.tsx', 'testLocalToolBesideCssUi', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-beside-review.browser.tsx', 'testReviewLocalToolBesideDispatch', 240000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-context-menus.browser.tsx', 'testLocalToolContextMenus', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-context-menus.browser.tsx', 'testLocalToolContextMenuVisual', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-local-tool-context-menus.browser.tsx', 'testReviewLocalToolContextMenus', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-local-tool-context-submenus.browser.tsx', 'testReviewLocalToolContextSubmenus', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['codex-entry-export.browser.tsx', 'testCodexEntryExports', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['codex-entry-export.browser.tsx', 'testCodexEntryExportVisual', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-codex-entry-export.browser.tsx', 'testReviewCodexEntryExports', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-tutorials.browser.tsx', 'testLocalToolTutorials', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['board-file-import.browser.tsx', 'testBoardFileContracts', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-locale.browser.tsx', 'testLocalToolLocaleSourceOwned', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-locale.browser.tsx', 'testLocalToolLocaleHooks', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-locale.browser.tsx', 'testLocalToolLocaleDescribe', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-locale-portability.browser.tsx', 'testLocalToolLocaleCaptured', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-locale-portability.browser.tsx', 'testLocalToolLocaleFormats', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-locale-portability.browser.tsx', 'testLocalToolLocaleReleases', 180000, 'scripts/run-focused-browser-tests.cjs'],

  ['review-board-media-destination.browser.tsx', 'testReviewBoardMediaDestination', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['board-media.browser.tsx', 'testBoardMediaMetadata', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['board-media.browser.tsx', 'testBoardMediaReferenceValidation', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['board-media.browser.tsx', 'testBoardMediaReceipts', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['board-media-ui.browser.tsx', 'testBoardMediaPlayer', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['board-media-ui.browser.tsx', 'testBoardMediaRail', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['board-media-ui.browser.tsx', 'testBoardMediaCanvasFlow', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['board-media-ui.browser.tsx', 'testBoardMediaLayers', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['board-media-ui.browser.tsx', 'testBoardMediaReadLifecycle', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['board-media-ui.browser.tsx', 'testBoardMediaLateAdmission', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['board-media-ui.browser.tsx', 'testBoardMediaReferenceAndDrop', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['board-media-portability.browser.tsx', 'testBoardMediaJson', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['board-media-portability.browser.tsx', 'testBoardMediaDomainCollision', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['board-media-portability.browser.tsx', 'testBoardMediaPortableFormats', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['board-media-portability.browser.tsx', 'testBoardMediaEraRootCollision', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['board-media-portability.browser.tsx', 'testBoardMediaStaticCopy', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['board-media-portability.browser.tsx', 'testBoardMediaArchiveGuard', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['review-board-media-contracts.browser.ts', 'testReviewBoardMediaContracts', 180000],
  ['board-canvas-undo.browser.ts', 'testBoardCanvasUndo', 180000],
  ['board-piles.browser.tsx', 'testBoardPiles', 180000],
  ['world-era-value-codec.browser.ts', 'testWorldEraValueCodec', 60000],
  ['world-eras-adapters.browser.tsx', 'testWorldEraAdapters', 180000],
  ['project-duplicate-independent.browser.ts', 'testProjectDuplicateIndependent', 180000],
  ['project-duplicate-full.browser.ts', 'testProjectDuplicateAllFamilies', 180000],
  ['review-place-icon-catalog-thumbnail.browser.tsx', 'testReviewPlaceCatalogThumbnailReplay', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icon-catalog.browser.tsx', 'testWorldgenPlaceCatalogInspector', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icon-catalog.browser.tsx', 'testWorldgenPlaceCatalogViews', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icon-catalog.browser.tsx', 'testWorldgenPlaceCatalogDpr2', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icon-catalog.browser.tsx', 'testWorldgenPlaceCatalog3D', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icon-catalog.browser.tsx', 'testWorldgenPlaceCatalogPortal', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icon-catalog.browser.tsx', 'testWorldgenPlaceCatalogLegacyLabels', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['worldgen-place-icon-catalog.browser.tsx', 'testWorldgenPlaceCatalogBridge', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['worldgen-place-icon-catalog-worker.browser.ts', 'testWorldgenPlaceCatalogRegion', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['worldgen-place-icon-catalog-worker.browser.ts', 'testWorldgenPlaceCatalogWorker', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['worldgen-place-icon-catalog-worker.browser.ts', 'testWorldgenPlaceCatalogTexture', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['worldgen-place-icon-catalog-portability.browser.ts', 'testWorldgenPlaceCatalogPortability', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-block-evolution.browser.tsx', 'testOwnedEvolutionPin', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-block-evolution.browser.tsx', 'testOwnedEvolutionNative', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-block-evolution.browser.tsx', 'testOwnedEvolutionHost', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-block-evolution.browser.tsx', 'testOwnedEvolutionClientUndo', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-block-evolution.browser.tsx', 'testOwnedEvolutionClientConflicts', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-block-evolution.browser.tsx', 'testOwnedEvolutionNativeTransactions', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-block-evolution.browser.tsx', 'testOwnedEvolutionDock', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-block-evolution.browser.tsx', 'testOwnedEvolutionRetainedPin', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-block-evolution.browser.tsx', 'testOwnedEvolutionPortability', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-local-tool-block-evolution.browser.tsx', 'reviewOwnedEvolutionReadAndNoops', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['review-local-tool-block-evolution.browser.tsx', 'reviewOwnedEvolutionReceiptChain', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['review-local-tool-block-evolution.browser.tsx', 'reviewOwnedEvolutionMetadataCas', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['review-local-tool-block-evolution.browser.tsx', 'reviewOwnedEvolutionAbortAndRetarget', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['review-local-tool-block-evolution.browser.tsx', 'reviewOwnedEvolutionUnsetOpaqueAndViewGuard', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['review-local-tool-block-evolution.browser.tsx', 'reviewOwnedEvolutionCapturedRaw', 180000, 'scripts/run-focused-browser-tests.cjs'],
  ['note-inline-image-ui.browser.tsx', 'testNoteInlineImageUi', 120000],
  ['note-inline-image-ui.browser.tsx', 'testNoteInlineImageUiMountControls', 120000],
  ['note-inline-image-ui.browser.tsx', 'testNoteInlineImageAcquisition', 120000],
  ['note-inline-image-lifecycle.browser.tsx', 'testNoteInlineImageExistingControls', 120000],
  ['note-inline-image-lifecycle.browser.tsx', 'testNoteInlineImageParserAlignment', 120000],
  ['note-inline-image-lifecycle.browser.tsx', 'testNoteInlineImageMcpImageOnly', 120000],
  ['note-inline-image-lifecycle.browser.tsx', 'testNoteInlineImageAsyncLifecycle', 120000],
  ['notes-rich.browser.tsx', 'testNoteInlineImageSanitizer', 120000],
  ['notes-rich-portability.browser.tsx', 'testNoteInlineImageLayoutPortability', 120000],
  ['review-note-inline-images.browser.tsx', 'testReviewNoteReplaceDeletedTwin', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-note-inline-images.browser.tsx', 'testReviewNoteSaveInvalidatesDecode', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-note-inline-images.browser.tsx', 'testReviewNoteReplaceMappedLayout', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-note-inline-images.browser.tsx', 'testReviewNoteGalleryScope', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-note-inline-images.browser.tsx', 'testReviewNoteImageColdPresentation', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-note-inline-images.browser.tsx', 'testReviewNoteImageMcpContracts', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-note-inline-images.browser.tsx', 'testReviewNoteImageCapturedExports', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-worldgen-place-icons.browser.tsx', 'reviewPlaceIconRegionalResourceParticipation', 180000],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsDescriptor', 180000],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsRaster', 180000],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsInspector', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsGalleryRetarget', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsBridge', 180000],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsLease', 180000],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsFeature', 180000],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsImageDocument', 180000],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsView2D', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsTexture', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsViewDpr2', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsFrameHit', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsView3D', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icons.browser.tsx', 'testWorldgenPlaceIconsSatelliteOverlay', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['worldgen-place-icons-portability.browser.ts', 'testWorldgenPlaceIconsPortability', 180000],
  ['worldgen-place-icons-worker.browser.ts', 'testWorldgenPlaceIconsWorkerPreparation', 180000],
  ['worldgen-place-icons-worker.browser.ts', 'testWorldgenPlaceIconsRegionPixels', 180000],
  ['worldgen-place-icons-worker.browser.ts', 'testWorldgenPlaceIconsWorkerPixels', 180000],
  ['worldgen-place-icons-worker.browser.ts', 'testWorldgenPlaceIconsDeepTilePixels', 180000],
  ['worldgen-place-icons-worker.browser.ts', 'testWorldgenPlaceIconsWorkerRetarget', 180000],
  ['worldgen-place-icons-worker.browser.ts', 'testWorldgenPlaceIconsRegionLegacy', 180000],
  ['worldgen-place-icons-worker.browser.ts', 'testWorldgenPlaceIconsRegionFootprint', 180000],
  ['review-worldgen-place-icons.browser.tsx', 'reviewPlaceIconExportResources', 180000],
  ['review-worldgen-place-icons.browser.tsx', 'reviewPlaceIconVisibleCorruption', 180000],
  ['review-worldgen-place-icons.browser.tsx', 'reviewPlaceIconHiddenAndOffViewResources', 180000],
  ['review-worldgen-place-icons.browser.tsx', 'testReviewPlaceIconInspectorLateDecode', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-worldgen-place-icons.browser.tsx', 'testReviewPlaceIconWorldViewExportResources', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-worldgen-place-icons.browser.tsx', 'testReviewPlaceIconWorldViewMapExportResources', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProseSource', 180000],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProseOwned', 180000],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProseParentPending', 180000],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProseRetarget', 180000],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProseFocusPending', 180000],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProseListMarkers', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProsePendingLedger', 180000],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProseDockAndLegacy', 180000],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProseDraftCas', 180000],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProseProfileAndRaster', 180000],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProseBridge', 180000],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProseRuntimeRollback', 180000],
  ['local-tool-rich-prose.browser.tsx', 'testLocalToolRichProseRuntimeTrial', 180000],
  ['local-runtime-errors.browser.tsx', 'testLocalRuntimeErrorsFactory', 180000],
  ['local-runtime-errors.browser.tsx', 'testLocalRuntimeErrorsRender', 180000],
  ['local-runtime-errors.browser.tsx', 'testLocalRuntimeErrorsOperations', 180000],
  ['local-runtime-error-owner.browser.tsx', 'testLocalRuntimeErrorOwnerRuntime', 180000],
  ['local-runtime-error-owner.browser.tsx', 'testLocalRuntimeErrorOwnerCompiled', 180000],
  ['local-tool-rich-prose-portability.browser.tsx', 'testLocalToolRichProseProjection', 180000],
  ['local-tool-rich-prose-portability.browser.tsx', 'testLocalToolRichProseRemap', 180000],
  ['local-tool-rich-prose-portability.browser.tsx', 'testLocalToolRichProseCaptured', 180000],
  ['local-tool-rich-prose-portability.browser.tsx', 'testLocalToolRichProsePublished', 180000],
  ['local-tool-rich-prose-portability.browser.tsx', 'testLocalToolRichProseArchives', 180000],
  ['local-tool-rich-prose-portability.browser.tsx', 'testLocalToolRichProseFolderUndo', 180000],
  ['local-tool-rich-prose-portability.browser.tsx', 'testLocalToolRichProseEraHistory', 180000],
  ['review-local-tool-rich-prose.browser.tsx', 'reviewRichProseParentSavePending', 180000],
  ['review-local-tool-rich-prose.browser.tsx', 'reviewRichProseExplicitBaseAndLateRaster', 180000],
  ['review-local-tool-rich-prose.browser.tsx', 'reviewRichProseCapturedCodecAndPolicies', 180000],
  ['review-local-tool-rich-prose.browser.tsx', 'reviewRichProseBookExitPending', 180000],
  ['review-local-tool-rich-prose.browser.tsx', 'reviewRichProseWritingExitPending', 180000],
  ['review-local-tool-rich-prose.browser.tsx', 'reviewRichProseFrozenEditionAndMissingReferences', 180000],
  ['calendar-banner-images.browser.tsx', 'testCalendarBannerPatternContract'],
  ['calendar-banner-images.browser.tsx', 'testCalendarBannerNormalEditor'],
  ['calendar-banner-images.browser.tsx', 'testCalendarBannerMoveGestures'],
  ['calendar-banner-images.browser.tsx', 'testCalendarBannerLocalImages'],
  ['calendar-banner-images.browser.tsx', 'testCalendarBannerLateImageRetarget'],
  ['calendar-banner-images.browser.tsx', 'testCalendarBannerLinkRetarget'],
  ['calendar-banner-images.browser.tsx', 'testCalendarBannerLegacyAbsences'],
  ['calendar-banner-images.browser.tsx', 'testCalendarBannerWorldMoveAfterRename'],
  ['calendar-banner-presets.browser.tsx', 'testCalendarBannerCatalogContract'],
  ['calendar-banner-presets.browser.tsx', 'testCalendarBannerLiveMoveAndUndo'],
  ['calendar-banner-presets.browser.tsx', 'testCalendarBannerEraAndOuterAbort'],
  ['calendar-banner-presets.browser.tsx', 'testCalendarBannerRemapContract'],
  ['calendar-banner-presets.browser.tsx', 'testCalendarBannerNativeMcp'],
  ['calendar-banner-presets.browser.tsx', 'testCalendarBannerZipImages'],
  ['calendar-banner-presets.browser.tsx', 'testCalendarBannerReadOnlyOutput'],
  ['calendar-banner-presets.browser.tsx', 'testCalendarBannerEraCatalogAndArchive'],
  ['review-calendar-banner-core.browser.tsx', 'reviewBannerCatalogAbsenceAndScopedUndo'],
  ['review-calendar-banner-core.browser.tsx', 'reviewBannerOuterAbortAndReceiptScope'],
  ['review-calendar-banner-core.browser.tsx', 'reviewBannerBridgeParentGuards'],
  ['review-calendar-banner-core.browser.tsx', 'reviewBannerMissingOwnerRemap'],
  ['review-calendar-banner-core.browser.tsx', 'testReviewBannerCopyExplicitColour', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-calendar-banner-core.browser.tsx', 'testReviewBannerEraMoveGestures', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['project-duplicate.browser.ts', 'testProjectDuplicateCore'],
  ['project-duplicate.browser.ts', 'testProjectDuplicateConflicts'],
  ['project-duplicate.browser.ts', 'testProjectDuplicateRollback'],
  ['manuscript-review-migration.browser.ts', 'testManuscriptReviewMigration'],
  ['writing-manuscript-home.browser.tsx', 'testManuscriptHomeSummaryIsolation'],
  ['writing-manuscript-home.browser.tsx', 'testManuscriptHomeEraAndSnapshot'],
  ['writing-manuscript-home.browser.tsx', 'testManuscriptHomeArchiveAndEmpty'],
  ['writing-manuscript-home.browser.tsx', 'testManuscriptHomeEngineUi'],
  ['writing-manuscript-home.browser.tsx', 'testManuscriptHomeLibraryRetarget'],
  ['writing-manuscript-home.browser.tsx', 'testManuscriptHomeUnavailableDate'],
  ['review-writing-manuscript-home.browser.tsx', 'reviewManuscriptHomePublicReadContract'],
  ['review-writing-manuscript-home.browser.tsx', 'reviewManuscriptHomeAtomicReadAndErrors'],
  ['review-writing-manuscript-home.browser.tsx', 'reviewManuscriptHomeEraAndArchivedOrigin'],
  ['review-writing-manuscript-home.browser.tsx', 'reviewManuscriptHomeArchiveTieAndFuture'],
  ['review-writing-manuscript-home.browser.tsx', 'reviewManuscriptHomeLibraryRetargetAndIso'],
  ['review-writing-manuscript-home.browser.tsx', 'reviewManuscriptHomeLatestChapterUi'],
  ['local-tool-asset-files.browser.tsx', 'testLocalToolAssetFiles'],
  ['local-tool-asset-files.browser.tsx', 'testLocalToolAssetFileTransactions'],
  ['local-tool-asset-files.browser.tsx', 'testLocalToolAssetFileMigration'],
  ['local-tool-asset-files.browser.tsx', 'testLocalToolAssetFileUi'],
  ['local-tool-asset-files.browser.tsx', 'testLocalToolFontFaceLifecycle'],
  ['local-tool-asset-files.browser.tsx', 'testLocalToolFontFaceLate'],
  ['local-tool-owned-asset-import.browser.tsx', 'testOwnedLocalAssetImport'],
  ['local-tool-owned-asset-import.browser.tsx', 'testOwnedLocalAssetPickerPersistence'],
  ['local-tool-owned-asset-import.browser.tsx', 'testLocalAssetResolvedTransactions'],
  ['local-tool-asset-files-portability.browser.tsx', 'testLocalToolAssetFilePortability'],
  ['local-tool-asset-files-portability.browser.tsx', 'testLocalToolAssetFileDuplicate'],
  ['local-tool-asset-files-portability.browser.tsx', 'testLocalToolAssetFileFullBackup'],
  ['review-local-tool-asset-files.browser.tsx', 'reviewAssetFilesInventoryAndDomainIsolation'],
  ['review-local-tool-asset-files.browser.tsx', 'reviewAssetFilesCompositeCasAndImportOnly'],
  ['review-local-tool-asset-files.browser.tsx', 'reviewAssetFilesOuterCommitAndAbort'],
  ['review-local-tool-asset-files.browser.tsx', 'reviewAssetFilesCloneAndDuplicateDomains'],
  ['review-local-tool-asset-files.browser.tsx', 'reviewAssetFilesBackupPreflightAndLegacy'],
  ['review-local-tool-asset-files.browser.tsx', 'reviewAssetFilesOwnedWritableImport'],
  ['review-local-tool-asset-files.browser.tsx', 'reviewAssetFilesSourceReferenceTransaction'],
  ['review-local-tool-asset-exports.browser.tsx', 'reviewLocalFontFaceBinding'],
  ['review-local-tool-asset-exports.browser.tsx', 'reviewLocalAssetFinalCsp'],
  ['review-local-tool-asset-exports.browser.tsx', 'reviewLocalAssetPoliciesAndMissingCapture'],
  ['review-local-tool-asset-exports.browser.tsx', 'reviewLocalAssetWikiFinalVisibility'],
  ['review-local-tool-asset-exports.browser.tsx', 'reviewLocalAssetPublishedFreeze'],
  ['local-tool-blocks-retained.browser.ts', 'testRetainedSourceBlockPin'],
  ['tool-dock-retained.browser.ts', 'testDockRetainedPins'],
  ['library-create.browser.ts', 'testLibraryCreate'],
  ['local-tool-book.browser.tsx', 'testSourceBlocksBook', undefined, 'scripts/run-codex-properties-ui.cjs'],
  ['local-tool-host.ui.browser.tsx', 'testLocalToolHostUi', undefined, 'scripts/run-codex-properties-ui.cjs'],
  ['writing-manuscripts.browser.tsx', 'testWritingManuscripts'],
  ['writing-manuscripts-portability.browser.tsx', 'testWritingManuscriptsPortability'],
  ['writing-manuscripts-ui.browser.tsx', 'testManuscriptEngineFlow'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptCapturedHistoryAndOtherEraOwner'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptCapturedArchivedOwner'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptReaderScopeRetarget'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptChapterWinsLibrary'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptNativeDuplicateAndZip'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptPlaybackOwnBaseline'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptProfileIsolation'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptReaderIsolation'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptCatalogUndoIsolation'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptOwnerUndefinedPatch'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptMainPresentationRejects'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptFormCasBaseline'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptLateCoverReader'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptBookImportBoundaries'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptForeignArchivedBookRestore'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptEraHistoryOwner'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptArchivedStructuralOwner'],
  ['review-writing-manuscripts.browser.tsx', 'reviewManuscriptEditionRestoreAndJson'],
  ['local-tool-audio-levels.browser.tsx', 'testAudioLevelsCapability', 180000],
  ['local-tool-audio-levels.browser.tsx', 'testAudioMeasuredPcm', 180000],
  ['local-tool-audio-levels.browser.tsx', 'testAudioNativeLevels', 180000],
  ['local-tool-audio-levels.browser.tsx', 'testAudioLevelsLifecycle', 180000],
  ['local-tool-audio-levels.browser.tsx', 'testAudioPreparedCleanup', 180000],
  ['local-tool-audio-spatial.browser.tsx', 'testAudioStereoPcm', 180000],
  ['local-tool-audio-spatial.browser.tsx', 'testAudioLegacyBackendPan', 180000],
  ['review-local-tool-audio-levels.browser.tsx', 'reviewAudioVariablePcm', 180000],
  ['review-local-tool-audio-levels.browser.tsx', 'reviewAudioNodeFallback', 180000],
  ['review-local-tool-audio-levels.browser.tsx', 'reviewAudioMeterVisibility', 180000],
  ['review-local-tool-audio-levels.browser.tsx', 'reviewAudioSuspendedRead', 180000],
  ['player-attacks.browser.tsx', 'testPlayerAttackEntry', 180000],
  ['player-attacks.browser.tsx', 'testPlayerAttackContract', 180000],
  ['player-attacks.browser.tsx', 'testPlayerAttackValidation', 180000],
  ['player-attacks.browser.tsx', 'testPlayerAttackPaper', 180000],
  ['player-attacks.browser.tsx', 'testPlayerAttackDepth', 180000],
  ['player-attacks.browser.tsx', 'testPlayerAttackSpanishHistory', 180000],
  ['player-attacks.browser.tsx', 'testPlayerAttackConfirmations', 180000],
  ['player-attacks.browser.tsx', 'testPlayerAttackUnicodeContext', 180000],
  ['review-player-attacks.browser.tsx', 'reviewPlayerAttackHistoryIdentity', 180000],
  ['review-player-attacks.browser.tsx', 'reviewPlayerAttackConcurrentCas', 180000],
  ['review-player-attacks.browser.tsx', 'reviewPlayerAttackReadonlyRefresh', 180000],
  ['review-player-attacks.browser.tsx', 'reviewPlayerAttackSpanishDraft', 180000],
  ['review-player-attacks.browser.tsx', 'reviewPlayerAttackLongContext', 180000],
  ['world-graph-display-next.browser.tsx', 'testGraphDisplayLegacySvg', 180000],
  ['world-graph-display-next.browser.tsx', 'testGraphDisplayControls', 180000],
  ['world-graph-display-next.browser.tsx', 'testGraphDisplayContract', 180000],
  ['world-graph-display-next.browser.tsx', 'testGraphDisplayGeometrySvg', 180000],
  ['world-graph-display-next.browser.tsx', 'testGraphDisplaySaveRetry', 180000],
  ['world-graph-display-next.browser.tsx', 'testGraphDisplayEraScope', 180000],
  ['world-graph-display-portability.browser.ts', 'testGraphDisplayJson', 180000],
  ['world-graph-display-portability.browser.ts', 'testGraphDisplayDuplicate', 180000],
  ['world-graph-display-portability.browser.ts', 'testGraphDisplayZip', 180000],
  ['world-graph-display-portability.browser.ts', 'testGraphDisplayNewPortable', 180000],
  ['world-graph-display-portability.browser.ts', 'testGraphDisplayMissingReferences', 180000],
  ['review-world-graph-display.browser.tsx', 'reviewWorldGraphGeometry', 180000],
  ['review-world-graph-display.browser.tsx', 'reviewWorldGraphAsyncSettings', 180000],
  ['review-world-graph-display.browser.tsx', 'reviewWorldGraphMetadataIsolation', 180000],
  ['local-tool-assets.browser.tsx', 'testLocalToolAssets', 180000],
  ['local-tool-assets.browser.tsx', 'testLocalToolAssetEdges', 180000],
  ['local-tool-assets.browser.tsx', 'testLocalToolAssetAliasRevert', 180000],
  ['local-tool-assets.browser.tsx', 'testLocalToolAssetDocumentUndo', 180000],
  ['local-tool-assets.browser.tsx', 'testLocalToolAssetAudioBridge', 180000],
  ['local-tool-assets.browser.tsx', 'testLocalToolAssetCompiledUrls', 180000],
  ['local-tool-assets-portability.browser.tsx', 'testLocalToolAssetPortability', 180000],
  ['local-tool-assets-portability.browser.tsx', 'testLocalToolAssetCodexReading', 180000],
  ['review-local-tool-assets.browser.tsx', 'reviewLocalAssetGalleryCsp', 180000],
  ['review-local-tool-assets.browser.tsx', 'reviewLocalAssetConcurrency', 180000],
  ['review-local-tool-assets.browser.tsx', 'reviewLocalAssetCapturedDrafts', 180000],
  ['review-local-tool-assets.browser.tsx', 'reviewLocalAssetCloneCollision', 180000],
  ['review-local-tool-assets.browser.tsx', 'reviewLocalAssetAbout', 180000],
  ['calendar-banner-shapes.browser.tsx', 'testCalendarBannerShapeContract', 180000],
  ['calendar-banner-shapes.browser.tsx', 'testCalendarBannerShapeRendering', 180000],
  ['calendar-banner-shapes.browser.tsx', 'testCalendarBannerShapeEditor', 180000],
  ['calendar-banner-shapes.browser.tsx', 'testCalendarBannerShapeUndoPortable', 180000],
  ['calendar-banner-shapes.browser.tsx', 'testCalendarBannerShapeFields', 180000],
  ['review-calendar-banner-shapes.browser.tsx', 'reviewBannerShapeErrors', 180000],
  ['review-calendar-banner-shapes.browser.tsx', 'reviewBannerShapeWorldDom', 180000],
  ['review-calendar-banner-shapes.browser.tsx', 'reviewBannerShapeEraPortable', 180000],
  ['local-tool-audio.browser.tsx', 'testLocalToolAudioEngine', 180000],
  ['local-tool-audio.browser.tsx', 'testLocalToolAudioClients', 180000],
  ['review-local-tool-audio.browser.tsx', 'reviewAudioSessionRegistry', 180000],
  ['review-local-tool-audio.browser.tsx', 'reviewAudioHookRetarget', 180000],
  ['review-local-tool-audio.browser.tsx', 'reviewAudioFailedExclusive', 180000],
  ['review-local-tool-audio.browser.tsx', 'reviewAudioExclusiveRace', 180000],
  ['review-local-tool-audio.browser.tsx', 'reviewAudioResumeFailure', 180000],
  ['calendar-event-editor.browser.tsx', 'testCalendarEventEditorEntry', 180000],
  ['review-calendar-reference.browser.tsx', 'reviewCalendarReference', 180000],
  ['review-calendar-reference.browser.tsx', 'reviewCalendarDateEdit', 180000],
  ['review-calendar-event-editor.browser.tsx', 'reviewCalendarEditorFocus', 180000],
  ['notes-rich.browser.tsx', 'testNotesRichContracts', 180000],
  ['notes-rich-ui.browser.tsx', 'testNotesRichUi', 180000],
  ['notes-rich-portability.browser.tsx', 'testNotesRichPortability', 180000],
  ['review-notes-rich.browser.tsx', 'reviewNotesRich', 180000],
  ['world-place-cards.browser.tsx', 'testWorldPlaceCardsUi', 180000],
  ['world-place-cards.browser.tsx', 'testWorldPlaceCardOperations', 180000],
  ['world-place-cards.browser.tsx', 'testWorldPlaceCardMcp', 180000],
  ['world-place-cards.browser.tsx', 'testWorldPlaceCardAtlasEntry', 180000],
  ['world-place-cards.browser.tsx', 'testWorldPlaceCardGenericJson', 180000],
  ['review-world-place-cards.browser.tsx', 'reviewWorldPlaceCards', 180000],
  ['table-filter-operators.browser.tsx', 'testTableFilterOperators'],
  ['table-filter-operators.browser.tsx', 'testTableFilterOptionsUI'],
  ['tiptap-reconnect.browser.tsx', 'testTiptapReconnect'],
  ['review-footnotes-handoff.browser.tsx', 'reviewFootnotesHandoff'],
  ['sheet-confirmations.browser.tsx', 'testSheetConfirmations'],
  ['local-tool-index.browser.tsx', 'testLocalToolIndex'],
  ['review-local-tool-index.browser.tsx', 'reviewLocalToolIndexSelection'],
  ['review-local-tool-index.browser.tsx', 'reviewLocalToolIndexBoundaries'],
  ['local-tool-keyboard-undo.browser.tsx', 'testLocalToolKeyboardUndo'],
  ['review-local-tool-keyboard.browser.tsx', 'reviewLocalToolKeyboard'],
  ['review-local-tool-keyboard.browser.tsx', 'reviewLocalToolKeyboardRetarget'],
  ['review-local-tool-keyboard.browser.tsx', 'reviewLocalToolKeyboardLateFailure'],
  ['review-local-tool-keyboard.browser.tsx', 'reviewLocalToolKeyboardGlobal'],
  ['coc-paper.browser.tsx', 'testCocPaper'],
  ['coc-summary.browser.tsx', 'testCocSummary'],
  ['coc-summary.browser.tsx', 'testCocSummaryUi'],
  ['tool-sheet-compact.browser.tsx', 'testToolSheetCompact'],
  ['codex-read-blocks.browser.tsx', 'testCodexReadBlocks', 180000],
  ['review-codex-reader-independent.browser.tsx', 'reviewCodexReaderNested', 180000],
  ['local-tool-world-live.browser.tsx', 'testWorldCardListLive', 180000],
  ['local-tool-world-live.browser.tsx', 'testLocalToolWorldQueryRaces', 180000],
  ['local-tool-world-live.browser.tsx', 'testLocalToolWorldFakeCommits', 180000],
  ['review-local-tool-world.browser.tsx', 'reviewLocalToolWorld', 180000],
  ['review-coc-summary.browser.tsx', 'reviewCocSummary'],
  ['review-tool-sheet-compact-independent.browser.tsx', 'reviewCompactActionLifetime', 180000],
  ['review-coc-paper.browser.tsx', 'reviewCocPaper'],
  ['wiki-standalone-pages.browser.tsx', 'testWikiEmbeddedSheet'],
  ['review-home-independent.browser.tsx', 'reviewHomeIndependent'],
  ['review-fiction-session-races.browser.tsx', 'testReviewFictionRaces'],
  ['review-wiki-independent.browser.tsx', 'reviewWikiIndependent'],
  ['wiki-standalone-pages.browser.tsx', 'testWikiStandalonePages'],
  ['wiki-curation.browser.tsx', 'testWikiCuration'],
  ['project-home.browser.tsx', 'testProjectHome'],
  ['project-front.browser.tsx', 'testProjectFront'],
  ['outline-tree.browser.ts', 'testOutlineTree'],
  ['project-quick-create-engines.browser.tsx', 'testProjectQuickCreateEngines'],
  ['project-quick-create-engines.browser.tsx', 'testProjectQuickCreateHomeEra'],
  ['campaign-quick-wins.browser.tsx', 'testCampaignQuickWins'],
  ['review-campaign-quickwins.browser.tsx', 'testReviewCampaignQuickWins'],
  ['fiction-sessions.browser.tsx', 'testFictionSessions'],
  ['fiction-session-drafts.browser.tsx', 'testFictionSessionDrafts'],
  ['vvd-codex-aliases.browser.tsx', 'testVvdCodexAliases'],
  ['vvd-reference-edit.browser.tsx', 'testVvdReferenceEdit'],
  ['codex-templates.browser.tsx', 'testCodexTemplates'],
  ['codex-template-hierarchy.browser.tsx', 'testCodexTemplateHierarchy'],
  ['codex-template-presentation.browser.tsx', 'testCodexTemplatePresentation'],
  ['inline-mentions.browser.ts', 'testInlineMentions'],
  ['indexed-mentions.browser.ts', 'testIndexedMentions'],
  ['codex-live-blocks.browser.tsx', 'testCodexLiveBlocks'],
  ['codex-text-links.browser.tsx', 'testCodexTextLinks'],
  ['codex-mention-image.browser.ts', 'testCodexMentionImage'],
  ['codex-mention-image.integration.browser.tsx', 'testCodexMentionImageIntegration'],
  ['world-graph.browser.ts', 'testWorldGraph'],
  ['world-graph-ui.browser.tsx', 'testWorldGraphUi'],
  ['vvd-maps.browser.tsx', 'testVvdMaps'],
  ['vvd-map-versions.browser.tsx', 'testVvdMapVersions'],
  ['vvd-map-import.browser.ts', 'testVvdMapImport'],
  ['worldgen-fixed-sheets.browser.tsx', 'testWorldgenFixedSheets'],
  ['board-freehand.browser.tsx', 'testBoardFreehand'],
  ['relation-trees.browser.tsx', 'testRelationTrees'],
  ['timeline-rich.browser.tsx', 'testTimelineRich'],
  ['timeline-scopes.browser.tsx', 'testTimelineScopes'],
  ['vvd-dictionary.browser.tsx', 'testVvdDictionary'],
  ['dictionary-scripts.browser.tsx', 'testDictionaryScripts'],
  ['vvd-tables.browser.tsx', 'testVvdTables'],
  ['rpg-sheets.browser.tsx', 'testRpgSheets'],
  ['radar.browser.tsx', 'testRadarCharts'],
  ['model-viewer.browser.tsx', 'testModelViewer'],
  ['vvd-media.browser.tsx', 'testVvdMedia'],
  ['media-blocks.browser.tsx', 'testMediaBlocks'],
  ['tool-document-blocks.browser.tsx', 'testToolDocumentBlocks'],
  ['tool-sheet-preview.browser.tsx', 'testToolSheetPreview'],
  ['wiki-export.browser.tsx', 'testWikiExport'],
  ['wiki-presentation.browser.tsx', 'testWikiPresentation'],
  ['wiki-look-changes.browser.tsx', 'testWikiLookChanges'],
  ['codex-reveal.browser.tsx', 'testCodexReveal'],
  ['wiki-map-navigation.browser.tsx', 'testWikiMapNavigation'],
  ['reader-presentation.browser.tsx', 'testReaderPresentation'],
  ['reader-soundtrack.browser.tsx', 'testReaderSoundtrack'],
  ['project-soundtrack.browser.tsx', 'testProjectSoundtrack'],
  ['parallel-drafts.browser.tsx', 'testParallelDrafts'],
  ['project-workspace.browser.tsx', 'testProjectWorkspace'],
  ['project-workspace-engines.browser.tsx', 'testProjectWorkspaceEngines'],
  ['workspace-adapters.browser.ts', 'testWorkspaceAdapters'],
  ['workspace-recovery.browser.ts', 'testWorkspaceRecovery'],
  ['workspace-library.browser.tsx', 'testWorkspaceLibrary'],
  ['conversation-preview.browser.tsx', 'testConversationPreview'],
  ['document-archive.browser.tsx', 'testDocumentArchive'],
  ['vvd-world-portability.browser.ts', 'testVvdWorldPortability'],
  ['world-documents-search.browser.tsx', 'testWorldDocumentsSearch'],
  ['local-tool-presence.hooks.browser.tsx', 'testLocalPresenceHookOwnership'],
  ['local-tool-live-content.source.browser.ts', 'testLiveDocumentContentSource', 120000, 'scripts/run-focused-browser-tests.cjs'],
  ['local-tool-presence.scope.browser.ts', 'testLocalPresenceFinalScope'],
  ['local-tool-presence.scope.browser.ts', 'testLocalPresencePublicationOwners'],
  ['local-tool-sdk.browser.tsx', 'testLocalToolSdk'],
  // Map wave (Ágora 1095).
  ['world-presentation.browser.tsx', 'testWorldPresentationCore'],
  ['world-persistent-hour.browser.tsx', 'testWorldPersistentHour', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-world-persistent-hour.browser.tsx', 'testReviewWorldPersistentHour', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['world-blank-starters.browser.ts', 'testWorldBlankStarters'],
  ['world-measure-area.browser.ts', 'testWorldMeasureArea'],
  ['world-travel-profile.browser.ts', 'testWorldTravelProfile'],
  ['world-map-eras.browser.ts', 'testWorldMapEras'],
  ['world-labels.browser.ts', 'testWorldLabels'],
  ['world-label-format-core.browser.ts', 'testWorldLabelFormatCore', 60000, 'scripts/run-focused-browser-tests.cjs'],
  ['world-label-format.browser.tsx', 'testWorldLabelFormatBridge', 60000, 'scripts/run-focused-browser-tests.cjs'],
  ['world-label-format.browser.tsx', 'testWorldLabelFormatUI', 60000, 'scripts/run-focused-browser-tests.cjs'],
  ['world-stamps.browser.ts', 'testWorldStamps'],
  ['world-journey-playback.browser.ts', 'testWorldJourneyPlayback'],
  ['world-grid.browser.ts', 'testWorldGrid'],
  ['world-reader-fog.browser.ts', 'testReaderFog'],
  ['world-story-events.browser.ts', 'testStoryEvents'],
  ['world-spring.browser.ts', 'testSpringRiver'],
  ['world-roads.browser.ts', 'testWorldRoads'],
  ['world-place-lock.browser.ts', 'testWorldPlaceLock'],
  ['world-lake.browser.ts', 'testWorldLake'],
  ['world-levels.browser.ts', 'testWorldLevels'],
  ['world-roll-name.browser.ts', 'testWorldRollName'],
  ['world-route-words.browser.ts', 'testWorldRouteWords'],
  ['world-crossings.browser.ts', 'testWorldCrossings'],
  ['world-landmass.browser.ts', 'testWorldLandmass'],
  ['world-paint-biome.browser.ts', 'testWorldPaintBiome'],
  ['world-contours.browser.ts', 'testWorldContours'],
  ['world-3d-look.browser.ts', 'testWorld3DLook'],
  ['world-3d-model.browser.ts', 'testWorld3DModel'],
  ['world-terrain-ops.browser.ts', 'testWorldTerrainOps'],
  ['world-light-ways.browser.ts', 'testWorldLightWays'],
  ['world-zones.browser.ts', 'testWorldZones'],
  ['world-sheet.browser.ts', 'testWorldSheet'],
  ['world-trade-routes.browser.ts', 'testWorldTradeRoutes'],
  ['world-story-scenes.browser.ts', 'testWorldStoryScenes'],
  ['world-reader-plus.browser.ts', 'testWorldReaderPlus'],
  ['dictionary-senses.browser.ts', 'testDictionarySenses'],
  ['chapter-place.browser.ts', 'testChapterPlace'],
  ['reader-controls.browser.ts', 'testReaderControls'],
  ['timeline-duplicate.browser.ts', 'testTimelineDuplicate'],
  ['archive-bulk.browser.ts', 'testArchiveBulk'],
  ['sprint-rounds.browser.ts', 'testSprintRounds'],
  ['codex-aliases.browser.tsx', 'testCodexAliases'],
  ['library-folders.browser.tsx', 'testLibraryFolders'],
  ['workspace-tabs.browser.tsx', 'testWorkspaceTabs'],
  ['timeline-tags.browser.ts', 'testTimelineTags'],
  ['codex-genre-pack.browser.tsx', 'testCodexGenrePack'],
  ['writing-blocks.browser.tsx', 'testWritingBlocks'],
  ['prep-blocks-handouts.browser.tsx', 'testPrepBlocksHandouts'],
  ['codex-guided.browser.tsx', 'testCodexGuided'],
  ['project-author.browser.ts', 'testProjectAuthor'],
  ['codex-freeze.browser.ts', 'testCodexFreeze'],
  ['timeline-redate.browser.ts', 'testTimelineRedate'],
  ['dictionary-color.browser.ts', 'testDictionaryColor'],
  ['publishing-review.browser.tsx', 'testPublishingReview'],
  ['publishing-front-matter.browser.tsx', 'testPublishingFrontMatter'],
  ['publishing-book-style.browser.tsx', 'testPublishingBookStyle'],
  ['codex-private-type.browser.tsx', 'testCodexPrivateType'],
  ['codex-required-properties.browser.tsx', 'testCodexRequiredProperties'],
  ['publishing-chapter-images.browser.tsx', 'testPublishingChapterImages'],
  ['dictionary-native-prose.browser.ts', 'testDictionaryNativeProse'],
  ['world-calendar-weeks-moons.browser.ts', 'testWorldCalendarWeeksMoons'],
  ['timeline-precision-settings.browser.ts', 'testTimelinePrecisionSettings'],
  ['timeline-repeat-banners.browser.tsx', 'testTimelineRepeatBanners'],
  ['world-date-picker.browser.tsx', 'testWorldDatePicker'],
  ['world-date-controls.browser.tsx', 'testWorldDateControls', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['world-date-controls.browser.tsx', 'testWorldDateControlsVisual', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['world-date-controls-persistence.browser.tsx', 'testWorldDateControlsPersistence', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['table-edits.browser.tsx', 'testTableEdits'],
  ['codex-card-faces.browser.tsx', 'testCodexCardFaces'],
  ['publishing-inline-images.browser.tsx', 'testPublishingInlineImages'],
  ['writing-email-block.browser.tsx', 'testWritingEmailBlock'],
  ['library-bulk-delete.browser.tsx', 'testLibraryBulkDelete'],
  ['sprint-pause.browser.tsx', 'testSprintPause'],
  ['table-all-types.browser.tsx', 'testTableAllTypes'],
  ['codex-type-picker.browser.tsx', 'testCodexTypePicker'],
  ['wiki-hidden-block.browser.tsx', 'testWikiHiddenBlock'],
  ['tool-dock-tiles.browser.tsx', 'testToolDockTiles'],
  ['publishing-sourcebook.browser.tsx', 'testPublishingSourcebook'],
  ['codex-rules-cards.browser.tsx', 'testCodexRulesCards'],
  ['world-calendar-leap-lens.browser.tsx', 'testWorldCalendarLeapLens'],
  ['block-actions.browser.tsx', 'testBlockActions'],
  ['text-effects.browser.tsx', 'testTextEffects'],
  ['relation-catalogue.browser.tsx', 'testRelationCatalogue'],
  ['codex-card-drop.browser.tsx', 'testCodexCardDrop'],
  ['sound-library.browser.tsx', 'testSoundLibrary'],
  ['cover-vertical-eraser.browser.tsx', 'testCoverVerticalEraser'],
  ['saga-shelf.browser.tsx', 'testSagaShelf'],
  ['create-cover.browser.tsx', 'testCreateCover'],
  ['review-1095c.browser.tsx', 'testReview1095c'],
  ['review-1095d1.browser.ts', 'testReview1095d1'],
  ['compendium-encounter.browser.tsx', 'testCompendiumEncounter'],
  ['table-tools.browser.tsx', 'testTableTools'],
  ['board-context-menu.browser.tsx', 'testBoardContextMenu'],
  ['world-graph-settings.browser.tsx', 'testWorldGraphSettings'],
  ['soundscape.browser.tsx', 'testSoundscape'],
  ['kanban.browser.tsx', 'testKanban'],
  ['session-planner.browser.tsx', 'testSessionPlanner'],
  ['review-1095d3.browser.tsx', 'testReview1095d3'],
  ['table-rules.browser.tsx', 'testTableRules'],
  ['import-paste-epub-pdf.browser.tsx', 'testImportPasteEpubPdf'],
  ['assets-library.browser.tsx', 'testAssetsLibrary'],
  ['assets-library-media-preview.browser.tsx', 'testAssetsLibraryMediaPreview', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-assets-library-media-preview.browser.tsx', 'testReviewAssetsLibraryMediaPreview', 240000, 'scripts/run-codex-properties-ui.cjs'],
  ['review-1095d2b.browser.tsx', 'testReview1095d2b'],
  ['workspace-themes.browser.tsx', 'testWorkspaceThemes'],
  ['review-1095d2a.browser.tsx', 'testReview1095d2a'],
  ['map-portraits.browser.ts', 'testMapPortraits'],
  ['ai-bridge-keys.browser.tsx', 'testAiBridgeKeys'],
  ['world-economy.browser.ts', 'testWorldEconomy'],
  ['world-trade.browser.ts', 'testWorldTrade'],
  ['map-style.browser.ts', 'testMapStyle'],
  ['map-picker.browser.ts', 'testMapPicker'],
  ['map-scale.browser.ts', 'testMapScale'],
  ['map-ground.browser.ts', 'testMapGround'],
  ['world-markdown-export.browser.tsx', 'testWorldMarkdownExport'],
  ['guided-tours.browser.tsx', 'testGuidedTours'],
  ['comments-read-pins.browser.tsx', 'testCommentsReadPins', 180000, 'scripts/run-codex-properties-ui.cjs'],
  ['map-exploration.browser.tsx', 'testMapExploration'],
];
const output = path.join(root, 'work', 'vvd-suite'); fs.mkdirSync(output, { recursive: true });
let checks = 0; const failed = [];
for (const [file, exported, , runner = 'scripts/run-focused-browser-tests.cjs'] of suites) {
  const timeout = 330000 + (runner === 'scripts/run-focused-browser-tests.cjs' ? focusedPreparationMs : 0);
  const result = spawnSync(electron, [runner, `tests/${file}`, exported, '300000'], { cwd: root, encoding: 'utf8', timeout, maxBuffer: 20 * 1024 * 1024, windowsHide: true });
  const log = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error ? '\n' + result.error.stack : ''}`;
  const logPath = path.join(output, `${file}--${exported}.log`);
  fs.writeFileSync(logPath, log);
  const count = (log.match(/^PASS /gm) ?? []).length; checks += count;
  if (result.status !== 0 || result.error) { failed.push(`${file}:${exported}`); console.error(`FAIL ${file}:${exported} — ${logPath}`); }
  else console.log(`PASS ${file}: ${count} groups`);
}
console.log(`VVD offline workflows: ${checks} groups, ${suites.length} suites, ${failed.length} failed. Logs: ${output}`);
if (failed.length) process.exitCode = 1;
