# Lecciones del chat de Salvora (2-3/12/2026) que NO están en errores.md

Vídeos de referencia: Emily 1-2 (mousse), Loretta 1-3 y 2-3 (comidas en 7 días), Emily 1-3 (pollo, carne picada y té).

## Google Flow (robot)
1. **Las referencias no se quedan puestas** después de enviar un prompt. Hay que volver a añadirlas en cada envío y comprobar la miniatura del compositor con un zoom antes de enviar.
2. **Un error de referencia cambia el set.** En Emily 1-3 la imagen del CTA salió con otra cocina (encimera de madera y bandera de otro vídeo) porque se adjuntó por error una imagen antigua ("Woman pouring coconut…"). Regla: comprobar el nombre y la miniatura de la referencia en cada envío.
3. **Nombres de los assets.** Flow pone a cada imagen un título automático (p. ej. "Woman pouring boiling…"), no la marca del prompt. En el selector "+" hay que buscar por palabras de ese título. Ese selector ordena por uso reciente, y lo que se está generando sale arriba como "Untitled".
4. **Una sola referencia funciona mejor que dos.** Para las imágenes 2-10 se usó solo la imagen del hook ya generada ("Use the reference image for the exact same woman… and the exact same kitchen, island, props and lighting") y se mantuvo la misma cara, ropa, cocina y luz en las 10.
5. **Vista de lista** (la que deja el clic suelto en ⓘ). Cada fila lleva el prompt al lado de sus 2 imágenes, así que es la mejor vista para el robot.
   - El ⋮ de cada imagen está en (x+ancho−27, y+24).
   - "Add to prompt" está unos +89/+154 px más abajo; el menú cambia de sitio según el tamaño de la ventana.
   - En modo **Fotogramas**, "Add to prompt" pone la imagen como **Start frame**.
6. **El viewport cambia a mitad de tanda** (1536×735 ↔ 1523×784) y los clics fijos acaban en una imagen: se abre la vista de edición y el prompt se escribe allí. Calcular siempre las coordenadas a partir del `getBoundingClientRect()` del momento y comprobar que la URL no tiene `/edit/` antes de escribir.
7. **Modo agente del compositor**: el interruptor (✦) se puede activar sin querer y el compositor pasa a "Hey Jaime, what are we working on?". Comprobar que el chip pone "Nano Banana 2.1 · x2" o "Video · 720p · Ns" antes de enviar.
8. **Deslizador Longitud**: va de 1 en 1 segundo. Arrastrar cerca, ajustar con las flechas ← → y comprobar con un zoom los créditos (24/36/48 = 4/6/8 s con x2; 12/18/24 con x1).
9. **"Download batch"** (icono ⬇ de la fila) baja un zip con las 2 tomas de esa fila a 720p. Con el gancho sobre `HTMLAnchorElement.prototype.click` se captura el blob y se vuelve a comprimir con el nombre de la marca. Bajar las 10 filas tarda unos 70 s.
10. **720p mejor que 1080p**: el 1080p de Flow tarda 60-90 s por clip y sale sobre-afilado ("dibujado"). Es mejor bajar a 720p y escalar en el montaje con `scale=1080:1920:flags=lanczos,unsharp=5:5:0.55` (crf 14).
11. **Planos por encima del hombro** generaron DOS mujeres (Loretta M03A). Evitarlos o revisar la imagen con lupa.
12. Omni a veces quema **subtítulos** en el clip (Loretta M01B_1): se veta la toma.
13. **Fallos "Unusual activity"**: pulsar el icono de reintentar de la tarjeta.
14. **Carpeta Descargas enorme**: el listado se corta a 2.000 entradas. Hay que capturar el nombre real de cada descarga, no buscarlo después.

## Transcripción
15. **Sin Whisper en el contenedor** (sin red para instalar): el plan B es la Speech to Text de ElevenLabs. Se suben todas las tomas en un solo mp3, con 2,5 s de silencio entre ellas, y se mapean los tiempos. Cuesta unos 1.000 créditos por 3 min. **En la app (local) hay que usar faster-whisper**, que es gratis.
16. También vale como prueba final: el **historial del Voice Changer** muestra la transcripción del vídeo convertido.

