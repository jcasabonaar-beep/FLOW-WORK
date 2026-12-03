# Prompts que mejor han salido (chat de Salvora, 2-3/12/2026)
Todos en inglés. Antes del `|` va la marca (e3_P1, e3V02…) para localizar la fila en Flow.
## 1. Imagen del HOOK (x2) — Emily 1-3, con 2 referencias (ficha gris + cocina)
Modelo Nano Banana 2.1, High, 9:16. Resultado: la toma b (tetera con vapor) se usó como hook y como set del resto.
```
e3_P1 | Close-up high-angle shot looking down at a white ceramic plate with a raw pink chicken breast on the white quartz island, filling the bottom half of the frame, about 40 cm from the lens. The woman leans over the island right behind the plate, her face in the upper third of the frame looking straight into the lens, mouth slightly open mid-sentence. With her right hand she tilts a brushed stainless steel kettle from the upper left of the frame, a stream of steaming boiling water pouring onto the chicken, visible steam. Use the first reference image for the woman's exact appearance: face, very short natural black hair, thick oversized square red glasses, small gold earrings, green bead necklace, terracotta linen shirt with sleeves rolled up. Use the second reference image for the exact kitchen: white quartz island, flat white cabinets with black handles, stainless double-door fridge, gas range with hood, white tile backsplash, black-framed window with terracotta herb pots, reclaimed wood shelf, small US flag. Bright neutral white daylight, true vivid colors, no yellow or orange tint. Shot on iPhone, natural skin texture, photorealistic UGC look. Anatomically correct: exactly two hands, five fingers each. ONE single photo, no collage, no text, no logos, no subtitles.
```
## 2. Resto de imágenes (x1) — UNA referencia: la imagen del hook ya generada
Mantiene la misma cara, ropa, cocina y luz en las 10 imágenes. Ejemplos (macro con mano, plano medio, CTA):
```
e3_P2 | Extreme close-up macro of a raw chicken breast on a white plate on the quartz island, camera 20 cm away, boiling water just poured over it: thick white clumps and slimy white foam oozing out of the meat surface, bubbles, rising steam. The woman's terracotta sleeve and hand holding the stainless kettle visible at the top edge, her face out of frame. Use the reference image for the exact same woman (face, very short natural black hair, thick oversized square red glasses, small gold earrings, green bead necklace, terracotta linen shirt with sleeves rolled up) and the exact same kitchen, island, props and lighting. Bright neutral white daylight, true vivid colors, no yellow or orange tint. Shot on iPhone, natural skin texture, photorealistic UGC look. Anatomically correct: exactly two hands, five fingers each. ONE single photo, no collage, no text, no logos, no subtitles.
```
```
e3_P5 | Extreme close-up of the woman's hand pressing a white paper towel flat onto a block of raw ground beef on a white plate, camera 25 cm away, 45 degrees from above. Bright pink dye stain soaking through the paper towel around her fingers. White quartz island visible. Use the reference image for the exact same woman (face, very short natural black hair, thick oversized square red glasses, small gold earrings, green bead necklace, terracotta linen shirt with sleeves rolled up) and the exact same kitchen, island, props and lighting. Bright neutral white daylight, true vivid colors, no yellow or orange tint. Shot on iPhone, natural skin texture, photorealistic UGC look. Anatomically correct: exactly two hands, five fingers each. ONE single photo, no collage, no text, no logos, no subtitles.
```
```
e3_P9 | Medium shot, camera 1 m away at chest height. The woman leans on the white quartz island with both forearms on the counter, smiling and speaking to the lens. On the island in front of her: a white plate with a raw chicken breast, two plates of raw ground beef with a paper towel, and two glass mugs of ice water with tea bags, one dark brown and one almost clear. Use the reference image for the exact same woman (face, very short natural black hair, thick oversized square red glasses, small gold earrings, green bead necklace, terracotta linen shirt with sleeves rolled up) and the exact same kitchen, island, props and lighting. Bright neutral white daylight, true vivid colors, no yellow or orange tint. Shot on iPhone, natural skin texture, photorealistic UGC look. Anatomically correct: exactly two hands, five fingers each. ONE single photo, no collage, no text, no logos, no subtitles.
```
CTA corregido (el primero salió con otra cocina): describir la cocina de fondo **enfocada** y "No flag, no wooden counter":
```
e3_P10b | Close-up, camera 50 cm away at eye level. The woman leans on the white quartz island toward the lens, face and shoulders filling the upper two thirds of the frame, warm confident smile, speaking. Behind her, in natural focus, exactly the same kitchen as the reference image: flat white cabinets with black handles, stainless double-door fridge, gas range with hood, white tile backsplash, black-framed window with herb pots on the left. Use the reference image for the exact same woman (...) and the exact same kitchen, island, props and lighting. No flag, no wooden counter. Bright neutral white daylight, true vivid colors, no yellow or orange tint. Shot on iPhone, natural skin texture, photorealistic UGC look. Anatomically correct: exactly two hands, five fingers each. ONE single photo, no collage, no text, no logos, no subtitles.
```
## 3. Loretta 2-3 — cambio de ángulo por frase (retención)
Cada frase en 2 planos: A (primer plano / lateral / contrapicado) y B (cenital / frontal). Ejemplos:
```
v2_P1A_close | Tight close-up, camera held by another person about 40 cm from her face, at eye level, slightly below. Her face fills the upper half of the frame, looking straight into the lens, mid-speech, lips slightly parted, friendly confident expression. In the lower foreground her right hand holds a fork with a bite of flaked tuna about 20 cm from the lens. The edge of a white plate with flaked tuna and fresh sliced cucumber rounds is visible at the bottom of the frame on the butcher-block island. The kitchen behind her is softly blurred. Keep EXACTLY the same woman, same face, same olive green cap worn backwards, same black sleeveless tank top, same long brown ponytail, and EXACTLY the same kitchen as the reference image: white shaker upper cabinets, black range hood, window with green garden and a small US flag on the sill, white farmhouse sink with black faucet, stainless steel fridge, butcher-block wooden island top with navy blue cabinet base, light wood floor. Bright neutral white daylight from the window, true vivid colors, no yellow or orange tint. Shot on iPhone, natural skin texture, photorealistic UGC look. Anatomically correct: exactly two hands, five fingers each, no extra limbs. ONE single photo, no collage, no split screen, no text, no logos, no subtitles.
```
```
v2_P1B_high | High-angle shot: camera about 60 cm above the island, tilted down about 50 degrees. A white plate with flaked tuna and fresh sliced cucumber rounds fills the bottom 45 percent of the frame on the butcher-block island top, sharp and appetizing. She leans over the island with both forearms on the counter, face tilted up, looking into the lens and speaking. Her fork rests in the tuna. Keep EXACTLY the same woman, same face, same olive green cap worn backwards, same black sleeveless tank top, same long brown ponytail, and EXACTLY the same kitchen as the reference image: white shaker upper cabinets, black range hood, window with green garden and a small US flag on the sill, white farmhouse sink with black faucet, stainless steel fridge, butcher-block wooden island top with navy blue cabinet base, light wood floor. Bright neutral white daylight from the window, true vivid colors, no yellow or orange tint. Shot on iPhone, natural skin texture, photorealistic UGC look. Anatomically correct: exactly two hands, five fingers each, no extra limbs. ONE single photo, no collage, no split screen, no text, no logos, no subtitles.
```
## 4. Clips (Omni 1.2 Flash, Fotogramas, 720p) — Emily 1-3
10/10 clips con la frase completa a la primera (comprobado con transcripción). Dos plantillas:
### C1 · Habla a cámara
```
e3V03 | Vertical 9:16 real iPhone video, one continuous handheld shot that begins exactly on the first frame: the same bright white kitchen, the same woman with very short natural black hair, thick oversized square red glasses and a terracotta linen shirt, same framing as the first frame, same bright neutral daylight. She keeps pouring steaming water over the chicken on the black plate; the chicken stays firm and smooth, only its surface turns pale, no foam, while she looks into the lens and says: "If it holds firm and just changes color, that's clean, the way God intended." Right away, she starts speaking on the very first frame, says only these words, then closes her lips. VOICE: warm, confident American woman in her forties, clear English, lively natural pace, the same voice in every clip. AUDIO: her voice plus soft kitchen ambience, no music. Raw phone footage, exactly two hands, no extra arms, the objects stay the same, no subtitles, no captions, no text.
```
### C2 · Macro, voz en off
```
e3V05 | Vertical 9:16 handheld iPhone shot, real footage, begins exactly on the first frame, same framing, same bright neutral daylight, close shot. Her hand presses the white paper towel down flat on the raw ground beef; the bright pink stain slowly spreads wider through the paper around her fingers. Camera stays steady, only her hand, no new hands or arms appear. Off-screen, a warm, confident American woman in her forties says clearly in English, right away, on the very first frame: "If bright pink dye bleeds through and the meat turns gray underneath, it's full of artificial coloring." Then silence. No music, no subtitles, no captions, no text.
```
### Tabla de duraciones usadas (palabras → segundos)
| Clip | Palabras | s |
|---|---|---|
| e3V01 | 6 | 4 |
| e3V02 | 16 | 8 |
| e3V03 | 14 | 6 |
| e3V04 | 11 | 6 |
| e3V05 | 17 | 8 |
| e3V06 | 10 | 6 |
| e3V07 | 11 | 6 |
| e3V08 | 14 | 6 |
| e3V09 | 15 | 8 |
| e3V10 | 18 | 8 |

La voz real empezó entre 0,2 y 0,6 s y terminó con 1,5-3 s de margen en los de 8 s: con estas palabras, **6 s habría bastado en V09 y V10**.
## 5. CTA de crecimiento que pasa el filtro de Flow
`Comment YES if you want more like this, and follow me so you don't miss the next one.` (8 s)
