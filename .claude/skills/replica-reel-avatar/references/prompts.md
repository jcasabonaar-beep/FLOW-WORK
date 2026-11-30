# Plantillas de prompt (probadas en producción, nov-2026)

Lo que va entre <> es de TU avatar (persona, ropa, set, voz). La parte de luz (neutral daylight, nada amarillo) no se cambia nunca.

Todo en INGLÉS. Las palabras entre <> se cambian; el resto se copia tal cual.

---

## A. Imagen MAESTRA (la primera, define el set del vídeo)

Adjuntos: **@<Personaje>** (de «Caracteres» en Flow). Modelo: **Nano Banana Pro**, 9:16, ×2.

```
MASTER SET for a whole recipe video, realistic candid iPhone front-camera selfie photo, vertical 9:16, looks like real UGC footage, real skin texture, no glossy AI look. This exact <persona del avatar> (same face, <rasgos y ropa fijos>) stands behind <encimera/mesa clara> in a clean, bright <set del avatar>: <paredes claras>, <1-2 detalles del set>, a big window letting in soft neutral daylight. Clean, airy, vivid natural colours, nothing orange or yellow cast. FRAMING exactly like <describe el plano 1 de la referencia: distancia, qué sujeta, dónde está cada objeto>. No text, no logos, no watermark.
```
- Elige la que más se parezca en DISTANCIA a la referencia. Si sale lejos, repite añadiendo: `VERY CLOSE to the lens: his face and hat fill the upper half of the frame`.
- Para cualquier set: **paredes claras, maderas claras, ventana grande, luz de día neutra**. Evita armarios oscuros, bombillas a la vista y luz de lámpara (todo eso amarillea).

## B. TODAS las demás imágenes (modo AGENTE activado)

Activa **Agente** (botón «Agente» en blanco) — sin agente, Flow junta varias imágenes en un **collage/rejilla** (error típico).
Adjuntos: **@<imagen maestra>** + **@<Personaje>**.

```
Generate <7> SEPARATE images (one image each, never a collage or grid), vertical 9:16, with Nano Banana Pro. MASTER SET RULE: the attached '<nombre de la maestra>' image is the ONLY set for every image: identical <paredes, estante, ventana, estufa>, the SAME <encimera / banco / tina>, same bright neutral daylight, nothing orange or yellow. Same <persona del avatar> exactly like the character reference (<rasgos fijos>). Candid iPhone front-camera selfie look, VERY CLOSE to the lens <igual que la referencia>. Real skin, sharp, no glossy AI look, no text, no logos, no labels, no watermark. IMAGE 1 (HOOK): <...>. IMAGE 2: same close framing, <...>. IMAGE 3: <...>. ...
```
- Máximo **7 imágenes por petición**. Para 13 planos: dos peticiones.
- Una línea por plano = el plano de la referencia en el mismo orden, describiendo **distancia + acción + objetos**.
- Planos macro (miel, vainilla): `extreme close-up looking down into the open <blender jar>: <...>`.
- Botellas/productos: `plain unlabeled bottle` (si no, inventa marcas o etiquetas que luego cambian).
- Ropa/objetos que el modelo olvida (sombrero): repite la imagen con `Recreate the attached '<x>' image exactly ... but <the person> now wears <accesorio olvidado>`.
- Para corregir UNA imagen: `Use '<nombre de la imagen buena>' as the exact reference for the man, the kitchen and <objeto>. <nuevo plano>`.

## C. Vídeo de cada plano (Omni 1.2 Flash, modo «Fotogramas», agente DESACTIVADO)

Inicio = la imagen del plano. Fin = vacío. Duración = 4 s si la frase es corta, 6 s media, 8 s si son 2-3 frases. ×2 siempre (para elegir).

### C1. Plano hablando a cámara
```
Vertical 9:16 real iPhone front-camera selfie video, one continuous shot that begins exactly on the first frame: same <set>, same <persona del avatar>, same framing, very close to the lens, natural handheld sway. <ACCIÓN concreta y física, p.ej. He tips the measuring cup and the frozen strawberries tumble into the blender with a clattering sound> while he looks into the camera and says: "<FRASE LITERAL>" He starts speaking on the very first frame, says only these words, then closes his lips. VOICE: <voz fija del avatar, p. ej. warm middle-aged woman, clear American accent>, speaking clear English, lively pace. AUDIO: his voice plus <sonido de la acción>, no music. Raw phone footage: no subtitles, no captions, no text.
```
### C2. Plano macro / sin cara (voz en off)
```
Handheld iPhone macro shot, real footage. <acción>. Camera stays close and steady. Off-screen, <voz del avatar> says clearly in English: "<FRASE>" <sonido>. No music, no subtitles, no text.
```
### C3. Plano b-roll sin voz
```
... Only <soft water dripping> sounds, nobody speaks. No music, no subtitles, no text.
```
### Reglas que evitan los fallos
- **Objeto fijo**: `keeps holding the same <blue bottle> still in his hand (the bottle never changes)`.
- **Que pase algo concreto en un momento concreto** (bolas que caen, golpes): dilo con tiempos: `at 0.3s ... lands at 1.5s` y comprueba fotograma a fotograma.
- **Pausas**: `Right away, with no pause` si el hook tarda en arrancar.
- **Frases que Flow rechaza**: «follow me so I can message you» → usar «follow along for more <recipes>». Agua humeante/hervidor cerca de pies → «lukewarm water from a pitcher». Si sale «Error: podría infringir nuestras políticas», cambia el verbo/objeto más sensible y repite (se reembolsan los créditos).
- **Números**: escribe «forty dollars», «twenty minutes», no cifras.

## D. Descripción del post (cuando el usuario la pida)
- 2-4 líneas en inglés con gancho + receta resumida + palabra para comentar.
- Hashtags fijos que pida el usuario (los de su marca o programa de afiliados) + 4-6 de nicho.
- Si hay producto: link del usuario y un **comentario fijado** aparte.
- Precios siempre en USD.
