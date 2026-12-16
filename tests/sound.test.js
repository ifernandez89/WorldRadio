import test from 'node:test';
import assert from 'node:assert/strict';
import { createMeter, inspectTrack, summarize } from '../src/services/sound.js';

for (const sampleRate of [44100, 48000]) {
  test('separa la voz del bajo y detecta golpes a ' + sampleRate + ' Hz', () => {
    let tone = 1000;
    const ctx = {
      sampleRate, currentTime: 1,
      createAnalyser: () => ({
        frequencyBinCount: 1024,
        getByteFrequencyData(data) {
          data.fill(0);
          data[Math.round(tone * 2048 / sampleRate)] = 255;
        },
      }),
    };
    const meter = createMeter(ctx);
    const voice = meter.read();
    assert.equal(voice.bass, 0);
    assert.ok(voice.mid > 0);
    tone = 100;
    ctx.currentTime += 0.02;
    const kick = meter.read();
    assert.ok(kick.bass > 0 && kick.pulse > 0);
    assert.equal(kick.mid, 0);
    tone = 8000;
    ctx.currentTime += 0.02;
    assert.ok(meter.read().treble > 0);
  });
}

test('la onda incluye ambos canales y la compensación solo reduce el volumen', () => {
  const samples = new Float32Array(600);
  const buffer = { numberOfChannels: 2, length: 600, getChannelData: c => c ? samples : new Float32Array(600) };
  assert.equal(summarize(buffer).level, 1);
  samples[300] = -0.75;
  assert.equal(summarize(buffer).peaks[150], 0.75);
  samples.fill(0.5);
  const { level } = summarize(buffer);
  assert.ok(level > 0 && level < 1);
});

test('omite archivos grandes y pistas que ya no están activas antes de leerlas', async () => {
  assert.equal(await inspectTrack({ size: 25 * 1024 ** 2 }, () => true), undefined);
  assert.equal(await inspectTrack({ size: 10 }, () => false), undefined);
});