## ElevenLabs
17. **Las voces son de cada cuenta.** Las de Emily y Loretta se crearon con Voice Design en otra cuenta y en la de 40.000 créditos se clonaron con **Instant Voice Clone**, a partir de un audio limpio que ya tenía esa voz (Emily: 35 s de salidas anteriores; Loretta: 8 s rellenados a 11 s). Clonar pide marcar una casilla de derechos, y eso **lo autoriza Jaime**.
18. **Voice Changer**:
    - "Remove Background Noise" está desactivado por defecto; activarlo.
    - Descarga: menú "Download options" de la fila convertida → WAV → 44.1 kHz. El botón de descarga del historial abre el texto en vez de descargar.
    - En la app se hace todo por **API** (`/v1/speech-to-speech/{voice_id}`, modelo `eleven_english_sts_v2`, `remove_background_noise=true`, `output_format=pcm_44100` o wav).
19. **Coste real**: Voice Changer de 40 s ≈ 674 créditos (~17 créditos/s). Voice Isolator ya no se usa.

## Montaje
20. **Hook a 1.0 y el resto a 1.15**: cada uno se monta por separado y luego se concatenan.
21. **Rótulo** de lugar y fecha con efecto máquina de escribir, abajo a la izquierda, en los 3 primeros segundos (AUSTIN, TEXAS / SAVANNAH, GEORGIA).
22. **Caja de texto del hook y numeración 1/3… QUITADAS** por Jaime en Emily 1-3 (3/12). No ponerlas salvo que se pidan.
23. **"syntheticperformer"** en letra muy pequeña (15 px a 720 de ancho, opacidad ~75 %) arriba a la derecha **durante todo el vídeo**. Obligatorio en todos.
24. Mezcla: `mix.py` / `mezcla_voz.py` y después `loudnorm I=-14:TP=-1.5`. Con una sola pasada queda en −15,5/−16 LUFS; hacer **dos pasadas** para llegar a −14.

## Guion y reglas
25. Jaime pidió hacer un vídeo con los **claims literales** del original para probar (Loretta 2-3: "your belly melts away", "sleep like a baby"…), pero eso **choca con las reglas de Salvora**. La app debe marcarlo en rojo y pedir confirmación, no bloquearlo.
26. **Retención**: cambiar de plano y de ángulo en cada frase (A/B por frase: primer plano / cenital / lateral / contrapicado) y usar el zoom por tipo de plano (`hook`, `flat`, `in`, `cta`).

## Producción y ahorro (decidido 3/12)
27. **x2 solo en el hook** (imagen y clip); el resto x1. Solo se repite lo que sale mal. Orden: x1 de todo → x2 del hook → dejar en x1.
28. **Duración mínima del clip** que quepa (4 s ≤8 palabras, 6 s ≤14, 8 s ≤22) y dividir las frases largas.
29. **Menos paradas**: el guion y las imágenes van en una sola parada, y la voz solo se revisa en los 3 primeros vídeos de cada avatar.
30. **En paralelo**: transcribir la referencia mientras se escribe el análisis; lanzar todos los clips seguidos y bajarlos al final; preparar cfg/KW/ZS mientras Flow genera.
31. **Kit por avatar**: el bote se sube una vez como `prod_salvora.jpg` y las imágenes maestras buenas se guardan como `set_<avatar>_N`.

## Entrega y publicación
32. **Nombre** `N-D-M-YYYY` (N = número del vídeo de ese avatar ese día, 1-5) con `_portada.jpg` y `_portada_alt.jpg`.
33. **Carpetas**: Escritorio y Drive, en `Salvora/Vídeos terminados/<Avatar>/` (portadas) y `…/<Avatar>/Vídeos/` (mp4).
34. **Conector de Drive** (chat): no sube archivos de más de 10 MB. En la app se sube con la API de Drive (subida reanudable).
35. **Facebook (web)**:
    - Programar un reel con la **etiqueta de IA** funciona desde facebook.com/reels/create; Business Suite no tiene esa etiqueta.
    - La web de IG tiene etiqueta de IA pero no programa.
    - Cambiar de página: avatar → página.
36. **Facebook e Instagram los publica Jaime** salvo que pida lo contrario. Facebook pide verificaciones raras si se automatiza el login: el login lo hace siempre Jaime.
