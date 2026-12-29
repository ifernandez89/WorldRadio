// Edge 159 regression: https://github.com/MicrosoftEdge/WebView2Feedback/issues/5858
const MIN_LIVE_BYTES = 256 * 1024;
const directOnlyUrls = new Set();
const failedHlsUrls = new Set();

export function needsMp3Bridge(station) {
  return station.codec?.toUpperCase() === 'MP3' &&
    /\bEdg\/159\./.test(window.navigator?.userAgent || '') &&
    !!window.MediaSource?.isTypeSupported?.('audio/mpeg');
}

// StreamTheWorld / Triton Digital MP3 mounts cut non-Range browser fetch() at
// 32 KiB and Edge 159 stalls on direct <audio> MP3. Most stations expose a
// CORS-enabled HLS AAC playlist (<MOUNT>AAC.m3u8) that starts immediately via hls.js.
export function streamTheWorldHlsUrl(url) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (!/(^|\.)streamtheworld\.com$/i.test(parsed.hostname)) return null;
  const match = parsed.pathname.match(/\/([A-Za-z0-9_-]+?)(?:\.mp3|_SC)?$/i);
  if (!match) return null;
  const base = match[1].replace(/(?:AAC|_SC)$/i, '');
  if (!base) return null;
  const hlsUrl = `https://playerservices.streamtheworld.com/api/livestream-redirect/${base}AAC.m3u8`;
  return failedHlsUrls.has(hlsUrl) ? null : hlsUrl;
}

export function markFailedHlsUrl(url) {
  if (url) failedHlsUrls.add(url);
}

export function isDirectOnlyMp3(url) {
  return directOnlyUrls.has(url);
}

export function resetDirectOnlyMp3() {
  directOnlyUrls.clear();
  failedHlsUrls.clear();
}

function waitFor(target, event, signal) {
  if (signal.aborted) return Promise.reject(new Error('abort'));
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
// A live radio stream must never end cleanly; servers such as StreamTheWorld
// cut non-Range browser fetch requests after ~32 KiB, so EOF triggers fallback.
async function feed(source, audio, url, signal) {
  await waitFor(source, 'sourceopen', signal);
  const buffer = source.addSourceBuffer('audio/mpeg');
  const response = await fetch(url, { signal, credentials: 'omit', cache: 'no-store' });
  if (!response.ok || !response.body) throw new Error('HTTP ' + response.status);
  const reader = response.body.getReader();
  let bytes = 0;
  while (!signal.aborted) {
    const { done, value } = await reader.read();
    if (signal.aborted) return;
    if (done) {
      if (bytes < MIN_LIVE_BYTES) directOnlyUrls.add(url);
      throw new Error(bytes ? 'Stream ended early' : 'Empty stream');
    }
    bytes += value.byteLength;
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
