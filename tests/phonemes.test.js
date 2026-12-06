// @vitest-environment node
import { expect, it } from 'vitest';
import { kokoroPhonemes } from '../src/phonemes.js';

it.each([
  ['es', 'Buenos días.', 'bwˈe'],
  ['fr', 'Bonjour.', 'ʒ'],
  ['hi', 'नमस्ते।', 'nə'],
  ['it', 'Buongiorno.', 'dʒ'],
  ['pt', 'Bom dia.', 'dʒ'],
])('produces locale-specific IPA with bundled eSpeak data for %s', async (language, input, ipa) => {
  const result = await kokoroPhonemes(input, language);
  expect(result).toContain(ipa);
});
