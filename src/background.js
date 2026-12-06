import { detectWithChrome } from './detect.js';
import { languageBase, languageName, validateText, voiceFor } from './settings.js';

const OFFSCREEN = 'offscreen.html';
const READ = 'translate-ai-read';
const TRANSLATE = 'translate-ai-translate';
let creatingOffscreen;
let currentJob;
let transition = Promise.resolve();

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.contextMenus.removeAll();
  chrome.contextMenus.create({ id: READ, title: 'Read selection aloud', contexts: ['selection'] });
  chrome.contextMenus.create({ id: TRANSLATE, title: 'Translate selection', contexts: ['selection'] });
});

async function hasOffscreen() {
  const contexts = await chrome.runtime.getContexts({
    contextTypes: ['OFFSCREEN_DOCUMENT'],
    documentUrls: [chrome.runtime.getURL(OFFSCREEN)],
  });
  return contexts.length > 0;
}

function ensureOffscreen() {
  creatingOffscreen ??= (async () => {
    if (await hasOffscreen()) return;
    await chrome.offscreen.createDocument({
      url: OFFSCREEN, reasons: ['AUDIO_PLAYBACK', 'WORKERS'],
      justification: 'Run local speech synthesis in a dedicated worker and play the speech audio.',
    });
  })().finally(() => { creatingOffscreen = undefined; });
  return creatingOffscreen;
}

async function offscreen(type, fields) {
  const result = await chrome.runtime.sendMessage({ recipient: 'offscreen', type, ...fields });
  if (!result?.ok) throw new Error(result?.error ?? 'The Kokoro audio player is unavailable.');
}

function status(job, phase, message, extra) {
  const commit = transition.then(async () => {
    if (currentJob && currentJob !== job) return;
    if (!currentJob) {
      const { speech } = await chrome.storage.session.get('speech');
      if (speech?.job !== job || (currentJob && currentJob !== job)) return;
    }
    await chrome.storage.session.set({ speech: { job, phase, message, ...extra } });
    const badge = phase === 'error' ? '!' : ['preparing', 'loading', 'synthesizing', 'playing'].includes(phase) ? '•' : '';
    await chrome.action.setBadgeText({ text: badge });
    await chrome.action.setTitle({ title: message ? 'translate-ai · ' + message : 'translate-ai' });
  });
  transition = commit.catch(() => {});
  return commit;
}

async function stopAudio(job) {
  if (currentJob !== job) return;
  chrome.tts.stop();
  if (await hasOffscreen() && currentJob === job) await offscreen('STOP');
}

async function speak(input, options = {}) {
  const text = validateText(input);
  const job = currentJob = crypto.randomUUID();
  await status(job, 'preparing', 'Preparing speech…');
  try {
    await stopAudio(job);
    const settings = await chrome.storage.local.get();
    const lang = options.lang || settings.source || await detectWithChrome(text, options.hint);
    if (currentJob !== job) return;
    if (!lang) throw new Error('Choose the source language in the translate-ai popup.');
    const voice = voiceFor(lang, settings);
    const chosenSpeed = Number(options.speed ?? settings.speed ?? 1);
    const speed = Number.isFinite(chosenSpeed) ? Math.max(0.6, Math.min(1.6, chosenSpeed)) : 1;

    if (voice) {
      await ensureOffscreen();
      if (currentJob === job) await offscreen('SPEAK', { job, text, speed, lang, voice });
      return;
    }

    const voices = (await chrome.tts.getVoices()).filter((item) =>
      !item.remote && languageBase(item.lang) === languageBase(lang));
    const matchingVoice = voices.find((item) => item.lang.toLowerCase() === lang.toLowerCase()) ?? voices[0];
    if (currentJob !== job) return;
    if (!matchingVoice) throw new Error(`Install a local ${languageName(lang)} voice in your system’s speech settings.`);
    const parts = Array.from(new Intl.Segmenter(lang, { granularity: 'sentence' }).segment(text),
      ({ segment }) => segment.match(/[\s\S]{1,3000}/gu)).flat().filter(Boolean);
    playSystemSpeech(parts, 0, matchingVoice, speed, job);
  } catch (error) {
    await status(job, 'error', error.message);
    throw error;
  }
}

