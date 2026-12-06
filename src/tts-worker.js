import { env } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';
import { kokoroPhonemes } from './phonemes.js';
import { speechChunks } from './chunks.js';
import { languageBase } from './settings.js';

const MODEL = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const PHONEMIZER_ASSETS = new URL('./espeak/', self.location.href);
env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
env.backends.onnx.wasm.wasmPaths = new URL('./ort/', self.location.href).href;
let modelPromise;
let progressAt = 0;
let pending;
let processing = false;
let cancelCurrent;
let advance;

function model() {
  modelPromise ??= KokoroTTS.from_pretrained(MODEL, {
    dtype: 'q8',
    device: 'wasm',
    progress_callback({ status, file, progress }) {
      if (status !== 'progress' || !file.endsWith('.onnx') || !Number.isFinite(progress)) return;
      const now = performance.now();
      if (now - progressAt < 150 && progress < 100) return;
      progressAt = now;
      postMessage({ type: 'progress', progress: Math.min(1, Math.max(0, progress / 100)) });
    },
  }).catch((error) => {
    modelPromise = undefined;
    postMessage({ type: 'load-error', message: `Kokoro could not load. ${error.message}` });
    throw error;
  });
  return modelPromise;
}

async function generate(engine, text, { lang, voice, speed }) {
  const language = languageBase(lang);
  if (language === 'en') return engine.generate(text, { voice, speed });
  // kokoro-js 1.2.1 phonemizes all voices as English via generate().
  // For other supported voices, pass locally produced IPA into its tokenizer.
  const ipa = await kokoroPhonemes(text, language, PHONEMIZER_ASSETS);
  const { input_ids } = engine.tokenizer(ipa, { truncation: true });
  return engine.generate_from_ids(input_ids, { voice, speed });
}

async function work() {
  if (processing) return;
  processing = true;
  while (pending) {
    const request = pending;
    pending = undefined;
    let cancelled = false;
    cancelCurrent = () => {
      cancelled = true;
      advance?.();
    };
    try {
      const engine = await model();
      if (cancelled) continue;
      postMessage({ type: 'ready' });
      if (request.type !== 'synthesize') continue;
      const { job, lang, text } = request;
      let producedAudio = false;
      for (const chunk of speechChunks(text, lang)) {
        await (globalThis.scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve, 0)));
        if (cancelled) break;
        const { audio, sampling_rate: samplingRate } = await generate(engine, chunk, request);
        if (cancelled) break;
        if (!audio.length) continue;
        const waveform = Float32Array.from(audio);
        producedAudio = true;
        await new Promise((resolve) => {
          advance = resolve;
          postMessage({ type: 'audio', job, waveform, samplingRate }, [waveform.buffer]);
        });
        advance = undefined;
      }
      if (cancelled) continue;
      if (!producedAudio) throw new Error('Kokoro could not produce audio for this selection.');
      postMessage({ type: 'done', job });
    } catch (error) {
      if (!cancelled && modelPromise && request.type === 'synthesize') {
        postMessage({ type: 'error', job: request.job, message: error.message });
      }
    }
  }
  cancelCurrent = undefined;
  processing = false;
}

let lastSpeechJob;
self.onmessage = ({ data }) => {
  if (data.type === 'next') {
    if (lastSpeechJob === data.job) advance?.();
    return;
  }
  cancelCurrent?.();
  pending = undefined;
  if (data.type !== 'cancel') {
    lastSpeechJob = data.job;
    pending = data;
    void work();
  }
};
