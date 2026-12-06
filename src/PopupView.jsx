import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, ChevronDown, Clipboard, Download, Languages, Settings2, Square, Volume2 } from 'lucide-react';
import { DEFAULT_SETTINGS, LANGUAGES, MAX_TEXT, VOICES, languageName, validateText } from './settings.js';

export function Popup({ api, autoTranslate = false }) {
  const [text, setText] = useState('');
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [translation, setTranslation] = useState(null);
  const [translating, setTranslating] = useState('');
  const [download, setDownload] = useState(null);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [speech, setSpeech] = useState(null);
  const [sending, setSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const translationTask = useRef(null);

  async function runTranslation(input, options, activated = false, detected = null) {
    const controller = new AbortController();
    translationTask.current = controller;
    const { signal } = controller;
    setTranslation(null);
    setDownload(null);
    setCopied(false);
    setProgress(null);
    setError('');
    let source = detected || options.source;
    const report = (loaded, model) => {
      if (signal.aborted) return;
      setTranslating(loaded == null ? `Preparing Chrome’s ${model} model…` : `Downloading Chrome’s ${model} model…`);
      setProgress(loaded);
    };
    try {
      const selection = validateText(input);
      if (!source) {
        setTranslating('Detecting language…');
        source = await api.detect(selection, activated, report, signal);
        signal.throwIfAborted();
      }
      setTranslating('Translating…');
      setProgress(null);
      const result = await api.translate(selection, source, options.target, activated, report, signal);
      signal.throwIfAborted();
      setTranslation({ result, source, target: options.target });
    } catch (cause) {
      if (signal.aborted) return;
      if (cause.code === 'download') setDownload({ message: cause.message, source, options });
      else setError(cause.message);
    } finally {
      if (translationTask.current === controller) {
        translationTask.current = null;
        setTranslating('');
      }
    }
  }

  function cancelTranslation() {
    translationTask.current?.abort();
    translationTask.current = null;
    setTranslating('');
  }

  useEffect(() => {
    let active = true;
    const unsubscribe = api.subscribe(setSpeech);
    Promise.all([api.capture(), api.settings()]).then(([selection, preferences]) => {
      if (!active) return;
      setText(selection);
      setSettings(preferences);
      if (selection && autoTranslate) void runTranslation(selection, preferences);
    }).catch((cause) => {
      if (active) setError(cause.message);
    }).finally(() => {
      if (active) setLoading(false);
    });
    return () => {
      active = false;
      translationTask.current?.abort();
      unsubscribe();
    };
  }, [api, autoTranslate]);

  function save(fields, reset) {
    setSettings((current) => ({ ...current, ...fields }));
    if (reset) resetTranslation();
    api.save(fields).catch((cause) => setError(cause.message));
  }

  function resetTranslation() {
    setTranslation(null);
    setDownload(null);
    setError('');
  }

  async function speechAction(action) {
    setSending(true);
    setError('');
    try {
      await action();
    } catch (cause) {
      setError(cause.message);
    } finally {
      setSending(false);
    }
  }

  async function copyResult() {
    try {
      await navigator.clipboard.writeText(translation.result);
      setCopied(true);
    } catch {
      setError('Copy is unavailable. You can select and copy the translated text.');
    }
  }

  const reading = ['preparing', 'synthesizing', 'playing'].includes(speech?.phase) ||
    (speech?.phase === 'loading' && !speech.preload);
  const ready = speech?.phase === 'ready';
  const modelBusy = speech?.phase === 'loading';
  const textUnavailable = loading || !text.trim() || text.length > MAX_TEXT;
  const translationBusy = Boolean(translating);

  return (
    <main className="shell">
      <header className="masthead">
        <img className="brand" alt="" src="icons/icon48.png" width="40" height="40" />
        <div><h1>translate-ai</h1><p>Listen and translate on device</p></div>
      </header>

      <section className="card workspace" aria-label="Selected text">
        <label className="field-label" htmlFor="selected-text">Selected text</label>
        <textarea id="selected-text" rows={3} dir="auto" value={text} disabled={loading || translationBusy}
          placeholder={loading ? 'Checking the page for a selection…' : 'Highlight text on the page or paste it here.'}
          aria-describedby={text.length > MAX_TEXT ? 'selection-limit' : undefined}
          onChange={(event) => { setText(event.target.value); resetTranslation(); }} />
        {text.length > MAX_TEXT && <p id="selection-limit" className="error">Select 12,000 characters or fewer.</p>}

        <div className="language-row">
          <label className="field-label">From
            <select aria-label="Source language" value={settings.source} disabled={loading || translationBusy}
              onChange={(event) => save({ source: event.target.value }, true)}>
              <option value="">Auto-detect</option>
              {Object.entries(LANGUAGES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
          <ArrowRight aria-hidden="true" size={15} />
          <label className="field-label">To
            <select aria-label="Target language" value={settings.target} disabled={loading || translationBusy}
              onChange={(event) => save({ target: event.target.value }, true)}>
              {Object.entries(LANGUAGES).filter(([code]) => code !== 'ur').map(([code, name]) => <option key={code} value={code}>{name}</option>)}
            </select>
          </label>
        </div>

        <div className="actions">
          <button className="secondary" disabled={textUnavailable || sending}
            onClick={() => speechAction(() => api.speak(text, { lang: settings.source, speed: settings.speed }))}>
            <Volume2 size={17} /> Read selection
          </button>
          <button className="primary" disabled={textUnavailable || translationBusy}
            onClick={() => runTranslation(text, settings, true)}>
            {translationBusy ? <span className="spinner" /> : <ArrowRight size={17} />} Translate
          </button>
        </div>
        <button className="auto-translate" disabled={textUnavailable || translationBusy}
          onClick={() => runTranslation(text, { source: '', target: 'en' }, true)}>
          <Languages size={16} /> Auto-translate to English
        </button>
      </section>

      {translationBusy && (
        <section className="notice" role="status">
          <div className="status-line">
            <span>{translating}</span>
            <button className="quiet" onClick={cancelTranslation}>Cancel</button>
          </div>
          {progress != null && <progress max={1} value={progress} aria-label="Translation model download" />}
        </section>
      )}
      {download && (
        <section className="notice">
          <p>{download.message}</p>
          <button className="secondary" onClick={() => runTranslation(text, download.options, true, download.source)}>
            <Download size={16} /> Download and continue
          </button>
        </section>
      )}
      {translation && (
        <section className="card result" aria-label="Translation">
          <div className="result-header">
            <h2>{languageName(translation.source)} <ArrowRight size={13} /> {languageName(translation.target)}</h2>
            <button type="button" className="icon" aria-label={copied ? 'Copied' : 'Copy translation'}
              title={copied ? 'Copied' : 'Copy translation'} onClick={copyResult}>
              <Clipboard size={16} />
            </button>
          </div>
          <p dir="auto" lang={translation.target} aria-live="polite">{translation.result}</p>
          {translation.source.split('-')[0] === 'ur' && <small className="translation-note">Roman Urdu translated through Hindi</small>}
          <button className="quiet" disabled={sending}
            onClick={() => speechAction(() => api.speak(translation.result, { lang: translation.target, speed: settings.speed }))}>
            <Volume2 size={16} /> Read translation
          </button>
        </section>
      )}

      {error && <p className="notice error" role="alert">{error}</p>}
      {(reading || (speech?.message && speech.message !== error)) && (
        <section className={`notice playback ${speech?.phase === 'error' ? 'error' : ''}`}
          role={speech?.phase === 'error' ? 'alert' : 'status'}>
          <div className="status-line">
            {reading && <span className="spinner" />}
            <span>{speech.message}</span>
            {reading && <button className="quiet" onClick={() => speechAction(api.stop)}>
              <Square size={13} /> Stop
            </button>}
          </div>
          {modelBusy &&
            <progress max={1} value={speech.progress ?? undefined} aria-label="Speech model loading" />}
        </section>
      )}

      <details className="preferences">
        <summary><Settings2 size={17} /> Voice settings <ChevronDown className="chevron" size={16} /></summary>
        <div className="preferences-body">
          <label className="slider-label field-label" htmlFor="speed">Playback speed <output>{Number(settings.speed).toFixed(2)}×</output></label>
          <input type="range" id="speed" min={0.6} max={1.6} step={0.05} value={settings.speed} disabled={loading}
            onChange={(event) => save({ speed: Number(event.target.value) })} />
          <div className="voices">
            {Object.entries(VOICES).map(([code, voices]) => (
              <label key={code} className="field-label">{languageName(code)}
                <select aria-label={languageName(code) + ' voice'} value={settings['voice-' + code] ?? ''} disabled={loading}
                  onChange={(event) => save({ ['voice-' + code]: event.target.value })}>
                  <option value="">Automatic</option>
                  {Object.entries(voices).map(([id, name]) => <option value={id} key={id}>{name}</option>)}
                </select>
              </label>
            ))}
          </div>
          <button className="secondary cache" disabled={modelBusy || reading || sending || ready}
            onClick={() => speechAction(api.preload)}><Download size={16} /> {ready ? 'Kokoro ready' : 'Preload Kokoro'}</button>
        </div>
      </details>
    </main>
  );
}
