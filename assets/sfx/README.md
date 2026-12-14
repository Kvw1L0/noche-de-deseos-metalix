# Audios Opcionales (`assets/sfx/`)

Por defecto, `pantalla.html` genera efectos de sonido sutiles en tiempo real usando la **Web Audio API** (campanilla mágica y explosión suave de fuegos artificiales), sin necesidad de archivos externos.

Si deseas reemplazarlos por archivos `.mp3` personalizados:
1. Coloca `chime.mp3` y `firework.mp3` en esta carpeta.
2. Descomenta las líneas indicadas dentro de la clase `SoundEngine` en `js/pantalla.js`.
