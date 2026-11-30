# Cyber Pet 👀✨

Una cibermascota para Android con unos **ojos muy monos** y un cerebro **Qwen**
que funciona 100% en local en el móvil, usando el mismo motor que
[PocketPal AI](https://github.com/a-ghorbani/pocketpal-ai):
[`llama.rn`](https://github.com/mybigday/llama.rn) (llama.cpp para React Native).

## Qué hace

- **Ojos animados**: parpadean (a veces doble), miran a su alrededor, respiran,
  dan saltitos mientras hablan y tienen 8 emociones:
  neutral, feliz (^^ con coloretes), triste, sorpresa, amor (ojos de corazón),
  sueño, enfado y pensando.
- **Habla con Qwen en local**: escribes y Pixi responde en español. El modelo
  elige su emoción empezando cada respuesta con una etiqueta (`[feliz]`,
  `[amor]`…) que la app convierte en la expresión de los ojos.
- **Tócale los ojos** y reacciona (sorpresa → feliz/amor).
- **Se duerme** si no le haces caso durante 1 minuto.
- Descarga del modelo desde Hugging Face dentro de la app (una sola vez):
  - Qwen3 0.6B (Q8_0, ~640 MB) — rápido
  - Qwen3 1.7B (Q4_K_M, ~1.1 GB) — más listo

## Estructura

| Archivo | Qué es |
| --- | --- |
| `App.tsx` | Pantallas: elegir/descargar modelo, despertar, y la mascota con chat |
| `src/Eyes.tsx` | Los ojos y todas sus animaciones |
| `src/brain.ts` | Descarga, carga de Qwen con `llama.rn`, prompt de personalidad y emociones |

## Compilar

Requisitos: Node 22+, JDK 17, Android SDK.

```sh
npm install          # llama.rn descarga sus librerías nativas aquí
npm run android      # con un móvil conectado (arm64) o emulador x86_64
```

APK de release (firmado con la clave debug):

```sh
cd android && ./gradlew assembleRelease
# android/app/build/outputs/apk/release/app-release.apk
```

Cada push también compila el APK en GitHub Actions (pestaña *Actions* →
artefacto `cyber-pet-apk`).

## Personalizar

- Nombre de la mascota: `PET_NAME` en `App.tsx`.
- Personalidad: `systemPrompt` en `src/brain.ts`.
- Colores por emoción: `PALETTE` en `src/Eyes.tsx`.
- Otros modelos GGUF: añade entradas a `MODELS` en `src/brain.ts`.
