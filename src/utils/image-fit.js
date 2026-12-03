/**
 * Auto-fit cell-size helper for the maps form. Reads the chosen
 * image's natural size, divides it by the squares across and down, and
 * writes the result into `#map-cell-px`. Replaces a trial-and-error
 * loop: upload, guess px, save, look, adjust, repeat.
 */

// Past this gap the image and the squares across and down disagree.
const UNEVEN_TOLERANCE = 0.05;

/**
 * Pixels per square from both axes. A blank height in squares leaves
 * the width to decide.
 */
export function fitCellPx({ imageWidth, imageHeight, widthCells, heightCells }) {
  const across = imageWidth / widthCells;
  if (!(heightCells > 0)) return { cellPx: Math.round(across), across, down: across, uneven: false };
  const down = imageHeight / heightCells;
  return {
    cellPx: Math.round((across + down) / 2),
    across,
    down,
    uneven: Math.abs(across - down) / Math.max(across, down) > UNEVEN_TOLERANCE,
  };
}

export async function autoFitCellSize(button, ui) {
  const form = button.closest('form');
  if (!form) return;
  const widthCells = parseInt(form.querySelector('#map-width')?.value, 10) || 0;
  const heightCells = parseInt(form.querySelector('#map-height')?.value, 10) || 0;
  if (widthCells <= 0) {
    ui._toast?.('Enter the width in squares first.', 'info');
    return;
  }
  const file = form.querySelector('#map-upload')?.files?.[0];
  const url = (form.querySelector('#map-url')?.value || '').trim();
  const src = file ? URL.createObjectURL(file) : (url || null);
  if (!src) {
    ui._toast?.('Choose a map image (file or URL) first.', 'info');
    return;
  }
  try {
    const dims = await readImageDims(src);
    const fit = fitCellPx({ imageWidth: dims.width, imageHeight: dims.height, widthCells, heightCells });
    if (!Number.isFinite(fit.cellPx) || fit.cellPx < 1) {
      ui._toast?.('Image too small for that many columns.', 'error');
      return;
    }
    const cellInput = form.querySelector('#map-cell-px');
    if (cellInput) {
      cellInput.value = String(fit.cellPx);
      cellInput.dispatchEvent(new Event('input', { bubbles: true }));
    }
    if (fit.uneven) {
      ui._toast?.(
        `Cell size set to ${fit.cellPx} px, but the image fits ${Math.round(fit.across)} px across and ${Math.round(fit.down)} px down. Check the width and height in squares.`,
        'info',
      );
    } else {
      ui._toast?.(`Cell size set to ${fit.cellPx} px (image ${dims.width} by ${dims.height} px).`, 'success');
    }
  } catch (err) {
    ui._toast?.(`Couldn't read image: ${err.message}`, 'error');
  } finally {
    if (file && src.startsWith('blob:')) URL.revokeObjectURL(src);
  }
}

function readImageDims(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('failed to decode'));
    img.src = src;
  });
}
