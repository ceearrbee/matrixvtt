/**
 * Entry point for the content library modal. Standalone-only: the raw
 * MatrixClient (needed for the personal library room) is exposed only by
 * ClientManager, so widget mode hides the feature entirely.
 */

import { h } from 'preact';
import { Modal } from '../Modal.jsx';
import { openModal } from '../modal-host.js';
import { LibraryManager } from '../../library/LibraryManager.js';
import { getLibrarySources } from '../../library/sources.js';
import { LibraryBrowser } from './LibraryBrowser.jsx';
import { libraryAvailable } from './availability.js';

export { libraryAvailable };

export function librarySources(ui) {
  const client = ui.widgetManager?.isAppClient ? ui.widgetManager?.getMatrixClient?.() : null;
  const manager = client ? new LibraryManager(client) : null;
  return getLibrarySources(manager, ui.state?.settings);
}

export function openLibraryBrowser(ui, {
  initialSource = null,
  initialKind = '',
  initialSystem = null,
  onInserted = null,
} = {}) {
  const sources = librarySources(ui);
  openModal((close) => h(Modal, {
    id: 'library-modal',
    title: 'Content library',
    maxWidth: '860px',
    autoFocusSelector: '#library-search',
    onClose: close,
  }, h(LibraryBrowser, {
    ui,
    sources,
    initialSource,
    initialKind,
    initialSystem,
    onInserted: onInserted ? () => { close(); onInserted(); } : null,
  })));
}
