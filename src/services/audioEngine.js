import { createMeter, createSound, inspectTrack } from './sound.js';
import { reportStationClick } from './radioApi.js';
import { getCountryLabel } from '../data/presets.js';
import {
  isDirectOnlyMp3,
  markFailedHlsUrl,
  needsMp3Bridge,
  openLiveMp3,
  streamTheWorldHlsUrl,
} from './liveMp3.js';

let hlsModulePromise = null;
async function loadHls() {
  if (!hlsModulePromise) {
    hlsModulePromise = import('hls.js').then((m) => m.default || m);
  }
  return hlsModulePromise;
}

export function isNativeCapacitorApp() {
  return Boolean(window.Capacitor?.isNativePlatform?.());
}

export class RadioAudioEngine {
  constructor({ onStateChange, onError, onTimerTick, onTimeUpdate, onTrackEnded, loadHls: hlsLoader } = {}) {
    // 1) Dedicated element for online radio streams
    // Keep native playback available if the station rejects anonymous CORS requests.
    this.audio = document.createElement('audio');
    this.audio.id = 'worldradio-audio';
    this.audio.preload = 'none';
    this.audio.playsInline = true;
    this.audio.hidden = true;
    document.body.appendChild(this.audio);

    // 2) Dedicated element for local files (blob: URLs -> zero CORS issues -> full Web Audio FFT!)
    this.localAudio = document.createElement('audio');
    this.localAudio.id = 'worldradio-local-audio';
    this.localAudio.preload = 'metadata';
    this.localAudio.playsInline = true;
    this.localAudio.hidden = true;
    document.body.appendChild(this.localAudio);

    this.hls = null;
    this.mode = 'radio'; // 'radio' | 'local'
    this.currentStation = null;
    this.currentLocalTrack = null;
    this.status = 'idle'; // 'idle' | 'loading' | 'playing' | 'paused' | 'error'
    this.volume = 0.85;
    this.muted = false;
    this.audio.volume = this.volume;
    this.localAudio.volume = this.volume;

    this.settings = { gains: [0, 0, 0], pan: 0, uniform: false };
    this.trackLevel = 1;
    this.onStateChange = onStateChange || (() => {});
    this.onError = onError || (() => {});
    this.onTimerTick = onTimerTick || (() => {});
    this.onTimeUpdate = onTimeUpdate || (() => {});
    this.onTrackEnded = onTrackEnded || (() => {});
    this._loadHls = hlsLoader || loadHls;

    this._watchdog = null;
    this._playSeq = 0;
    this._sleepInterval = null;
    this._sleepEndsAt = null;

    this._bindAudioEvents();
    this._bindLocalAudioEvents();
  }

  _bindAudioEvents() {
    this.audio.addEventListener('playing', () => {
      if (this.mode !== 'radio') return;
      this._clearWatchdog();
      this._captureRadio();
      this._setStatus('playing');
      this._updateMediaSessionState('playing');
    });

    this.audio.addEventListener('waiting', () => {
      if (this.mode !== 'radio') return;
      if (this.currentStation && this.status !== 'paused') {
        this._setStatus('loading');
      }
    });

    this.audio.addEventListener('pause', () => {
      if (
        this.mode !== 'radio' ||
        !this.audio.paused ||
        !this.audio.currentSrc ||
        this._tryingCors ||
        this._switchingSource
      ) return;
      this._clearWatchdog();
      if (this.status !== 'idle' && this.status !== 'error') {
        this._setStatus('paused');
        this._updateMediaSessionState('paused');
      }
    });

    this.audio.addEventListener('error', () => {
      if (this.mode !== 'radio') return;
      if (this._mp3Fallback && this.audio.error) return this._mp3Fallback(this.audio.error);
      if (!this.currentStation || this._tryingCors || !this.audio.error) return;
      this._clearWatchdog();
      this._handleStreamFailure('No se pudo conectar con esta emisora. Puede estar caída o bloqueada por CORS/HTTPS.');
    });
  }

