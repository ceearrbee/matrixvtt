/**
 * Auto-fit reads the image width and height, so an image that does not
 * match the squares across and down is called out instead of fitted to
 * the width alone.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fitCellPx, autoFitCellSize } from '../utils/image-fit.js';

describe('fitCellPx', () => {
  it('divides the image by the squares across and down', () => {
    expect(fitCellPx({ imageWidth: 2000, imageHeight: 1500, widthCells: 20, heightCells: 15 }))
      .toMatchObject({ cellPx: 100, uneven: false });
  });

  it('averages the two sizes when they differ a little', () => {
    const fit = fitCellPx({ imageWidth: 2000, imageHeight: 1560, widthCells: 20, heightCells: 15 });
    expect(fit.cellPx).toBe(102);
    expect(fit.uneven).toBe(false);
  });

  it('flags an image whose squares come out different across and down', () => {
    const fit = fitCellPx({ imageWidth: 2000, imageHeight: 1200, widthCells: 20, heightCells: 15 });
    expect(fit).toMatchObject({ across: 100, down: 80, uneven: true });
  });

  it('falls back to the width when the height in squares is blank', () => {
    expect(fitCellPx({ imageWidth: 2000, imageHeight: 1500, widthCells: 20, heightCells: 0 }))
      .toMatchObject({ cellPx: 100, uneven: false });
  });
});

describe('autoFitCellSize', () => {
  let form;
  let ui;

  beforeEach(() => {
    vi.stubGlobal('Image', class {
      set src(_) { this.naturalWidth = 2000; this.naturalHeight = 1200; queueMicrotask(() => this.onload()); }
    });
    form = document.createElement('form');
    form.innerHTML = `
      <input id="map-width" value="20" />
      <input id="map-height" value="15" />
      <input id="map-url" value="https://x/a.png" />
      <input id="map-cell-px" value="40" />
      <button type="button" id="fit"></button>`;
    ui = { _toast: vi.fn() };
  });

  afterEach(() => { vi.unstubAllGlobals(); });

  it('writes the averaged size and says when the image does not match the squares', async () => {
    await autoFitCellSize(form.querySelector('#fit'), ui);
    expect(form.querySelector('#map-cell-px').value).toBe('90');
    expect(ui._toast).toHaveBeenCalledWith(expect.stringMatching(/100 px across and 80 px down/), 'info');
  });

  it('asks for the width first', async () => {
    form.querySelector('#map-width').value = '';
    await autoFitCellSize(form.querySelector('#fit'), ui);
    expect(ui._toast).toHaveBeenCalledWith('Enter the width in squares first.', 'info');
  });
});
