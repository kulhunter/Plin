# Plin — sonido de marca

Primera implementación del sonido de identidad de Plin.

## Comportamiento
- Intenta reproducir el sonido automáticamente al cargar la página.
- Si el navegador permite autoplay con audio, reproduce el sonido.
- Si el navegador lo bloquea, muestra un botón claro para activarlo con un toque.
- El usuario puede silenciarlo; la preferencia queda guardada en el dispositivo.
- El sonido se sintetiza con Web Audio API: no descarga MP3 ni depende de servicios externos.

## Compatibilidad y límites
Los navegadores pueden bloquear audio automático en una visita nueva. La web no puede saltarse esa política. La implementación intenta autoplay y ofrece un fallback accesible cuando se bloquea.

## Publicación
Sitio estático. GitHub Pages, Cloudflare Pages o Netlify pueden servir este index.html directamente.