function playSystemSpeech(parts, index, voice, speed, job) {
  chrome.tts.speak(parts[index], {
    lang: voice.lang, voiceName: voice.voiceName, extensionId: voice.extensionId, rate: speed,
    onEvent(event) {
      if (currentJob !== job) return;
      if (event.type === 'start') void status(job, 'playing', `Playing a local ${languageName(voice.lang)} voice`);
      if (event.type === 'error') void status(job, 'error', event.errorMessage || 'The system voice could not play.');
      if (event.type === 'end') {
        if (index + 1 < parts.length) playSystemSpeech(parts, index + 1, voice, speed, job);
        else void status(job, 'idle', '');
      }
    },
  }, () => {
    const error = chrome.runtime.lastError;
    if (error) void status(job, 'error', error.message);
  });
}

async function preload() {
  const { speech } = await chrome.storage.session.get('speech');
  if (['preparing', 'playing', 'synthesizing', 'loading'].includes(speech?.phase)) return;
  const job = currentJob = crypto.randomUUID();
  await status(job, 'loading', 'Loading Kokoro…', { preload: true });
  try {
    await ensureOffscreen();
    if (currentJob === job) await offscreen('PRELOAD', { job });
  } catch (error) {
    await status(job, 'error', error.message);
    throw error;
  }
}

async function stop() {
  const job = currentJob = crypto.randomUUID();
  try {
    await stopAudio(job);
    await status(job, 'idle', '');
  } catch (error) {
    await status(job, 'error', error.message);
    throw error;
  }
}

async function openTranslation(input) {
  const text = validateText(input);
  const job = crypto.randomUUID();
  const key = 'translation:' + job;
  const timestamp = Date.now();
  const stored = await chrome.storage.session.get(null);
  const expired = Object.keys(stored).filter((entry) =>
    entry.startsWith('translation:') && timestamp - stored[entry].timestamp > 300000);
  if (expired.length) await chrome.storage.session.remove(expired);
  await chrome.storage.session.set({ [key]: { text, timestamp } });
  try {
    await chrome.windows.create({
      url: chrome.runtime.getURL('popup.html#request=' + job),
      type: 'popup', width: 470, height: 640, focused: true,
    });
  } catch (error) {
    await chrome.storage.session.remove(key);
    throw error;
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  const action = async () => {
    if (info.menuItemId === TRANSLATE) return openTranslation(info.selectionText);
    if (info.menuItemId !== READ) return;
    const hint = tab?.id == null ? '' : await chrome.tabs.detectLanguage(tab.id).catch(() => '');
    return speak(info.selectionText, { hint: hint === 'und' ? '' : hint });
  };
  action().catch(async (error) => {
    const { speech } = await chrome.storage.session.get('speech');
    if (speech?.phase === 'error' && speech?.message === error.message) return;
    await status(currentJob ??= crypto.randomUUID(), 'error', error.message);
  }).catch(console.error);
});

const actions = {
  SPEAK: ({ text, options }) => speak(text, options),
  STOP: stop,
  PRELOAD: preload,
  SPEECH_STATUS: ({ job, phase, message, extra }) => status(job, phase, message, extra),
};

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.recipient !== 'background' || sender.id !== chrome.runtime.id ||
      ![chrome.runtime.getURL(OFFSCREEN), chrome.runtime.getURL('popup.html')].includes(sender.url?.split('#')[0]) ||
      !Object.hasOwn(actions, message.type)) return;
  Promise.resolve().then(() => actions[message.type](message)).then(
    (value) => respond({ ok: true, value }),
    (error) => respond({ ok: false, error: error.message }),
  );
  return true;
});
