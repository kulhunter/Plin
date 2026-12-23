# Plin.cl
Generador web gratuito de códigos QR para compartir datos bancarios de transferencia en Chile.

## Flujo
1. El vendedor ingresa titular, RUT, banco, tipo y número de cuenta (correo opcional).
2. Plin codifica los datos en el fragmento hash de la URL y genera un QR descargable en PNG.
3. El comprador escanea, ve todos los datos y toca «Copiar datos».
4. Abre su banco, pega o completa la información y verifica el destinatario antes de confirmar.

## Privacidad y seguridad
Los datos se procesan en el navegador y quedan codificados dentro del QR. No se envían a una base de datos de Plin. El fragmento de URL después de # no forma parte de la solicitud HTTP normal, pero cualquier persona con el QR o enlace puede leer la información. No incluir claves ni credenciales. Un QR impreso puede ser reemplazado por un tercero: verificar siempre el titular en el banco.

## Sonido de marca
El sonido «Plin» se sintetiza con Web Audio API. La web intenta reproducirlo automáticamente cuando el navegador lo permite. Si el navegador lo bloquea, muestra un control para activarlo con un toque. La preferencia de silencio se conserva en el dispositivo.

## Límites
Plin no es un banco, no inicia ni procesa pagos y no verifica depósitos. No se garantiza que todas las apps bancarias interpreten automáticamente el texto pegado. La transferencia ocurre dentro del banco del comprador.

## Hosting
Sitio estático sin compilación. Puede publicarse en GitHub Pages, Cloudflare Pages o Netlify. Configurar HTTPS y el dominio plin.cl antes de distribuir QRs reales. La librería qrcodejs se carga desde CDN.