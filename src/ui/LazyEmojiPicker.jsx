/** The emoji picker. Its table of emojis loads the first time someone opens it. */
import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { describeError, emitVttError } from '../utils/errorHandling.js';

/** @param {Parameters<typeof import('./EmojiPicker.jsx').EmojiPicker>[0]} props */
export function LazyEmojiPicker(props) {
  const [content, setContent] = useState(/** @type {typeof import('./EmojiPicker.jsx') | null} */ (null));
  useEffect(() => {
    import('./EmojiPicker.jsx').then((m) => setContent(() => m), (err) => {
      props.onClose?.();
      emitVttError(describeError('Could not open the emoji picker', err));
    });
  }, []);
  return content && h(content.EmojiPicker, props);
}
