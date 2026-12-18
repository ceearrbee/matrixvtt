/**
 * Drag a paper past the GM screen and onto the map or the open notebook to
 * show it, or drop it on a name card to give it to that player. A drop
 * anywhere else does nothing. The row's own buttons do the same by keyboard and
 * by touch.
 */
import { useEffect, useRef, useState } from 'preact/hooks';

export function useDragPast(screenRef) {
  const dragged = useRef(/** @type {{ show: () => void, give: ((userId: string) => void) | null } | null} */ (null));
  const [dragging, setDragging] = useState(/** @type {'show' | 'give' | null} */ (null));

  const end = () => {
    dragged.current = null;
    setDragging(null);
  };

  useEffect(() => {
    const isPast = (e) => dragged.current !== null && !screenRef.current?.contains(e.target);
    const onOver = (e) => { if (isPast(e)) e.preventDefault(); };
    const onDrop = (e) => {
      if (!isPast(e)) return;
      e.preventDefault();
      const { show, give } = dragged.current;
      // The row may stop being draggable now, and then it hears no dragend.
      end();
      const at = (selector) => e.target.closest?.(selector);
      // A name card gives it to that player. Only the places the screen marks show everyone.
      const card = give && at('[data-player-id]');
      if (card) give(card.dataset.playerId);
      else if (at('.almanac-map, .notebook[data-open="true"]')) show();
    };
    document.addEventListener('dragover', onOver);
    document.addEventListener('drop', onDrop);
    return () => {
      document.removeEventListener('dragover', onOver);
      document.removeEventListener('drop', onDrop);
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
