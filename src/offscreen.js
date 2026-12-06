let worker;
let audio;
let active;
let preloadJob;
let startAt = 0;
const sources = new Set();

function report(job, phase, message, extra) {
  chrome.runtime.sendMessage({ recipient: 'background', type: 'SPEECH_STATUS', job, phase, message, extra })
    .catch(() => {});
}

function stopSpeech() {
  active = undefined;
  worker?.postMessage({ type: 'cancel' });
  for (const source of sources) {
    source.onended = null;
    source.stop();
    source.disconnect();
  }
  sources.clear();
  startAt = 0;
}

function finishIfDone() {
  if (!active?.done || sources.size) return;
  const { job } = active;
  active = undefined;
  report(job, 'idle', '');
}

function playChunk({ waveform, samplingRate, playbackRate }) {
  const { job } = active;
  const buffer = audio.createBuffer(1, waveform.length, samplingRate);
  buffer.copyToChannel(waveform, 0);
  const source = audio.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = playbackRate;
  source.connect(audio.destination);
  source.onended = () => {
    sources.delete(source);
    source.disconnect();
    if (active?.job === job) {
      if (active.waiting) {
        active.waiting = false;
        worker.postMessage({ type: 'next', job });
      }
      finishIfDone();
    }
  };
  startAt = Math.max(audio.currentTime, startAt);
  source.start(startAt);
  startAt += buffer.duration / playbackRate;
  sources.add(source);
  if (!active.started) {
    active.started = true;
    report(job, 'playing', active.fellBack ? 'Playing Hindi Kokoro for Roman Urdu' :
      active.urdu ? 'Playing Urdu speech' : 'Playing Kokoro speech');
  }
  if (sources.size < 2) worker.postMessage({ type: 'next', job });
  else active.waiting = true;
}

function recover(error) {
  const failing = active?.job ?? preloadJob;
  stopSpeech();
  preloadJob = undefined;
  worker?.terminate();
  worker = undefined;
  if (failing) report(failing, 'error', error);
}

function getWorker() {
  if (worker) return worker;
  worker = new Worker(chrome.runtime.getURL('tts-worker.js'), { type: 'module' });
  worker.onerror = (error) => {
    error.preventDefault();
    recover(error.message || 'The Kokoro worker could not start.');
  };
  worker.onmessage = ({ data }) => {
    const job = active?.job ?? preloadJob;
    if (!job || data.job !== job) return;
    if (data.type === 'progress' && !active?.started) {
      const model = data.engine === 'urdu' ? 'Urdu voice' : 'Kokoro model';
      report(job, 'loading', `Downloading ${model}…`, { progress: data.progress, preload: !active });
    } else if (data.type === 'ready') {
      preloadJob = undefined;
      report(job, active ? 'synthesizing' : 'ready', active ? 'Generating speech…' : 'Kokoro is ready');
    } else if (data.type === 'fallback') {
      active.fellBack = true;
      report(job, 'loading', 'Urdu voice unavailable. Loading Hindi Kokoro…');
    } else if (data.type === 'error') {
      preloadJob = undefined;
      stopSpeech();
      report(job, 'error', data.message);
    } else if (data.type === 'audio') {
      try { playChunk(data); } catch (error) { recover(error.message); }
    } else if (data.type === 'done') {
      active.done = true;
      finishIfDone();
    }
  };
  return worker;
}

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.recipient !== 'offscreen' || sender.id !== chrome.runtime.id ||
      sender.url !== chrome.runtime.getURL('background.js')) return;
  const run = async () => {
    if (message.type === 'STOP') {
      preloadJob = undefined;
      stopSpeech();
      return;
    }
    if (message.type === 'PRELOAD') {
      preloadJob = message.job;
      getWorker().postMessage({ type: 'preload', job: preloadJob });
      return;
    }
    if (message.type !== 'SPEAK') return;
    stopSpeech();
    preloadJob = undefined;
    const { job, text, voice, lang, speed, fallback } = message;
    active = { job, urdu: voice === 'mms-urdu', done: false };
    audio ??= new AudioContext();
    if (audio.state !== 'running') {
      let timer;
      try {
        await Promise.race([
          audio.resume(),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error('Chrome could not start the audio player. Try reading again.')), 5000);
          }),
        ]);
      } finally {
        clearTimeout(timer);
      }
    }
    if (active?.job === job) {
      if (active.urdu) report(job, 'loading', 'Preparing the Urdu voice…');
      getWorker().postMessage({ type: 'synthesize', job, text, voice, lang, speed, fallback });
    }
  };
  run().then(() => respond({ ok: true }), (error) => {
    if (active?.job === message.job) stopSpeech();
    respond({ ok: false, error: error.message });
  });
  return true;
});
