export const LANGUAGES = {
  ar: 'Arabic', bn: 'Bengali', bg: 'Bulgarian', zh: 'Chinese (Simplified)',
  'zh-Hant': 'Chinese (Traditional)', hr: 'Croatian', cs: 'Czech', da: 'Danish',
  nl: 'Dutch', en: 'English', fi: 'Finnish', fr: 'French', de: 'German',
  el: 'Greek', he: 'Hebrew', hi: 'Hindi', hu: 'Hungarian', id: 'Indonesian',
  it: 'Italian', ja: 'Japanese', kn: 'Kannada', ko: 'Korean', lt: 'Lithuanian',
  mr: 'Marathi', no: 'Norwegian', pl: 'Polish', pt: 'Portuguese', ro: 'Romanian',
  ru: 'Russian', sk: 'Slovak', sl: 'Slovenian', es: 'Spanish', sv: 'Swedish',
  ta: 'Tamil', te: 'Telugu', th: 'Thai', tr: 'Turkish', uk: 'Ukrainian', ur: 'Urdu', vi: 'Vietnamese',
};

export const VOICES = {
  en: { af_heart: 'Heart · US', af_bella: 'Bella · US', am_michael: 'Michael · US',
    bf_emma: 'Emma · UK', bm_george: 'George · UK' },
  es: { ef_dora: 'Dora', em_alex: 'Alex', em_santa: 'Santa' },
  fr: { ff_siwis: 'Siwis' },
  hi: { hf_alpha: 'Alpha', hf_beta: 'Beta', hm_omega: 'Omega', hm_psi: 'Psi' },
  it: { if_sara: 'Sara', im_nicola: 'Nicola' },
  pt: { pf_dora: 'Dora · Brazil', pm_alex: 'Alex · Brazil' },
  ur: { 'mms-urdu': 'MMS Urdu' },
};

const DEFAULT_VOICES = {
  en: 'af_heart', 'en-GB': 'bf_emma', es: 'ef_dora', fr: 'ff_siwis',
  hi: 'hf_alpha', it: 'if_sara', pt: 'pf_dora', ur: 'mms-urdu',
};

export const MAX_TEXT = 12000;
export const DEFAULT_SETTINGS = { target: 'en', speed: 1, source: '' };
export const languageBase = (tag = '') => tag.toLowerCase().split('-')[0];

export function translationTag(tag) {
  const base = languageBase(tag);
  if (base === 'zh') return /-(hant|tw|hk|mo)(-|$)/i.test(tag) ? 'zh-Hant' : 'zh';
  return { iw: 'he', in: 'id', nb: 'no' }[base] ?? base;
}

export const languageName = (tag) => {
  try {
    return LANGUAGES[tag] ?? new Intl.DisplayNames(['en'], { type: 'language' }).of(tag);
  } catch {
    return tag;
  }
};

export function voiceFor(lang, settings) {
  const voices = VOICES[languageBase(lang)];
  if (!voices) return undefined;
  if (Object.hasOwn(voices, settings['voice-' + languageBase(lang)])) {
    return settings['voice-' + languageBase(lang)];
  }
  return /^en-gb$/i.test(lang) ? DEFAULT_VOICES['en-GB'] : DEFAULT_VOICES[languageBase(lang)];
}

export function validateText(text) {
  const value = typeof text === 'string' ? text.trim() : '';
  if (!value) throw new Error('Highlight text on the page or enter it here.');
  if (value.length > MAX_TEXT) throw new Error('Select 12,000 characters or fewer.');
  return value;
}
