# Salvora Studio

App de escritorio para producir los reels de los avatares de Salvora (Emily Carter, Loretta Hayes…).
Pegas el **link de un reel de Instagram o Facebook**, eliges el avatar y siete trabajadores hacen el vídeo en **inglés americano**:

| Oficina | Qué hace |
|---|---|
| 🎞️ Capturador | Baja el reel (IG o FB), lo transcribe y saca los fotogramas |
| 🎬 Director | Adapta el guion para mujeres de EE. UU. de 40+ y cambia 1-2 variables del original. Sin claims de salud. Divide en clips de 4/6/8 s y escribe los prompts |
| 🖼️ Imágenes | Nano Banana en Google Flow: imagen maestra + set fijo del avatar, modo Agente para varias, **x2 solo en el hook** |
| ✋ **Tu OK** | Una sola parada: guion + imágenes (en "Lo reviso yo") |
| 🎥 Clips | Omni 1.2 Flash, 720p, la duración más corta que cabe, x1 todo y x2 solo el hook |
| ✂️ Editor | Montaje con hook a x1 y el resto a x1.15, subtítulos elegantes, rótulo de lugar y hora, marca **syntheticperformer** (sin caja de texto en el hook ni numeración 1/3) |
| 🎙️ Voz | Voice Changer de ElevenLabs sobre el audio del montaje. Conserva los sonidos. Limpieza gratis con ffmpeg |
| ✅ Revisión | Comprueba que el guion coincide, que no hay claims, el CTA, el hook en el primer segundo, que no hay texto quemado, manos ni personas de más, la voz del avatar y la marca. Lista en verde/rojo |

El vídeo terminado se guarda solo en
`Escritorio\Salvora\Vídeos terminados\<Avatar>\Vídeos\N-D-M-AAAA.mp4`
(la portada y el texto, fuera de `Vídeos`) y, si lo activas, en tu Google Drive con la misma estructura.

---

## Instalación (solo la primera vez, Windows)

1. Descomprime `salvora-studio` donde quieras (por ejemplo `Documentos\salvora-studio`).
2. Doble clic en **`instalar.bat`**. Instala Node, ffmpeg, yt-dlp, Python, faster-whisper y Claude Code. Si te dice que cierres y vuelvas a abrir, hazlo una vez más.
3. Abre una terminal, escribe `claude` y entra con tu cuenta de Claude. Sal con `/exit`.
4. Doble clic en **`iniciar-sesion.bat`**. Se abre **un Chrome por avatar**, cada uno con su perfil. En cada uno inicias sesión **tú** en:
   - Google Flow, con la cuenta de Google de Flow;
   - el Instagram de ese avatar;
   - el Facebook de ese avatar.

   La app nunca escribe contraseñas ni códigos. No toques los avisos de seguridad de Google.
5. Doble clic en **`abrir.bat`** → se abre el panel en `http://localhost:4100`.
6. En **⚙️ Ajustes**:
   - 🎙️ **ElevenLabs**: pega tu clave de API. Se guarda solo en tu PC (`memory\settings.json`). **Nunca la pegues en el chat.** Pulsa *Comprobar* y, en cada avatar, *🎙️ Comprobar voz*.
   - ⚖️ **Límites**: vídeos a la vez (2 por defecto) y créditos de Flow al día (5.000).
   - 📱 **Avisos** (opcional): app ntfy en el móvil.
   - ☁️ **Google Drive** (opcional): la carpeta de Drive para ordenador.
   - 🩺 **Estado del sistema** → *Comprobar*: todo en verde.

La foto del bote de Salvora se baja sola de Amazon la primera vez (`product\salvora_bottle.jpg`). Si prefieres la tuya, ponla con ese nombre.

## Uso diario

1. **＋ Nuevo vídeo**:
   - avatar;
   - link del reel (IG o FB);
   - 🚀 Crecimiento ("Comment YES" + seguir) o 💰 Venta (bote 20+ s en pantalla y "Search Salvora on Amazon" dos veces);
   - el modo:
     - **✋ Lo reviso yo**: para una vez (guion + imágenes) y al final para tu OK;
     - **🚀 Todo directo**: sin paradas; solo te avisa si la revisión automática sale en rojo.
2. Notas para el director (opcional): "cambia la bebida por un matcha", "hook más corto"…
3. En la parada, cambia frases o imágenes y pulsa **✓ OK guion + imágenes**.
4. Al final: mira la lista ✅/❌, el tiempo por fase y el coste. Pulsa **✓ Aprobar y guardar**, o pide cambios en el 💬 chat (si basta con el montaje, no se gasta Flow).
5. **📅 Publicar**: el calendario de cada cuenta, en hora de su ciudad (2 al día la 1.ª semana, luego 3, luego 4-5, con 2 h entre posts). Tú los programas en IG/FB con la etiqueta de IA y pulsas ✓ Publicado.
6. **💡 Ideas** y **📈 Resultados** van por avatar: cada cuenta vigila su nicho y aprende solo de sus propios virales (50k+).
7. **🌙 Piloto automático** (⚙️ Ajustes → cada avatar): busca ideas a la hora que elijas y pone en cola los vídeos del día siguiente según la rampa de la cuenta.

Dos avatares trabajan a la vez, cada uno en su Chrome. Dos vídeos del mismo avatar van en cola.

## Añadir un avatar

Copia `avatars\emily` a `avatars\<nombre>` y pon su ficha (`sheet.jpg`) y su set (`sets\…`). En ⚙️ Ajustes → ✎ Editar kit, cambia:
- nombre, aspecto, ropa, set y ciudad;
- voz de ElevenLabs (`voice.elevenVoiceId`);
- cuentas;
- `chromePort` (un puerto libre, p. ej. 9225);
- horas de publicar.

Reinicia `abrir.bat` y entra en su Chrome con `iniciar-sesion.bat`.

## Actualizar

Cierra la ventana negra, sustituye los archivos por los nuevos y no borres estas carpetas:
- `memory` (ajustes, clave y lo aprendido);
- `chrome-profile-*` (sesiones);
- `jobs`;
- `avatars` (si editaste kits).
