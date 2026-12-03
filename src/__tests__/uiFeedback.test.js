import { describe, it, expect, vi, afterEach } from 'vitest';

// Sonner delegate spy - covers the toast assertions further down. The
// actual library is mocked so jsdom doesn't try to render the React
// component tree.
const sonnerSpy = vi.hoisted(() => ({
  error: vi.fn(),
  warning: vi.fn(),
  success: vi.fn(),
  info: vi.fn(),
}));
vi.mock('sonner', () => ({
  Toaster: () => null,
  toast: Object.assign((m, o) => {}, sonnerSpy),
}));

import { createMinimalUI } from '../ui/ui-methods.js';

vi.mock('../ui/maps/upload-map-image.js', async (importOriginal) => ({
  ...(await importOriginal()),
  uploadMapImage: vi.fn(async () => { throw new Error('upload fail'); }),
}));

vi.mock('../map-renderer.js', () => ({
  MapRenderer: class {
    constructor() {}
    render() {}
    destroy() {}
  }
}));

vi.mock('../utils/forms.js', () => ({
  FormReader: class {
    constructor() {}
    collect(schema) { return {}; }
    // The map form validates its sizes now; this suite is about the
    // upload path, so the numbers read clean and the errors are empty.
    validate() {
      return { values: { name: 'Test', width_cells: 20, height_cells: 20, cell_px: 40 }, errors: {} };
    }
    getField() { return ''; }
    getCheckbox() { return false; }
  },
  applyFieldErrors: vi.fn(),
}));

function makeUI(isGM = true) {
  const state = {
    roomMembers: [],
    settings: { gm_user_ids: [] },
    isGM: vi.fn().mockReturnValue(isGM)
  };
  const widgetManager = {
    isWidgetStub: true
  };
  return createMinimalUI(state, widgetManager, null);
}

describe('UI feedback accessibility', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('routes error toasts through sonner.toast.error', () => {
    const ui = makeUI();
    document.body.innerHTML = '<div id="vtt-sr-announcements" aria-live="polite" aria-atomic="true"></div>';

    ui._toast('Something failed', 'error');

    expect(sonnerSpy.error).toHaveBeenCalledWith('Something failed', expect.any(Object));
  });

  it('routes success toasts through sonner.toast.success', () => {
    const ui = makeUI();
    ui._toast('Saved', 'success');
    expect(sonnerSpy.success).toHaveBeenCalledWith('Saved', expect.any(Object));
  });

});

describe('UIController - map upload failure', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('toasts the upload failure and saves no map when the map image upload rejects', async () => {
    expectConsoleError('[describeError] Upload failed Error: upload fail');
    const fakeModal = document.createElement('div');
    fakeModal.innerHTML = '<form id="map-form"><select id="map-source-type"><option value="upload" selected>upload</option></select><input id="map-upload" type="file"></form>';
    document.body.appendChild(fakeModal);
    const file = new File([new Uint8Array([1, 2, 3])], 'map.png', { type: 'image/png' });
    Object.defineProperty(fakeModal.querySelector('#map-upload'), 'files', { value: [file] });

    const ui = makeUI();
    ui.state.createMap = vi.fn().mockResolvedValue(undefined);
    const toastSpy = vi.spyOn(ui, '_toast');

    const saved = await ui.submitMapForm(fakeModal);

    expect(saved).toBe(false);
    expect(ui.state.createMap).not.toHaveBeenCalled();
    expect(toastSpy).toHaveBeenCalledWith('Upload failed. Try again.', 'error');
  });
});

describe('UIController - markdown FileReader error feedback', () => {
  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
  });

  it('shows toast when FileReader errors on markdown file input', async () => {
    const origFileReader = globalThis.FileReader;
    // Mock FileReader to always trigger onerror
    globalThis.FileReader = class {
      readAsText() { setTimeout(() => this.onerror?.(new Error('disk read error'))); }
    };

    const ui = makeUI();
    const toastSpy = vi.spyOn(ui, '_toast');
    // Renders a real <Modal> with the markdown import form into the document.
    ui.showImportMarkdownDialog();

    const fileInput = document.querySelector('#md-file-input');
    const fakeFile = new File(['content'], 'test.md', { type: 'text/markdown' });
    Object.defineProperty(fileInput, 'files', { value: [fakeFile] });
    fileInput.dispatchEvent(new Event('change', { bubbles: true }));

    try {
      await vi.waitFor(() => expect(toastSpy).toHaveBeenCalled());
    } finally {
      globalThis.FileReader = origFileReader;
    }
  });
});

describe('UIController.render - missing #app element', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('does not throw when #app element is missing from DOM', () => {
    const ui = makeUI();
    // Ensure #app does not exist
    document.getElementById('app')?.remove();
    expect(() => ui.render()).not.toThrow();
  });
});
