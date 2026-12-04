# App de vídeos para los avatares de Salvora: especificación

Documento para construir una app de escritorio que produzca los reels de los avatares de Salvora (afiliado de Amazon con la agencia Lucid AI). Es una adaptación de **Flow Studio** (`flow-studio/` en este repositorio), que ya funciona con el avatar Emma en español, junto con la habilidad **replica-reel-avatar** (`.claude/skills/replica-reel-avatar/`).

> Regla de oro: **no empezar de cero**. Copiar `flow-studio/` a `salvora-studio/` y adaptarlo. Todo lo que aquí no se cambia se queda como está en Flow Studio.

---

## 0. Antes de programar: lo que hay que reunir

| Qué | Dónde se guarda | Quién lo da |
|---|---|---|
| Kit de cada avatar (ver §3) | `salvora-studio/avatars/<id>/kit.json` + fotos | El chat de la habilidad (paso 1 del prompt) |
| Lecciones del chat de la habilidad que no estén en `errores.md` | `salvora-studio/prompts/lecciones_salvora.md` | El chat de la habilidad |
| Prompts de imagen y clip que mejor han salido | `salvora-studio/prompts/ejemplos.md` | El chat de la habilidad |
| Reglas de Lucid AI / Salvora | `salvora-studio/prompts/reglas_agencia.md` | El usuario / el chat |
| Tiempos de cada fase en el chat | `salvora-studio/docs/tiempos_chat.md` | El chat de la habilidad |
| Clave de API de ElevenLabs | Ajustes de la app (archivo local no versionado) | El usuario, **nunca en el chat** |
| Fotos del bote de Salvora (en mano, en la encimera, solo) | `salvora-studio/product/` | El usuario |

---

## 1. Qué es igual y qué cambia respecto a Flow Studio

| Pieza de Flow Studio | En Salvora Studio |
|---|---|
| `workers/capture.js` (baja el reel, hojas de contacto, tono) | Igual. Añadir descarga de reels de Facebook (método de `references/descargar_referencia.md`). |
| `workers/director.js` + `prompts/director.md` | Reescribir el prompt en **inglés americano** y con las reglas de §5. Añadir `clipSeconds` por clip (4/6/8). |
| `prompts/nano_rules.md`, `omni_rules.md` | Sustituir por las plantillas A, B y C de `references/prompts.md` (imagen maestra, resto con modo Agente, clips C1/C2/C3). |
| `workers/flow.js` (robot de Flow) | Igual en lo esencial. Cambios: x2 solo en el hook, duración del clip con el deslizador **Longitud**, Personaje de Flow en vez de subir fotos, imagen maestra, bote subido una vez. Un Chrome por avatar (§4). |
| `workers/editor.js` | Igual (silencios, repeticiones, velocidad, subtítulos, acercamiento, A/B). Añadir el paso de **voz con ElevenLabs** (§6) y los zooms por tipo de plano de `scripts/build_cfg.py` (`hook`, `flat`, `face`, `in`, `cta`). |
| `lib/autopilot.js`, `lib/publish.js`, `workers/research.js`, `workers/results.js`, `lib/playbook.js` | Igual, pero **por avatar/cuenta** (cada avatar con su calendario, sus cuentas vigiladas, sus resultados y su memoria). |
| Familia, ropa, casa de Emma | No se usan. Cada avatar tiene su propio kit (§3). |
| Idioma | Todo en **inglés americano**: guiones, prompts, subtítulos, descripciones, hashtags. El panel puede seguir en español. |

---

## 2. Público y tipos de vídeo

- **Público**: mujeres estadounidenses angloparlantes de 40+ con estrés, cortisol alto, "wired but tired", que duermen mal.
- **Crecimiento**: recetas, trucos y rutinas de bienestar. CTA "Comment YES" + seguir. Sin producto.
- **Venta**: historias personales del avatar. Al final, CTA obligatorio de la marca: el bote de Salvora en pantalla y "Search Salvora on Amazon".
- **Hook**: de curiosidad ("Did you know…?" mientras hace una acción) o de dolor. El avatar casi siempre hace algo con las manos mientras habla; si no, habla con un tono fuerte. Tiene que entenderse sin sonido y sin aire muerto.
- **EE. UU. en plano**: bandera, cocina americana, Walmart/Target.

---

## 3. Avatares (multi-avatar)

Cada avatar es una carpeta `avatars/<id>/` con:

