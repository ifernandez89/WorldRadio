# Changelog

Todos los cambios relevantes de **WorldRadio — Sintonizador Mundial** se documentan en este archivo.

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
