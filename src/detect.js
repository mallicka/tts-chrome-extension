import { detectHindustani } from './hindustani.js';
import { languageBase } from './settings.js';

const CACHE_KEY = 'detectedLanguagesV1';
const MAX_ENTRIES = 120;
const MAX_AGE = 45 * 60 * 1000;

export function createLanguageCache({ detect, session, subtle = globalThis.crypto?.subtle, now = Date.now }) {
  const cache = new Map();
  const pending = new Map();
  const loaded = session?.get(CACHE_KEY).then((stored) => {
    for (const [key, language, time] of stored[CACHE_KEY] ?? []) cache.set(key, { language, time });
  }).catch(() => {});
  let flush = Promise.resolve();

  return async (input, pageHint = '') => {
    const text = input.trim().normalize('NFC').replace(/\s+/gu, ' ');
    const hint = pageHint === 'und' ? '' : pageHint;
    const bytes = new TextEncoder().encode(JSON.stringify([text, hint]));
    const digest = subtle && await subtle.digest('SHA-256', bytes);
    const key = digest ? Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('') :
      JSON.stringify([text, hint]);
    await loaded;
    const cached = cache.get(key);
    if (cached && now() - cached.time < MAX_AGE) {
      cache.delete(key);
      cache.set(key, cached);
      return cached.language;
    }
    if (pending.has(key)) return pending.get(key);
    const request = detect(text, hint).then((language) => {
      if (!language) return language;
      cache.delete(key);
      cache.set(key, { language, time: now() });
      for (const [entry, result] of cache) {
        if (now() - result.time >= MAX_AGE || cache.size > MAX_ENTRIES) cache.delete(entry);
      }
      // Session storage survives a service worker restart while Chrome stays
      // open. Only fingerprints and language tags are written there.
      if (session && digest) {
        flush = flush.then(() => session.set({
          [CACHE_KEY]: Array.from(cache, ([id, { language, time }]) => [id, language, time]),
        })).catch(() => {});
      }
      return language;
    }).finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  };
}

async function detectSelection(text, hint) {
  const hindustani = detectHindustani(text, hint);
  if (hindustani) return hindustani;
  const result = await chrome.i18n.detectLanguage(text).catch(() => null);
  const top = result?.languages?.find(({ language }) => language !== 'und');
  if (top && result.isReliable) {
    return languageBase(top.language) === languageBase(hint) && hint.includes('-') ? hint : top.language;
  }
  if (/\p{Script=Hiragana}|\p{Script=Katakana}/u.test(text)) return 'ja';
  if (/\p{Script=Hangul}/u.test(text)) return 'ko';
  if (/\p{Script=Devanagari}/u.test(text)) {
    return /^(hi|mr|ne|sa)(-|$)/i.test(hint) ? hint : 'hi';
  }
  if (hint && /\p{Script=Han}/u.test(text) && /^(ja|zh)(-|$)/i.test(hint)) return hint;
  if (/\p{Script=Han}/u.test(text)) return 'zh';
  return top?.percentage >= 65 ? top.language : hint || '';
}

let detectCached;
export function detectWithChrome(text, hint) {
  detectCached ??= createLanguageCache({ detect: detectSelection, session: chrome.storage?.session });
  return detectCached(text, hint);
}
