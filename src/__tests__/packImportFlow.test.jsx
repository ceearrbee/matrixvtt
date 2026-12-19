/** The Import pack button and what it tells the GM; the plan and the writes are in packImport.test.js. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, fireEvent } from '@testing-library/preact';
import { attachIOMethods } from '../ui/io-wiring.js';
import { BackupSection } from '../ui/settings/BackupSection.jsx';
import { VTTError, ErrorType } from '../utils/errorHandling.js';

afterEach(cleanup);

const clock = (id) => ({ id, name: 'Doom', segments: 6, filled: 0, gm_only: true });
const fileOf = (data) => ({ text: async () => (typeof data === 'string' ? data : JSON.stringify(data)) });
const pack = (over = {}) => ({ vtt_export_type: 'pack', ...over });

function makeUi(room = {}) {
  const collection = (items = []) => new Map(items.map((e) => [e.id, e]));
  const ui = /** @type {any} */ ({
    _toast: vi.fn(),
    state: {
      importPack: vi.fn().mockResolvedValue(undefined),
      maps: collection(), pins: collection(), paths: collection(), handouts: collection(),
      npcs: collection(), tables: collection(), clocks: collection(room.clocks), guides: collection(), settings: {},
    },
  });
  attachIOMethods(ui);
  return ui;
}

describe('ui.importPack', () => {
  it('adds the planned entries and reports them', async () => {
    const ui = makeUi();
    await ui.importPack(fileOf(pack({ clocks: [clock('c1'), clock('c2')] })));
    expect(ui.state.importPack).toHaveBeenCalledWith(expect.objectContaining({ added: 2 }));
    expect(ui._toast).toHaveBeenCalledWith('Pack added 2 clocks.', 'success');
  });

  it('warns when some entries were skipped', async () => {
    const ui = makeUi({ clocks: [clock('c1')] });
    await ui.importPack(fileOf(pack({ clocks: [clock('c1'), clock('c2')] })));
    expect(ui._toast).toHaveBeenCalledWith(expect.stringMatching(/added 1 clock.*Skipped 1/), 'warn');
  });

  it('writes nothing when every entry is skipped', async () => {
    const ui = makeUi();
    await ui.importPack(fileOf(pack({ clocks: [{ id: 'bad' }] })));
    expect(ui.state.importPack).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenCalledWith(expect.stringContaining('added nothing'), 'warn');
  });

  it('refuses a file that is not a pack', async () => {
    const ui = makeUi();
    await ui.importPack(fileOf({ vtt_export_type: 'campaign' }));
    await ui.importPack(fileOf('{ nope'));
    expect(ui.state.importPack).not.toHaveBeenCalled();
    expect(ui._toast).toHaveBeenNthCalledWith(1, expect.stringMatching(/not a pack/), 'error');
    expect(ui._toast).toHaveBeenNthCalledWith(2, expect.stringMatching(/could not be read/), 'error');
  });

  it('reports a refused write, such as a player importing', async () => {
    expectConsoleError(/Pack import failed/);
    const ui = makeUi();
    ui.state.importPack.mockRejectedValue(new VTTError(ErrorType.PERMISSION, 'Only the GM can import a pack.'));
    await ui.importPack(fileOf(pack({ clocks: [clock('c1')] })));
    expect(ui._toast).toHaveBeenCalledWith(expect.stringContaining('Only the GM can import a pack.'), 'error');
  });
});

describe('<BackupSection> Import pack', () => {
  it('hands the chosen file to ui.importPack', () => {
    const ui = { importPack: vi.fn() };
    const { container } = render(h(BackupSection, { ui }));
    const input = container.querySelectorAll('input[type="file"]')[1];
    const file = new File(['{}'], 'pack.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(ui.importPack).toHaveBeenCalledWith(file);
    expect([...container.querySelectorAll('button')].some((b) => b.textContent === 'Import pack')).toBe(true);
  });
});
