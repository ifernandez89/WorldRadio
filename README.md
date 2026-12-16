# WorldRadio — Sintonizador Mundial

Aplicación web progresiva (PWA) para explorar y escuchar en vivo más de **50.000 emisoras de radio de todo el mundo** desde cualquier celular o PC, sin depender de servidores locales.

## Funcionalidades
- **Directorio mundial en vivo** vía [Radio Browser API](https://www.radio-browser.info/) con failover automático entre servidores.
- **Filtro por país** (accesos rápidos a Argentina, Alemania, Reino Unido, Japón, Jamaica, EE. UU., Francia, España, Brasil y directorio buscable de +220 países).
- **Banda de géneros**: Techno, House, Reggae, Rock 80s, Jazz, Lo-Fi, Noticias, Electrónica, Rock, Drum & Bass, Ambient, Clásica, Metal y búsqueda libre por nombre.
- **Reproductor MP3 / AAC / HLS (`.m3u8`)** con `hls.js`, filtro HTTPS inteligente para navegadores móviles, controles en pantalla de bloqueo (`MediaSession API`) y **temporizador Sleep** (15 / 30 / 60 min).
- **Reproductor Local (PC y microSD)** en la pestaña **Local**, con carga de archivos/carpetas, barra de progreso, aleatorio/repetir y **análisis FFT real (Web Audio API)** que mueve en tiempo real el visualizador WebGL de seis escenas y el vúmetro. En radios compatibles, la animación también responde al audio real. Las demás mantienen el movimiento simulado.
- **Sonido** junto al volumen permite elegir perfiles, ajustar el balance y suavizar diferencias de volumen entre canciones locales. La onda y el volumen uniforme requieren archivos compatibles de hasta 10 minutos y 24 MiB. El análisis se hace en el dispositivo.
- **Favoritas guardadas localmente** (`localStorage`) con exportación e importación en JSON + historial de recientes + botón **Al azar**.
- **Android APK instalable y autónomo (Capacitor 6):** compilado automáticamente por `.github/workflows/build-apk.yml` y disponible como artifact `WorldRadio-APK` en GitHub Actions para funcionar sin depender de la conexión al repositorio.

## Desarrollo y despliegue
```bash
npm install
npm run dev
npm run build
```

El despliegue a GitHub Pages se ejecuta automáticamente en cada push a `main` mediante `.github/workflows/deploy.yml`.
