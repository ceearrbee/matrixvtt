/** A map thumbnail asks the homeserver for a small picture, not the full map image. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { h } from 'preact';
import { render, cleanup, waitFor } from '@testing-library/preact';
import { resolveMedia, _resetMediaCache } from '../utils/media-cache.js';
import { ClientManager } from '../client/ClientManager.js';
import { WidgetManager } from '../widget/WidgetManager.js';
import { MapThumb } from '../ui/maps/MapThumb.jsx';
import { homeserverSignal, mediaDownloaderSignal } from '../state/ui-signals.js';

const MXC = 'mxc://hs.example/abc123';
const SIZE = { width: 112, height: 84 };
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  _resetMediaCache();
  homeserverSignal.value = 'https://hs.example';
  let n = 0;
  globalThis.URL.createObjectURL = vi.fn(() => `blob:mock/${n++}`);
  globalThis.URL.revokeObjectURL = vi.fn();
  mediaDownloaderSignal.value = vi.fn(async () => new Blob(['img']));
});

afterEach(() => {
  cleanup();
  homeserverSignal.value = null;
  mediaDownloaderSignal.value = null;
  vi.restoreAllMocks();
});

describe('resolveMedia with a size', () => {
  it('hands the size to the downloader and keeps it apart from the full image', async () => {
    resolveMedia(MXC, undefined, SIZE);
    await settle();
    const small = resolveMedia(MXC, undefined, SIZE);
    expect(small).toMatch(/^blob:/);
    expect(mediaDownloaderSignal.value).toHaveBeenCalledWith(MXC, SIZE);

    expect(resolveMedia(MXC)).toBeNull();
    await settle();
    expect(resolveMedia(MXC)).not.toBe(small);
    expect(mediaDownloaderSignal.value).toHaveBeenLastCalledWith(MXC, undefined);
  });

  it('asks the legacy thumbnail path when no downloader is published', () => {
    mediaDownloaderSignal.value = null;
    expect(resolveMedia(MXC, undefined, SIZE))
      .toBe('https://hs.example/_matrix/media/v3/thumbnail/hs.example/abc123?width=112&height=84&method=scale');
  });

  it('leaves a plain url alone', () => {
    expect(resolveMedia('https://cdn.example/a.png', undefined, SIZE)).toBe('https://cdn.example/a.png');
  });
});

describe('ClientManager.downloadMedia with a size', () => {
  function makeManager() {
    const cm = Object.create(ClientManager.prototype);
    cm.userId = '@a:hs.example';
    cm._client = { accessToken: 'at-0', homeserver: 'https://hs.example' };
    Object.defineProperty(cm, 'homeserver', { value: 'https://hs.example' });
    return cm;
  }
  const blob = new Blob(['x']);
  const reply = (status) => ({ ok: status === 200, status, blob: async () => blob });

  it('fetches the authenticated thumbnail endpoint', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(/** @type {any} */ (reply(200)));
    await expect(makeManager().downloadMedia(MXC, SIZE)).resolves.toBe(blob);
    expect(fetchSpy.mock.calls[0][0])
      .toBe('https://hs.example/_matrix/client/v1/media/thumbnail/hs.example/abc123?width=112&height=84&method=scale');
  });

  it('falls back to the full image when the server has no thumbnail', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(/** @type {any} */ (reply(404)))
      .mockResolvedValueOnce(/** @type {any} */ (reply(200)));
    await expect(makeManager().downloadMedia(MXC, SIZE)).resolves.toBe(blob);
    expect(fetchSpy.mock.calls[1][0]).toBe('https://hs.example/_matrix/client/v1/media/download/hs.example/abc123');
  });
});

describe('WidgetManager.downloadMedia with a size', () => {
  it('downloads the full file, because the host API has no thumbnail call', async () => {
    const wm = new WidgetManager();
    const blob = new Blob(['img']);
    wm.widgetApi = { downloadFile: vi.fn().mockResolvedValue({ file: blob }) };
    expect(await wm.downloadMedia(MXC, SIZE)).toBe(blob);
    expect(wm.widgetApi.downloadFile).toHaveBeenCalledWith(MXC);
  });
});

describe('MapThumb', () => {
  it('requests a 112 by 84 thumbnail of an uploaded map image', async () => {
    const { container } = render(h(MapThumb, { map: { image_url: MXC } }));
    await waitFor(() => expect(container.querySelector('img.map-thumb')).not.toBeNull());
    expect(mediaDownloaderSignal.value).toHaveBeenCalledWith(MXC, SIZE);
  });
});
