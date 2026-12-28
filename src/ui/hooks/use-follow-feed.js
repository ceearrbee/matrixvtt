/**
 * Scrolling of the story. It follows new entries while the reader is at the
 * end. Scrolled up, what they read stays where it is, whatever is added or
 * dropped above it.
 */
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';

const NEAR_END_PX = 32;

const atEnd = (feed) => feed.scrollHeight - feed.scrollTop - feed.clientHeight < NEAR_END_PX;

function firstInView(feed) {
  const node = [...feed.children].find((el) => el.tagName !== 'BUTTON' && el.offsetTop + el.offsetHeight > feed.scrollTop);
  return node ? { node, top: node.offsetTop } : null;
}

/**
 * @param {any} newest the newest entry of the log
 * @param {{ mine: boolean, view: string }} about `mine`: this user wrote it. `view`: filter and search; a change goes to the end
 */
export function useFollowFeed(newest, { mine, view }) {
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  const following = useRef(true);
  const reading = useRef(/** @type {{ node: HTMLElement, top: number } | null} */ (null));
  const last = useRef({ newest, view });
  const [hasNew, setHasNew] = useState(false);

  const toEnd = () => {
    following.current = true;
    if (ref.current) ref.current.scrollTop = ref.current.scrollHeight;
    setHasNew(false);
  };

  useLayoutEffect(() => {
    const feed = ref.current;
    const arrived = newest !== last.current.newest;
    const turned = view !== last.current.view;
    last.current = { newest, view };
    if (following.current || turned || (arrived && mine)) return toEnd();
    const anchor = reading.current;
    if (anchor?.node.isConnected) feed.scrollTop += anchor.node.offsetTop - anchor.top;
    reading.current = firstInView(feed);
    if (arrived) setHasNew(true);
    return undefined;
  });

  // Turning a page, moving the notebook or a taller message box changes the height.
  useEffect(() => {
    if (typeof ResizeObserver !== 'function') return undefined;
    const observer = new ResizeObserver(() => { if (following.current) toEnd(); });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  const onScroll = () => {
    const feed = ref.current;
    // A hidden page has no height and tells nothing.
    if (!feed.clientHeight) return;
    following.current = atEnd(feed);
    if (following.current) setHasNew(false);
    else reading.current = firstInView(feed);
  };

  return { ref, onScroll, hasNew, toEnd };
}
