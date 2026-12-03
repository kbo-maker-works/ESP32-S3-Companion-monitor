# Roadmap: radar al nivel de FlightScnr

Ideas sacadas de [FlightScnr](https://github.com/yashmulgaonkar/FlightScnr), del mismo autor que [FlightScnr_Pi](https://github.com/yashmulgaonkar/FlightScnr_Pi). Evaluación hecha el 2026-11-30.

## Licencia

- Las ideas, las funciones y las APIs públicas que usa se pueden usar libremente. Lo que escribamos es nuestro, bajo la MIT del repo.
- Lo único que no se trae tal cual es material suyo, porque es **CC BY-NC-SA 4.0**:
  - código;
  - imágenes, iconos y capturas;
  - tablas generadas.
- Su código tampoco encajaría:
  - FlightScnr_Pi está escrito en Python y pygame.
  - FlightScnr (ESP32) pinta con Arduino_GFX en pantallas redondas, y aquí usamos LVGL.

## Punto de partida

Ya tenemos:

- `src/apps/app_radar.cpp` y `src/services/flight_service.cpp`.
- adsb.lol con respaldo en adsb.fi cuando da 429.
- `src/widgets/widget_radar.cpp`.
- Un disco de 241 px con barrido y fósforo.
- Una lista lateral de 5 vuelos, filtro y radio de 10 a 100 km.

## Fases

Cada fase se puede flashear por separado. El avance se marca en [Progreso](#progreso).

### 1. Datos y alertas (≈1 sesión, coste bajo) — hecha el 2026-11-30

- El agente del PC (`pc-agent/td_radar.py`) hace las consultas:
  - El deck se lo pide con el comando firmado `radar:<lat>:<lon>:<km>` mientras el radar está en pantalla, y lo renueva cada 20 s.
  - El agente consulta cada 12 s y manda los aviones ya procesados a `POST /api/pc/flights`.
  - Si no llega nada en 30 s (PC apagado, o un agente sin `td_radar`), el deck vuelve a consultar por su cuenta.
  - El pie del radar pone "· PC" cuando los datos vienen del agente.

- Leer más campos del mismo JSON (readsb v2) y guardarlos en `flights::Plane`:
  - `squawk`;
  - `dbFlags` (bit0 = militar);
  - `baro_rate` / `geom_rate`;
  - `r` (matrícula);
  - `category`.
- Emergencias: squawk 7700, 7600 o 7500. El pitido de alerta es opcional.
- Subida y bajada según la velocidad vertical.
- Puntos en el borde del disco para el tráfico fuera del radio, colocados en su rumbo.

### 2. Ficha del vuelo al tocarlo (≈1–2 sesiones, coste medio) — hecha el 2026-11-30

Cómo quedó:

- **Apertura:** se toca otra vez el avión seleccionado, en el disco, en su fila o en sus detalles. La ficha tapa la app y se cierra con un toque.
- **Contenido:**
  - foto y crédito;
  - aerolínea;
  - ruta (IATA y ciudades);
  - modelo, matrícula y propietario;
  - en vivo: altitud, velocidad vertical, velocidad y distancia.
- **Consulta del agente:** el deck manda `flight:<hex>:<callsign>:<tiene foto>`. El agente consulta adsbdb dos veces: `/v0/aircraft/<hex>` para el modelo y el propietario, y `/v0/callsign/<call>` para la ruta y la aerolínea. Guarda la caché en `~/.touchdeck/radar_cache.json`: la ruta 6 h y el avión 30 días.
- **Foto:**
  - Sale de planespotters si `~/.touchdeck/radar.json` tiene `"contact"`, porque su API exige un contacto en el User-Agent. Si no, sale la de airport-data.com que enlaza adsbdb.
  - El agente la recorta con `sips` (o Pillow) a 224×150 y la sube a `POST /api/pc/flights/photo`.
  - El deck la guarda en `/companion/vuelos/<hex>.jpg`, con el crédito en `.txt`. La siguiente vez sale aunque no haya PC.
- **Pendiente:** limpiar `/companion/vuelos` cuando crezca. Cada foto ocupa unos 20 KB.
- **Prueba a distancia:** `POST /api/deck/tap?radar=<n>` abre la ficha del avión n-ésimo, y `?radar=-1` la cierra.

Plan original:

- La ficha muestra callsign, aerolínea, ruta, modelo, altitud, velocidad y matrícula.
- Ruta: `https://api.adsbdb.com/v0/callsign/<CALLSIGN>`, gratis y sin clave. Se guarda en caché en la SD.
- Foto: `https://api.planespotters.net/pub/photos/hex/<HEX>`.
  - Hay que mostrar **obligatoriamente** el crédito del fotógrafo.
  - El JPEG se decodifica igual que los fondos.
- Nombre del modelo a partir del código ICAO, con una tabla propia generada desde una fuente pública.
- Candidato para el pc-agent más adelante: resolver la ruta y redimensionar la foto en el PC, para que el ESP32 solo pinte.

### 3. Mapa de fondo (≈1–2 sesiones, coste medio) — hecha el 2026-11-30

Cómo quedó:

- **Lo genera el agente,** no el portal (`pc-agent/td_radar_map.py`):
  - Usa las teselas de Esri World Dark Gray Base, sin etiquetas y sin clave. CARTO ya devuelve "API KEY REQUIRED" si no tiene clave.
  - Las cose y las recorta al disco con la escala exacta de los aviones (`(R - 6) / km` px por km).
  - Las colorea como una carta nocturna: agua azul acero, tierra pizarra, ciudades algo más claras y carreteras gris azulado. Cada nivel de gris de Esri tiene su color asignado. El tinte verde de la primera versión se quitó (2026-11-30) porque todo se fundía en el mismo color.
  - Lo guarda como JPEG baseline de 241×241, de unos 15 KB, en 1,5 s.
- **Cómo lo pide el deck:** con `radarmap:<key>:<lat>:<lon>:<side>:<px/km>`, solo cuando su SD no tiene ya ese mapa. La clave depende del sitio, el radio y el disco. El agente lo sube a `POST /api/pc/flights/map`.
- **Dónde se guarda:** en `/companion/mapas/<key>.jpg`. Tras reiniciar, el radar lo carga de la SD sin pedir nada.
- **Atribución:** "Esri · OpenStreetMap" en el borde inferior del disco.
- **El widget también (2026-12-01):** pide el mapa de su tamaño (desde 96 px) y lo pinta igual que la app. Como el widget suelta sus buffers mientras la app está abierta, comparten el módulo `radar_map` sin pisarse. Al reducir mucho (un widget pequeño o un radio grande), el agente da peso a la carretera que cruza cada píxel para que no desaparezca al promediar.

Plan original:

- El portal genera en el navegador un JPEG del tamaño del disco con teselas CARTO alrededor de la posición: estilo oscuro sin etiquetas, con ajustes de contraste y lavado.
- Se guarda en `/companion/mapa/`. El radar solo lo pinta debajo del canvas.
- Hay que regenerarlo al cambiar de ciudad o de radio.
- CARTO pide una clave gratuita.

### 4. Siluetas y etiquetas (≈2 sesiones, coste medio-alto) — hecha el 2026-11-30

Cómo quedó:

- **Disco:** 265 px, con radio de 128 px, a toda la altura de la app.
- **Esquinas del cuadrado:**
  - arriba a la izquierda, la leyenda;
  - abajo a la derecha, el radio (se toca para cambiarlo) y "PC" debajo cuando los datos vienen del agente;
  - abajo a la izquierda, la atribución del mapa "Esri / OSM". No se puede poner nada tocable en el lado izquierdo: la franja de 28 px del gesto de volver (`APP_EDGE_W`) se queda con esos toques.
  - Para comprobar qué recibe un toque: `POST /api/deck/tap?radar=hit&x=&y=`, con coordenadas de pantalla.
- **Siluetas:** fuselaje, alas en flecha y cola, giradas según el rumbo. Si el avión está en tierra o no tiene rumbo, sale como cuadrado.
- **Etiquetas:**
  - Hasta 8, con el callsign y la altitud en cientos de pies, más una flecha si sube o baja.
  - Prioridad: el seleccionado, luego las emergencias y después los más cercanos.
  - Cada una prueba primero su hueco anterior y después los otros tres alrededor del avión. Se queda con el primero que no se sale del disco ni pisa otra etiqueta u otro avión.
  - Se dibujan con el texto de LVGL en el `DRAW_POST` del canvas.
- **Mapa:** se hace desde zoom 10 como mínimo. Por debajo, Esri trae nombres de regiones impresos, como "COMMUNITY OF MADRID". La clave del mapa pasa a `v2` para que se regeneren.
- **Reintentos:** un rechazo puntual del agente (un nonce caducado tras reiniciarlo) ya no deja el radar sin agente ni sin mapa durante 5 minutos. Se reintenta en unos segundos.

Plan original:

- Disco a toda la altura (unos 300 px) y lista lateral más estrecha.
- Etiquetas sobre el disco que no se pisan y no saltan en cada refresco:
  - colocación voraz por prioridad, más unas pasadas de relajación;
  - cada etiqueta recuerda su hueco y solo se mueve si otra la supera con claridad.

### Extras

- **Logos (hecho el 2026-11-30):**
  - El agente baja el logo de pics.avs.io por código IATA, sin clave. El código lo da adsbdb, por la ruta o por el prefijo del callsign.
  - Lo aplana sobre blanco con `sips`, lo deja en 66×22 y lo guarda en `~/.touchdeck/logos/`. Recuerda los códigos que no tienen logo con un `.none`.
  - Lo sube con cada ficha a `POST /api/pc/flights/logo`. Ocupa unos 2 KB.
  - El deck lo guarda en `/companion/logos/<IATA>.jpg` y lo pinta delante del nombre de la aerolínea.

- Logos de aerolínea: en la SD o bajados bajo demanda, no en la flash.
- Pasar al reloj cuando el radar está vacío. Va con el salvapantallas de reloj pendiente.

## Descartado


- Barcos (AIS).
- Audio ATC.
- Terremotos e incendios.
- FR24 y FlightAware (de pago).
- Tomorrow.io.
- Su OTA.

## Progreso

### 1. Datos y alertas
- [x] adsb.fi de respaldo
- [x] El agente del PC consulta y el deck pinta
- [x] Leer squawk, militar, vel. vertical, matrícula
- [x] Color militar y emergencia
- [x] Subida y bajada
- [x] Puntos en el borde fuera de rango

### 2. Ficha del vuelo
- [x] Ficha al tocar punto o fila
- [x] Ruta con adsbdb y caché en el PC
- [x] Foto con crédito, guardada en la SD
- [x] Modelo desde adsbdb (sin tabla)
- [x] Contacto para planespotters

### 3. Mapa de fondo
- [x] El agente genera el mapa (Esri)
- [x] Radar pinta el mapa bajo el disco
- [x] Nuevo mapa al cambiar ciudad o radio
- [x] Mapa también en el widget

### 4. Siluetas y etiquetas
- [x] Disco a toda la altura
- [x] Siluetas giradas por rumbo
- [x] Etiquetas sin solaparse

### Extras
- [x] Logos de aerolínea en la SD
- [ ] Reloj cuando no hay tráfico
