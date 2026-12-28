/** The guide's window. Its text loads the first time someone opens it. */
import { h } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { guideOpenSignal, guideShowingSignal, closeGuide } from '../../guide-state.js';
import { FloatingPopup } from '../../popups/FloatingPopup.jsx';
import { Tour } from '../../tour/Tour.jsx';
import { startTour, tourRunningSignal } from '../../tour/tour-state.js';
import { settingsSignal } from '../../../state/signals.js';
import { describeError, emitVttError } from '../../../utils/errorHandling.js';
import { showPane } from '../phone-panes.js';
import { notebookPageSignal } from '../../../state/ui-signals.js';

export function GuideHost({ ui, phone }) {
  settingsSignal.value;
  const open = guideOpenSignal.value;
  const showing = guideShowingSignal.value;
  const [content, setContent] = useState(/** @type {typeof import('./GuideBody.jsx') | null} */ (null));
  const [pinned, setPinned] = useState(false);
  const [place, setPlace] = useState({ query: '', chapter: null, topic: null });

  useEffect(() => closeGuide, []);
  useEffect(() => {
    if (!open || content) return;
    import('./GuideBody.jsx').then((m) => setContent(() => m), (err) => {
      closeGuide();
      emitVttError(describeError('Could not open the guide', err));
    });
  }, [open]);
  // Coming back from Show me lands on the topic the reader left.
  useEffect(() => {
    if (open && content && !showing) /** @type {HTMLElement | null} */ (document.querySelector('.guide-topic__title[aria-expanded="true"]'))?.focus();
  }, [showing]);

  if (!open || tourRunningSignal.value) return null;
  if (showing) {
    const { title, text, show } = showing;
    return h(Tour, {
      steps: [{ anchor: (phone && show.phoneAnchor) || show.anchor, pane: show.pane, title, body: text[0] }],
      prepare: (step) => {
        if (step.anchor === 'story' || step.anchor === 'composer') notebookPageSignal.value = 'story';
        else if (step.anchor === 'journal') notebookPageSignal.value = 'journal';
        if (phone) showPane(step.pane);
      },
      onEnd: () => { guideShowingSignal.value = null; },
      doneLabel: 'Back to guide',
    });
  }
  const { system, systemConfig: ruleset } = ui.state.settings ?? {};
  return h(FloatingPopup, {
    open, name: 'guide', title: 'Guide', onClose: closeGuide, pinned: pinned && !phone, onTogglePin: phone ? undefined : () => setPinned((v) => !v),
  }, content
    ? h(content.GuideBody, {
      viewer: { isGM: ui.state.isGM(), system, ruleset }, phone, place, onPlace: setPlace,
      onShow: (topic) => { guideShowingSignal.value = topic; },
      onTour: () => { closeGuide(); startTour(); },
    })
    : h('p', { class: 'guide__loading' }, 'Opening the guide…'));
}
