# Roadmap: speaker, micrófono y pulsador para hablar

Planteado el 2026-12-10. Idea: poner al deck un speaker de verdad, un micrófono y un pulsador táctil para hablar, sin palabra de activación, y dictar a Claude desde el deck.

## Piezas (AliExpress)

| Pieza | Modelo | Precio aprox. |
|---|---|---|
| Speaker | Cavidad 35 × 20 × 3,5 mm, 8 Ω, salida lateral, con conector (2 uds) | 6,79 € |
| Micrófono | INMP441 en la plaquita redonda (la cápsula pone "441"), I2S, 3,3 V | 1,60 € / ud |
| Pulsador | TTP223 táctil capacitivo (placa roja), 3,3 V | céntimos, en pack |

Pendiente de comprobar al recibirlas:

- La potencia del speaker (el anuncio no la dice). Con 1 W, limitar el volumen máximo en el firmware.
- El conector del speaker frente al puerto de la placa (¿MX1.25 o PH2.0?).

## Montaje

- **Speaker por debajo, donde sale el glow:**
  - la salida en una zona sin LEDs o en un tramo de la misma abertura;
  - a 4–5 mm de la mesa como mínimo;
  - atornillado con goma o espuma, sellado contra la ranura.
  En la carcasa del usuario (que mantiene el glow), la salida va por un lateral.
- **Micrófono arriba, mirando al usuario:**
  - el INMP441 recoge el sonido por abajo: la cara de los pines va hacia la abertura;
  - agujero de 1–2 mm y junta de espuma alrededor;
  - sin soldar pines, solo cables;
  - lo más lejos posible del speaker, con un tabique interior si se puede.
- **Pulsador TTP223 arriba, junto al micro:**
  - pegado por dentro con cinta de doble cara: detecta el dedo a través de 1–2 mm de pared, sin agujero;
  - marcar el sitio con un relieve o un icono impreso;
  - puentes A y B sin soldar (pulsador momentáneo, salida alta al tocar).
- **Patas de goma** en la carcasa, para que no le lleguen al micro las vibraciones de la mesa.

## Conexión

El speaker ya funciona: NS4168 en I2S0 (`src/hardware/audio.cpp`), BCLK GPIO 42, WS GPIO 2, DOUT GPIO 41.

El micro va en dúplex en el mismo I2S0 (un micro PDM no sirve: en el S3 solo va en I2S0, que ya ocupa el speaker):

| INMP441 | Placa |
|---|---|
| SCK | GPIO 42 (compartido) |
| WS | GPIO 2 (compartido) |
| SD | GPIO libre, **por decidir** |
| L/R | GND (canal izquierdo) |
| VDD / GND | 3,3 V / GND |

El TTP223 necesita otro GPIO libre (entrada, I/O). Son **dos GPIO** en total. El 44 ya lo usa la tira LED. Hay que mirarlo en los conectores de la placa y en el pinout de Guition.

Si faltan pines, alternativa sin hardware: mantener pulsado un tile o el widget de la mascota en la pantalla mientras se habla.

## Fases

El avance se marca en [Progreso](#progreso).

### 1. Hardware

- Comprar y montar el speaker, el micro y el TTP223 en las dos carcasas.
- Elegir los dos GPIO libres.
- Ajustar el volumen por defecto según dónde distorsione cada speaker.

### 2. Micrófono en el deck

- I2S0 en dúplex: un canal RX con el SD del INMP441, conservando el TX del speaker.
- **Grabar mientras se mantiene el pulsador:** 16 kHz, mono, 16 bits, en PSRAM, con un tope de segundos.
- **Mientras graba:**
  - el speaker se silencia y no suena ningún aviso;
  - se ve en pantalla y en el LED que el deck escucha.
- **Al soltar,** se manda el audio al agente del PC (POST multipart, como las fotos del radar). El ESP32 solo graba y envía.

### 3. Transcripción en el agente

- Un módulo `pc-agent/td_voice.py` que recibe el audio y lo transcribe.
- **Motor por decidir:** Whisper en local (whisper.cpp o faster-whisper; gratis y privado, aunque en el Mac tarda algo más) o un servicio en la nube.
- **Idioma:** español, con la opción de cambiarlo en el portal del agente.

### 4. Dictado a Claude

- **Destino del texto, por decidir:**
  - pegarlo en la sesión de Claude Code activa;
  - mandarlo como respuesta a una pregunta pendiente del deck (AskUserQuestion);
  - o un comando del agente.
- Confirmación en el deck: se ve el texto transcrito antes de enviarlo, para cancelarlo si salió mal.

### 5. Extras (opcional)

- Comandos de voz sencillos sin Claude: "abre el radar", "volumen arriba".
- Detectar presencia por sonido para despertar el deck.
- Audio ATC en el radar (ya estaba apuntado en `roadmap-radar.md`).

## Progreso

### Hardware
- [ ] Piezas compradas (speaker 35 × 20, INMP441, TTP223)
- [ ] Potencia y conector del speaker comprobados
- [ ] Dos GPIO libres elegidos (SD del micro y pulsador)
- [ ] Montado en la carcasa del usuario (speaker en el lateral, micro y pulsador arriba)
- [ ] Montado en la otra carcasa (speaker abajo en el glow)
- [ ] Volumen por defecto ajustado

### Firmware
- [ ] I2S0 en dúplex con el micro
- [ ] Grabación con el pulsador, speaker silenciado mientras graba
- [ ] Aviso en pantalla y en el LED de que está escuchando
- [ ] Envío del audio al agente

### Agente
- [ ] `td_voice.py`: recibir y transcribir (motor elegido)
- [ ] Destino del texto elegido y hecho
- [ ] Confirmación del texto en el deck antes de enviar
