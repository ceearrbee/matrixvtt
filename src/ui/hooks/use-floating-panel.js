import { useEffect, useRef } from 'preact/hooks';

const KEY_MOVE_PX = 16;
const KEY_MOVES = {
  ArrowLeft: [-KEY_MOVE_PX, 0], ArrowRight: [KEY_MOVE_PX, 0],
  ArrowUp: [0, -KEY_MOVE_PX], ArrowDown: [0, KEY_MOVE_PX],
};

/** The nearest place that keeps the whole panel inside the window. */
function clampToWindow({ x, y }, panel) {
  const width = panel?.offsetWidth || 320;
  const height = panel?.offsetHeight || 200;
  const maxX = Math.max(0, (window.innerWidth || width) - width);
  const maxY = Math.max(0, (window.innerHeight || height) - height);
  return { x: Math.max(0, Math.min(maxX, x)), y: Math.max(0, Math.min(maxY, y)) };
}

/**
 * A fixed panel that is dragged by a handle and moved by the arrow keys.
 * It stays inside the window, also when the window shrinks.
 *
 * @param {{ current: HTMLElement | null }} panelRef
 * @param {{ onGrab?: () => void, onMove?: (pos: { x: number, y: number }) => void }} [on] `onMove` hears only the user's own moves
 */
export function useFloatingPanel(panelRef, { onGrab, onMove } = {}) {
  const pos = useRef(/** @type {{ x: number, y: number } | null} */ (null));
  const grip = useRef(/** @type {{ dx: number, dy: number } | null} */ (null));

  const place = (next) => {
    const panel = panelRef.current;
    if (!panel) return;
    pos.current = clampToWindow(next, panel);
    panel.style.left = `${pos.current.x}px`;
    panel.style.top = `${pos.current.y}px`;
  };
  const move = (next) => { place(next); onMove?.(pos.current); };

  useEffect(() => {
    const onResize = () => { if (pos.current) place(pos.current); };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    if (!panelRef.current) return;
    const rect = panelRef.current.getBoundingClientRect();
    grip.current = { dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    onGrab?.();
  };
  const onPointerMove = (e) => {
    if (grip.current) move({ x: e.clientX - grip.current.dx, y: e.clientY - grip.current.dy });
  };
  const onPointerUp = (e) => {
    grip.current = null;
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };
  const onHandleKeyDown = (e) => {
    const by = KEY_MOVES[e.key];
    if (!by || !pos.current) return;
    e.preventDefault();
    e.stopPropagation();
    move({ x: pos.current.x + by[0], y: pos.current.y + by[1] });
  };

  return { place, dragProps: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp }, onHandleKeyDown };
}
