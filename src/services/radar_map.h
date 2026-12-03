// The Radar app's map background: a picture of the disc (the area around the
// companion's place, at the radar's scale, already coloured as a night chart)
// made by the radar's PC agent (pc-agent/td_radar_map.py) and only drawn here.
//
// The app (or the radar widget) wants the map for its disc (side, scale); this loads it from the
// microSD (SD_ROOT/mapas/<key>.jpg, key = place + radius + disc) or asks the
// agent with the signed command "radarmap:<key>:<lat>:<lon>:<side>:<px per km>",
// which answers with the JPEG:
//
//   POST /api/pc/flights/map?pc_id=&key=   multipart, a baseline JPEG
//
// A new place or radius makes a new key: the old pictures stay on the card.
#ifndef RADAR_MAP_H
#define RADAR_MAP_H

#include <Arduino.h>
#include <IPAddress.h>

namespace radarmap {

constexpr size_t JPEG_MAX = 96 * 1024;
constexpr uint32_t RETRY_MS = 5 * 60 * 1000;  // asks the agent again after this

// The disc the app draws: side x side pixels around the place, px_per_km.
// Loads or asks for its map (nothing when it already has it).
void want(int side, float pxPerKm);
// The app closed: the picture's memory goes.
void drop();
// From the loop: asks again when the PC shows up later.
void tick();
// The agent's answer to the request: a passing refusal is retried soon.
void askResult(bool ok);
// side x side RGB888, row by row; nullptr while there is none.
const uint8_t* rgb();
// The map held now is for this disc (the radar widget shares the module with
// the app: one map at a time, the app's while it is open).
bool matches(int side, float pxPerKm);
// Let go of the map if it is this disc's (a widget going away).
void release(int side, float pxPerKm);
// Bumps when the picture changes.
uint32_t seq();

// The agent's upload (web server).
bool uploadBegin(const String& pcId, const String& key, IPAddress from, String& err);
void uploadWrite(const uint8_t* data, size_t len);
bool uploadEnd(String& err);
void uploadAbort();

}  // namespace radarmap

#endif  // RADAR_MAP_H
