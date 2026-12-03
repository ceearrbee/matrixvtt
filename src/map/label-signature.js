// Zoom is part of the key because label width scales with it.
export function labelSignature(tokens, pins, zoom, activeMapId) {
  let sig = `m${activeMapId ?? ''};z${zoom || 1};`;
  for (const token of tokens) {
    sig += `${token.id}|${token.col}|${token.row}|${token.size}|${token.name || ''};`;
  }
  for (const [pid, p] of (pins || new Map())) {
    sig += `p${pid}|${p.col}|${p.row}|${p.label || ''};`;
  }
  return sig;
}
