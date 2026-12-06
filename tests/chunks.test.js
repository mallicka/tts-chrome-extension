import { expect, it } from 'vitest';
import { speechChunks } from '../src/chunks.js';

it('yields a complete sentence before generating the next sentence', () => {
  expect([...speechChunks('Bonjour. Comment allez-vous ?', 'fr')]).toEqual(['Bonjour.', 'Comment allez-vous ?']);
});

it('splits long words without dropping characters or breaking surrogate pairs', () => {
  const word = '𐐀'.repeat(350);
  const parts = [...speechChunks(word, 'en')];
  expect(parts.length).toBeGreaterThan(1);
  expect(parts.join('')).toBe(word);
  expect(parts.every((part) => [...part].length <= 160 && !/\p{Surrogate}/u.test(part))).toBe(true);
});
