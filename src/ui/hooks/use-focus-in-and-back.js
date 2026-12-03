import { useEffect } from 'preact/hooks';

/** Focus `ref` on mount; on unmount, return focus to the opener unless the user has moved it elsewhere. */
export function useFocusInAndBack(ref) {
  useEffect(() => {
    const opener = document.activeElement;
    const panel = ref.current;
    panel.focus();
    return () => {
      const active = document.activeElement;
      const stillOurs = !active || active === document.body || panel.contains(active);
      if (stillOurs && opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);
}
