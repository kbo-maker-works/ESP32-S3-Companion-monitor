# Roadmap: decks para la oficina y Home Assistant

Planteado el 2026-12-04. Unos compañeros quieren su propio deck. La idea es darles el hardware y que el software lo lleven ellos: un fork del repo o PRs a este para las features que sirvan a todos.

## Modelo

- **Hardware:** se entrega montado y flasheado con la última `main`, "tal cual", sin configuración ni soporte. Precio de kit: material + montaje + margen pequeño, unos 90–110 €. Ninguno tiene impresora 3D, así que la carcasa va impresa.
- **Software:**
  - Lo que sirva a todos (apps, widgets, arreglos) → PR a este repo, con revisión antes de mergear.
  - Lo que solo sea de su casa o de su empresa (su Home Assistant, sus cacharros, herramientas internas) → en su fork, siguiendo `main` de vez en cuando.
- **Cada uno se habilita lo suyo:** Home Assistant, sensores y demás los configuran ellos. El deck por defecto no trae nada de nadie.

## Fases

El avance se marca en [Progreso](#progreso).

### 1. Repo listo para que otros contribuyan

- **Proteger `main`** en GitHub: cambios solo por PR con aprobación, sin push directo ni force-push.
- **CI en GitHub Actions:**
  - `pio run` del firmware;
  - `npm run build` del portal del agente (`pc-agent/portal`);
  - una comprobación del Python del agente.
  Una PR que no compila no se revisa.
- **`CONTRIBUTING.md`:**
  - montar el entorno: PlatformIO pioarduino y el venv del agente;
  - flashear por OTA (`/ota/upload` con `X-MD5`);
  - deck frente a agente: lo pesado (APIs, credenciales, procesar datos) va en el agente y el deck solo pinta;
  - los hooks de banco para probar sin tocar la pantalla: `POST /api/deck/tap`, `/api/deck/swipe` y `GET /screen.bmp`.
- **Plantillas de issue y de PR:**
  - feature: qué quiero ver y en qué app;
  - PR: captura del deck y qué se ha probado.

### 2. Un deck genérico, sin nada mío

- Repasar que el código y la documentación no lleven datos personales:
  - valores por defecto con mi ubicación;
  - IPs y nombres de mis PCs (MORDOR, el Mac);
  - ejemplos con mis cuentas.
  Tokens, `work.json`, `radar.json` y los ids de PC ya viven fuera del repo.
- Lo que depende de mi configuración aparece solo si se configura:
  - las impresoras Bambu (ya es así);
  - el radar: si no hay ubicación, no se muestra;
  - Work (GitLab/Jira) y las cuotas de IA.
- **Servicios con condiciones de uso**, desactivados por defecto y activables por cada uno asumiendo sus condiciones:
  - los mapas de Esri del radar (el uso comercial pide cuenta de ArcGIS);
  - las fotos de planespotters (API no comercial, con crédito).
  adsb.lol, adsbdb e iconos MDI y Material son abiertos. Hay que revisar la licencia del pack Reicon antes de redistribuirlo.

### 3. Guía de integraciones

Un apartado en `CONTRIBUTING.md` con los dos caminos para conectar cosas nuevas:

- **Sin código: tiles HTTP desde el portal del deck.** Los tiles de acción llaman a cualquier URL y los de sensor leen un valor. Ambos admiten cabeceras (`"headers"`, p. ej. `Authorization: Bearer …`).
- **Con código: un módulo del agente** `pc-agent/td_<algo>.py`.
  - Cuándo: hace falta guardar credenciales, procesar datos o consultar a menudo.
  - Cómo: el agente empuja JSON a `POST /api/pc/<algo>`, y el deck lo pinta en un widget o en una app.
  - Referencias: Work (`td_work.py`), Stocks (`td_stocks.py`) y el radar (`td_radar.py`).
  - Qué hay que tocar:
    - en el agente: el registro de comandos firmados y el push;
    - en el deck: el servicio `src/services/`, la ruta en `web_server.cpp` y la app o el widget.

### 4. Home Assistant

TouchDeck (Keralots/TouchDeck @8a48fa5) traía Home Assistant integrado. Se quitó en `ca9c055` ("Base nueva: TouchDeck sin Home Assistant"), así que el código de referencia está en el repo original, con licencia MIT.

**Nivel 1, ya funciona hoy y sin fork.** Un token de larga duración de su Home Assistant en las cabeceras de un tile:

- acciones: `POST http://<ha>:8123/api/services/<dominio>/<servicio>` con `{"entity_id": "light.salon"}` (luces, escenas, scripts);
- sensores: `GET http://<ha>:8123/api/states/sensor.<x>`, leyendo `state`.

Falta documentarlo con ejemplos en la guía de integraciones.

**Nivel 2, integración completa (para su fork, o como PR desactivada por defecto).** Portar de TouchDeck lo que quitó `ca9c055`:

- cliente WebSocket de HA con estado en vivo, sin consultar cada X segundos;
- entidades en tiles: toggles, sliders, sensores con historial;
- llamadas a servicios desde los tiles;
- condiciones de página y de tile por entidad, como las de "PC online" ("solo si la puerta está abierta"…);
- LED y presencia ligados a HA;
- MQTT discovery: el deck como dispositivo en HA.

Decisiones para el port:

- **Activación:** desactivado por defecto; se activa en el portal con URL y token, y si no está configurado no ocupa nada.
- **Arquitectura, por decidir:** en el deck, como en TouchDeck (un WebSocket abierto, que funciona sin PC), o en el agente (más ligero para el ESP32, pero depende del PC encendido). Para un deck de casa tiene más sentido en el deck.
- **Base de código:** encajarlo en lo que hay ahora (apps, widgets, condiciones `when` de página y tile, editor del portal), no restaurar los ficheros de TouchDeck tal cual.
- **Issue:** abrir una, "Home Assistant: integración completa (portar de TouchDeck)", con este plan, para el primero que se anime.

## Progreso

### Repo para contribuir
- [ ] Proteger `main` (solo PRs con aprobación)
- [ ] CI: firmware, portal y agente
- [ ] `CONTRIBUTING.md` (entorno, OTA, deck frente a agente, hooks de banco)
- [ ] Plantillas de issue y de PR

### Deck genérico
- [ ] Repaso de datos personales en código y documentación
- [ ] Radar, Work y cuotas de IA solo si se configuran
- [ ] Esri y planespotters desactivados por defecto
- [ ] Licencia del pack Reicon revisada

### Integraciones
- [ ] Guía: tiles HTTP con cabeceras y módulos del agente
- [ ] Ejemplos de Home Assistant con tiles HTTP (nivel 1)
- [ ] Issue "Home Assistant: integración completa (portar de TouchDeck)"
- [ ] Home Assistant nivel 2 (lo hacen ellos: fork o PR desactivada por defecto)
