import { describe, it, expect, beforeEach } from 'vitest';
import { resolveMedia, _resetMediaCache } from '../utils/media-cache.js';
import { homeserverSignal, accessTokenSignal } from '../state/ui-signals.js';

describe('Strict MXC URL Validation', () => {
  beforeEach(() => {
    _resetMediaCache();
    homeserverSignal.value = 'https://hs.example';
    accessTokenSignal.value = 'token123';
  });

  it('rejects path traversal and invalid syntax in mxc URLs', () => {
    expect(resolveMedia('mxc://hs.example/../../etc/passwd')).toBe('');
    expect(resolveMedia('mxc://hs.example/sub/folder/file')).toBe('');
    expect(resolveMedia('mxc://hs.example/file\x00name')).toBe('');
    expect(resolveMedia('mxc:///missing_server')).toBe('');
  });

  it('rejects path traversal in http, https, and relative URLs', () => {
    expect(resolveMedia('https://example.com/../evil.png')).toBe('');
    expect(resolveMedia('/../icons/sword.svg')).toBe('');
    expect(resolveMedia('//evil.example.com/asset.png')).toBe('');
  });

  it('allows valid mxc and safe URLs', () => {
    const validMxc = 'mxc://hs.example/valid_media_123';
    expect(resolveMedia(validMxc)).toBe('https://hs.example/_matrix/media/v3/download/hs.example/valid_media_123');
    expect(resolveMedia('https://example.com/safe/icon.png')).toBe('https://example.com/safe/icon.png');
    expect(resolveMedia('/icons/sword.svg')).toBe('/icons/sword.svg');
  });
});
