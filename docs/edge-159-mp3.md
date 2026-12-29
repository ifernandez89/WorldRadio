# WR-001 · Arranque de MP3 en vivo en Edge 159

24 de diciembre de 2026 · Mitigado en World Radio 1.5.4. Sigue pendiente comprobar la emisión real en producción.

## Alcance

Best Pro Electronic (Albania, MP3 128 kbps) agotaba el plazo tanto en Edge normal como en InPrivate. Brave funcionaba en la misma PC. Las fichas guardadas coincidían en UUID, URL y formato. Ambos navegadores obtuvieron HTTP 200, audio/mpeg, Accept-Ranges none y CORS abierto al consultar las cabeceras. La consulta HEAD no valida la entrega continua del audio.

El [reporte de regresión de MicrosoftEdge/WebView2Feedback #5858](https://github.com/MicrosoftEdge/WebView2Feedback/issues/5858) describe la misma demora en Edge y WebView2. Puede afectar a otras webs, PWA y aplicaciones de escritorio que reproduzcan MP3 de duración indeterminada mediante HTMLMediaElement en esas versiones. No hay evidencia de filtrado por emisora ni de un efecto general sobre otras solicitudes de red.

## Reproducción y resultados

En Windows, usar perfiles limpios de Edge 159.0.4402.78 y Brave 159.1.101.68. Servir un MP3 de prueba de 128 kbps y 44,1 kHz desde otro puerto local como respuesta abierta HTTP 200 con Content-Type audio/mpeg, sin Content-Length, Accept-Ranges none y Access-Control-Allow-Origin *. Entregar unos 16 000 bytes por segundo. Iniciar con clic y medir hasta el evento playing. Para aislar el navegador, comparar un elemento audio sin límite de espera con RadioAudioEngine.play pasando codec MP3 y bitrate 128.

| Prueba local | Edge | Brave |
| --- | --- | --- |
| Audio directo sin límite | 61,51 s | 2,02 s |
| World Radio 1.5.3 | Error a los 16,61 s | 2,04 s |
| World Radio 1.5.4 | 0,30 s | 2,08 s |

Son observaciones individuales. En otra prueba Edge esperaba con 768 KiB y arrancó con 1023 KiB. El umbral aproximado de 1 MiB no es una garantía del navegador. Aunque llegaban bytes, readyState seguía en 0 y buffered permanecía vacío. El reintento tras 3,5 s descartaba lo recibido y los 13 s posteriores no alcanzaban. El margen condicionado a buffered tampoco se activaba.

## Mitigación y seguimiento

Solo para Edge de escritorio identificado por Edg/159, MP3 sin HLS y con soporte MediaSource audio/mpeg. Se alimenta SourceBuffer por bloques y se recorta el audio ya reproducido. Se cancela la lectura al pausar o cambiar de emisora. Sin CORS, ante error o tras 8 s sin arranque, se intenta una vez el reproductor directo con un plazo de aproximadamente 1 MiB al bitrate anunciado más 15 s, limitado a 30–180 s. Este camino puede tardar más de un minuto. Las demás versiones conservan el flujo habitual.

### Actualización 1.5.6–1.5.7 (29 de diciembre de 2026 · Aspen 102.3 / StreamTheWorld)

En emisoras servidas por Triton Digital / StreamTheWorld (`MediaGateway 6.17.1`, como Aspen 102.3 a 96 kbps), una solicitud `fetch()` con `User-Agent` de navegador Chromium/Edge y sin cabecera `Range: bytes=0-` recibe exactamente 32 KiB (~2,7 s de audio) y luego un cierre limpio (`EOF`). Tampoco es viable añadir `Range` en `fetch()`, ya que dispara un preflight CORS `OPTIONS` que ni el redirector ni el nodo de borde autorizan en `Access-Control-Allow-Headers`.

Al mismo tiempo, pasar al reproductor `<audio>` directo en Edge 159 tropieza con la regresión `#5858` (a 96 kbps el búfer queda cargando indefinidamente o demora más de un minuto). Sin embargo, las emisoras de StreamTheWorld publican un stream HLS AAC oficial con CORS abierto (`https://playerservices.streamtheworld.com/api/livestream-redirect/<MOUNT>AAC.m3u8`, p. ej. `ASPENAAC.m3u8`, segmentos ADTS AAC con marca ID3).

Desde **1.5.7**, en Edge 159, las emisoras MP3 de `streamtheworld.com` intentan primero su playlist HLS AAC equivalente a través de `hls.js`, lo que evita tanto el corte de 32 KiB como la regresión MP3 de Edge 159 y arranca en ~1–2 s. Si la emisora no dispone de variante HLS (p. ej. 403) o falla antes de reproducir, se marca como no disponible en la sesión y el motor continúa automáticamente con el flujo MSE y el reproductor directo de 1.5.6.

Ejecutar `node --test` y `npm run build`. Al evaluar una versión nueva de Edge, repetir la prueba de audio directo antes de ampliar o retirar la excepción. Validar también una emisora sin CORS y el cambio de estación durante la carga.
