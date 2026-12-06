import { afterEach, beforeEach, expect, it, vi } from 'vitest';

function event() {
  return { addListener: vi.fn() };
}

let chrome;
let storage;
let menuClicked;

beforeEach(async () => {
  vi.resetModules();
  storage = {};
  chrome = {
    runtime: {
      id: 'translate-ai-test',
      onInstalled: event(),
      onMessage: event(),
      getURL: (path) => 'chrome-extension://translate-ai-test/' + path,
      getContexts: vi.fn(async () => []),
      sendMessage: vi.fn(async () => ({ ok: true })),
    },
    contextMenus: { onClicked: event(), create: vi.fn(), removeAll: vi.fn() },
    storage: {
      local: { get: async () => ({ speed: 0.8 }) },
      session: {
        get: async (key) => key == null ? { ...storage } : { [key]: storage[key] },
        set: async (fields) => Object.assign(storage, fields),
        remove: async (keys) => [keys].flat().forEach((key) => delete storage[key]),
      },
    },
    windows: { create: vi.fn(async () => ({ id: 42 })) },
    tabs: { detectLanguage: async () => 'en' },
    i18n: { detectLanguage: async () => ({ isReliable: true, languages: [{ language: 'es', percentage: 100 }] }) },
    tts: { stop: vi.fn(), speak: vi.fn(), getVoices: vi.fn(async () => []) },
    offscreen: { createDocument: vi.fn() },
    action: { setBadgeText: vi.fn(), setTitle: vi.fn() },
  };
  vi.stubGlobal('chrome', chrome);
  await import('../src/background.js');
  menuClicked = chrome.contextMenus.onClicked.addListener.mock.calls[0][0];
});

afterEach(() => vi.unstubAllGlobals());

it('registers both extension actions for highlighted text', async () => {
  const install = chrome.runtime.onInstalled.addListener.mock.calls[0][0];
  await install();
  expect(chrome.contextMenus.create.mock.calls.map(([item]) => [item.id, item.contexts])).toEqual([
    ['translate-ai-read', ['selection']],
    ['translate-ai-translate', ['selection']],
  ]);
});

it('routes a selected Spanish sentence to the Kokoro worker with the saved speed', async () => {
  menuClicked({ menuItemId: 'translate-ai-read', selectionText: 'Buenos días a todos.' }, { id: 9 });
  await vi.waitFor(() => expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    recipient: 'offscreen', type: 'SPEAK', text: 'Buenos días a todos.', lang: 'es', voice: 'ef_dora', speed: 0.8,
  })));
});

it('hands a selection to the translation window without placing the text in the URL', async () => {
  const selectionText = '¿Dónde está la estación?';
  menuClicked({ menuItemId: 'translate-ai-translate', selectionText }, { id: 9 });
  await vi.waitFor(() => expect(chrome.windows.create).toHaveBeenCalledTimes(1));
  const [{ url, type }] = chrome.windows.create.mock.calls[0];
  expect(type).toBe('popup');
  const id = new URLSearchParams(new URL(url).hash.slice(1)).get('request');
  expect(id).toBeTruthy();
  expect(url).not.toContain(encodeURIComponent(selectionText));
  expect(storage['translation:' + id]).toMatchObject({ text: selectionText });
});

it('uses the native Urdu neural model when Chrome has no Urdu voice', async () => {
  menuClicked({ menuItemId: 'translate-ai-read', selectionText: 'ye meraa chhoTaa bhaaii hai.' }, { id: 9 });
  await vi.waitFor(() => expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    type: 'SPEAK', lang: 'ur', voice: 'mms-urdu', text: 'یہ میرا چھوٹا بھائی ہے۔',
    fallback: { lang: 'hi', voice: 'hf_alpha', text: 'ये मेरा छोटा भाई है।' },
  })));
});

it('passes Urdu script to a matching local Urdu voice when one is installed', async () => {
  chrome.tts.getVoices.mockResolvedValue([{ lang: 'ur-PK', voiceName: 'Urdu Enhanced', remote: false }]);
  menuClicked({ menuItemId: 'translate-ai-read', selectionText: 'ye merii ammii haiN.' }, { id: 9 });
  await vi.waitFor(() => expect(chrome.tts.speak).toHaveBeenCalledWith(
    'یہ میری امی ہیں۔',
    expect.objectContaining({ lang: 'ur-PK', voiceName: 'Urdu Enhanced' }),
    expect.any(Function),
  ));
});

it('respects an explicit Hindi Kokoro voice even when an enhanced system voice is available', async () => {
  chrome.storage.local.get = async () => ({ source: 'hi', 'voice-hi': 'hm_psi' });
  chrome.tts.getVoices.mockResolvedValue([{ lang: 'hi-IN', voiceName: 'Hindi Premium' }]);
  menuClicked({ menuItemId: 'translate-ai-read', selectionText: 'ye meraa bhaaii hai.' }, { id: 9 });
  await vi.waitFor(() => expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(expect.objectContaining({
    type: 'SPEAK', lang: 'hi', voice: 'hm_psi', text: 'ये मेरा भाई है।',
  })));
});
