# Changelog

Todos los cambios relevantes de **WorldRadio — Sintonizador Mundial** se documentan en este archivo.

## [1.5.7] - 2026-12-29

### Corregido
- En Edge 159 ([WR-001](docs/edge-159-mp3.md)), las emisoras MP3 servidas por StreamTheWorld / Triton Digital (como **Aspen 102.3**, Los 40 o Cadena Dial) reproducen automáticamente su stream **HLS AAC** equivalente (`<MOUNT>AAC.m3u8`) mediante `hls.js`. Esto evita tanto el corte de 32 KiB del puente `fetch()` como el bloqueo en carga del `<audio>` MP3 directo en Edge 159, iniciando en ~1–2 segundos.
- Si una emisora de StreamTheWorld no ofrece variante HLS o falla antes de reproducir, se descarta para la sesión y vuelve automáticamente al flujo MSE/directo.
- Actualizada la versión de caché del Service Worker (`worldradio-shell-v11`).

## [1.5.6] - 2026-12-29

### Corregido
- En Edge 159 ([WR-001](docs/edge-159-mp3.md)), las emisoras MP3 que cierran el `fetch()` sin cabecera `Range` tras enviar un bloque inicial corto (como Aspen 102.3 en StreamTheWorld / Triton Digital, que corta a 32 KiB) ya no se detienen a los pocos segundos: el puente MSE trata el cierre inesperado de un stream en vivo como fallo y cambia automáticamente al reproductor `<audio>` directo con el plazo extendido de Edge.
- Las direcciones con corte temprano (< 256 KiB) en el puente MSE pasan directo al reproductor nativo en reintentos dentro de la misma sesión, evitando cortes repetidos al pausar y reanudar.
- Un fallo de `captureStream()` en el visualizador ya no cierra el puente MSE activo, y el indicador de estado muestra «Esperando audio de Edge...» durante la carga directa.

## [1.5.5] - 2026-12-24

- [Auditoría de Radio Browser](docs/radio-audit.json) reproducible con `node scripts/audit-radio.mjs`. Las búsquedas y la radio aleatoria descartan fichas marcadas fuera de servicio incluso si el servidor omite el filtro.
- Tras un fallo de reproducción de una emisora HTTPS sin HLS, una respuesta 404 o 410 a HEAD oculta esa dirección de Explorar durante 15 minutos en la sesión. Una reproducción correcta cancela la exclusión. Se conservan favoritas e historial.

## [1.5.4] - 2026-12-24

### Corregido
- [WR-001](docs/edge-159-mp3.md). Inicio de MP3 en vivo en Edge 159 mediante Media Source Extensions. Si la emisora no permite este método, el reproductor directo dispone de más tiempo según el bitrate.

## [1.5.3] - 2026-12-24

### Corregido
- En navegadores compatibles, si el intento con CORS para el visualizador falla o demora más de 3,5 segundos, la radio vuelve a intentar la reproducción directa. Tiene 13 segundos propios y hasta 7 extra si ya hay audio almacenado en el búfer.
- El mensaje de espera indica que el audio no arrancó. La consola registra los reintentos y el estado del reproductor al vencer el plazo.

## [1.5.2] - 2026-12-24

### Añadido
- **Etiqueta especial «Cumbia» en la Banda de Géneros**, con acento dorado propio para filtrar emisoras con el tag `cumbia` desde la pantalla principal.
- Perfil de ritmo y energía específico para `cumbia` (y géneros tropicales afines) en el visualizador fractal.

### Mejorado
- **Actualización automática del APK descargable en cada commit a `main`**: `.github/workflows/build-apk.yml` ahora incrementa `versionCode` y agrega número de compilación y commit al `versionName` en cada ejecución, y actualiza automáticamente la GitHub Release `latest` con descarga directa de `WorldRadio.apk` y `WorldRadio.apk.sha256` además del artifact `WorldRadio-APK`.
- Actualizada la versión de caché del Service Worker (`worldradio-shell-v10`).

## [1.5.1] - 2026-12-16

- El APK abre **Local** al iniciar sin conexión. Al recuperar internet, el directorio vuelve a estar disponible sin interrumpir tu música.
- Las tipografías se incluyen en la aplicación y la web. El inicio ya no consulta Google Fonts.
- La compilación comprueba que el APK contenga los archivos de la aplicación y arranque desde ellos. El paquete de descarga incluye una suma SHA-256 para verificar la copia.
- GitHub Pages y la compilación para Android siguen funcionando por separado.

