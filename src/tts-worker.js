import { AutoTokenizer, env, VitsModel } from '@huggingface/transformers';
import { KokoroTTS } from 'kokoro-js';
import { kokoroPhonemes } from './phonemes.js';
import { speechChunks } from './chunks.js';
import { languageBase } from './settings.js';

const KOKORO = 'onnx-community/Kokoro-82M-v1.0-ONNX';
const URDU = 'payam1394/traxlate-mms-tts-urd';
const URDU_REVISION = '142d7f191c8df17a50eb4d2c75be6190af6b2a86';
const PHONEMIZER_ASSETS = new URL('./espeak/', self.location.href);
env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.proxy = false;
env.backends.onnx.wasm.wasmPaths = new URL('./ort/', self.location.href).href;

const models = new Map();
let pending;
let processing = false;
let running;
let cancelCurrent;
let advance;

function getModel(engine) {
  if (models.has(engine)) return models.get(engine);
  let progressAt = 0;
  const options = {
    dtype: 'q8',
    device: 'wasm',
    progress_callback({ status, file, progress }) {
      if (!running || running.engine !== engine || status !== 'progress' ||
          !file.endsWith('.onnx') || (progress !== null && !Number.isFinite(progress))) return;
      const now = performance.now();
      if (progress !== null && now - progressAt < 150 && progress < 100) return;
      progressAt = now;
      postMessage({ type: 'progress', job: running.job, engine, progress: progress === null ? null : Math.min(1, Math.max(0, progress / 100)) });
    },
  };
  const request = (engine === 'urdu' ?
    loadUrdu(options) :
    KokoroTTS.from_pretrained(KOKORO, options)).catch((error) => {
    models.delete(engine);
    throw error;
  });
  models.set(engine, request);
  return request;
}

async function loadUrdu(options) {
  // VITS only needs its tokenizer and waveform model. Using the generic
  // speech pipeline probes for a processor file the Urdu repository lacks.
  const pinned = { ...options, revision: URDU_REVISION };
  const [tokenizer, synthesizer] = await Promise.all([
    AutoTokenizer.from_pretrained(URDU, pinned),
    VitsModel.from_pretrained(URDU, pinned),
  ]);
  return { tokenizer, synthesizer };
}

async function generate(model, engine, text, { lang, voice, speed }) {
  if (engine === 'urdu') {
    const tokens = model.tokenizer(text, { truncation: true });
    const { waveform } = await model.synthesizer(tokens);
    return { audio: waveform.data, sampling_rate: model.synthesizer.config.sampling_rate };
  }
  const language = languageBase(lang);
  if (language === 'en') return model.generate(text, { voice, speed });
  // kokoro-js 1.2.1 phonemizes all voices as English via generate().
  // Pass locally produced IPA into the model tokenizer instead.
  const ipa = await kokoroPhonemes(text, language, PHONEMIZER_ASSETS);
  const { input_ids } = model.tokenizer(ipa, { truncation: true });
  return model.generate_from_ids(input_ids, { voice, speed });
}

async function work() {
  if (processing) return;
  processing = true;
  while (pending) {
    let request = pending;
    pending = undefined;
    const { job, speed } = request;
    let cancelled = false;
    cancelCurrent = () => {
      cancelled = true;
      running = undefined;
      advance?.();
    };
    let engine = request.voice === 'mms-urdu' ? 'urdu' : 'kokoro';
    running = { job, engine };
    try {
      let model;
      try {
        model = await getModel(engine);
      } catch (error) {
        if (cancelled) continue;
        if (!request.fallback) {
          throw new Error(`${engine === 'urdu' ? 'The Urdu voice' : 'Kokoro'} could not load. ${error.message}`);
        }
        request = { ...request, ...request.fallback };
        engine = 'kokoro';
        running = { job, engine };
        postMessage({ type: 'fallback', job });
        model = await getModel(engine);
      }
      if (cancelled) continue;
      postMessage({ type: 'ready', job, engine });
      if (request.type !== 'synthesize') continue;

      let producedAudio = false;
      for (const chunk of speechChunks(request.text, request.lang)) {
        await (globalThis.scheduler?.yield?.() ?? new Promise((resolve) => setTimeout(resolve, 0)));
        if (cancelled) break;
        const { audio, sampling_rate: samplingRate } = await generate(model, engine, chunk, request);
        if (cancelled) break;
        if (!audio.length) continue;
        const waveform = Float32Array.from(audio);
        producedAudio = true;
        await new Promise((resolve) => {
          advance = resolve;
          postMessage({
            type: 'audio', job, waveform, samplingRate, playbackRate: engine === 'urdu' ? speed : 1,
          }, [waveform.buffer]);
        });
        advance = undefined;
      }
      if (cancelled) continue;
      if (!producedAudio) throw new Error('The voice could not produce audio for this selection.');
      postMessage({ type: 'done', job });
    } catch (error) {
      if (!cancelled) postMessage({ type: 'error', job, message: error.message });
    }
  }
  running = undefined;
  cancelCurrent = undefined;
  processing = false;
}

self.onmessage = ({ data }) => {
  if (data.type === 'next') {
    if (running?.job === data.job) advance?.();
    return;
  }
  cancelCurrent?.();
  pending = undefined;
  if (data.type !== 'cancel') {
    pending = data;
    void work();
  }
};
