---
name: replica-reel-avatar
description: Replica un reel viral (receta, remedio, salud, producto) con tu propio avatar IA, de principio a fin. Baja la referencia de IG/FB, la analiza, adapta el guion y el CTA a tu producto, genera las imágenes en Google Flow (Nano Banana) y los clips con Omni 1.2 Flash, elige las mejores tomas, monta con ffmpeg y subtítulos elegantes, cambia la voz con ElevenLabs y entrega el vídeo con su descripción. Úsala cuando pasen un enlace o vídeo de reel para copiarlo con tu avatar.
---

# Réplica de reels con avatar IA (Google Flow + ElevenLabs + ffmpeg) — v2, nov-2026

Funciona con cualquier avatar guardado como **Personaje** en un proyecto de Google Flow. Se ha usado a diario con avatares de una y de dos personas, con vídeos de 20 s a 3 min.

Antes de empezar, lee:
- `references/errores.md`: los 24 fallos que ya pasaron y cómo evitarlos.
- `references/prompts.md`: las plantillas de prompt.
- `references/flow_helpers.js`: los ayudantes para el navegador.

Para escribir prompts, usa también las skills `prompts-imagen-flow` y `prompts-video-flow`.

## Datos del usuario (pregúntalos la primera vez y guárdalos)

- **Avatar(es):** el nombre exacto del Personaje en Flow, una descripción fija (cara, ropa, accesorios) y su set habitual.
- **Proyecto de Flow:** la URL, y el número de cuenta `/u/<N>/`.
- **Voz de ElevenLabs** de cada avatar, con su nombre exacto.
- **Producto y CTA:** nombre, foto del bote o envase (se sube a Flow), link de afiliado, hashtags obligatorios y palabra clave para comentar.
- **Moneda:** si el usuario la pide (p. ej. USD), todos los precios en esa moneda.

## Reglas fijas

1. **Réplica literal del original**: mismo guion palabra por palabra, mismos planos, mismo orden, misma distancia de cámara. Solo cambian la persona, el set y, si el usuario lo pide, el final o CTA para su producto.
2. **Mismo set en todas las imágenes de un vídeo**: misma pared, encimera, ventana y luz.
3. **Luz de día blanca y neutra, colores vivos, nunca amarillo ni naranja.** Sets limpios y luminosos.
4. **Aspecto real**: selfie de iPhone, piel con textura, a la misma distancia que la referencia.
5. **El hook manda**: el primer segundo se revisa fotograma a fotograma.
6. **Manos**: nunca una mano de más. Se revisa cada imagen y cada toma.
7. **Nunca tocar avisos de seguridad de Google ni escribir contraseñas.** Se avisa al usuario.
8. **Paradas** (salvo que el usuario diga que no pare): (1) guion adaptado, (2) imágenes, (3) vídeo final con voz.

## Herramientas

- **Claude in Chrome** con sesión en Google Flow, ElevenLabs e Instagram/Facebook.
- **Chat enlazado al ordenador** (app de escritorio), para mover archivos con `device_bash`, `device_stage_files` y `device_commit_files`.
- **Contenedor** con ffmpeg y Python.
- **Scripts** de `scripts/`: cópialos a `~/tools/flow/` al empezar.

### Paso 0 · Preparar el contenedor (una vez por sesión, unos 2 min)
```bash
mkdir -p ~/tools/flow && cp <ruta-skill>/scripts/* ~/tools/flow/
bash ~/tools/flow/instalar_fuentes.sh
bash ~/tools/flow/instalar_transcripcion.sh
```

---

## FASE 1 · Bajar y analizar la referencia

1. Baja el reel siguiendo `references/descargar_referencia.md` (IG o FB). Después `device_stage_files` → contenedor.
2. Transcribe con `transcribir_lote.py` y saca el storyboard a 1 fps. Mira las hojas.
3. Escribe el **análisis**:
   - tabla de bloques (tiempo, qué pasa, por qué funciona): pre-hook, hook, promesa, cuerpo, producto, CTA;
   - qué marca o producto vende el original (mira el caption).
4. Escribe el **guion adaptado**:
   - igual palabra por palabra hasta el final;
   - en el producto y el CTA, el del usuario;
   - sin claims médicos (nada de «cura», «baja», «elimina»);
   - si el avatar no encaja con la persona original (edad, sexo), contarlo en tercera persona («my wife…»);
   - con dos avatares, alternar frases entre ellos.
