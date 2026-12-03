import { h } from 'preact';
import { docsHref } from '../../utils/docs-link.js';

const POINTS = [
  'Your campaign is kept in its game room on the Matrix server you signed in to. MatrixVTT has no server of its own.',
  'This browser keeps your sign-in, your display preferences, saved dice rolls, chat drafts and a cached copy of the room. Sign out forgets your sign-in. Clear this browser, on the campaign list, removes everything else.',
  'No analytics and no tracking. Fonts, icons and map backgrounds come with the app. It only loads from other sites when someone adds a picture by web address.',
  'Everyone in the game room receives the whole campaign. Content the GM hides is hidden, not secret: any player can read it with another Matrix app.',
];

export function PrivacyNotice() {
  return h('section', { class: 'form-group', 'data-privacy': true, 'aria-labelledby': 'privacy-notice-title' }, [
    h('h4', { id: 'privacy-notice-title', class: 'form-label' }, 'What MatrixVTT stores and where'),
    h('ul', { class: 'editorial-body settings-hint' }, POINTS.map((text) => h('li', null, text))),
    h('a', { href: docsHref('guide/privacy'), target: '_blank', rel: 'noopener' }, 'More about privacy'),
  ]);
}