  _bindLocalAudioEvents() {
    this.localAudio.addEventListener('playing', () => {
      if (this.mode !== 'local') return;
      this._setStatus('playing');
      this._updateMediaSessionState('playing');
    });

    this.localAudio.addEventListener('waiting', () => {
      if (this.mode !== 'local') return;
      if (this.currentLocalTrack && this.status !== 'paused') {
        this._setStatus('loading');
      }
    });

    this.localAudio.addEventListener('pause', () => {
      if (this.mode !== 'local') return;
      if (!this.localAudio.ended && this.status !== 'idle' && this.status !== 'error') {
        this._setStatus('paused');
        this._updateMediaSessionState('paused');
      }
    });

    this.localAudio.addEventListener('loadedmetadata', () => {
      if (this.mode !== 'local' || !this.currentLocalTrack) return;
      const dur = this.localAudio.duration;
      if (Number.isFinite(dur) && dur > 0) {
        this.currentLocalTrack.duration = dur;
        if (dur <= 600 && !this.analysisPending) this._inspect(this.currentLocalTrack);
      }
      this.onTimeUpdate({
        currentTime: this.localAudio.currentTime || 0,
        duration: Number.isFinite(dur) ? dur : 0,
        track: this.currentLocalTrack,
      });
    });

    this.localAudio.addEventListener('timeupdate', () => {
      if (this.mode !== 'local' || !this.currentLocalTrack) return;
      const dur = this.localAudio.duration;
      this.onTimeUpdate({
        currentTime: this.localAudio.currentTime || 0,
        duration: Number.isFinite(dur) ? dur : this.currentLocalTrack.duration || 0,
        track: this.currentLocalTrack,
      });
    });

    this.localAudio.addEventListener('ended', () => {
      if (this.mode !== 'local') return;
      this.onTrackEnded(this.currentLocalTrack);
    });

    this.localAudio.addEventListener('error', () => {
      if (this.mode !== 'local' || !this.currentLocalTrack) return;
      this._setStatus('error', 'No se pudo reproducir este archivo de audio.');
      this.onError('El formato de este archivo no es compatible con el navegador.', this.currentLocalTrack);
    });
  }

  _inspect(track) {
    const active = () => this.currentLocalTrack === track && this.mode === 'local';
    this.analysisPending = true;
    inspectTrack(track, active).then(result => {
      if (!active() || !result) return;
      this.trackLevel = result.level;
      this.sound?.apply(this.settings, result.level);
      this.onWave?.(result.peaks);
    }).catch(() => {}).finally(() => {
      if (active()) this.analysisPending = false;
    });
  }