5. Divide el guion en **clips**: frases de 4 s (≤ 8 palabras), 6 s (≤ 14) u 8 s (≤ 22). Asigna a cada clip un **plano** (imagen base). Los planos se repiten: varios clips salen de la misma imagen.
6. Guarda el análisis y el guion y enséñaselos al usuario. **PARADA 1.**

## FASE 2 · Imágenes base (Flow, Nano Banana)

1. Abre el proyecto de Flow y pega `flow_helpers.js` en una llamada **sin await**. Guárdalo en `localStorage.kitFlow`.
2. Ajustes del compositor: **Imagen · 9:16 · Nano Banana · x2**. Compruébalo con un zoom.
3. **Sube la foto del producto** (bloque «SUBIR IMÁGENES» de flow_helpers.js) con un nombre claro, p. ej. `prod_mimarca.jpg`.
4. Escribe un prompt por plano con la plantilla de `prompts-imagen-flow`: bloque fijo de luz neutra, anatomía y «ONE single photo». Ponle una **marca** delante (`R01A_E1`). Si el plano lleva producto, adjunta su foto.
5. Lanza cada imagen así: `prepImg(marca)` por JS y luego un **clic REAL en la flecha** (con `browser_batch` puedes encadenar 10-15). Los clics de JS no generan nada.
6. Cuando terminen, ejecuta `descargarImagenes('R01', 'r01_imgs.zip')`. Después `device_stage_files` → contenedor → hoja de contacto con PIL.
7. **Revisa cada imagen**:
   - manos (ninguna de más);
   - la misma cara y la misma ropa que el personaje;
   - el producto idéntico al original;
   - luz blanca;
   - sin texto inventado;
   - distancia parecida a la referencia.
   
   Elige `a` o `b` para cada una. Si la marca se ha mezclado con otra fila, vuelve a bajar solo esa.
8. **Sube las elegidas a Flow** con nombre (`r01_A_E1_a.jpg`), en lotes de 10 MB como máximo. Son los fotogramas de inicio de los clips.
9. Enseña al usuario la hoja de imágenes elegidas. **PARADA 2.**

## FASE 3 · Clips (Omni 1.2 Flash, Fotogramas)

1. Ajustes: **Vídeo · Fotogramas · 9:16 · Omni 1.2 Flash · 720p · x2**. La duración se cambia con el deslizador **Longitud**: arrastra y comprueba con un zoom que pone 4, 6 u 8 s. El coste aparece debajo, en puntos.
2. Escribe un prompt por clip con la plantilla de `prompts-video-flow`:
   - la frase literal;
   - «starts speaking on the very first frame, says only these words»;
   - «same bright neutral daylight»;
   - «no subtitles».
   
   Marca cada clip, p. ej. `R01VA01`.
3. **Agrupa por duración**: primero todos los de 8 s, luego 6 s, luego 4 s, para no tocar el deslizador en cada clip. Lanza cada uno con `prepClip(marca)` por JS y un clic real en la flecha.
4. Si sale **Error de políticas**, cambia la frase más sensible (ver `errores.md` 22-23) y relánzalo.
5. Descarga con `descargarVideos('R01V', 'r01_vids')`. No esperes con await: consulta `DL` cada 30-40 s. Después `device_stage_files` → `descomprimir_flow.py clips/ *.zip`.
6. **Control de calidad (obligatorio):**
   ```bash
   mkdir wav && for f in clips/*.mp4; do ffmpeg -v error -y -i $f -vn -ac 1 -ar 16000 wav/$(basename $f .mp4).wav; done
   python3 ~/tools/flow/transcribir_lote.py wav/ trans.json      # tarda: lánzalo en segundo plano
   bash ~/tools/flow/hoja_clips.sh clips/*.mp4                    # fotogramas del medio y del final
   python3 ~/tools/flow/elegir_tomas.py guion.json trans.json vetadas.txt
   ```
   - Veta las tomas con texto quemado, personas extra, manos de más o un objeto que cambia.
   - Revisa a mano las que tengan nota < 0.9. Si falta texto, rehaz ese clip con más duración o con otra palabra.

## FASE 4 · Montaje + subtítulos

1. Genera `cfg.json` con un script corto:
   - `T`: el texto literal de cada clip;
   - `ZS`: el zoom de cada clip (`hook`, `flat`, `face`, `in` o `cta`);
   - `KW`: las palabras clave, que salen en cursiva grande;
   - `sel`: `[[ruta_clip, 0, 99], ...]`, la toma elegida de cada clip en orden;
   - `tr`: `{ruta_clip: segmentos de trans.json}`.
