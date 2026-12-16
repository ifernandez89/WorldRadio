# Changelog

Todos los cambios relevantes de **WorldRadio — Sintonizador Mundial** se documentan en este archivo.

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
