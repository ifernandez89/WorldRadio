import test from 'node:test';
import assert from 'node:assert/strict';
import { RadioAudioEngine } from '../src/services/audioEngine.js';
import { isDirectOnlyMp3, needsMp3Bridge, resetDirectOnlyMp3, streamTheWorldHlsUrl } from '../src/services/liveMp3.js';

const station = { url: 'https://example.invalid/live' };
const mp3 = { ...station, codec: 'MP3', bitrate: 128 };

function edge(t) {
  resetDirectOnlyMp3();
  const fixture = setup(t);
  window.navigator = { userAgent: 'Edg/159.0.4402.78' };
  window.MediaSource = class extends EventTarget {
    static isTypeSupported(type) { return type === 'audio/mpeg'; }
  };
  return fixture;
}

test('solo aplica el puente a MP3 en Edge 159 con MSE', t => {
  edge(t);
  assert.equal(needsMp3Bridge(mp3), true);
  assert.equal(needsMp3Bridge({ codec: 'AAC' }), false);
  for (const userAgent of ['Edg/160.0', 'Chrome/159.0', 'Edg/158.0']) {
    window.navigator.userAgent = userAgent;
    assert.equal(needsMp3Bridge(mp3), false);
  }
});

test('Edge sin respuesta MSE vuelve una vez al audio directo y espera el primer MiB', async t => {
  const { engine, attempts } = edge(t);
  t.mock.method(URL, 'createObjectURL', () => 'blob:test');
  const release = t.mock.method(URL, 'revokeObjectURL', () => {});
  await engine.play(mp3);
  assert.equal(engine.audio.src, 'blob:test');
  t.mock.timers.tick(8000);
  assert.equal(release.mock.callCount(), 1);
  assert.equal(engine.audio.src, mp3.url);
  t.mock.timers.tick(65000);
  assert.equal(engine.status, 'loading');
  engine.audio.dispatchEvent(new Event('playing'));
  t.mock.timers.tick(30000);
  assert.equal(engine.status, 'playing');
  assert.equal(attempts.length, 2);
});

test('pausar Edge libera el objeto y cancela la reconexión pendiente', async t => {
  const { engine, attempts } = edge(t);
  t.mock.method(URL, 'createObjectURL', () => 'blob:test');
  const release = t.mock.method(URL, 'revokeObjectURL', () => {});
  await engine.play(mp3);
  engine.pause();
  t.mock.timers.tick(100000);
  assert.equal(release.mock.callCount(), 1);
  assert.equal(attempts.length, 1);
  assert.equal(engine.status, 'paused');
});

test('corte temprano en MSE (32 KiB) pasa a audio directo y recuerda la URL en la sesión', async t => {
  const { engine } = edge(t);
  const shortEof = { url: 'https://radio.example.invalid/live.mp3', codec: 'MP3', bitrate: 96 };
  const details = [];
  engine.onStateChange = ({ status, detail }) => details.push({ status, detail });

  // Simulate captureStream failing on MediaSource + synchronous pause during load()
  engine.audio.captureStream = () => { throw new Error('not supported'); };
  engine.audio.load = () => {
    engine.audio.paused = true;
    engine.audio.currentSrc = engine.audio.src;
    engine.audio.dispatchEvent(new Event('pause'));
  };

  let activeSource;
  window.MediaSource = class extends EventTarget {
    static isTypeSupported(type) { return type === 'audio/mpeg'; }
    constructor() {
      super();
      activeSource = this;
    }
    addSourceBuffer() {
      const buf = new EventTarget();
      buf.buffered = { length: 1, start: () => 0 };
      buf.appendBuffer = () => queueMicrotask(() => buf.dispatchEvent(new Event('updateend')));
      buf.remove = () => queueMicrotask(() => buf.dispatchEvent(new Event('updateend')));
      return buf;
    }
    endOfStream() {
      throw new Error('no debe llamar a endOfStream en una radio en vivo');
    }
  };

  let fetchCount = 0;
  t.mock.method(globalThis, 'fetch', async () => {
    fetchCount++;
    const chunks = [new Uint8Array(16384), new Uint8Array(16384)];
    let idx = 0;
    return {
      ok: true,
      body: {
        getReader: () => ({
          async read() {
            if (idx < chunks.length) return { done: false, value: chunks[idx++] };
            // Simulate that audio already started playing before EOF arrives
            engine.audio.dispatchEvent(new Event('playing'));
            return { done: true, value: undefined };
          },
        }),
      },
    };
  });

  t.mock.method(URL, 'createObjectURL', () => 'blob:short-eof');
  const release = t.mock.method(URL, 'revokeObjectURL', () => {});

  await engine.play(shortEof);
  activeSource.dispatchEvent(new Event('sourceopen'));
  // Drain microtasks for fetch -> 2 chunks -> playing -> EOF -> fallback
  for (let i = 0; i < 10; i++) await new Promise(resolve => setImmediate(resolve));

  assert.equal(fetchCount, 1);
  assert.equal(release.mock.callCount(), 1);
  assert.equal(isDirectOnlyMp3(shortEof.url), true);
  assert.equal(engine.audio.src, shortEof.url);
  assert.equal(engine.status, 'loading');
  assert.equal(details.at(-1).detail, 'Esperando audio de Edge...');

  // Extended timeout for 96 kbps (~102.5 s): still loading at 90 s, plays when Edge finishes buffering
  t.mock.timers.tick(90000);
  assert.equal(engine.status, 'loading');
  engine.audio.dispatchEvent(new Event('playing'));
  assert.equal(engine.status, 'playing');

  // Re-playing the same station in the session skips MSE and goes straight to direct audio
  await engine.play(shortEof);
  assert.equal(fetchCount, 1);
  assert.equal(engine.audio.src, shortEof.url);
  assert.equal(engine.status, 'loading');
});

