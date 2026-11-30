// The Radar app's flight card: what the ADS-B feed does not say about the
// plane shown (route, airline, model, owner) and its photo.
//
// The radar's PC agent looks it up (pc-agent/td_radar.py: adsbdb.com, and the
// photo from planespotters.net or airport-data.com, resized there) when the
// card opens, with the signed command "flight:<hex>:<callsign>:<have photo>:<reg>":
//
//   POST /api/pc/flights/info    {"pc_id", "hex", "airline", "model", "owner",
//                                 "from": [iata, city], "to": [iata, city],
//                                 "photo": 1 (one follows) / 0, "by": credit}
//   POST /api/pc/flights/photo   ?pc_id=&hex=&by=  multipart, a baseline JPEG
//   POST /api/pc/flights/logo    ?pc_id=&code=     multipart, the airline's logo
//                                (IATA code, LOGO_W x LOGO_H on white)
//
// The photos are kept on the microSD (SD_ROOT/vuelos/<hex>.jpg, its credit in
// <hex>.txt), so a plane seen before has its photo with no PC; the logos too
// (SD_ROOT/logos/<IATA>.jpg). Without an SD card they live only while the card
// is open.
#ifndef FLIGHT_INFO_H
#define FLIGHT_INFO_H

#include <Arduino.h>
#include <IPAddress.h>

namespace flightinfo {

constexpr int PHOTO_W = 224, PHOTO_H = 150;  // the card's photo box
constexpr int LOGO_W = 66, LOGO_H = 22;      // an airline's logo
constexpr size_t PHOTO_MAX = 96 * 1024;      // largest JPEG taken
constexpr uint32_t WAIT_MS = 10000;          // the agent's answer, at most

enum Photo : uint8_t { PHOTO_NONE = 0, PHOTO_WAIT = 1, PHOTO_OK = 2 };

struct Info {
  char hex[7];
  char call[10];
  char airline[40];
  char model[40];   // "Airbus A330 302"
  char owner[40];   // registered owner, when it is not the airline
  char from[5], to[5];          // IATA (or ICAO) codes
  char fromCity[32], toCity[32];
  char by[48];      // the photo's credit
  char logo[4];     // the airline's IATA code, for its logo ("" = none)
  uint8_t photo;    // Photo
  bool asked;       // the PC agent was asked
  bool got;         // ...and answered
  uint32_t askedAt;
  uint32_t seq;     // bumps on every change
};

// The card opens for this plane: its SD photo if any, and the PC agent asked.
void open(const char* hex, const char* call, const char* reg);
// The card closed: the photo's memory goes.
void close();
const Info& info();
// Asked and no answer within WAIT_MS.
bool timedOut();
// While the card is open: sends the request again after a passing refusal.
void tick();
// The agent's answer to the request (the deck's command results).
void askResult(bool ok);
// The photo decoded to RGB565, at most PHOTO_W x PHOTO_H; nullptr when none.
const uint16_t* photo(int& w, int& h);
// The airline's logo, RGB565, at most LOGO_W x LOGO_H; nullptr when none.
const uint16_t* logo(int& w, int& h);

// The PC agent's answers (web server).
bool applyInfo(const String& json, IPAddress from, String& err);
bool photoBegin(const String& pcId, const String& hex, const String& by, IPAddress from, String& err);
// The same upload for a logo (code instead of hex, no credit).
bool logoBegin(const String& pcId, const String& code, IPAddress from, String& err);
void photoWrite(const uint8_t* data, size_t len);
bool photoEnd(String& err);
void photoAbort();

}  // namespace flightinfo

#endif  // FLIGHT_INFO_H