2. **Pre-hook con otra persona** (p. ej. alguien en el coche que presenta al avatar):
   ```bash
   python3 ~/tools/flow/prehook.py ph.mp4 <clip_fondo_avatar.mp4> <clip_persona1.mp4> <ini> <fin> [<clip2> <ini> <fin>]
   ```
   Pon a la persona en un recuadro abajo a la izquierda, con el avatar detrás en silencio. Transcribe `ph.mp4` y ponlo como **primer** elemento de `sel`.
3. Monta:
   ```bash
   python3 ~/tools/flow/build_cfg.py cfg.json        # imprime TOTAL <segundos>
   python3 ~/tools/flow/subs_elegantes.py full_words.json full_kw.txt <TOTAL> full.ass
   # vídeo corto (<40 segmentos):
   python3 ~/tools/flow/montaje.py full_plan.json v1.mp4 --speed 1.15 --ass full.ass --size 1080x1920 --fps 30 --crf 23
   # vídeo largo:
   bash ~/tools/flow/montaje_por_trozos.sh v1.mp4 1.15
   ```
   Los montajes largos van con la opción de segundo plano de la herramienta, nunca con `&`.
4. Revisa:
   - fotogramas en 6-8 momentos;
   - los 3 primeros segundos;
   - la transcripción completa del final, frase por frase.

## FASE 5 · Voz del avatar (ElevenLabs)

1. Saca el audio: `ffmpeg -i v1.mp4 -vn -ac 1 -ar 44100 orig_full.wav`.
   - Si hay pre-hook u otra persona que no se cambia, calcula `th` (dónde empieza el avatar: la suma de duraciones de esos segmentos / 1.15) y corta con `-ss th` → `orig_audio.wav`.
   - Pásalo a mp3 de 256k para subirlo.
2. **Voice Isolator**: subir → generar → descargar en **WAV** (menú de la fila) → `iso.wav` (44.1 kHz mono).
3. **Voice Changer**:
   - **comprueba el nombre de la voz seleccionada**;
   - modelo **Eleven English v2**;
   - sube el `iso` en mp3 → Generate → descarga en **WAV 44.1 kHz** (menú de la fila convertida) → `eleven_raw.wav`.
   - **Dos avatares:** `dos_voces.py split iso.wav` → pasa `A_in` y `B_in` cada uno con su voz → `dos_voces.py merge el_A.wav el_B.wav`.
4. `python3 ~/tools/flow/mezcla_voz.py` → `mix.wav`. Si hubo `th`, une primero el tramo original de 0 a th con `mix.wav` (concat). Después:
   `ffmpeg -i v1.mp4 -i full_mix.wav -map 0:v -map 1:a -c:v copy -af loudnorm=I=-14:TP=-1.5 -c:a aac -b:a 192k final_voz.mp4`
5. Transcribe el final. Si hay un tramo sin texto, transcribe ese trozo solo: a veces falla Whisper y no el audio.

## FASE 6 · Entrega y descripción

- `SendUserFile` con el vídeo. Después `device_commit_files` con su **file_uuid** a `~/Downloads/<proyecto>/`.
- **Descripción** (en inglés):
  1. hook en 1 línea;
  2. lista breve (p. ej. los 5 productos con su nota);
  3. producto con un beneficio permitido;
  4. 🛒 link del usuario;
  5. CTA de comentario;
  6. hashtags del usuario + 6-8 de nicho.
- **PARADA 3**: el usuario escucha la voz (Claude no puede valorar voces).

## Checklist final
- [ ] El guion final es igual al adaptado (transcripción del vídeo final).
- [ ] Mismo set y luz blanca en todos los planos; ninguna mano de más; ninguna persona extra; ningún texto quemado.
- [ ] El hook arranca en el primer segundo.
- [ ] La voz del avatar suena en todos sus tramos; el pre-hook conserva la voz original.
- [ ] El archivo está en Descargas del usuario y enviado por el chat, con la descripción.

## Costes orientativos (Flow Ultra, nov-2026)

- **Imágenes** Nano Banana: 0 puntos.
- **Clips** Omni 1.2 Flash 720p x2: 24 / 36 / 48 puntos por clip de 4 / 6 / 8 s. Un vídeo de 3 min (35 clips) cuesta unos 1.500 puntos.
- **ElevenLabs**: unos 1.000 créditos por minuto en Voice Isolator y unos 1.000 por minuto en Voice Changer.
