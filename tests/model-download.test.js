// @vitest-environment node
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { expect, it, vi } from 'vitest';
import { patchTransformersProgress } from '../scripts/transformers-progress.mjs';

const browserBundle = readFileSync(new URL(
  '../node_modules/@huggingface/transformers/dist/transformers.web.js', import.meta.url,
), 'utf8');

function modelReader(warn) {
  const bundle = patchTransformersProgress(browserBundle);
  const start = bundle.indexOf('async function readResponse(');
  const end = bundle.indexOf('\n}\n', start) + 2;
  return runInNewContext(`(${bundle.slice(start, end)})`, { Uint8Array, console: { warn } });
}

function modelResponse(headers) {
  return new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(Uint8Array.of(1, 2));
      controller.enqueue(Uint8Array.of(3, 4));
      controller.close();
    },
  }), { headers });
}

it('reads the full stream without a warning or a false percentage when size is unavailable', async () => {
  const warn = vi.fn();
  const updates = [];
  const bytes = await modelReader(warn)(modelResponse(), ({ progress }) => updates.push(progress));
  expect([...bytes]).toEqual([1, 2, 3, 4]);
  expect(updates).toEqual([null]);
  expect(warn).not.toHaveBeenCalled();
});

it('continues reporting percentages for a correctly sized model response', async () => {
  const warn = vi.fn();
  const updates = [];
  const bytes = await modelReader(warn)(modelResponse({ 'content-length': '4' }), ({ progress }) => updates.push(progress));
  expect([...bytes]).toEqual([1, 2, 3, 4]);
  expect(updates).toEqual([50, 100]);
  expect(warn).not.toHaveBeenCalled();
});