```json
// avatars/<id>/kit.json
{
  "id": "maya",
  "displayName": "Maya",
  "flowCharacter": "<nombre EXACTO del Personaje en Flow>",
  "flowProjectUrl": "https://labs.google/fx/…/project/…",
  "flowAccountIndex": 0,
  "description": "<cara, pelo, edad, rasgos fijos>",
  "outfit": "<ropa fija>",
  "sets": [{ "id": "kitchen_1", "image": "sets/kitchen_1.png", "text": "<descripción del set>" }],
  "voice": { "elevenVoiceId": "<ID de la voz>", "elevenVoiceName": "<nombre>", "omniHint": "warm middle-aged woman, clear American accent" },
  "accounts": { "instagram": "@…", "facebook": "<página>" },
  "chromePort": 9223,
  "publishHours": ["09:00", "13:00", "19:00"],
  "dailyTarget": 2,
  "researchAccounts": ["…"]
}
```

- **Ficha del avatar** (Higgsfield, 3 paneles + foto de realismo) en `avatars/<id>/sheet.png`. Se genera una vez y **no se retoca**.
- **Sets fijos**: la primera imagen maestra que salga bien se guarda como set del avatar y se reutiliza (salvo que la referencia pida otro sitio).
- El **bote de Salvora** se sube **una vez** al proyecto de Flow de cada avatar con nombre fijo (`prod_salvora.jpg`).
- Al crear un vídeo se elige el avatar en un desplegable; todo lo demás sale de su kit.

---

## 4. Varios avatares a la vez

- **Un Chrome por avatar**, con su propio perfil (`chrome-profile-<id>/`) y su puerto (`chromePort`: 9222, 9223, 9224…). El robot de Flow se conecta al Chrome de ese avatar.
- El candado de Chrome (`lib/lock.js`) pasa a ser **un candado por avatar**: dos avatares trabajan a la vez; dos vídeos del mismo avatar van en cola.
- **Límite global configurable** de vídeos simultáneos (empieza en **2**): los créditos de Flow y el límite de Claude son compartidos.
- Si los avatares están en cuentas de Google distintas, cada Chrome tiene la suya; si comparten cuenta, comparten créditos de Flow.
- Si se acaba el límite de Claude, todos esperan y siguen solos (como ya hace Flow Studio).

---

## 5. Reglas de producción (el "cerebro")

### Adaptación del reel
- Cambiar **1-2 variables** del original (ángulo, comida, tono o fondo), **nunca todas**, y siempre pensando en **nuestro** público.
- Sin promesas de salud ("cure", "lower", "eliminate"…), sin nombrar medicamentos ni otras marcas.
- Si el avatar no encaja con la persona del original (edad, sexo), contarlo en tercera persona ("my husband…").
- Números en letra ("twenty minutes").

### Imágenes (Nano Banana Pro, 9:16)
- **Imagen maestra** con el Personaje: plantilla A de `references/prompts.md`.
- **Resto en una petición con modo Agente**: plantilla B, máximo 7 por petición, "SEPARATE images, never a collage".
- Luz **blanca y neutra**, nada de amarillos ni naranjas; aspecto de selfie de iPhone, piel real.
- **x2 solo en la imagen del hook**; el resto **x1**. Solo se repite lo que sale mal (mano de más, persona extra, texto, cara distinta, set distinto).

### Clips (Omni 1.2 Flash, Fotogramas, 720p)
- Plantillas C1/C2/C3 de `references/prompts.md`.
- **Pocos clips, más largos** (4/12/2026): 5-7 clips por vídeo de 30-40 s (hasta 8 si la referencia tiene muchos pasos; los de venta pueden pasar un poco por el CTA). Cada clip extra es otra vuelta de lanzar, esperar, descargar y revisar.
- **Duración según las palabras**: 6 s (≤14), 8 s (≤20, nunca más: con más palabras Omni se las come). **4 s solo para el hook o una frase suelta corta.** Juntar frases seguidas del mismo plano en un clip. El Director la pone en cada clip; el robot mueve el deslizador **Longitud** y lo comprueba.
- **Menos imágenes**: varios clips del mismo plano salen de la misma imagen (`sameFrameAs`) y se usa el set fijo del avatar salvo que la referencia pida otro sitio.
- **Ritmo sin más clips**: en los clips largos el editor corta con zoom en las pausas entre frases, para que haya un cambio cada 3-4 s.
- **x2 solo en el clip del hook**; el resto **x1**. Orden: primero todos los x1 agrupados por duración, después el hook en x2, y dejar el selector en x1.
- "Starts speaking on the very first frame, says only these words", "no subtitles, no captions", "the bottle never changes".

### Control de calidad (automático)
- Transcribir cada toma y compararla con la frase (`elegir_tomas.py` / `score_clip.py`).
- Hoja de fotogramas (medio y final) de cada toma: vetar texto quemado, personas extra, manos de más y objetos que cambian.
- Antes de regenerar, intentar arreglarlo en el montaje (cortar repeticiones y pausas).
- Si falta parte de la frase: rehacer con más duración (4 → 6 → 8 s).

