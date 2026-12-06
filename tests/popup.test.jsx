import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Popup } from '../src/PopupView.jsx';

afterEach(cleanup);

function fixture(overrides = {}) {
  return {
    capture: async () => 'Buenos días',
    settings: async () => ({ speed: 1, target: 'en' }),
    save: vi.fn(async () => {}),
    speak: vi.fn(async () => {}),
    stop: vi.fn(async () => {}),
    preload: vi.fn(async () => {}),
    subscribe: () => () => {},
    detect: async () => 'es',
    translate: async () => 'Good morning',
    ...overrides,
  };
}

it('reads the captured selection at the configured speed', async () => {
  const api = fixture({ settings: async () => ({ speed: 0.8, target: 'en' }) });
  render(<Popup api={api} />);
  await screen.findByDisplayValue('Buenos días');
  fireEvent.click(screen.getByRole('button', { name: 'Read selection' }));
  expect(api.speak).toHaveBeenCalledWith('Buenos días', expect.objectContaining({ speed: 0.8 }));
});

it('keeps the pending text and lets the user start a required translation download', async () => {
  const translate = vi.fn(async (_text, _source, _target, activated) => {
    if (!activated) throw Object.assign(new Error('Language pack needed'), { code: 'download' });
    return 'Good morning';
  });
  render(<Popup api={fixture({ translate })} autoTranslate />);
  await screen.findByDisplayValue('Buenos días');
  fireEvent.click(await screen.findByRole('button', { name: 'Download and continue' }));
  expect(await screen.findByText('Good morning')).toBeTruthy();
});

it('shows a failed read as an actionable error', async () => {
  render(<Popup api={fixture({ speak: async () => { throw new Error('Install a voice for this language.'); } })} />);
  await screen.findByDisplayValue('Buenos días');
  fireEvent.click(screen.getByRole('button', { name: 'Read selection' }));
  expect(await screen.findByRole('alert')).toHaveProperty('textContent', 'Install a voice for this language.');
});

it('clears a cancelled translation and ignores a result that arrives afterward', async () => {
  let finish;
  const translate = () => new Promise((resolve) => { finish = resolve; });
  render(<Popup api={fixture({ translate })} />);
  await screen.findByDisplayValue('Buenos días');
  fireEvent.click(screen.getByRole('button', { name: 'Translate', exact: true }));
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }));
  await act(async () => finish('Good morning'));
  expect(screen.queryByText('Good morning')).toBeNull();
  expect(screen.getByRole('button', { name: 'Translate', exact: true }).disabled).toBe(false);
});

it('auto-translates the detected language to English independently of saved languages', async () => {
  const api = fixture({
    settings: async () => ({ speed: 1, source: 'fr', target: 'de' }),
    detect: vi.fn(async () => 'ur'),
    translate: vi.fn(async () => 'These are my new books.'),
  });
  render(<Popup api={api} />);
  await screen.findByDisplayValue('Buenos días');
  fireEvent.click(screen.getByRole('button', { name: 'Auto-translate to English' }));
  expect(await screen.findByText('These are my new books.')).toBeTruthy();
  expect(api.translate).toHaveBeenCalledWith('Buenos días', 'ur', 'en', true, expect.any(Function), expect.any(AbortSignal));
  expect(screen.getByLabelText('Target language').value).toBe('de');
});
