// Edge 159 regression: https://github.com/MicrosoftEdge/WebView2Feedback/issues/5858
export function needsMp3Bridge(station) {
  return station.codec?.toUpperCase() === 'MP3' &&
    /\bEdg\/159\./.test(window.navigator?.userAgent || '') &&
    !!window.MediaSource?.isTypeSupported?.('audio/mpeg');
}

function waitFor(target, event, signal) {
  return new Promise((resolve, reject) => {
    function done(e) {
      target.removeEventListener(event, done);
      target.removeEventListener('error', done);
      signal.removeEventListener('abort', done);
      if (e.type === event) resolve();
      else reject(new Error(e.type));
    }
    target.addEventListener(event, done);
    target.addEventListener('error', done);
    signal.addEventListener('abort', done);
  });
}

// Keep a single append in flight. Discard old audio during long sessions.
async function feed(source, audio, url, signal) {
  await waitFor(source, 'sourceopen', signal);
  const buffer = source.addSourceBuffer('audio/mpeg');
  const response = await fetch(url, { signal, credentials: 'omit', cache: 'no-store' });
  if (!response.ok || !response.body) throw new Error('HTTP ' + response.status);
  const reader = response.body.getReader();
  while (!signal.aborted) {
    const { done, value } = await reader.read();
    if (signal.aborted) return;
    if (done) {
      if (!buffer.buffered.length) throw new Error('Empty stream');
      source.endOfStream();
      return;
    }
    const time = audio.currentTime;
    if (time > 45 && buffer.buffered.length && buffer.buffered.start(0) < time - 45) {
      buffer.remove(0, time - 20);
      await waitFor(buffer, 'updateend', signal);
    }
    buffer.appendBuffer(value);
    await waitFor(buffer, 'updateend', signal);
  }
}

export function openLiveMp3(audio, url, onFailure) {
  const source = new window.MediaSource();
  const objectUrl = URL.createObjectURL(source);
  const controller = new AbortController();
  const { signal } = controller;
  const failed = err => { if (!signal.aborted) onFailure(err); };
  feed(source, audio, url, signal).catch(failed);
  try {
    audio.src = objectUrl;
    audio.play().catch(failed);
  } catch (err) {
    queueMicrotask(() => failed(err));
  }
  return () => {
    controller.abort();
    URL.revokeObjectURL(objectUrl);
  };
}
