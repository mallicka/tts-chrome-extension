# translate-ai

A Chrome Manifest V3 extension for listening to highlighted text and translating it on device.

## Install from this workspace

1. Run `npm ci` and `npm run build` with Node.js 22.12 or newer. A built copy is also available in `dist/` if you've just opened this workspace.
2. In desktop Chrome 138 or later, open `chrome://extensions`, enable **Developer mode**, and choose **Load unpacked**.
3. Select the `dist` folder. After rebuilding, click **Reload** on the extension card.

## Use it

- Highlight text on a page, then right-click and choose **translate-ai → Read selection aloud** or **Translate selection**. The translation opens in an extension window.
- Open the toolbar popup to work with the active page's selection or paste your own text. Use **From** to correct detection for short text, or leave it on **Auto-detect**. **To** sets the regular translation target. **Auto-translate to English** detects the input language and uses English for that action without changing saved preferences.
- Open **Voice settings** to change playback speed, select a Kokoro voice, or preload the speech model. **Stop** appears while speech is preparing or playing.

## Language and browser support

- Kokoro voices are available for English (US and UK), French, Hindi, Italian, Brazilian Portuguese, and Spanish. Automatic picks use Kokoro’s published voice grades where available. Hindi prefers an installed local enhanced voice, then falls back to Kokoro Alpha. Explicit voice selections take precedence. Japanese, Mandarin, Korean, and other languages use a matching local system voice when available.
- Urdu supports Urdu script and Roman Urdu. Automatic playback tries a local Urdu voice first, then the [MMS Urdu model](https://huggingface.co/payam1394/traxlate-mms-tts-urd), which downloads about 38 MB once and runs on device. The model is licensed [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/). If the Urdu model cannot load, Roman Urdu can be read with Hindi Kokoro. Spellings such as `chhoTaa` and `haiN` preserve retroflexion and nasalization. Roman Urdu and Roman Hindi overlap, so use **From** when auto-detection chooses the wrong one.
- Chrome’s Translator supports Hindi. For Roman Urdu, the extension transliterates to Devanagari and translates through Chrome’s Hindi pair. The result identifies that route. Urdu-script input supports speech.
- Translation uses Chrome's Translator API. Detection shares Chrome’s extension language detector and the Roman Urdu/Hindi rules across speech and translation. Chrome’s on-device Language Detector is available as a fallback. Model availability varies by device and language pair. Use **Cancel** to stop waiting for a download. Chrome may require a click to download a language pack when you use a pair for the first time. [Chrome Translator API](https://developer.chrome.com/docs/ai/translator-api)
- The popup accesses the current tab on demand. When Chrome blocks selection access on a protected page or cross-origin frame, use the context menu where available or paste the text into the popup.

## Model storage and privacy

Kokoro and Urdu model weights and Kokoro voice data download from Hugging Face, then are reused from browser Cache Storage. Recent detections are cached for up to 45 minutes using fingerprints and language tags in session storage. The extension ships its inference runtime locally and runs synthesis in a dedicated worker. Chrome manages storage for translation and language detection models. Selected text is processed on device. An unread context-menu translation is briefly staged in session storage, and preferences are saved locally.

Run `npm test` for the DOM, React, and extension logic tests. The extension icon uses the [Lucide Languages glyph](https://lucide.dev/icons/languages) under its bundled license.
