import test from 'node:test';
import assert from 'node:assert/strict';
import { RadioAudioEngine } from '../src/services/audioEngine.js';
import { needsMp3Bridge } from '../src/services/liveMp3.js';

const station = { url: 'https://example.invalid/live' };
const mp3 = { ...station, codec: 'MP3', bitrate: 128 };

function edge(t) {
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