---

## 6. Voz con ElevenLabs (por API)

1. Tras el montaje (ya recortado y acelerado), sacar el audio del vídeo final.
2. Limpieza **gratuita** con ffmpeg (paso alto + reducción de ruido) en lugar de Voice Isolator. Dejar una opción en Ajustes para usar el Isolator si un vídeo lo necesita.
3. **Speech-to-Speech (Voice Changer) por API** con el `elevenVoiceId` del avatar y el modelo de inglés que use hoy la habilidad (comprobar el nombre exacto del modelo en la documentación de ElevenLabs).
4. Mezclar con `scripts/mezcla_voz.py` para conservar los sonidos (golpes, vertidos) y normalizar a −14 LUFS.
5. Guardar en el vídeo los créditos gastados.
6. La **clave de API** va en los Ajustes de la app (archivo local que no se sube a GitHub). Nunca en el chat ni en el código.
7. Pre-hook con otra persona (`scripts/prehook.py`): ese tramo conserva su voz original.

---

## 7. Revisión automática antes de dar el vídeo por bueno

Lista que el sistema comprueba y enseña en verde/rojo:
- [ ] El guion final (transcripción) coincide con el adaptado.
- [ ] Sin promesas de salud, sin medicamentos ni otras marcas.
- [ ] Venta: el bote aparece en pantalla y se dice "Search Salvora on Amazon".
- [ ] Crecimiento: CTA "Comment YES" + seguir.
- [ ] El hook empieza a hablar en el primer segundo.
- [ ] Ningún texto quemado de Flow, ninguna mano de más, ninguna persona extra.
- [ ] La voz del avatar suena en todos sus tramos.
- [ ] Elemento de EE. UU. visible.

Si algo falla en modo directo, se intenta arreglar una vez y, si no, el vídeo queda en "Te espera" con el motivo.

---

## 8. Pantallas del panel

- **🏠 Hoy**: por avatar, lo que te espera, lo que está en marcha, lo publicado hoy y lo que toca publicar.
- **＋ Nuevo vídeo**: elegir avatar, pegar link (IG/FB) o subir vídeo, tipo (Crecimiento/Venta), modo (Lo reviso yo / Todo directo).
- **Vídeo**: oficinas animadas, paradas (imágenes y final), chat para pedir cambios, revisión automática (§7), coste y tiempo.
- **📅 Publicar**: calendario por cuenta, descripción en inglés lista para copiar, comentario fijado, recordatorios.
- **💡 Ideas**: virales recientes de las cuentas que vigila cada avatar.
- **📈 Resultados**: por cuenta, aprendiendo solo de los virales.
- **⚙️ Ajustes**: avatares (kits), clave de ElevenLabs, límite de vídeos simultáneos, Drive, avisos al móvil.

---

## 9. Publicación y descripción

- Ritmo por cuenta: empieza con **2 vídeos al día**, luego **3**, luego **4-5** (configurable por avatar).
- Descripción en inglés: hook en 1 línea, valor, producto con un beneficio permitido (venta), CTA de comentario, hashtags fijos de la agencia + nicho. Comentario fijado aparte.
- Cada vídeo terminado se guarda en `Videos completos/<avatar>/<fecha>/` y en Drive.

---

## 10. Coste y tiempo

Cada vídeo guarda: puntos de Flow (imágenes y clips, con su duración y si fue x1 o x2), créditos de ElevenLabs, minutos por fase (análisis, imágenes, clips, montaje, voz) y total. El panel enseña la media por avatar y la compara con `docs/tiempos_chat.md`.

---

## 11. Orden de trabajo

1. Copiar `flow-studio/` a `salvora-studio/`, cambiar el puerto (p. ej. 4100) y que arranque.
2. Multi-avatar: kits, un Chrome por avatar, candado por avatar.
3. Director y prompts en inglés con las reglas de §5 y las plantillas de la habilidad.
4. Robot de Flow: Personaje, imagen maestra, modo Agente, x2 solo en el hook, duración 4/6/8 s.
5. Voz con ElevenLabs por API.
6. Revisión automática (§7) y coste/tiempo (§10).
7. Publicar, Ideas y Resultados por cuenta.
8. Prueba: 3 vídeos de un avatar en "Lo reviso yo" y comparación con el chat (calidad, coste y tiempo).

## 12. Prueba de aceptación

- Con un link de IG y el avatar elegido, sale un vídeo en inglés, con la voz fija del avatar, sin fallos de la lista §7.
- Dos avatares generan a la vez sin pisarse.
- El vídeo cuesta menos puntos de Flow y menos tiempo que en el chat, con calidad igual.
- La habilidad del chat sigue funcionando igual.
