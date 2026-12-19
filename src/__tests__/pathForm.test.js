/**
 * The path form behind the Connect pins tool: Cancel left, Add path right,
 * and the writer gets the two pins, the map and only the fields filled in.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, fireEvent, waitFor } from '@testing-library/preact';
import { showPathForm } from '../map/actions/connect-pins.js';
import { closeAllOpenModals } from '../ui/modal-host.js';

afterEach(() => {
  closeAllOpenModals();
  cleanup();
  document.body.innerHTML = '';
});

const $ = (sel) => /** @type {any} */ (document.querySelector(sel));

const makeMr = () => /** @type {any} */ ({
  state: {
    isGM: () => true,
    activeMapId: 'map-a',
    pins: new Map([['p1', { label: 'Inn' }], ['p2', { label: 'Bridge' }]]),
    paths: new Map(),
    addPath: vi.fn().mockResolvedValue(undefined),
  },
});

describe('path form', () => {
  it('names the two pins and offers Cancel then Add path', () => {
    showPathForm(makeMr(), 'p1', 'p2');
    expect($('#path-form-modal').textContent).toContain('Connect Inn to Bridge');
    const labels = [...$('[data-path-form]').querySelectorAll('.form-footer button')].map((b) => b.textContent);
    expect(labels).toEqual(['Cancel', 'Add path']);
  });

  it('adds a GM-only path with no label or cost by default', async () => {
    const mr = makeMr();
    showPathForm(mr, 'p1', 'p2');
    fireEvent.submit($('[data-path-form]'));
    await waitFor(() => expect(mr.state.addPath).toHaveBeenCalled());
    expect(mr.state.addPath).toHaveBeenCalledWith({
      id: 'path-1', map_id: 'map-a', from_pin_id: 'p1', to_pin_id: 'p2', gm_only: true,
    });
  });

  it('passes label, cost and the shown-to-players choice', async () => {
    const mr = makeMr();
    showPathForm(mr, 'p1', 'p2');
    $('#path-label-input').value = ' Old road ';
    $('#path-cost-input').value = '2 days';
    $('#path-gm-only').checked = false;
    fireEvent.submit($('[data-path-form]'));
    await waitFor(() => expect(mr.state.addPath).toHaveBeenCalled());
    expect(mr.state.addPath).toHaveBeenCalledWith({
      id: 'path-1', map_id: 'map-a', from_pin_id: 'p1', to_pin_id: 'p2',
      gm_only: false, label: 'Old road', cost: '2 days',
    });
  });

  it('refuses a label over 40 characters', async () => {
    const mr = makeMr();
    showPathForm(mr, 'p1', 'p2');
    $('#path-label-input').value = 'x'.repeat(41);
    fireEvent.submit($('[data-path-form]'));
    await waitFor(() => expect($('#path-label-input').getAttribute('aria-invalid')).toBe('true'));
    expect(mr.state.addPath).not.toHaveBeenCalled();
  });
});
