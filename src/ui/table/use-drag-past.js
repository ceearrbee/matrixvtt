/**
 * Drag a paper out of its folder and onto the map or the open notebook to
 * show it, or drop it on a name card to give it to that player. A drop
 * anywhere else does nothing. The row's own buttons do the same by keyboard and
 * by touch.
 */
import { useEffect, useRef, useState } from 'preact/hooks';

export function useDragPast(folderRef) {
  const dragged = useRef(/** @type {{ show: () => void, give: ((userId: string) => void) | null } | null} */ (null));
  const [dragging, setDragging] = useState(/** @type {'show' | 'give' | null} */ (null));

  const end = () => {
    dragged.current = null;
    setDragging(null);
  };

  useEffect(() => {
    const isPast = (e) => dragged.current !== null && !folderRef.current?.contains(e.target);
    const onOver = (e) => { if (isPast(e)) e.preventDefault(); };
    const onDrop = (e) => {
      if (!isPast(e)) return;
      e.preventDefault();
      const { show, give } = dragged.current;
      // The row may stop being draggable now, and then it hears no dragend.
      end();
      const at = (selector) => e.target.closest?.(selector);
      // A name card gives it to that player. Only the marked places show everyone.
      const card = give && at('[data-player-id]');
      if (card) give(card.dataset.playerId);
      else if (at('.almanac-map, .notebook[data-open="true"]')) show();
    };
    const onEnd = () => { if (dragged.current !== null) end(); };
    document.addEventListener('dragover', onOver);
    document.addEventListener('drop', onDrop);
    window.addEventListener('dragend', onEnd);
    window.addEventListener('blur', onEnd);
    return () => {
      document.removeEventListener('dragover', onOver);
      document.removeEventListener('drop', onDrop);
      window.removeEventListener('dragend', onEnd);
      window.removeEventListener('blur', onEnd);
    };
  }, []);

  const dragProps = (name, show, give = null) => ({
    draggable: true,
    onDragStart: (e) => {
      // Firefox starts no drag without data.
      e.dataTransfer.setData('text/plain', name);
      dragged.current = { show, give };
      setDragging(give ? 'give' : 'show');
    },
    onDragEnd: end,
  });
  return { dragging, dragProps };
}
