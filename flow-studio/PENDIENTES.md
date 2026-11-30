# Dónde nos quedamos (29/10/2026)

## En curso
- Video de prueba **"Golden milk v2"** (💰 Venta, 11 clips) parado en **Frames** por límite de Claude.

## Pasar a GitHub Desktop (una sola vez)
1. En el panel: pestaña **📋 Panel** → oficina **Clips** → **⏹ Detener ya** → Aceptar. Cerrar la ventana negra.
2. GitHub Desktop: **Fetch origin** → Current branch **claude/friendly-mayer-lxaw1y** → **Pull origin** si aparece.
3. **Show in Explorer** → entrar en `flow-studio` (carpeta NUEVA).
4. Copiar de la carpeta ANTIGUA (`empresa claude\...\flow-studio`) a la NUEVA: `chrome-profile`, `node_modules`, `jobs`, `memory`, `output`, `downloads`.
5. Doble clic en `abrir` de la carpeta NUEVA (hacer acceso directo en el escritorio) → "Golden milk v2" → **▶ Continuar**.
6. Desde entonces, para actualizar: cerrar ventana negra → GitHub Desktop **Fetch origin** → **Pull origin** → `abrir`.

## Al volver
1. Cerrar la ventana negra.
2. Actualizar: descargar ZIP de la rama y copiar/reemplazar `lib`, `public`, `workers`, `prompts`, `tools`, `product`, `server`, `config.json`, `abrir`.
3. `abrir` → "Golden milk v2" → **▶ Continuar**.
4. En la **Parada 1**:
   - Clip 1: **✎ Cambiar** con la composición del tubo (tubo enorme delante a la izquierda, ella detrás agachada señalando, cámara baja).
   - Clip 11: cambiar "comenta RECETA" por "comenta LIBRO" y poner CTA = LIBRO.

## Ya hecho en la versión nueva
- Español latino neutro, algún anglicismo suelto.
- Tipo de video Venta / Crecimiento; pitch completo del libro; CTA LIBRO en venta.
- No se suben capturas de personas reales a Flow; la composición se describe con medidas y una 2ª pasada la ajusta con las referencias a tamaño completo.
- 2 candidatos por frame y por clip; elige el clip por frase completa y misma voz.
- Estilo hook (gestos exagerados, cámara en mano) en el clip 1.
- Reintentos que cambian algo en cada intento, borra fallidos en Flow, lecciones en `memory/lecciones.md`.
- B-rolls 1 y 2, fotos del libro en mano, clips listos del libro.
- Si se acaba el límite de Claude, espera y sigue solo.
- El director escribe el plan directo (sin scripts), notas en español, máximo de clips.

## Pendiente
- **Oficina visual**: pestaña nueva con un plano de oficina donde cada trabajador (Capturador, Director, Frames, Clips, Editor y el Jefe que los coordina) tiene su despacho animado según su estado: tecleando cuando trabaja, mano levantada cuando te espera, durmiendo en espera, humo si hay error, y bocadillo con lo que hace. Al hacer clic se abre su oficina. Elegir estilo: pixel art o dibujo moderno.
- ✅ Hecho: clips igual que frames (hook x2, resto x1 con 1 repetición si no dice la frase o cambia la voz, y lo apunta en lecciones).
- ✅ Hecho: hook con 2 versiones; resto 1 versión y 1 solo reintento si sale mal; avatar subido una vez.
- Frames: menos capturas de pantalla por frame (medir en el próximo video).
- Decirme qué dice la señora en los 3 clips listos (`cta_comenta_libro`, `libro_presenta_1`, `libro_presenta_2`).
- Al acabar este video: medir tiempos y recortar (1 versión en frames no-hook, transcripción más rápida, menos capturas, cola de videos).
- Comparar calidad con un video hecho a mano.
- Valorar plan Max si el límite de Pro se queda corto.
- Opcional: `actualizar.bat` con Git para actualizar con doble clic.

## Para cuando se suba a Instagram automáticamente (obligatorio)
- Activar SIEMPRE la etiqueta **"Hecho con IA"** justo antes de publicar (está en las opciones junto a "Reels de prueba"). Sin excepción, en todos los videos (A y B).
- 5 hashtags: 3 elegidos + `#syntheticperformer #ad` al final.
- Marca "Synthetic Performer" ya va quemada en el video.
- Publicar de 1 en 1, separados 5-6 h, a la hora que diga el Analista de resultados.
- Fijar el 📌 comentario y poner la 📍 ubicación: siempre Miami.

## Recordatorio
- 📌 Añadir más cuentas al Investigador (objetivo 8-10, estilo @saludconisabel: experimentos, maquetas, remedio sobre otra persona). Quitar `wellnesseverydayh` (ya no existe). Sale en 🏠 Hoy y en el resumen del domingo hasta llegar a 8.
- 📌 Obsidian (pendiente de concretar qué: ¿guardar ahí ideas, guiones, lecciones y resultados?).

## Del otro proyecto (habilidad replica-reel-avatar, guardada en .claude/skills/)
Ya metido en Flow Studio: sus 24 lecciones (prompts/lecciones_replica.md) en el robot de Flow y en las reglas del Director (luz neutra, botella sin etiqueta, objeto que no cambia, números en letra, frases que Flow rechaza, hablar desde el primer fotograma).
Plan pendiente, por orden:
1. Duración del clip según las palabras: 4 s (≤8), 6 s (≤14), 8 s (≤22) y pasar a Omni 1.2 Flash. El mayor ahorro de Flow.
2. Imagen maestra + Personaje de Flow + modo Agente para varias imágenes de golpe.
3. Voz fija con ElevenLabs sobre el audio final (mezcla_voz.py, que conserva los sonidos), sin Voice Isolator por defecto.
4. Modo multi-avatar (2-3 avatares: Personaje, voz, IG/FB, calendario e idioma propios).
5. Perfil Salvora: bote en vez de libro, CTA "Search Salvora on Amazon", sin medicamentos ni otras marcas, inglés americano.
6. Pre-hook con otra persona en recuadro (prehook.py) y zoom por tipo de plano.
