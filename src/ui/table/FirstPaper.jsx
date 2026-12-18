/** The GM's first paper while nothing is selected: begin in the book, invite, then play. */
import { h } from 'preact';
import { roomMembersSignal } from '../../state/signals.js';
import { logVersionSignal } from '../../state/ui-signals.js';
import { LOG_KINDS, TABS } from '../../utils/constants.js';
import { STARTER_SCENE } from '../../content/starter-scene.js';
import { sendPlainChatMessage } from '../chat-send.js';
import { showInvitePlayerModal } from '../InvitePlayerModal.jsx';
import { dayOneStep } from './day-one.js';

export function FirstPaper({ ui }) {
  roomMembersSignal.value; logVersionSignal.value;
  const me = ui.widgetManager?.userId;
  const step = dayOneStep({
    wrote: (ui.activityLog ?? []).some((e) => e.kind === LOG_KINDS.CHAT && e.sender === me),
    memberCount: ui.state.roomMembers?.length ?? 0,
  });
  const paper = (title, text, label, run, primary = true) => h('section', { class: 'sheet-card table-paper', 'aria-label': title ?? 'Sheet' }, [
    title && h('h2', { class: 'gm-paper__title' }, title),
    h('p', { class: 'sheet-card__empty' }, text),
    h('button', { type: 'button', class: `dbt${primary ? ' btn-primary' : ''}`, onClick: run }, label),
  ]);

  if (step === 'begin') {
    return paper('Begin in the book', 'Write how it starts. A map can wait until you need one.', 'Use a sample opening',
      () => sendPlainChatMessage(ui, STARTER_SCENE.handout.content));
  }
  if (step === 'invite') {
    return paper('Invite your players', 'They read the story so far when they join.', 'Invite players', () => showInvitePlayerModal(ui));
  }
  const next = ui.state.map
    ? 'Select a token to read its sheet here.'
    : 'When you need a map, put one down from the next paper.';
  return paper(null, next, 'Party and NPCs', () => ui.switchTab(TABS.PARTY), false);
}
