export const profiles = {
  Original: [[0, 0, 0], 'Escuchá la canción tal como fue grabada.'],
  'Más graves': [[5, 0, 0], 'Dale más cuerpo al bajo y al bombo.'],
  'Voces claras': [[-2, 4, 1], 'Destacá las voces para seguir mejor la letra.'],
  'Más brillante': [[0, 0, 4], 'Resaltá los platillos y los detalles de las cuerdas.'],
  'Sonido cálido': [[2, 0, -3], 'Suavizá los sonidos más agudos.'],
  Personalizado: [null, 'Mové los controles para encontrar tu sonido.'],
};

export function createSound(ctx, analyser) {
  const input = ctx.createGain();
  const balance = ctx.createStereoPanner();
  const filters = ['lowshelf', 'peaking', 'highshelf'].map((type, i) => {
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = [180, 1500, 6000][i];
    return filter;
  });
  filters.reduce((node, filter) => node.connect(filter), input).connect(balance).connect(analyser);
  analyser.connect(ctx.destination);
  return {
    input,
    apply({ gains, pan, uniform }, level = 1) {
      const set = (param, value) => param.setTargetAtTime(value, ctx.currentTime, 0.025);
      // Reserve headroom for boosts, including overlapping filters and stereo panning.
      const boost = gains.reduce((sum, db) => sum + Math.max(0, db), 0);
      set(input.gain, (uniform ? level : 1) * 10 ** (-boost / 20) / Math.sqrt(1 + Math.abs(pan)));
      filters.forEach((filter, i) => set(filter.gain, gains[i]));
      set(balance.pan, pan);
    },
  };
}

export function createMeter(ctx) {
  const node = ctx.createAnalyser();
  node.fftSize = 2048;
  node.smoothingTimeConstant = 0.42;
  node.maxDecibels = -12;
  const data = new Uint8Array(node.frequencyBinCount);
  const bars = new Float32Array(20);
  const bin = hz => Math.min(data.length, Math.ceil(hz * node.fftSize / ctx.sampleRate));
  const edges = Array.from({ length: 21 }, (_, i) => bin(40 * 450 ** (i / 20)));
  function average(start, end) {
    let sum = 0;
    for (let i = start; i < end; i++) sum += data[i];
    return sum / (255 * Math.max(1, end - start));
  }
  let last = 0, baseline = 0, pulse = 0;
  return {
    node,
    read() {
      node.getByteFrequencyData(data);
      const bass = average(bin(30), bin(250));
      const mid = average(bin(250), bin(4000));
      const treble = average(bin(4000), bin(16000));
      const dt = ctx.currentTime - last;
      last = ctx.currentTime;
      if (dt > 0.5) baseline = bass;
      pulse = Math.max(0, pulse * Math.exp(-dt * 9), Math.min(1, (bass - baseline - 0.06) * 4));
      baseline += (bass - baseline) * (1 - Math.exp(-dt * 5));
      for (let i = 0; i < bars.length; i++) {
        bars[i] = average(edges[i], Math.max(edges[i + 1], edges[i] + 1));
      }
      return { bass, mid, treble, pulse, bars, energy: bass * 0.4 + mid * 0.4 + treble * 0.2 };
    },
  };
}

export function summarize(buffer) {
  const peaks = new Float32Array(300);
  let power = 0;
  for (let c = 0; c < buffer.numberOfChannels; c++) {
    const samples = buffer.getChannelData(c);
    for (let i = 0; i < samples.length; i++) {
      const k = Math.floor(i * peaks.length / samples.length);
      peaks[k] = Math.max(peaks[k], Math.abs(samples[i]));
      power += samples[i] ** 2;
    }
  }
  const rms = Math.sqrt(power / (buffer.numberOfChannels * buffer.length));
  return { peaks, level: Math.min(1, 0.1 / Math.max(0.001, rms)) };
}

// Only one decode at a time. Drop queued requests when skipping tracks.
let queue = Promise.resolve();
const cache = new WeakMap();
export function inspectTrack(track, active) {
  queue = queue.catch(() => {}).then(async () => {
    if (!active() || track.size > 24 * 1024 ** 2) return;
    if (!cache.has(track)) {
      const bytes = await (await fetch(track.objectUrl)).arrayBuffer();
      if (!active()) return;
      const offline = new OfflineAudioContext(2, 1, 16000);
      const decoded = await offline.decodeAudioData(bytes);
      if (active()) cache.set(track, summarize(decoded));
    }
    return cache.get(track);
  });
  return queue;
}
