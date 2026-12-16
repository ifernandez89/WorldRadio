import test from 'node:test';
import assert from 'node:assert/strict';
import { FractalVisualizer, VISUAL_SCENES } from '../src/services/fractalVisualizer.js';

test('la rotación recorre las diez escenas y vuelve al inicio', () => {
  const v = Object.create(FractalVisualizer.prototype);
  v._sceneA = 0;
  assert.equal(VISUAL_SCENES.length, 10);
  for (const scene of [...VISUAL_SCENES.slice(1), VISUAL_SCENES[0]]) {
    v.nextScene();
    assert.equal(v._sceneB, scene.id);
  }
});

test('los tirones largos reducen la resolución incluso en pantalla 4K', () => {
  const v = Object.assign(Object.create(FractalVisualizer.prototype), {
    useWebGL: true, gl: { viewport() {} }, canvas: {},
    container: { getBoundingClientRect: () => ({ width: 3840, height: 2160 }) },
    _isFullscreen: true, _perfScale: 1, _avgFrameMs: 16.6, _perfCheckAccum: 0,
  });
  globalThis.window = { devicePixelRatio: 1 };
  try {
    v._resize();
    const width = v.canvas.width;
    for (let i = 0; i < 5; i++) v._monitorPerformance(200);
    assert.ok(v.canvas.width < width);
    assert.ok(v.canvas.width > width * 0.8);
  } finally {
    delete globalThis.window;
  }
});
