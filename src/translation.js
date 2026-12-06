import { isRomanHindustani, prepareHindustani } from './hindustani.js';
import { translationTag, validateText } from './settings.js';

const detectorUnavailable = () => Object.assign(
  new Error('Chrome’s language detection model is unavailable on this browser or device.'),
  { code: 'detector-unavailable' },
);

const downloadNeeded = (message) => Object.assign(new Error(message), { code: 'download' });

export function createTranslationService({
  Detector = globalThis.LanguageDetector,
  Translator = globalThis.Translator,
} = {}) {
  let detector;
  const translators = new Map();
  let queue = Promise.resolve();

  async function create(Type, options, activated, onProgress, label, signal) {
    if (!Type && label === 'language detection') throw detectorUnavailable();
    if (!Type) throw new Error(`Chrome’s on-device ${label} API is unavailable on this browser or device.`);
    const availability = await Type.availability(options);
    signal?.throwIfAborted();
    if (availability === 'unavailable') {
      if (label === 'language detection') throw detectorUnavailable();
      throw new Error('Chrome does not support this language pair on this device.');
    }
    if (availability !== 'available' && availability !== 'downloading' && !activated) {
      throw downloadNeeded(`Chrome needs to download its ${label} model.`);
    }
    if (availability !== 'available') onProgress?.(null, label);
    try {
      return await Type.create({
        ...options,
        signal,
        monitor(monitor) {
          monitor.addEventListener('downloadprogress', ({ loaded }) => onProgress?.(loaded, label));
        },
      });
    } catch (error) {
      if (availability !== 'available' && error.name === 'NotAllowedError') {
        throw downloadNeeded(`Click to finish downloading Chrome’s ${label} model.`);
      }
      throw error;
    }
  }

  return {
    async detect(input, activated, onProgress, signal) {
      const text = validateText(input);
      if (!detector) {
        const session = await create(Detector, {}, activated, onProgress, 'language detection', signal);
        signal?.addEventListener('abort', () => {
          if (detector === session) detector = undefined;
        }, { once: true });
        detector = session;
      }
      const languages = await detector.detect(text, { signal });
      const best = languages.find(({ detectedLanguage }) => detectedLanguage !== 'und');
      if (!best || best.confidence < 0.3) throw new Error('Choose the source language for this selection.');
      return best.detectedLanguage;
    },
    translate(input, source, target, activated, onProgress, signal) {
      // The browser queues translation internally. Serializing here also makes
      // eviction safe if callers change pairs while translations are in flight.
      const job = queue.then(async () => {
        signal?.throwIfAborted();
        let text = validateText(input);
        let sourceLanguage = translationTag(source);
        const targetLanguage = translationTag(target);
        if (sourceLanguage === targetLanguage) return text;
        if (sourceLanguage === 'ur') {
          if (!isRomanHindustani(text)) {
            throw new Error('Chrome cannot translate Urdu script. Enter Roman Urdu to translate through Hindi.');
          }
          text = prepareHindustani(text, 'hi');
          sourceLanguage = 'hi';
        } else if (sourceLanguage === 'hi') {
          text = prepareHindustani(text, 'hi');
        }
        const key = `${sourceLanguage}:${targetLanguage}`;
        let session = translators.get(key);
        if (!session) {
          session = await create(Translator, { sourceLanguage, targetLanguage }, activated, onProgress, 'translation', signal);
          const created = session;
          signal?.addEventListener('abort', () => {
            if (translators.get(key) === created) translators.delete(key);
          }, { once: true });
          if (translators.size === 4) {
            const oldest = translators.keys().next().value;
            translators.get(oldest).destroy();
            translators.delete(oldest);
          }
        }
        translators.delete(key);
        translators.set(key, session);
        return session.translate(text, { signal });
      });
      queue = job.catch(() => {});
      return job;
    },
  };
}
