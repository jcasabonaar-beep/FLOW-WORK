# Errores reales que ya pasaron y cómo NO repetirlos

| # | Qué pasó | Por qué | Regla |
|---|---|---|---|
| 1 | Fondos y mesas distintos entre imágenes del mismo vídeo («que eso no vuelva a pasar») | Cada imagen se generó solo con el personaje | TODAS las imágenes llevan adjunta la **imagen maestra** + «MASTER SET RULE». Revisa la hoja completa antes de enseñarla: mismo color de mesa, pared, ventana. |
| 2 | Imágenes «muy IA» y planos demasiado lejos | Prompt genérico | «Candid iPhone front-camera selfie, VERY CLOSE to the lens», «real skin, no glossy AI look». Compara cada imagen con el fotograma de la referencia lado a lado. |
| 3 | Colores amarillos/naranjas, cara distinta | Luz cálida por defecto | «bright neutral daylight, nothing orange or yellow cast». Si ya está hecho: corrección de color en ffmpeg (`colorchannelmixer`/`eq`). Nunca regenerar la cara sin el @Personaje. |
| 4 | Flow devolvía un collage de 4-6 imágenes en una | Varias imágenes pedidas SIN modo agente | Para varias imágenes: **modo Agente ON** y «SEPARATE images, never a collage». Para vídeos: **Agente OFF**. |
| 5 | El hook no hacía lo que hacía la referencia (bolas que no caían) | Acción vaga | Describir la acción con tiempos exactos; generar ×2-×4; revisar fotograma a fotograma ANTES de montar. El hook es lo más importante: no se entrega sin comprobarlo. |
| 6 | La botella cambiaba a otra con etiqueta a mitad del clip | Omni «reinventa» objetos | Revisar objetos con `zoom_objeto.sh`; usar la otra toma; en el prompt «the bottle never changes». |
| 7 | El vídeo empezaba con el pie y no con el avatar | Se copió el primer plano macro | Si el usuario quiere el avatar en el primer segundo: hook con el avatar en plano (señalando/enseñando) y el macro después. Preguntar si dudas. |
| 8 | Silencio largo al inicio | Omni tarda en hablar | `He starts speaking on the very first frame`; en el montaje recortar el inicio (inicio del clip en C de build_reel.py). |
| 9 | Plano bloqueado por políticas (hervidor con vapor cerca de pies, «follow me so I can message you») | Filtro de Flow | Reformular (ver prompts.md C). |
| 10 | Chrome no descargaba nada desde Flow | Bloqueo de descargas en la pestaña del proyecto | Método del .tar en pestaña nueva (js_navegador.md). |
| 11 | `device_commit_files` fallaba | Se usó un uuid inventado | Usar SIEMPRE el `file_uuid` que devuelve `SendUserFile`. |
| 12 | Voice Changer con la voz equivocada | Se quedó seleccionada la voz de otro avatar | Antes de generar en ElevenLabs, comprobar el nombre de la voz seleccionada. |
| 13 | La pestaña del navegador se colgó (timeout 45 s) | Script que recorre muchos clips | Lotes de ≤10; si da timeout, esperar y leer `localStorage`. |
| 14 | Se tocó un aviso de seguridad / se clicó en la cuadrícula por error | Clics a ciegas tras cambios de pantalla | Tras cada acción que cambia la pantalla, screenshot/zoom antes del siguiente clic. Nunca tocar avisos de cuenta de Google: avisar al usuario. |
| 15 | Clic en el selector de fotograma abrió otra imagen | El selector no estaba abierto | Abrir selector → esperar 2 s → zoom para ver la vista previa → «Añadir a petición». |
| 16 | Los clics de JavaScript en la flecha de enviar no generaban nada (y el script decía «SENT») | Flow ignora clics sintéticos en «Iniciar generación» | Preparar con JS y pulsar la flecha con un clic REAL (`computer` → left_click). Comprobar en pantalla que aparece la fila nueva con %. |
| 17 | La descarga desde Flow devolvía «Failed to fetch» | Flow revoca el enlace blob justo después del clic | Interceptar el clic y hacer el `fetch` en ese mismo instante (`descargarVideos` en flow_helpers.js). |
| 18 | `montaje.py` se cortó sin error (vídeo de 3 min, 80 segmentos) | Sin memoria en un solo filter_complex | `montaje_por_trozos.sh` (trozos de 18 segmentos y unión final con subtítulos). |
| 19 | Un proceso en segundo plano (`&`) desapareció a mitad | Los procesos sueltos se matan al terminar la respuesta | Lanzar las tareas largas con la opción de segundo plano de la herramienta, no con `&`. |
| 20 | Una toma tenía subtítulos quemados / otra una persona extra al fondo | Omni a veces inventa | Hoja de fotogramas de TODAS las tomas (medio y final) y vetar esas tomas en elegir_tomas.py. |
| 21 | Una frase de 4 s se quedó sin la última parte («Fifteen out of ten») | Duración corta para la frase | Contar palabras: 4 s ≤ 8, 6 s ≤ 14, 8 s ≤ 22. Si falta texto, rehacer con más duración. |
| 22 | El modelo se comió una palabra («pee») | Palabra sensible | Cambiarla por un equivalente («run to the bathroom») y regenerar. |
| 23 | «Error: podría infringir nuestras políticas» en el CTA | «follow me so I can reach you» | CTA corto: «Comment <PALABRA> for my exact recipe. And make sure you're following first.» |
| 24 | El transcriptor no ponía texto en un tramo que sí tenía voz | Whisper falla a veces en audios largos | Antes de dar por malo un tramo, transcribe solo ese trozo (ffmpeg -ss/-t). |
