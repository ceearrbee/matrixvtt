/**
 * Shared EmptyState helper.
 */
import { describe, it, expect, vi } from 'vitest';
import { render } from 'preact';
import { h } from 'preact';
import { EmptyState } from '../ui/EmptyState.jsx';
import { SceneIcon } from '../ui/icons/index.jsx';

function mount(node) {
  const host = document.createElement('div');
  document.body.appendChild(host);
  render(node, host);
  return host;
}

describe('EmptyState component', () => {
  it('renders the message with no button when cta is omitted', () => {
    const host = mount(h(EmptyState, { message: 'No skills defined' }));
    expect(host.querySelector('.empty-state__msg')?.textContent).toBe('No skills defined');
    expect(host.querySelector('button')).toBeNull();
  });

  it('renders the CTA button and fires onClick', () => {
    const onClick = vi.fn();
    const host = mount(h(EmptyState, { message: 'No skills', cta: { label: '+ Add Skill', onClick } }));
    const btn = host.querySelector('button');
    expect(btn?.textContent).toBe('+ Add Skill');
    btn.click();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('uses role=status so screen readers announce the empty state', () => {
    const host = mount(h(EmptyState, { message: 'No notes' }));
    expect(host.querySelector('[role="status"]')).not.toBeNull();
  });
});

describe('EmptyState - hero form (icon + title + secondary)', () => {
  it('renders icon + title + body + primary CTA', () => {
    const host = mount(h(EmptyState, {
      Icon: SceneIcon,
      title: 'No scenes yet',
      body: 'Start a scene to organize chat under a story beat.',
      cta: { label: 'Start a scene', onClick: () => {} },
    }));
    expect(host.querySelector('.empty-state__glyph svg')).not.toBeNull();
    expect(host.querySelector('.empty-state__title').textContent).toBe('No scenes yet');
    expect(host.textContent).toContain('Start a scene to organize chat');
    expect(host.querySelector('.empty-state__cta').textContent).toBe('Start a scene');
  });

  it('secondary button is wired and fires its onClick', () => {
    const sec = vi.fn();
    const host = mount(h(EmptyState, {
      title: 'Welcome',
      cta: { label: 'Get started', onClick: () => {} },
      secondary: { label: 'Take the tour', onClick: sec },
    }));
    const secondary = host.querySelector('.empty-state__secondary');
    expect(secondary).not.toBeNull();
    secondary.click();
    expect(sec).toHaveBeenCalledOnce();
  });

  it('renders with only an icon + title (no body, no CTA)', () => {
    const host = mount(h(EmptyState, { Icon: SceneIcon, title: 'Quiet here' }));
    expect(host.querySelector('.empty-state__glyph svg')).not.toBeNull();
    expect(host.querySelector('.empty-state__title').textContent).toBe('Quiet here');
    expect(host.querySelector('button')).toBeNull();
  });
});
