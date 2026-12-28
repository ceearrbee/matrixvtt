/**
 * GuideCard - the running beat of a guide, as a card in the corner: its text,
 * checks with a math note, choices and Continue. It folds to one button.
 */
import { h } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { GUIDE_PACE } from '../../utils/constants.js';
import { renderMarkdown } from '../../utils/renderMarkdown.js';
import { advance, checkTarget, currentBeat } from '../../engine/guide-runner.js';
import { rollCheck, moveGuide, stopGuide, actingCharacter } from './guide-actions.js';
import './guide-card.css';

const signed = (n) => (n > 0 ? `+${n}` : String(n));

function CheckRow({ ui, check, canRoll, index }) {
  const [result, setResult] = useState(/** @type {any} */ (null));
  const [mathOpen, setMathOpen] = useState(false);
  const [rolling, setRolling] = useState(false);
  const character = actingCharacter(ui.state);
  const found = checkTarget(check, character);
  const mathId = `guide-math-${index}`;
  const roll = async () => {
    setRolling(true);
    try {
      setResult(await rollCheck(ui, check));
    } finally {
      setRolling(false);
    }
  };
  return h('li', { class: 'guide-check' }, [
    h('div', { class: 'guide-check__head', key: 'head' }, [
      h('span', { class: 'guide-check__label' }, found ? `${check.label} (target ${found.target})` : check.label),
      canRoll && found && h('span', { class: 'muted-small' }, `${character.name} rolls`),
      canRoll && h('button', {
        type: 'button', class: 'dbt dbt--sm btn-primary', 'aria-label': `Roll ${check.label}`,
        disabled: !found || result !== null || rolling, onClick: roll,
      }, 'Roll'),
      h('button', {
        type: 'button', class: 'dbt dbt--sm', 'aria-expanded': String(mathOpen), 'aria-controls': mathId,
        'aria-label': mathOpen ? 'Hide the math' : 'Show the math', onClick: () => setMathOpen(!mathOpen),
      }, mathOpen ? 'Hide the math' : 'Show the math'),
    ]),
    !found && h('p', { class: 'muted-small', key: 'needs' }, `Needs a character with ${check.field}.`),
    mathOpen && h('ul', { id: mathId, class: 'guide-check__math', key: 'math' }, [
      check.math && h('li', { key: 'note' }, check.math),
      ...check.modifiers.map((m, i) => h('li', { key: i }, `${m.label} ${signed(m.value)}`)),
      found && h('li', { key: 'target' }, `Target ${found.target}`),
    ]),
    result && h('p', { class: 'guide-check__result', role: 'status', key: 'result' },
      `Rolled ${result.total} against ${result.target}. ${result.text}`),
  ]);
}

function BeatView({ ui, beat, canAct, picked, onPick }) {
  return h('div', { class: 'guide-card__beat' }, [
    h('h3', { class: 'guide-card__beat-title', key: 'title' }, beat.title),
    h('div', {
      class: 'markdown floating-doc__markdown', key: 'text',
      dangerouslySetInnerHTML: { __html: renderMarkdown(beat.text) },
    }),
    ui.state.isGM() && beat.gm_text && h('p', { class: 'guide-card__gm', key: 'gm' }, [h('b', null, 'For the GM: '), beat.gm_text]),
    beat.checks.length > 0 && h('ul', { class: 'guide-card__checks', key: 'checks' },
      beat.checks.map((check, i) => h(CheckRow, { key: i, ui, check, canRoll: canAct, index: i }))),
    canAct && beat.choices.length > 0 && h('div', { class: 'guide-card__choices', role: 'group', 'aria-label': 'Choices', key: 'choices' },
      beat.choices.map((choice) => h('button', {
        key: choice.label, type: 'button', class: 'dbt dbt--sm', 'aria-pressed': String(picked === choice), onClick: () => onPick(choice),
      }, choice.label))),
    picked && h('p', { class: 'guide-card__feedback', role: 'status', key: 'feedback' }, picked.feedback),
  ]);
}

/** @param {{ ui: any, guide: any, position: any }} props */
export function GuideCard({ ui, guide, position }) {
  const [folded, setFolded] = useState(false);
  const [pick, setPick] = useState(/** @type {any} */ (null));
  const toggle = useRef(/** @type {HTMLButtonElement | null} */ (null));
  const beat = currentBeat(guide, position);
  const picked = pick?.beatId === beat.id ? pick.choice : null;
  const canAct = guide.pace === GUIDE_PACE.SELF || ui.state.isGM();
  const finishes = !advance(guide, position, picked?.goto_beat_id).active;
  // A fold or an unfold replaces the button that was pressed, so focus goes to the one that took its place.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else toggle.current?.focus();
  }, [folded]);

  if (folded) {
    return h('button', {
      type: 'button', class: 'dbt guide-card__open', ref: toggle, onClick: () => setFolded(false),
    }, `Adventure: ${guide.name}`);
  }
  return h('aside', {
    class: 'floating-doc guide-card', role: 'region', 'aria-label': `Adventure: ${guide.name}`,
    onKeyDown: (e) => { if (e.key === 'Escape') setFolded(true); },
  }, [
    h('header', { class: 'guide-card__header', key: 'header' }, [
      h('span', { class: 'floating-doc__title' }, guide.name),
      h('button', {
        type: 'button', class: 'floating-doc__close', ref: toggle, 'aria-label': 'Fold the guide', title: 'Fold the guide (Escape)',
        onClick: () => setFolded(true),
      }, '−'),
    ]),
    h('div', { class: 'floating-doc__body', key: 'body' }, h(BeatView, {
      key: beat.id, ui, beat, canAct, picked, onPick: (choice) => setPick({ beatId: beat.id, choice }),
    })),
    h('footer', { class: 'guide-card__footer', key: 'footer' }, [
      ui.state.isGM() && h('button', { type: 'button', class: 'dbt dbt--sm', onClick: () => stopGuide(ui, guide) }, 'Stop'),
      canAct ? h('button', {
        type: 'button', class: 'dbt dbt--sm btn-primary',
        onClick: async () => { await moveGuide(ui, guide, position, picked?.goto_beat_id); setPick(null); },
      }, finishes ? 'Finish' : 'Continue')
        : h('p', { class: 'muted-small' }, 'Waiting for the GM to continue.'),
    ]),
  ]);
}