## [1.5.0] - 2026-12-16

### Añadido
- Cuatro escenas originales que reaccionan a la música. **Pulso Austral** dibuja un anillo de ondas, **Ruta Neón** cruza una ciudad al atardecer, **Eclipse del Plata** ilumina un planeta con anillos y **Vitral Sonoro** arma un caleidoscopio de colores.
- Las diez escenas rotan automáticamente. En pantalla completa podés recorrerlas con el botón de cambio de escena o las flechas del teclado.

### Rendimiento
- Las transiciones guardan una imagen del efecto saliente y animan solo el entrante. Así se evita calcular dos escenas completas en cada cuadro.
- Cascada de colores actualiza una sola fila por vez. El ajuste automático de resolución ahora tiene en cuenta los tirones largos y también funciona cuando el visor alcanza el límite de píxeles en pantalla completa.

## [1.4.0] - 2026-12-16

### Añadido
- **Sonido** junto al volumen. En Local podés elegir Original, Más graves, Voces claras, Más brillante, Sonido cálido o Personalizado. Los ajustes se guardan en el dispositivo y se pueden restaurar con un toque.
- **Volumen uniforme** opcional. Reduce el nivel de las canciones más fuertes al finalizar el análisis. Los ajustes de tono reservan margen para reducir el riesgo de distorsión.
- **Onda en la barra de reproducción** para encontrar pasajes fuertes o tranquilos. Por consumo de memoria, la onda y el volumen uniforme se calculan en archivos compatibles de hasta 10 minutos y 24 MiB. El resto conserva la barra clásica.
- **Cascada de colores**, sexta escena WebGL. En Sonido hay una guía para leerla y un control de movimiento.

### Mejorado
- El visualizador distingue mejor graves, medios y agudos según la frecuencia de muestreo y destaca los golpes de bajo.
- En navegadores y emisoras compatibles, las animaciones siguen el audio de la radio. Si la emisora rechaza el acceso, el reproductor reintenta la conexión normal y usa animaciones simuladas. Los perfiles de sonido se aplican solo a archivos locales.

## [1.3.0] - 2026-12-16

### Añadido
- **Nueva pestaña «Local» (Reproductor de archivos locales para PC y microSD en móvil):**
  - Carga de múltiples archivos (`MP3`, `FLAC`, `OGG`, `OPUS`, `WAV`, `M4A`, `AAC`) o carpetas completas, con soporte de arrastrar y soltar (*drag & drop*) en escritorio y selector nativo de almacenamiento / microSD en Android.
  - Lista de reproducción local con orden natural, filtro rápido, modos **Aleatorio** y **Repetir** (`Off` / `Lista` / `Tema`), barra de progreso (*seek*) con tiempos y controles en pantalla de bloqueo (`MediaSession`).
  - **Análisis de audio real (FFT con Web Audio API `AnalyserNode`)** conectado exclusivamente al canal local (sin tocar ni afectar el streaming CORS-safe de radios online): el visualizador WebGL de 5 mezclas y las 20 barras del vúmetro reaccionan ahora en tiempo real a los graves, medios y agudos reales de cada canción, cambiando de efecto suavemente entre pista y pista.
- **Generación automática de APK instalable para Android (`WorldRadio.apk`) siguiendo la arquitectura de WorldTV:**
  - Configuración de **Capacitor 6** (`capacitor.config.json`) empaquetando `dist/` para funcionamiento 100% autónomo y offline (sin depender de GitHub Pages).
  - Workflow `.github/workflows/build-apk.yml` que genera el proyecto Android al vuelo, aplica los íconos adaptativos de WorldRadio (`#0A0B0D`), habilita soporte para emisoras HTTP (`usesCleartextTraffic` + `allowMixedContent`), toma la versión automáticamente desde `package.json`, usa mirror de Google Maven Central y publica el artifact descargable `WorldRadio-APK`.

### Cambiado
- Actualizada la configuración de Vite (`manualChunks` para `hls.js`) y `.gitignore` (`android/`, `release-apk/`).
- Actualizada la versión de caché del Service Worker (`worldradio-shell-v6`).

