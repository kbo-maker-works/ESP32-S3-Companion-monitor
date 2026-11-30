// See flight_info.h. Everything here runs in the loop task (the web server's
// handlers and the UI), so it needs no lock.
#include "services/flight_info.h"
#include "services/pc_metrics.h"
#include "services/deck_wall.h"
#include "hardware/deck_sd.h"
#include "core/psram_json.h"
#include <ArduinoJson.h>
#include <esp_heap_caps.h>
#include <src/libs/tjpgd/tjpgd.h>

namespace flightinfo {
namespace {

Info s_info = {};
char s_reg[9] = "";      // the card's plane's registration, for a resend
uint32_t s_retryAt = 0;  // resend the request then (0 = no)
uint8_t s_retries = 0;
uint16_t* s_px = nullptr;  // PHOTO_W x PHOTO_H, PSRAM
int s_w = 0, s_h = 0;
uint16_t* s_logo = nullptr;  // LOGO_W x LOGO_H, PSRAM
int s_lw = 0, s_lh = 0;

// The upload in progress
uint8_t* s_up = nullptr;
size_t s_upLen = 0;
bool s_upBad = false;
char s_upHex[7] = "", s_upBy[48] = "";
char s_upLogo[4] = "";  // the upload is this airline's logo, not a photo

const char* DIR = SD_ROOT "/vuelos";
const char* LOGOS = SD_ROOT "/logos";

bool validHex(const char* h) {
  const size_t n = strlen(h);
  if (n != 6) return false;
  for (size_t i = 0; i < n; i++)
    if (!isxdigit((unsigned char)h[i])) return false;
  return true;
}

String jpgPath(const char* hex) { return String(DIR) + "/" + hex + ".jpg"; }
String txtPath(const char* hex) { return String(DIR) + "/" + hex + ".txt"; }
String logoPath(const char* code) { return String(LOGOS) + "/" + code + ".jpg"; }

bool validCode(const char* c) {  // an IATA code: 2 letters or digits
  return strlen(c) == 2 && isalnum((unsigned char)c[0]) && isalnum((unsigned char)c[1]);
}

void changed() { s_info.seq++; }

// --- JPEG from memory --------------------------------------------------------
struct In {
  const uint8_t* data;
  size_t len, pos;
  uint16_t* px;
  int w, h;
};

size_t inRead(JDEC* jd, uint8_t* buf, size_t n) {
  In& in = *(In*)jd->device;
  n = std::min(n, in.len - in.pos);
  if (buf) memcpy(buf, in.data + in.pos, n);
  in.pos += n;
  return n;
}

int inWrite(JDEC* jd, void* bmp, JRECT* r) {
  In& in = *(In*)jd->device;
  const uint8_t* src = (const uint8_t*)bmp;
  for (int y = r->top; y <= r->bottom; y++)
    for (int x = r->left; x <= r->right; x++, src += 3)  // LVGL's tjpgd gives B, G, R
      if (x < in.w && y < in.h) in.px[y * in.w + x] = deck::wallDither565(src[2], src[1], src[0], x, y);
  return 1;
}

// Decodes into px (boxW x boxH, allocated on first use), scaled down (1/2,
// 1/4, 1/8) until it fits the box; w, h: what it fills.
bool decodeInto(const uint8_t* data, size_t len, uint16_t*& px, int boxW, int boxH, int& outW, int& outH) {
  if (len < 4 || data[0] != 0xFF || data[1] != 0xD8) return false;
  if (!px) px = (uint16_t*)heap_caps_malloc(boxW * boxH * 2, MALLOC_CAP_SPIRAM);
  void* work = heap_caps_malloc(4096, MALLOC_CAP_SPIRAM);
  if (!px || !work) {
    free(work);
    return false;
  }
  In in = {data, len, 0, px, 0, 0};
  JDEC jd;
  bool ok = jd_prepare(&jd, inRead, work, 4096, &in) == JDR_OK;
  if (ok) {
    uint8_t sc = 0;
    while (sc < 3 && (((jd.width + (1 << sc) - 1) >> sc) > boxW || ((jd.height + (1 << sc) - 1) >> sc) > boxH)) sc++;
    in.w = std::min(boxW, (int)((jd.width + (1 << sc) - 1) >> sc));
    in.h = std::min(boxH, (int)((jd.height + (1 << sc) - 1) >> sc));
    ok = jd_decomp(&jd, inWrite, sc) == JDR_OK;
  }
  free(work);
  outW = ok ? in.w : 0;
  outH = ok ? in.h : 0;
  return ok;
}

bool decode(const uint8_t* data, size_t len) { return decodeInto(data, len, s_px, PHOTO_W, PHOTO_H, s_w, s_h); }

// The SD's copy of an airline's logo, into s_logo.
bool loadLogo(const char* code) {
  if (!deck::wallOnSd()) return false;
  File f = deck::wallFs().open(logoPath(code), "r");
  if (!f) return false;
  const size_t n = f.size();
  uint8_t* buf = n && n <= 32768 ? (uint8_t*)heap_caps_malloc(n, MALLOC_CAP_SPIRAM) : nullptr;
  const bool read = buf && f.read(buf, n) == n;
  f.close();
  const bool ok = read && decodeInto(buf, n, s_logo, LOGO_W, LOGO_H, s_lw, s_lh);
  free(buf);
  return ok;
}

// The SD's copy of this plane's photo, into s_px.
bool loadCached(const char* hex) {
  if (!deck::wallOnSd()) return false;
  fs::FS& fs = deck::wallFs();
  File f = fs.open(jpgPath(hex), "r");
  if (!f) return false;
  const size_t n = f.size();
  uint8_t* buf = n && n <= PHOTO_MAX ? (uint8_t*)heap_caps_malloc(n, MALLOC_CAP_SPIRAM) : nullptr;
  const bool read = buf && f.read(buf, n) == n;
  f.close();
  const bool ok = read && decode(buf, n);
  free(buf);
  if (!ok) return false;
  File t = fs.open(txtPath(hex), "r");
  if (t) {
    const String by = t.readStringUntil('\n');
    strlcpy(s_info.by, by.c_str(), sizeof(s_info.by));
    t.close();
  }
  return true;
}

void saveCached(const char* hex, const uint8_t* data, size_t len, const char* by) {
  if (!deck::wallOnSd()) return;
  fs::FS& fs = deck::wallFs();
  fs.mkdir(SD_ROOT);
  fs.mkdir(DIR);
  File f = fs.open(jpgPath(hex), "w");
  if (!f) return;
  const bool ok = f.write(data, len) == len;
  f.close();
  if (!ok) {
    fs.remove(jpgPath(hex));
    return;
  }
  File t = fs.open(txtPath(hex), "w");
  if (t) {
    t.print(by);
    t.close();
  }
}

// One the deck knows, at its metrics' address, and the radar's own PC.
const PcSource* sender(const char* id, IPAddress from, String& err) {
  const PcSource* pc = id && id[0] ? pcSource(id) : nullptr;
  if (!pc || !(pc->ip == from)) {
    err = "unknown PC (its agent must be sending metrics)";
    return nullptr;
  }
  if (pc != pcForApp("radar")) {
    err = "the radar follows another PC";
    return nullptr;
  }
  return pc;
}

void copyStr(char* out, size_t n, JsonVariantConst v) { strlcpy(out, v | "", n); }

}  // namespace

// Asks the radar's PC agent for the card (with the photo unless the SD had it).
void ask() {
  const PcSource* pc = pcForApp("radar");
  if (!pc || !pc->paired || !pc->data.online || (!pc->cmdPort && !pc->viaSerial)) return;
  const bool cached = s_info.photo == PHOTO_OK;
  char cmd[48];
  snprintf(cmd, sizeof(cmd), "flight:%s:%s:%d:%s", s_info.hex, s_info.call, cached ? 1 : 0, s_reg);
  String err;
  if (pcSendCommand(pc->id, cmd, err)) {
    s_info.asked = true;
    s_info.askedAt = millis();
    if (!cached) s_info.photo = PHOTO_WAIT;
  } else if (s_retries < 2) {
    s_retries++;
    s_retryAt = (millis() + 1500) | 1;  // no nonce yet: in a moment
  }
}

void open(const char* hex, const char* call, const char* reg) {
  if (s_info.hex[0] && !strcmp(s_info.hex, hex)) return;
  close();
  strlcpy(s_info.hex, hex, sizeof(s_info.hex));
  strlcpy(s_info.call, call, sizeof(s_info.call));
  if (!validHex(s_info.hex)) {  // a feed without the address: nothing to look up
    changed();
    return;
  }
  for (char* c = s_info.hex; *c; c++) *c = tolower(*c);
  if (loadCached(s_info.hex)) s_info.photo = PHOTO_OK;
  // The registration finds the photos of planes filed only by it (military ones)
  s_reg[0] = 0;
  for (int i = 0, k = 0; reg && reg[i] && k < 8; i++)
    if (isalnum((unsigned char)reg[i]) || reg[i] == '.' || reg[i] == '-') {
      s_reg[k++] = reg[i];
      s_reg[k] = 0;
    }
  s_retries = 0;
  s_retryAt = 0;
  ask();
  changed();
}

void close() {
  photoAbort();
  s_retryAt = 0;
  const uint32_t seq = s_info.seq;
  s_info = {};
  s_info.seq = seq + 1;
  heap_caps_free(s_px);
  s_px = nullptr;
  s_w = s_h = 0;
  heap_caps_free(s_logo);
  s_logo = nullptr;
  s_lw = s_lh = 0;
}

const Info& info() { return s_info; }

bool timedOut() { return s_info.asked && !s_info.got && millis() - s_info.askedAt > WAIT_MS; }

void tick() {
  if (!s_retryAt || (int32_t)(millis() - s_retryAt) < 0) return;
  s_retryAt = 0;
  if (s_info.hex[0] && !s_info.got) {
    ask();
    changed();
  }
}

void askResult(bool ok) {
  // A refusal (a stale nonce, the agent busy): again in a moment, twice at most
  if (!ok && s_info.hex[0] && !s_info.got && s_retries < 2) {
    s_retries++;
    s_retryAt = (millis() + 1500) | 1;
  }
}

const uint16_t* photo(int& w, int& h) {
  w = s_w;
  h = s_h;
  return s_info.photo == PHOTO_OK && s_px && s_w ? s_px : nullptr;
}

const uint16_t* logo(int& w, int& h) {
  w = s_lw;
  h = s_lh;
  return s_info.logo[0] && s_logo && s_lw ? s_logo : nullptr;
}

bool applyInfo(const String& json, IPAddress from, String& err) {
  JsonDocument doc(psramJson());
  if (deserializeJson(doc, json)) {
    err = "bad JSON";
    return false;
  }
  if (!sender(doc["pc_id"] | "", from, err)) return false;
  if (strcasecmp(doc["hex"] | "", s_info.hex)) return true;  // the card shows another plane now
  copyStr(s_info.airline, sizeof(s_info.airline), doc["airline"]);
  copyStr(s_info.model, sizeof(s_info.model), doc["model"]);
  copyStr(s_info.owner, sizeof(s_info.owner), doc["owner"]);
  copyStr(s_info.from, sizeof(s_info.from), doc["from"][0]);
  copyStr(s_info.fromCity, sizeof(s_info.fromCity), doc["from"][1]);
  copyStr(s_info.to, sizeof(s_info.to), doc["to"][0]);
  copyStr(s_info.toCity, sizeof(s_info.toCity), doc["to"][1]);
  if (s_info.photo != PHOTO_OK) {
    s_info.photo = (doc["photo"] | 0) ? PHOTO_WAIT : PHOTO_NONE;
    copyStr(s_info.by, sizeof(s_info.by), doc["by"]);
  }
  char code[4];
  copyStr(code, sizeof(code), doc["logo"]);
  if (validCode(code) && strcmp(code, s_info.logo)) {
    strlcpy(s_info.logo, code, sizeof(s_info.logo));
    if (!loadLogo(code)) s_lw = 0;  // its upload follows
  }
  s_info.got = true;
  changed();
  return true;
}

bool photoBegin(const String& pcId, const String& hex, const String& by, IPAddress from, String& err) {
  photoAbort();
  if (!sender(pcId.c_str(), from, err)) return false;
  if (!validHex(hex.c_str())) {
    err = "bad hex";
    return false;
  }
  s_up = (uint8_t*)heap_caps_malloc(PHOTO_MAX, MALLOC_CAP_SPIRAM);
  if (!s_up) {
    err = "out of memory";
    return false;
  }
  strlcpy(s_upHex, hex.c_str(), sizeof(s_upHex));
  for (char* c = s_upHex; *c; c++) *c = tolower(*c);
  strlcpy(s_upBy, by.c_str(), sizeof(s_upBy));
  return true;
}

bool logoBegin(const String& pcId, const String& code, IPAddress from, String& err) {
  photoAbort();
  if (!sender(pcId.c_str(), from, err)) return false;
  if (!validCode(code.c_str())) {
    err = "bad code";
    return false;
  }
  s_up = (uint8_t*)heap_caps_malloc(PHOTO_MAX, MALLOC_CAP_SPIRAM);
  if (!s_up) {
    err = "out of memory";
    return false;
  }
  strlcpy(s_upLogo, code.c_str(), sizeof(s_upLogo));
  return true;
}

void photoWrite(const uint8_t* data, size_t len) {
  if (!s_up || s_upBad) return;
  if (s_upLen + len > PHOTO_MAX) {
    s_upBad = true;
    return;
  }
  memcpy(s_up + s_upLen, data, len);
  s_upLen += len;
}

bool photoEnd(String& err) {
  if (!s_up) {
    err = "no upload";
    return false;
  }
  bool ok = !s_upBad && s_upLen > 4 && s_up[0] == 0xFF && s_up[1] == 0xD8;
  if (!ok) err = s_upBad ? "the JPEG is larger than 96 KB" : "not a JPEG";
  if (ok && s_upLogo[0]) {  // a logo: shown when the card names that airline, kept on the SD
    if (!strcmp(s_upLogo, s_info.logo) && decodeInto(s_up, s_upLen, s_logo, LOGO_W, LOGO_H, s_lw, s_lh)) changed();
    if (deck::wallOnSd() && !deck::wallFs().exists(logoPath(s_upLogo))) {
      fs::FS& fs = deck::wallFs();
      fs.mkdir(SD_ROOT);
      fs.mkdir(LOGOS);
      File f = fs.open(logoPath(s_upLogo), "w");
      if (f) {
        const bool wrote = f.write(s_up, s_upLen) == s_upLen;
        f.close();
        if (!wrote) fs.remove(logoPath(s_upLogo));
      }
    }
    photoAbort();
    return true;
  }
  if (ok && !strcmp(s_upHex, s_info.hex)) {  // the card still shows it
    ok = decode(s_up, s_upLen);
    if (ok) {
      s_info.photo = PHOTO_OK;
      strlcpy(s_info.by, s_upBy, sizeof(s_info.by));
      changed();
    } else {
      err = "the JPEG did not decode (progressive?)";
    }
  }
  if (ok) saveCached(s_upHex, s_up, s_upLen, s_upBy);
  photoAbort();
  return ok;
}

void photoAbort() {
  free(s_up);
  s_up = nullptr;
  s_upLen = 0;
  s_upBad = false;
  s_upHex[0] = 0;
  s_upLogo[0] = 0;
}

}  // namespace flightinfo
