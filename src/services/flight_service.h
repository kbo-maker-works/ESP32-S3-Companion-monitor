// Air traffic around the companion's location (companion_settings), from the
// free ADS-B APIs of adsb.lol and adsb.fi (no key, same readsb v2 JSON).
//
// Two ways in, the PC first:
//  - The radar's PC agent (pc-agent/td_radar.py) fetches and parses it and
//    pushes the planes ready to draw (POST /api/pc/flights). While the radar
//    is open the deck asks it every ASK_MS with the signed command
//    "radar:<lat>:<lon>:<km>" (tick()), and it pushes every REFRESH_MS.
//  - Without a fresh push (no PC, an agent without td_radar, the PC asleep)
//    the deck fetches it itself, in its own FreeRTOS task on core 0 so the UI
//    never blocks on it.
// Either way it only runs while the radar is shown (setActive) and WiFi is up.
// The request covers RIM_FACTOR times the radius: what lies past the radius
// comes back as rim planes, drawn on the disc's edge.
#ifndef FLIGHT_SERVICE_H
#define FLIGHT_SERVICE_H

#include <Arduino.h>
#include <IPAddress.h>

namespace flights {

constexpr int MAX = 30;  // what the radar gets (already filtered)
constexpr int ALL = 80;  // kept from each response, before filtering
constexpr int RIM = 16;  // nearest planes past the radius (any filter)
constexpr float RIM_FACTOR = 1.5f;
constexpr uint32_t REFRESH_MS = 12000;
constexpr uint32_t ASK_MS = 20000;       // the PC agent's request, renewed this often
constexpr uint32_t PC_FRESH_MS = 30000;  // a push this old still stands in for the deck's own fetch
constexpr int16_t VRATE_UNKNOWN = INT16_MIN;

enum Kind : uint8_t { COMMERCIAL = 0, MILITARY = 1, CARGO = 2 };
enum Ground : uint8_t { AIRBORNE = 0, ON_GROUND = 1, BOTH = 2 };
enum class State : uint8_t { Idle, Loading, Ok, NoNet, Error };

struct Plane {
  char call[10];   // callsign (or registration / hex when it sends none)
  char type[6];    // ICAO type (B738, A320...)
  float distKm;    // distance from the centre
  float bearing;   // from the centre, degrees (0 = north)
  int32_t altFt;   // barometric altitude in feet (-1 = "ground", -2 = unknown)
  int16_t gsKt;    // ground speed, knots
  int16_t track;   // heading over ground, degrees (-1 = unknown)
  int16_t vrate;   // vertical rate, ft/min (baro_rate, else geom_rate); VRATE_UNKNOWN
  uint16_t squawk; // transponder code as its 4 digits read in decimal (7700); 0 = none
  char reg[9];     // registration (EC-MKL), "" = unknown
  char hex[7];     // ICAO 24-bit address (6 hex digits), "" = unknown
  uint8_t kind;    // Kind
  bool ground;     // on the ground: alt_baro "ground", or < 40 kt and < 500 ft
};

// 7500 hijack, 7600 radio failure, 7700 emergency.
inline bool emergency(const Plane& p) { return p.squawk == 7500 || p.squawk == 7600 || p.squawk == 7700; }
const char* emergencyName(uint16_t squawk);  // "EMERGENCY", "RADIO FAILURE", "HIJACK", ""
// Climbing (+1), descending (-1) or level / unknown (0): over 300 ft/min.
inline int climb(const Plane& p) {
  return p.vrate == VRATE_UNKNOWN || abs(p.vrate) < 300 ? 0 : (p.vrate > 0 ? 1 : -1);
}

struct Snapshot {
  Plane planes[MAX];
  int count = 0;
  State state = State::Idle;
  uint32_t seq = 0;  // changes with every new response or filter change
  int total = 0;     // planes in the radius, unfiltered
  uint32_t at = 0;   // millis() of the last good response
  int httpCode = 0;
  Plane rim[RIM];    // past the radius, nearest first (distKm > radius)
  int rimCount = 0;
  bool viaPc = false;  // the latest data came from the PC agent
};

void begin();
// Who wants the data: the app while open, the widgets while one is on screen.
enum Holder : uint8_t { HOLD_APP = 1, HOLD_WIDGET = 2 };
// The radar turns it on when it opens and off when it closes (a widget with
// HOLD_WIDGET); it fetches while anyone holds it.
void setActive(bool on, uint8_t who = HOLD_APP);
// Fetch again as soon as possible (radius changed).
void refreshSoon();
// The latest data, filtered (Ground) and cut to the MAX nearest.
void snapshot(Snapshot& out, uint8_t filter);

// From the main loop: asks the radar's PC agent for the data while it is shown.
void tick();
// The answer to that request (the deck's command results): an agent without
// td_radar is not asked again for a while; a passing refusal (a stale nonce
// after the agent restarted) is retried in a few seconds.
void askResult(bool ok, const String& msg);
// A push from the PC agent (POST /api/pc/flights). Only from a PC the deck
// knows, at its metrics' address, for the current place and radius.
bool applyPush(const String& json, IPAddress from, String& err);

}  // namespace flights

#endif  // FLIGHT_SERVICE_H
