import { useEffect, useState } from 'preact/hooks';
import { describeError, emitVttError } from '../utils/errorHandling.js';

/**
 * The Table shell component once its chunk has loaded. `pending` is true
 * until then, and false after a failed load, so the caller can show Classic.
 */
export function useTableShell(wanted) {
  const [shell, setShell] = useState(/** @type {{ TableShell: any } | null} */ (null));
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!wanted) {
      if (failed) setFailed(false);
      return;
    }
    if (shell || failed) return;
    import('./table/TableShell.jsx').then(setShell, (err) => {
      setFailed(true);
      emitVttError(describeError('Could not load Table look', err));
    });
  }, [wanted, shell, failed]);

  return { TableShell: wanted && shell ? shell.TableShell : null, pending: wanted && !shell && !failed };
}
