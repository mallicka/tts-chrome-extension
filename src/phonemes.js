import { getPhonemes, initialize, setVoice } from 'espeak-phonemizer';

const LOCALES = { es: 'es', fr: 'fr', hi: 'hi', it: 'it', pt: 'pt-br' };
let initialization;

export async function kokoroPhonemes(text, language, assetBase) {
  const locale = LOCALES[language];
  if (!locale) throw new Error('No Kokoro phonemizer is available for this language.');
  initialization ??= initialize(assetBase && {
    wasm: new URL('wasm/espeak-ng.wasm', assetBase).href,
    manifest: new URL('data/manifest.json', assetBase).href,
    data: new URL('data/data.data', assetBase).href,
  }).catch((error) => {
    initialization = undefined;
    throw error;
  });
  await initialization;
  await setVoice(locale);
  return getPhonemes(text).map(({ phonemes, terminator }) => phonemes + terminator)
    .join(' ').normalize('NFC');
}
