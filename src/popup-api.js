import { detectWithChrome } from './detect.js';
import { readSelection } from './selection.js';
import { createTranslationService } from './translation.js';
import { DEFAULT_SETTINGS } from './settings.js';

async function send(type, fields) {
  const response = await chrome.runtime.sendMessage({ recipient: 'background', type, ...fields });
  if (!response?.ok) throw new Error(response?.error ?? 'The extension could not complete this action.');
  return response.value;
}

function afterIdle() {
  return new Promise((resolve) => {
    if (globalThis.requestIdleCallback) requestIdleCallback(resolve, { timeout: 200 });
    else setTimeout(resolve, 0);
  });
}

export function popupApi() {
  const translation = createTranslationService();
  const token = new URLSearchParams(location.hash.slice(1)).get('request');
  let sourceHint = '';
  return {
    async capture() {
      if (token) {
        const key = 'translation:' + token;
        const request = (await chrome.storage.session.get(key))[key];
        await chrome.storage.session.remove(key);
        sourceHint = request?.hint ?? '';
        return request?.text ?? '';
      }
      await afterIdle();
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id == null) return '';
      const execute = (target) => chrome.scripting.executeScript({ target, func: readSelection });
      const frames = await execute({ tabId: tab.id, allFrames: true }).catch(() => execute({ tabId: tab.id }))
        .catch(() => []);
      const text = frames.find(({ result }) => result)?.result ?? '';
      if (text) sourceHint = await chrome.tabs.detectLanguage(tab.id).catch(() => '');
      if (sourceHint === 'und') sourceHint = '';
      return text;
    },
    settings: async () => ({ ...DEFAULT_SETTINGS, ...await chrome.storage.local.get() }),
    save: (fields) => chrome.storage.local.set(fields),
    speak: (text, options) => send('SPEAK', { text, options: { ...options, hint: sourceHint } }),
    stop: () => send('STOP'),
    preload: () => send('PRELOAD'),
    async detect(text, activated, report, signal) {
      try {
        return await translation.detect(text, activated, report, signal);
      } catch (error) {
        if (error.code !== 'detector-unavailable') throw error;
        const detected = await detectWithChrome(text, sourceHint);
        signal?.throwIfAborted();
        if (!detected) throw new Error('Choose the source language for this selection.');
        return detected;
      }
    },
    translate: translation.translate,
    subscribe(callback) {
      let changed = false;
      const listener = (changes, area) => {
        if (area !== 'session' || !changes.speech) return;
        changed = true;
        callback(changes.speech.newValue);
      };
      chrome.storage.onChanged.addListener(listener);
      chrome.storage.session.get('speech').then(({ speech }) => {
        if (!changed && speech) callback(speech);
      }).catch(() => {});
      return () => chrome.storage.onChanged.removeListener(listener);
    },
  };
}
