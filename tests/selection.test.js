import { afterEach, expect, it } from 'vitest';
import { readSelection } from '../src/selection.js';

afterEach(() => {
  document.body.replaceChildren();
  window.getSelection().removeAllRanges();
});

it('reads a real page range while preserving internal line breaks', () => {
  document.body.innerHTML = '<p>  Bonjour\nle monde  </p>';
  const range = document.createRange();
  range.selectNodeContents(document.querySelector('p'));
  window.getSelection().addRange(range);
  expect(readSelection()).toBe('Bonjour\nle monde');
});

it('reads a highlighted portion of a text field, excluding passwords', () => {
  document.body.innerHTML = '<textarea>hello world</textarea><input type="password" value="private">';
  const textarea = document.querySelector('textarea');
  textarea.focus();
  textarea.setSelectionRange(6, 11);
  expect(readSelection()).toBe('world');
  const password = document.querySelector('input');
  password.focus();
  password.select();
  expect(readSelection()).toBe('');
});
