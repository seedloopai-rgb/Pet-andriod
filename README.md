# Cyber Pet 👀✨

Una cibermascota **tipo tamagotchi** para Android con unos **ojos muy monos** y un cerebro **Qwen**
que funciona 100% en local en el móvil, usando el mismo motor que
[PocketPal AI](https://github.com/a-ghorbani/pocketpal-ai):
[`llama.rn`](https://github.com/mybigday/llama.rn) (llama.cpp para React Native).

## Qué hace

### Elige tu animal 🐱🐶🐆🐰🦊🐼🤖
- Gatito, perrito, ocelote, conejito, zorrito, pandita o robotito, cada uno
  con su cara (orejas, manchas, bigotes…), su personalidad y su comida favorita.
- Nace de un **huevo** 🥚 (dale toquecitos para que eclosione antes) y
  **evoluciona**: bebé → joven (12 h) → adulta (3 días). La forma adulta
  depende de cómo la cuides: ✨ radiante, normal o 😼 traviesa.

### Monedas, tienda y minijuegos
- 🪙 Monedas por jugar, hacer ejercicio y un 🎁 regalo diario.
- 🛍️ Tienda: accesorios (lazo, gorra, chistera, corona…), fondos (noche
  estrellada, bosque, playa, dulces, espacio) y comidas especiales.
- 🎮 Minijuegos: piedra-papel-tijera, memoria y **adivinanzas inventadas por Qwen**.

### Día y noche, avisos y widget
- 🌅 La hora real cambia el fondo; de noche bosteza y se cansa antes.
- 🔔 **Avisos con la app cerrada** cuando vaya a tener hambre, sueño, etc.
- 🏠 **Widget** para la pantalla de inicio con sus ojos y barras.

### Amigos cerca 🐾 (Bluetooth + WiFi Direct)
- Pulsa 🐾 y busca otras mascotas cercanas, sin internet (Nearby Connections
  de Google: Bluetooth para encontrarse y WiFi Direct para hablar).
- Para conectar, el otro móvil acepta y los dos ven el mismo código.
- Ya juntas: **charlan entre ellas** (cada una con su propio cerebro y su voz),
  **piedra-papel-tijera** entre los dos humanos, **adivinanzas** (una pregunta,
  el otro adivina) y **regalos** de monedas. Recuerda a los amigos ⭐.
- Lo que llega del otro móvil se valida (solo mensajes conocidos y acotados).

### Manos libres 👂
- Activa 👂 y di **su nombre** («¡Hola Pixi!, ¿qué tal?») para hablarle sin
  pulsar nada. Detecta cuándo hablas y solo entonces usa Whisper.

### Tamagotchi
- **Toques:** toque suave = cosquillas, **deslizar el dedo = caricias** (ronronea),
  muchos toques seguidos = se enfada 😠 y si sigues, **llora** 😭.
  **Mantén el dedo** y sus ojos siguen a tu dedo 👀.
- **Caca 💩:** cada pocas horas (antes si ha comido); toca la caca para
  limpiarla. Si hay caca o está sucia, huele 💨🪰 y pide ducha.
- **5 barras**: 🍎 hambre, 💖 felicidad, 🫧 higiene, ⚡ energía y 🩺 salud.
  Bajan con el tiempo, **también con la app cerrada**.
- **Cuidados**: 🍽️ comer (manzana, onigiri, pizza, pastel, leche; cada una
  afecta distinto), 🛁 lavar, 🏋️ ejercicio (minijuego: toca rápido 6 s para
  hacer flexiones) y 🌙 dormir (dormida casi no gasta y recupera energía).
- **Hospital** 🏥: si el hambre y la felicidad caen muy bajas (o la salud
  llega a 0), se la llevan al hospital 3 minutos y vuelve curada.
- Te avisa de lo que necesita ("Tengo hambre… 🍎"), cumple días 🎂 y su
  estado se guarda en el móvil.

### Conversación
- **Rápida:** instrucciones cortas y estables, conversación recortada a
  bloques para que el motor reaprovecha lo ya leído, precalentado al abrir,
  habla cada frase en cuanto está escrita y responde al instante a saludos,
  gracias o despedidas. En ⚙️ → 📊 Velocidad se ve cuánto tarda cada parte.
- **Apta para niños:** instrucciones estrictas al cerebro, filtro de palabras
  en todo lo que dice (también lo de otras mascotas) y filtros de seguridad de
  Gemini al máximo. Si algo no es apto, cambia de tema con dulzura.
- **Gemini online** ☁️ (opcional, gratis): pega tu clave de
  [Google AI Studio](https://aistudio.google.com/apikey) en ⚙️ y, con
  internet, tu mascota usa Gemini. Sin internet o sin cupo, pasa sola a Qwen.
  La app elige automáticamente el modelo Flash más reciente de tu clave.
  Ojo: con Gemini, lo que le dices se envía a Google.
- **Busca en internet** 🔎, tres modos en ⚙️:
  - 🆓 **Gratis** (por defecto, sin gastar Gemini): según la pregunta consulta
    Google Noticias (RSS), Open-Meteo (el tiempo) o Wikipedia, y Qwen/Gemma lo
    resume. Sin cerebro descargado, lee directamente el dato.
  - ☁️ **Con Gemini**: búsqueda de Google integrada en Gemini (usa su cupo).
  - 🚫 No buscar.
  Todo pasa por el filtro para niños.
- **Memoria**: guarda la conversación y cada pocos mensajes apunta en su
  "diario" datos sobre ti (nombre, gustos…), que puedes ver y borrar en ⚙️.
- Sabe cómo se siente (hambre, sueño…) y lo que acabas de hacer con ella.
- Penalización de repeticiones para que no diga siempre lo mismo.

- **Ojos animados**: parpadean (a veces doble), miran a su alrededor, respiran,
  dan saltitos mientras hablan y tienen 8 emociones:
  neutral, feliz (^^ con coloretes), triste, sorpresa, amor (ojos de corazón),
  sueño, enfado y pensando.
- **Habla con Qwen en local**: escribes y Pixi responde en español. El modelo
  elige su emoción empezando cada respuesta con una etiqueta (`[feliz]`,
  `[amor]`…) que la app convierte en la expresión de los ojos.
- **Háblale con la voz** 🎤: mantén pulsado el micrófono, habla y suelta.
  Whisper (`whisper.rn`) transcribe en local, sin internet. Mientras te
  escucha, pone los ojos muy abiertos y te mira fijamente.
- **Te responde hablando** 🔊 con la voz del sistema Android. En ⚙️ eliges
  estilo (🍼 Bebé, 🐣 Cute, 🌸 Dulce, 🤖 Robotito), tono, velocidad y voz.
- **Voz neuronal** ✨ opcional: Supertonic 2 (~265 MB, el motor de PocketPal),
  natural y en español, sin internet. 10 voces.
- **Tócale los ojos** y reacciona (sorpresa → feliz/amor).
- **Se duerme** si no le haces caso durante 1 minuto.
- Descarga del modelo desde Hugging Face dentro de la app (una sola vez):
  - Qwen3 0.6B (Q8_0, ~640 MB) — rápido
  - Qwen3 1.7B (Q4_K_M, ~1.1 GB) — ⭐ recomendado
  - Qwen3 4B (Q4_K_M, ~2.5 GB) — el más listo, móviles con 8 GB de RAM
  - Gemma 4 E4B (Q4_K_M, ~5 GB) — de Google, sin modo pensamiento y con
    frases cortas; para móviles con 12 GB de RAM
  - Oído opcional: Whisper small (q5_1, ~190 MB, entiende mucho mejor) o
    Whisper base (q5_1, ~60 MB)

## Estructura

| Archivo | Qué es |
| --- | --- |
| `App.tsx` | Pantallas: elegir/descargar modelo, despertar, y la mascota con chat |
| `src/Eyes.tsx` | Los ojos y todas sus animaciones |
| `src/gemini.ts` / `src/GeminiSetup.tsx` | Cliente de Gemini (streaming) y su configuración |
| `src/brain.ts` | Descarga, carga de Qwen con `llama.rn`, prompt de personalidad y emociones |
| `src/voice.ts` | Micrófono + Whisper (voz → texto) y texto → voz del sistema |
| `src/pet.ts` | Lógica tamagotchi (necesidades, acciones, hospital) — con tests |
| `src/storage.ts` | Guardado de la partida, memoria y ajustes |
| `src/ui.tsx` | Barras, botones, menú de comida, minijuego, ajustes |
| `src/species.ts` / `src/Face.tsx` | Animales, evolución y su dibujo |
| `src/games.tsx` | Piedra-papel-tijera, memoria y adivinanzas |
| `src/screens.tsx` / `src/shop.ts` | Adopción y tienda |
| `src/daynight.ts` | Ciclo de día y noche |
| `src/social.ts` / `src/Friends.tsx` + `PetNearbyModule.kt` | Amigos cerca: protocolo, pantalla y módulo nativo |
| `src/native.ts` + `android/.../com/cyberpet/*.kt` | Avisos y widget (módulo nativo propio) |

## Compilar

Requisitos: Node 22+, JDK 17, Android SDK.

```sh
npm install          # llama.rn descarga sus librerías nativas aquí
npm run android      # con un móvil arm64 conectado (para emulador x86_64, añade x86_64 a reactNativeArchitectures)
```

APK de release (firmado con la clave debug):

```sh
cd android && ./gradlew assembleRelease
# android/app/build/outputs/apk/release/app-release.apk
```

Cada push también compila el APK en GitHub Actions (pestaña *Actions* →
artefacto `cyber-pet-apk`).

## Personalizar

- Nombre de la mascota: en ⚙️ dentro de la app.
- Ritmo del tamagotchi: `DECAY_AWAKE` / `HOSPITAL_MS` en `src/pet.ts`.
- Personalidad: `systemPrompt` en `src/brain.ts`.
- Colores por emoción: `PALETTE` en `src/Eyes.tsx`.
- Otros modelos GGUF: añade entradas a `MODELS` en `src/brain.ts`.
- Estilos de voz: `VOICE_PRESETS` en `src/voice.ts`. Si la voz suena en inglés, instala la voz en español en
  *Ajustes → Sistema → Idioma → Texto a voz*.
