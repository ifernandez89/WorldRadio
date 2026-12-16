import { profiles } from './services/sound.js';

export function setupSound(engine, visual, slider) {
  const byId = id => document.getElementById(id);
  const dialog = byId('sound');
  const profile = byId('profile');
  const uniform = byId('uniform');
  const tuning = byId('tuning');
  for (const name of Object.keys(profiles)) profile.add(new Option(name, name));

  const controls = [
    ['Graves', 'El peso del bombo y del bajo.'],
    ['Medios', 'La presencia de voces y guitarras.'],
    ['Agudos', 'El brillo de platillos y cuerdas.'],
    ['Balance', 'Repartí el sonido entre izquierda y derecha.'],
    ['Movimiento', 'Cuánto reacciona la animación al sonido.'],
  ].map(([name, help], i) => {
    const label = document.createElement('label');
    const input = document.createElement('input');
    const value = document.createElement('span');
    const hint = document.createElement('small');
    hint.textContent = help;
    input.type = 'range';
    input.min = i === 4 ? 0 : i === 3 ? -100 : -6;
    input.max = i === 4 ? 150 : i === 3 ? 100 : 6;
    label.append(name, value, input, hint);
    byId('bands').append(label);
    input.oninput = () => {
      if (i < 3) profile.value = 'Personalizado';
      apply();
    };
    return { input, value };
  });

  function apply() {
    const values = controls.map(({ input }) => input.valueAsNumber);
    controls.forEach(({ input, value }, i) => {
      const n = values[i];
      value.textContent = i < 3 ? n + ' dB' : i === 4 ? n + '%' :
        n === 0 ? 'Centro' : Math.abs(n) + '% ' + (n < 0 ? 'izquierda' : 'derecha');
      input.setAttribute('aria-valuetext', value.textContent);
    });
    byId('profile-help').textContent = profiles[profile.value][1];
    engine.settings = { gains: values.slice(0, 3), pan: values[3] / 100, uniform: uniform.checked };
    engine.sound?.apply(engine.settings, engine.trackLevel);
    visual.intensity = values[4] / 100;
    try {
      localStorage.setItem('wr-sound', JSON.stringify([profile.value, uniform.checked, ...values]));
    } catch { /* Preferences are optional. */ }
  }

  function restore([name, enabled, ...values] = ['Original', false, 0, 0, 0, 0, 100]) {
    profile.value = name;
    uniform.checked = enabled;
    controls.forEach(({ input }, i) => input.value = values[i]);
    apply();
  }
  try {
    const saved = JSON.parse(localStorage.getItem('wr-sound'));
    if (Array.isArray(saved) && saved.length === 7 && Object.keys(profiles).includes(saved[0])
        && saved.slice(2).every(Number.isFinite)) restore(saved);
    else restore();
  } catch { restore(); }

  profile.onchange = () => {
    const gains = profiles[profile.value][0];
    if (gains) gains.forEach((gain, i) => controls[i].input.value = gain);
    else tuning.open = true;
    apply();
  };
  uniform.onchange = apply;
  byId('sound-reset').onclick = () => restore();
  byId('sound-open').onclick = () => {
    byId('sound-status').textContent = engine.mode === 'radio'
      ? 'Guardá tu sonido para la pestaña Local. La radio conserva su sonido original.'
      : engine.sound ? 'Estos ajustes de sonido se aplican a tu música local.' : 'Este navegador no pudo activar los ajustes de audio.';
    byId('signal-info').textContent = engine.status !== 'playing' ? 'Poné música para activar el visualizador.'
      : (engine.mode === 'radio' ? engine.radioMeter : engine.localMeter)
        ? 'La animación responde al sonido en vivo.' : 'Esta fuente usa una animación simulada.';
    dialog.showModal();
  };

  engine.onWave = peaks => {
    slider.classList.toggle('wave', !!peaks);
    if (!peaks) {
      slider.style.backgroundImage = '';
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = peaks.length * 3;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#51dcb6';
    peaks.forEach((peak, i) => {
      const h = Math.max(1, Math.min(24, peak * 24));
      ctx.fillRect(i * 3, 24 - h, 2, h * 2);
    });
    slider.style.backgroundImage = 'url(' + canvas.toDataURL() + ')';
  };
}
