import { webcrypto } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { createLanguageCache, detectWithChrome } from '../src/detect.js';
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

it('deduplicates concurrent selections and persists fingerprints across worker restarts', async () => {
  const data = {};
  const session = {
    get: async () => data,
    set: vi.fn(async (next) => Object.assign(data, next)),
  };
  const detect = vi.fn(async () => 'ur');
  const options = { detect, session, subtle: webcrypto.subtle };
  const first = createLanguageCache(options);
  await expect(Promise.all([first('ye meraa bhaaii hai'), first('  ye   meraa bhaaii hai ')]))
    .resolves.toEqual(['ur', 'ur']);
  await vi.waitFor(() => expect(session.set).toHaveBeenCalled());
  expect(detect).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(data)).not.toContain('bhaaii');
  const restarted = createLanguageCache(options);
  await expect(restarted('ye meraa bhaaii hai')).resolves.toBe('ur');
  expect(detect).toHaveBeenCalledTimes(1);
});

it('separates ambiguous language hints and expires old entries', async () => {
  let now = 0;
  const detect = vi.fn(async (_text, hint) => hint);
  const cached = createLanguageCache({ detect, now: () => now, subtle: webcrypto.subtle });
  await expect(cached('ye meraa bhaaii hai', 'ur')).resolves.toBe('ur');
  await expect(cached('ye meraa bhaaii hai', 'hi')).resolves.toBe('hi');
  now += 46 * 60 * 1000;
  await expect(cached('ye meraa bhaaii hai', 'ur')).resolves.toBe('ur');
  expect(detect).toHaveBeenCalledTimes(3);
});
