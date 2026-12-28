/** What a GM without players does first: begin in the book, then invite. */
import { h } from 'preact';
import { roomMembersSignal } from '../../state/signals.js';
import { logVersionSignal } from '../../state/ui-signals.js';
import { LOG_KINDS } from '../../utils/constants.js';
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
  const invite = ['Invite players', () => showInvitePlayerModal(ui)];
  const paper = (title, text, ...buttons) => h('section', { class: 'first-paper', 'aria-label': title }, [
    h('h2', { class: 'gm-paper__title' }, title),
    h('p', { class: 'sheet-card__empty' }, text),
    h('div', { class: 'row-md row--wrap' }, buttons.map(([label, run], i) => h('button', {
      key: label, type: 'button', class: i === 0 ? 'dbt btn-primary' : 'dbt', onClick: run,
    }, label))),
  ]);

  if (step === 'begin') {
    return paper('Begin in the book', 'Write how it starts. A map can wait until you need one.',
      ['Use a sample opening', () => sendPlainChatMessage(ui, STARTER_SCENE.handout.content)], invite);
  }
  if (step === 'invite') {
    return paper('Invite your players', 'They read the story so far when they join.', invite);
  }
  return null;
}