test('Edge 159 usa HLS AAC en StreamTheWorld (Aspen 102.3) y vuelve a MP3 si HLS falla', async t => {
  assert.equal(
    streamTheWorldHlsUrl('https://playerservices.streamtheworld.com/api/livestream-redirect/ASPEN.mp3'),
    'https://playerservices.streamtheworld.com/api/livestream-redirect/ASPENAAC.m3u8'
  );
  assert.equal(
    streamTheWorldHlsUrl('https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40_DANCE_SC'),
    'https://playerservices.streamtheworld.com/api/livestream-redirect/LOS40_DANCEAAC.m3u8'
  );
  assert.equal(
    streamTheWorldHlsUrl('https://24273.live.streamtheworld.com/ASPEN.mp3'),
    'https://playerservices.streamtheworld.com/api/livestream-redirect/ASPENAAC.m3u8'
  );
  assert.equal(streamTheWorldHlsUrl('https://example.invalid/live.mp3'), null);

  const { engine } = edge(t);
  const loadedSources = [];
  let lastHls = null;
  class FakeHls {
    static isSupported() { return true; }
    static Events = { MANIFEST_PARSED: 'manifestParsed', ERROR: 'error' };
    constructor() {
      this.handlers = new Map();
      lastHls = this;
    }
    loadSource(url) { loadedSources.push(url); }
    attachMedia() {}
    on(evt, fn) { this.handlers.set(evt, fn); }
    emit(evt, data) { this.handlers.get(evt)?.(evt, data); }
    destroy() { this.destroyed = true; }
  }
  engine._loadHls = async () => FakeHls;

  const aspen = {
    url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/ASPEN.mp3',
    codec: 'MP3',
    bitrate: 96,
  };
  await engine.play(aspen);
  assert.deepEqual(loadedSources, ['https://playerservices.streamtheworld.com/api/livestream-redirect/ASPENAAC.m3u8']);
  lastHls.emit('manifestParsed');
  engine.audio.dispatchEvent(new Event('playing'));
  assert.equal(engine.status, 'playing');

  // A StreamTheWorld station whose HLS returns fatal error falls back to MSE and skips HLS next time
  t.mock.method(URL, 'createObjectURL', () => 'blob:fallback-mse');
  t.mock.method(URL, 'revokeObjectURL', () => {});
  const noHls = {
    url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/NOHLS.mp3',
    codec: 'MP3',
    bitrate: 128,
  };
  await engine.play(noHls);
  assert.equal(loadedSources.at(-1), 'https://playerservices.streamtheworld.com/api/livestream-redirect/NOHLSAAC.m3u8');
  lastHls.emit('error', { fatal: true, details: 'manifestLoadError' });
  assert.equal(lastHls.destroyed, true);
  assert.equal(engine.audio.src, 'blob:fallback-mse');
  assert.equal(streamTheWorldHlsUrl(noHls.url), null);
});

function setup(t) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  globalThis.window = { location: { protocol: 'https:' } };
  globalThis.document = {
    body: { appendChild() {} },
    createElement: () => Object.assign(new EventTarget(), {
      load() {}, pause() {}, captureStream() {}, buffered: [],
      removeAttribute(key) { delete this[key === 'crossorigin' ? 'crossOrigin' : key]; },
    }),
  };
  t.after(() => {
    delete globalThis.window;
    delete globalThis.document;
  });
  const engine = new RadioAudioEngine();
  engine._context = () => (engine._audioCtx = {});
  const attempts = [];
  engine.audio.play = () => {
    attempts.push(engine.audio.crossOrigin || 'direct');
    return new Promise(() => {});
  };
  return { engine, attempts };
}

test('un intento CORS pendiente deja el plazo completo al audio directo', async t => {
  const { engine, attempts } = setup(t);
  engine.play(station);
  t.mock.timers.tick(3500);
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(attempts, ['anonymous', 'direct']);
  t.mock.timers.tick(12999);
  assert.equal(engine.status, 'loading');
  engine.audio.buffered = [{}];
  t.mock.timers.tick(1);
  assert.equal(engine.status, 'loading');
  t.mock.timers.tick(7000);
  assert.equal(engine.status, 'error');
});

test('pausar cancela el reintento directo', async t => {
  const { engine, attempts } = setup(t);
  const pending = engine.play(station);
  engine.pause();
  t.mock.timers.tick(3500);
  await pending;
  assert.deepEqual(attempts, ['anonymous']);
  assert.equal(engine.status, 'paused');
});

test('si falla CORS se reproduce directo sin esperar al temporizador', async t => {
  const { engine } = setup(t);
  engine.audio.play = async () => {
    if (engine.audio.crossOrigin) throw new Error('blocked');
    engine.audio.dispatchEvent(new Event('playing'));
  };
  await engine.play(station);
  t.mock.timers.tick(30000);
  assert.equal(engine.status, 'playing');
});
