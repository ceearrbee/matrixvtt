import { describe, it, expect, vi, afterEach } from 'vitest';
import { closeAllOpenModals } from '../ui/modal-host.js';
import { showRoomPreview } from '../standalone/discovery/room-preview.js';

afterEach(() => {
  closeAllOpenModals();
  document.body.innerHTML = '';
});

function previewText(overrides) {
  showRoomPreview({
    roomId: '!r:hs', name: 'The Tavern', memberCount: 2, accessible: true, characters: [], npcs: [], joinRule: 'invite',
    vtt: { campaignName: '', system: 'dnd5e', gmNames: ['Ana'] },
    ...overrides,
  }, { onConfirm: vi.fn() });
  return document.getElementById('room-preview-modal').textContent;
}

describe('join preview campaign line', () => {
  it('shows the campaign name when the campaign has one', () => {
    const text = previewText({ vtt: { campaignName: 'Lost Mines', system: 'dnd5e', gmNames: [] } });
    expect(text).toContain('Campaign: Lost Mines');
  });

  it('falls back to the room name when the campaign has none', () => {
    const text = previewText();
    expect(text).toContain('Campaign: The Tavern');
    expect(text).not.toContain('(unnamed)');
  });

  it('leaves the line out when neither name exists', () => {
    const text = previewText({ name: '!r:hs' });
    expect(text).not.toContain('Campaign:');
    expect(text).not.toContain('(unnamed)');
    expect(text).toContain('System:');
  });
});