## [1.2.1] - 2026-12-16

### Mejorado
- **Optimización de rendimiento WebGL para móviles (especialmente GPUs de gama media como Adreno 509 / Moto G7 Plus):**
  - Detección de dispositivos móviles/táctiles con perfil de shader liviano (`mediump` FP16, 16 iteraciones de fractal y 3 octavas de ruido FBM) y presupuesto máximo de píxeles en pantalla completa (~230k píxeles con escalado suave por hardware).
  - **Resolución adaptativa dinámica:** monitorea el tiempo real por fotograma y reduce automáticamente la escala interna si detecta caídas por debajo de ~43 FPS (volviendo a subir suavemente cuando sobra margen), manteniendo la fluidez también durante los *crossfades*.
- Actualizada la versión de caché del Service Worker (`worldradio-shell-v5`).

## [1.2.0] - 2026-12-16

### Añadido
- **Motor visual híbrido de 5 escenas en WebGL (GPU)** con transiciones suaves (*crossfade* de 2.8 s) inspiradas en clásicos `.svp` de Sonique recuperados y mezclados para WorldRadio:
  - **Fractal Tunnel**: túnel polar giratorio + fractal de Julia (`HB's Fractal v1.02`).
  - **Cosmic Whimsical**: anillos cósmicos y nebulosa de *CoR's Cosmic Nebulae* fusionados con cintas armónicas punteadas con zoom recursivo de *WhimsicalZoomer v1.1*.
  - **Solar Ember Fractal**: llamas turbulentas y brasas de *Novembers Fire* (en la paleta naranja señal de WorldRadio) con filigrana fractal deformada por calor.
  - **Wormhole Starwave**: túnel 3D wireframe de *The Rabbit Hole v1.1* atravesado por cometas estelares pulsantes de *Starwave 1.0*.
  - **Aurora WorldRadio**: mezcla firma con cortinas de aurora en naranja señal y verde menta, ondas sónicas concéntricas y velo fractal translúcido.
- **Rotación automática inteligente**: realiza *crossfade* suave al cambiar de emisora y cada 48 segundos durante la reproducción continua.
- **Selector discreto de efecto en pantalla completa**: botón «Efecto» y atajos de teclado `←` / `→` dentro del HUD auto-ocultable en modo pantalla completa.

### Cambiado
- Eliminada la etiqueta de texto «FRACTAL» de la esquina inferior del visor compacto para mantener una estética limpia y sin ruido visual.
- Actualizada la versión de caché del Service Worker (`worldradio-shell-v4`).

## [1.1.0] - 2026-12-16

### Añadido
- **Visualizador Fractal WebGL (GPU)** en el panel del sintonizador, reimplementado mediante ingeniería inversa del clásico plugin de Sonique *HB's Fractal v1.02* (`Fractal.svp`):
  - Doble capa fiel al original: túnel polar giratorio monocromático con textura procedural de cuadrantes y fractal de Julia en tiempo real (`z = z² + c`) con ciclado cromático trifásico (`0`, `2π/3`, `4π/3`).
  - Dinámica reactiva adaptada al estado de reproducción, volumen y perfil de género de cada emisora (sin romper streams Icecast/Shoutcast sin cabeceras CORS), con fallback automático a Canvas 2D y pausa inteligente cuando la pestaña está oculta.
  - **Modo pantalla completa** mediante doble click en PC o doble toque en móvil, con salida por doble click, doble toque, tecla `Escape` o botón de cierre discreto, y soporte tanto para la API nativa Fullscreen como para overlay completo en iOS Safari.
- Diseño responsivo del sintonizador actualizado para alojar el visor sutil entre los controles de reproducción y el control de volumen en escritorio, y en formato compacto ancho en dispositivos móviles.

### Cambiado
- Actualizada la versión de caché del Service Worker (`worldradio-shell-v3`) para distribuir los nuevos recursos estáticos en PWA.

## [1.0.0] - 2026-12-09

### Añadido
- Lanzamiento inicial de WorldRadio — Sintonizador Mundial con directorio en vivo vía Radio Browser API, filtros por país y género, reproductor MP3/AAC/HLS, favoritas locales, temporizador Sleep, PWA y enlace a Cafecito.
