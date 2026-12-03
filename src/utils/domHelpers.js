
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ESC[c]);
const UNESC = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
/** The inverse of `esc`, for log text that is shown as plain text. */
export const unesc = s => String(s ?? '').replace(/&(?:amp|lt|gt|quot|#39);/g, e => UNESC[e]);

