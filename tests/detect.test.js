import { afterEach, expect, it, vi } from 'vitest';
import { detectWithChrome } from '../src/detect.js';
import { voiceFor } from '../src/settings.js';

afterEach(() => vi.unstubAllGlobals());

it('uses Chrome’s detected language over the language of the surrounding page', async () => {
  vi.stubGlobal('chrome', {
    i18n: { detectLanguage: async () => ({ isReliable: true, languages: [{ language: 'es', percentage: 100 }] }) },
  });
  const language = await detectWithChrome('Buenos días. ¿Cómo estás?', 'en-US');
  expect(language).toBe('es');
  expect(voiceFor(language, {})).toBe('ef_dora');
});

it('uses the page language to resolve unreliable detection of kanji-only text', async () => {
  vi.stubGlobal('chrome', {
    i18n: { detectLanguage: async () => ({ isReliable: false, languages: [{ language: 'zh', percentage: 99 }] }) },
  });
  expect(await detectWithChrome('日本語', 'ja')).toBe('ja');
  expect(voiceFor('ja', {})).toBeUndefined();
});

it('uses the expected English locale unless the learner selects a voice', () => {
  expect(voiceFor('en-GB', {})).toBe('bf_emma');
  expect(voiceFor('en-GB', { 'voice-en': 'af_heart' })).toBe('af_heart');
});
