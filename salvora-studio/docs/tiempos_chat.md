# Tiempos y costes en el chat (para comparar con la app)

Medidos con las marcas de tiempo del chat. No se cronometró cada fase, así que son **aproximados**.

## Emily 1-3-12-2026 (réplica de reel de IG, 40 s, 10 planos, 20 clips x2)
| Fase | Tiempo aprox. | Notas |
|---|---|---|
| Bajar la referencia + análisis + guion literal | 15-20 min | Transcripción leyendo los subtítulos quemados |
| Imágenes (10 + 1 repetida) | 20-25 min | Una referencia que se perdía en cada envío y la imagen del CTA en otra cocina, que hubo que repetir |
| Parada para el OK de Jaime | — | |
| Lanzar los 10 clips | ~8 min | Clics que cayeron en la cuadrícula por el cambio de viewport y el modo agente activado sin querer |
| Generación de los clips | ~4 min | Flow los hace en paralelo |
| Descargar (10 zips) + descomprimir | ~4 min | |
| Clonar la voz de Emily en la cuenta de 40k | ~5 min | Se hace una sola vez |
| Revisión (hojas de fotogramas + transcripción con STT de ElevenLabs) | ~8 min | Sin Whisper en el contenedor |
| Montaje (escalado 720→1080, subtítulos, rótulo, hook 1.0 + resto 1.15) | ~6 min | |
| Voz (Voice Changer + mezcla + loudnorm) | ~5 min | |
| Guardar (escritorio y Drive) + descripción | ~4 min | |
| **Total de trabajo** | **~80-90 min** | Sin contar la espera del OK |

Coste:
- **Flow**: 396 créditos (10 clips x2: uno de 4 s, cinco de 6 s y cuatro de 8 s). Imágenes: 0.
- **ElevenLabs**: unos 674 créditos de Voice Changer (40 s) + unos 1.005 de Speech to Text (revisión, evitable con Whisper local).
- **Con la regla nueva** (x2 solo en el hook y duración mínima) el mismo vídeo habría costado unos **198 créditos**: x1 en todo salvo el hook, y V09/V10 a 6 s.

## Loretta 2-3-12-2026 (v2, 35 s, 11 frases con plano A/B)
- Clips x2, además de M03A repetido (36 créditos) porque la imagen por encima del hombro tenía dos mujeres. Créditos totales no anotados (unos 500).
- Hubo que clonar su voz en la cuenta de 40k. El upscale a 1080p se hizo clip a clip (60-90 s cada uno): **evitable con 720p**.
- Total: ~2 h (incluye el aprendizaje del flujo de descargas y programar en FB).

## Loretta 1-3-12-2026 (v1) y Emily 1-2-12-2026 (mousse)
- Primeros vídeos del flujo, de varias horas cada uno (fichas, sets y voces aún por hacer). No sirven como referencia de tiempo.

## Objetivo para la app
Por vídeo:
- **≤ 45 min** de reloj;
- **≤ 220 créditos de Flow** (40 s, unos 10 clips, x2 solo en el hook);
- **≤ 700 créditos de ElevenLabs** (solo Voice Changer, sin Isolator ni STT).
