import test from 'node:test';
import assert from 'node:assert/strict';
import { RadioAudioEngine } from '../src/services/audioEngine.js';

const station = { url: 'https://example.invalid/live' };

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