  _context() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!this._audioCtx) this._audioCtx = new AudioCtx();
    if (this._audioCtx.state === 'suspended') this._audioCtx.resume().catch(() => {});
    return this._audioCtx;
  }

  _ensureLocalAnalyser() {
    try {
      const ctx = this._context();
      if (this.sound) return;
      const meter = createMeter(ctx);
      const sound = createSound(ctx, meter.node);
      sound.apply(this.settings, this.trackLevel);
      this._localSource = ctx.createMediaElementSource(this.localAudio);
      this._localSource.connect(sound.input);
      this.sound = sound;
      this.localMeter = meter;
    } catch {
      // Browsers without Web Audio keep the native playback path.
    }
  }

  _releaseCapture() {
    this.radioSource?.disconnect();
    this.capture?.getTracks().forEach(track => track.stop());
    this.radioSource = this.capture = this.radioMeter = null;
  }

  _releaseRadio() {
    this._mp3Fallback = null;
    this._closeMp3?.();
    this._closeMp3 = null;
    this._releaseCapture();
  }

  _captureRadio() {
    if (this.radioSource || (!this.audio.crossOrigin && !this.hls && !this._closeMp3)) return;
    try {
      const ctx = this._context();
      this.capture = this.audio.captureStream();
      this.radioSource = ctx.createMediaStreamSource(this.capture);
      this.radioMeter = createMeter(ctx);
      this.radioSource.connect(this.radioMeter.node);
    } catch {
      this._releaseCapture();
    }
  }

  getAudioMetrics() {
    if (this.status !== 'playing') return null;
    const meter = this.mode === 'local' ? this.localMeter : this.radioMeter;
    return meter?.read() ?? null;
  }

  _setStatus(status, detail = '') {
    this.status = status;
    this.onStateChange({
      mode: this.mode,
      status: this.status,
      station: this.mode === 'radio' ? this.currentStation : null,
      localTrack: this.mode === 'local' ? this.currentLocalTrack : null,
      volume: this.volume,
      muted: this.muted,
      detail,
    });
  }

  _clearWatchdog() {
    if (this._watchdog) {
      clearTimeout(this._watchdog);
      this._watchdog = null;
    }
  }

  _destroyHls() {
    if (this.hls) {
      try {
        this.hls.destroy();
      } catch {
        // ignore
      }
      this.hls = null;
    }
  }

  _handleStreamFailure(message) {
    this._clearWatchdog();
    this._destroyHls();
    this._setStatus('error', message);
    this.onError(message, this.currentStation);
  }

  _stopLocalOnly() {
    try {
      this.localAudio.pause();
    } catch {
      // ignore
    }
  }

  async play(station) {
    if (!station) return;
    const streamUrl = station.url_resolved || station.url;
    if (!streamUrl) {
      this._handleStreamFailure('La emisora no tiene una URL de audio válida.');
      return;
    }

    // Warn on mixed content in HTTPS browsers (Native Capacitor APK allows cleartext HTTP streams!)
    if (
      !isNativeCapacitorApp() &&
      window.location.protocol === 'https:' &&
      streamUrl.startsWith('http://')
    ) {
      this.mode = 'radio';
      this.currentStation = station;
      this._handleStreamFailure(
        'Esta emisora transmite en HTTP sin cifrar y el navegador móvil la bloquea en HTTPS. Probá otra emisora.'
      );
      return;
    }

    const seq = ++this._playSeq;
    this.mode = 'radio';
    this._tryingCors = false;
    this._releaseRadio();
    this.audio.removeAttribute('crossorigin');
    this._stopLocalOnly();
    this._clearWatchdog();
    this._destroyHls();

    try {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    } catch {
      // ignore
    }

    this.currentStation = station;
    this._setStatus('loading', 'Sintonizando señal...');
    this._updateMediaSessionMetadata(station);
    reportStationClick(station.stationuuid);

    const isHls = Boolean(station.hls) || streamUrl.toLowerCase().includes('.m3u8');
    const edgeMp3 = !isHls && !isNativeCapacitorApp() && needsMp3Bridge(station);
    const directTimeout = edgeMp3
      ? Math.min(180000, Math.max(30000, 15000 + 8400000 / (Number(station.bitrate) || 96)))
      : 13000;
    const watchStartup = (extended = false) => {
      this._watchdog = setTimeout(() => {
        if (seq !== this._playSeq || this.status !== 'loading') return;
        if (!extended && !isHls && this.audio.buffered.length) {
          watchStartup(true);
          return;
        }
        console.warn('WorldRadio: inicio agotado', {
          mode: isHls ? 'hls' : 'direct', extended,
          readyState: this.audio.readyState, networkState: this.audio.networkState,
          mediaError: this.audio.error?.code,
        });
        this._playSeq++;
        this.stopAudioOnly();
        this._handleStreamFailure('Tiempo de espera agotado al iniciar el audio. Probá reconectar la emisora.');
      }, extended ? 7000 : directTimeout);
    };

    try {
      if (this.audio.captureStream) {
        try { this._context(); } catch { /* native radio still works */ }
      }
      const startHls = async (hlsUrl, onHlsFallback = null) => {
        let fallbackTriggered = false;
        const triggerFallback = (reason) => {
          if (!onHlsFallback || fallbackTriggered || seq !== this._playSeq) return false;
          fallbackTriggered = true;
          markFailedHlsUrl(hlsUrl);
          this._clearWatchdog();
          this._destroyHls();
          console.debug('WorldRadio: HLS alternativo falló, volviendo a MP3', reason);
          onHlsFallback();
          return true;
        };

        if (onHlsFallback) {
          this._watchdog = setTimeout(() => {
            if (seq !== this._playSeq || this.status !== 'loading') return;
            triggerFallback('timeout');
          }, 10000);
        } else {
          watchStartup();
        }

        let Hls;
        try {
          Hls = await this._loadHls();
        } catch (err) {
          if (triggerFallback(err?.message || 'loadHls')) return true;
          throw err;
        }
        if (seq !== this._playSeq) return true;
        if (!Hls.isSupported()) {
          if (triggerFallback('unsupported')) return true;
          return false;
        }

        const hls = new Hls({
          enableWorker: true,
          lowLatencyMode: true,
          manifestLoadingTimeOut: 9000,
          fragLoadingTimeOut: 9000,
        });
        this.hls = hls;
        hls.loadSource(hlsUrl);
        hls.attachMedia(this.audio);
        hls.on(Hls.Events.MANIFEST_PARSED, () => {
          if (seq !== this._playSeq || fallbackTriggered) return;
          this.audio.play().catch((err) => {
            if (seq !== this._playSeq || fallbackTriggered) return;
            if (err?.name !== 'NotAllowedError' && triggerFallback(err?.name || 'play')) return;
            this._handleStreamFailure(this._formatPlayError(err));
          });
        });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (seq !== this._playSeq || fallbackTriggered) return;
          if (data?.fatal) {
            if (this.status !== 'playing' && triggerFallback(data?.details || data?.type)) return;
            this._handleStreamFailure('Error de stream HLS en esta emisora. Probá otra señal.');
          }
        });
        return true;
      };

      if (isHls) {
        if (await startHls(streamUrl)) return;
      }
      if (edgeMp3) {
        const startEdgeMp3 = () => {
          if (seq !== this._playSeq) return;
          const fallback = (err) => {
            if (seq !== this._playSeq || this._mp3Fallback !== fallback) return;
            console.debug('WorldRadio: MP3 directo en Edge', err?.message || err?.name);
            this._clearWatchdog();
            this._releaseRadio();
            this._setStatus('loading', 'Esperando audio de Edge...');
            watchStartup();
            this._switchingSource = true;
            try {
              this.audio.src = streamUrl;
              this.audio.load();
              this.audio.play().catch(error => {
                if (seq === this._playSeq) this._handleStreamFailure(this._formatPlayError(error));
              });
            } finally {
              this._switchingSource = false;
            }
          };
          this._mp3Fallback = fallback;
          if (isDirectOnlyMp3(streamUrl)) {
            fallback(new Error('Direct MP3 cached'));
            return;
          }
          this._watchdog = setTimeout(fallback, 8000);
          try {
            this._closeMp3 = openLiveMp3(this.audio, streamUrl, fallback);
          } catch (err) {
            fallback(err);
          }
        };

        const stwHls = streamTheWorldHlsUrl(streamUrl);
        if (stwHls) {
          console.debug('WorldRadio: usando HLS de StreamTheWorld en Edge', stwHls);
          await startHls(stwHls, startEdgeMp3);
          return;
        }
        startEdgeMp3();
        return;
      }
      if (!isHls && this.audio.captureStream && this._audioCtx && !isNativeCapacitorApp()) {
        this._tryingCors = true;
        this.audio.crossOrigin = 'anonymous';
        let timer;
        try {
          this.audio.src = streamUrl;
          const started = await Promise.race([
            this.audio.play().then(() => true),
            new Promise(resolve => { timer = setTimeout(() => resolve(false), 3500); }),
          ]);
          if (started || seq !== this._playSeq || this.status === 'playing') return;
          console.debug('WorldRadio: intento CORS demorado, reintentando directo');
        } catch (err) {
          if (seq !== this._playSeq) return;
          console.debug('WorldRadio: intento CORS fallido, reintentando directo', err?.name);
        } finally {
          clearTimeout(timer);
          if (seq === this._playSeq) this._tryingCors = false;
        }
        this.audio.removeAttribute('crossorigin');
      }
      watchStartup();
      this.audio.src = streamUrl;
      this.audio.load();
      await this.audio.play();
    } catch (err) {
      if (seq !== this._playSeq) return;
      this._handleStreamFailure(this._formatPlayError(err));
    }
  }

  async playLocal(track) {
    if (!track || !track.objectUrl) return;
    const seq = ++this._playSeq;
    this.mode = 'local';
    this._clearWatchdog();
    this.stopAudioOnly();
    const same = this.localAudio.src === track.objectUrl;
    if (!same) {
      this.trackLevel = 1;
      this.analysisPending = false;
      this.onWave?.(null);
    }
    this._ensureLocalAnalyser();
    this.sound?.apply(this.settings, this.trackLevel);
    this.currentLocalTrack = track;
    if (same && track.duration > 0 && track.duration <= 600) this._inspect(track);
    this._setStatus('loading', 'Cargando archivo local...');
    this._updateLocalMediaSessionMetadata(track);

    try {
      if (this.localAudio.src !== track.objectUrl) {
        this.localAudio.src = track.objectUrl;
        this.localAudio.currentTime = 0;
        this.localAudio.load();
      }
      this.localAudio.volume = this.volume;
      this.localAudio.muted = this.muted;
      await this.localAudio.play();
      if (seq !== this._playSeq) return;
    } catch (err) {
      if (seq !== this._playSeq) return;
      this._setStatus('error', this._formatPlayError(err));
      this.onError(this._formatPlayError(err), track);
    }
  }

  seekLocal(seconds) {
    if (this.mode !== 'local' || !this.currentLocalTrack) return;
    const dur = this.localAudio.duration;
    if (!Number.isFinite(dur) || dur <= 0) return;
    const clamped = Math.max(0, Math.min(dur, Number(seconds)));
    this.localAudio.currentTime = clamped;
    this.onTimeUpdate({
      currentTime: clamped,
      duration: dur,
      track: this.currentLocalTrack,
    });
  }

  clearLocalPlayback() {
    this._stopLocalOnly();
    try {
      this.localAudio.removeAttribute('src');
      this.localAudio.load();
    } catch {
      // ignore
    }
    this.currentLocalTrack = null;
    if (this.mode === 'local') {
      this.status = 'idle';
      this._setStatus('idle');
    }
  }

  _formatPlayError(err) {
    if (err?.name === 'NotAllowedError') {
      return 'El navegador pidió un toque manual para iniciar el audio. Tocá Play de nuevo.';
    }
    return this.mode === 'local'
      ? 'No se pudo reproducir este archivo de audio.'
      : 'No se pudo reproducir esta emisora. Probá otra similar.';
  }

  async togglePlayPause() {
    if (this.mode === 'local') {
      if (!this.currentLocalTrack) return;
      if (this.status === 'playing' || this.status === 'loading') {
        this.pause();
      } else {
        this._ensureLocalAnalyser();
        try {
          await this.localAudio.play();
        } catch (err) {
          this._setStatus('error', this._formatPlayError(err));
        }
      }
      return;
    }

    if (!this.currentStation) return;
    if (this.status === 'playing' || this.status === 'loading') {
      this.pause();
    } else {
      // Live radio should reconnect fresh rather than resuming a stale buffer
      await this.play(this.currentStation);
    }
  }

  pause() {
    this._playSeq++;
    this._clearWatchdog();
    if (this.mode === 'local') {
      this._stopLocalOnly();
    } else {
      this.stopAudioOnly();
    }
    this._setStatus('paused');
    this._updateMediaSessionState('paused');
  }

  stopAudioOnly() {
    this._tryingCors = false;
    this._releaseRadio();
    this._destroyHls();
    try {
      this.audio.pause();
      this.audio.removeAttribute('src');
      this.audio.load();
    } catch {
      // ignore
    }
  }

  setVolume(val) {
    const clamped = Math.max(0, Math.min(1, Number(val)));
    this.volume = clamped;
    this.muted = clamped === 0;
    this.audio.volume = clamped;
    this.audio.muted = this.muted;
    this.localAudio.volume = clamped;
    this.localAudio.muted = this.muted;
    this._setStatus(this.status);
  }

  toggleMute() {
    this.muted = !this.muted;
    this.audio.muted = this.muted;
    this.localAudio.muted = this.muted;
    this._setStatus(this.status);
  }

  // Sleep timer (minutes = 0 cancels)
  setSleepTimer(minutes) {
    if (this._sleepInterval) {
      clearInterval(this._sleepInterval);
      this._sleepInterval = null;
    }
    this._sleepEndsAt = null;

    if (!minutes || minutes <= 0) {
      this.onTimerTick(0);
      return;
    }

    this._sleepEndsAt = Date.now() + minutes * 60 * 1000;
    this.onTimerTick(minutes * 60);

    this._sleepInterval = setInterval(() => {
      const remainingSec = Math.max(0, Math.round((this._sleepEndsAt - Date.now()) / 1000));
      this.onTimerTick(remainingSec);
      if (remainingSec <= 0) {
        clearInterval(this._sleepInterval);
        this._sleepInterval = null;
        this._sleepEndsAt = null;
        this.pause();
      }
    }, 1000);
  }

  setMediaSessionHandlers({ onNext, onPrev } = {}) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.setActionHandler('play', () => this.togglePlayPause());
      navigator.mediaSession.setActionHandler('pause', () => this.pause());
      navigator.mediaSession.setActionHandler('stop', () => this.pause());
      if (onNext) navigator.mediaSession.setActionHandler('nexttrack', onNext);
      if (onPrev) navigator.mediaSession.setActionHandler('previoustrack', onPrev);
    } catch {
      // Some browsers don't support all handlers
    }
  }

  _updateMediaSessionMetadata(station) {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    const country = getCountryLabel(station.countrycode, station.country);
    const metaInfo = [country, station.codec, station.bitrate ? `${station.bitrate} kbps` : '']
      .filter(Boolean)
      .join(' · ');

    const artwork = [];
    if (station.favicon && station.favicon.startsWith('https://')) {
      artwork.push({ src: station.favicon, sizes: '192x192' });
    }
    artwork.push(
      { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' }
    );

    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: station.name,
        artist: metaInfo || 'WorldRadio en vivo',
        album: 'WorldRadio — Sintonizador Mundial',
        artwork,
      });
    } catch {
      // ignore
    }
  }

  _updateLocalMediaSessionMetadata(track) {
    if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.name,
        artist: track.artist || 'Archivo local',
        album: track.folder || 'WorldRadio · Reproductor Local',
        artwork: [
          { src: './icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: './icons/icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      });
    } catch {
      // ignore
    }
  }

  _updateMediaSessionState(state) {
    if (!('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.playbackState = state;
    } catch {
      // ignore
    }
  }
}
