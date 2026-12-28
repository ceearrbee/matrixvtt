import { h } from 'preact';
import { useState, useRef, useEffect } from 'preact/hooks';
import { TemplateIcon } from '../icons/index.jsx';
import { syncActiveMapTool } from '../../map/tool-groups.js';
import { ToolButton } from './ToolButton.jsx';

// [tool id, name, shortcut key]. The keys are bound in map/input/keyboard.js.
const PICKER_ID = 'template-shape-picker';

const SHAPES = [
  ['template-circle', 'Circle', 'T'],
  ['template-cone', 'Cone', 'K'],
  ['template-line', 'Line', 'B'],
  ['template-square', 'Square', 'S'],
];

/**
 * The template button shows the current shape and opens a small picker
 * of the four, so reaching the square is one choice, not three clicks.
 * `Button` draws it: the toolbar's button, or a counter of the tray.
 * @param {{ ui: any, activeTool: string, labels?: boolean, Button?: any }} props
 */
export function TemplateTool({ ui, activeTool, labels = false, Button = ToolButton }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  const active = SHAPES.find(([id]) => id === activeTool);
  const [shapeId, name, key] = active ?? SHAPES[0];

  useEffect(() => {
    if (!open) return undefined;
    const onOutside = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    document.addEventListener('pointerdown', onOutside);
    return () => document.removeEventListener('pointerdown', onOutside);
  }, [open]);

  const focusToggle = () => wrap.current?.querySelector('[data-tool]')?.focus();
  const pick = (id) => {
    syncActiveMapTool(id);
    ui.setDrawTool?.(id);
    setOpen(false);
    focusToggle();
  };
  const onKeyDown = (e) => {
    if (e.key !== 'Escape' || !open) return;
    e.stopPropagation();
    setOpen(false);
    focusToggle();
  };
  // Focus moving to a known place outside closes it. A null target, which
  // Safari gives for a clicked button, is left to the press-outside listener.
  const onFocusOut = (e) => {
    if (open && e.relatedTarget && !wrap.current?.contains(e.relatedTarget)) setOpen(false);
  };
  const visible = active ? `Template: ${name}` : 'Template';
  const tip = `${visible} (${key}). Choose a shape`;

  return h('div', { class: 'dtb-template', ref: wrap, onKeyDown, onFocusOut }, [
    h(Button, {
      labels, active: !!active, icon: h(TemplateIcon, {}), srName: `Template tool, ${name.toLowerCase()}`,
      label: visible, keyHint: key,
      'data-tool': shapeId, 'aria-haspopup': 'true', 'aria-expanded': String(open),
      ...(open ? { 'aria-controls': PICKER_ID } : {}),
      'aria-label': `${visible} (${key})`, title: tip, 'data-tooltip': tip,
      onClick: (e) => { e.stopPropagation(); setOpen((v) => !v); },
    }),
    open && h('div', { id: PICKER_ID, class: 'dtb-template__picker', role: 'group', 'aria-label': 'Template shape', 'data-template-picker-menu': '' },
      SHAPES.map(([id, shapeName, shapeKey]) => h('button', {
        key: id, type: 'button', class: 'dbt dbt--sm dtb-template__shape',
        'data-template-shape': id, 'aria-pressed': String(id === activeTool),
        onClick: (e) => { e.stopPropagation(); pick(id); },
      }, [shapeName, h('kbd', { class: 'dtb-btn__key' }, shapeKey)]))),
  ]);
}
