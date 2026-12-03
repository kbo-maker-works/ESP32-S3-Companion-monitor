// See radar_map.h. Loop task only (the app and the web server's handlers).
#include "services/radar_map.h"
#include "services/pc_metrics.h"
#include "core/companion_settings.h"
#include "hardware/deck_sd.h"
#include <esp_heap_caps.h>
#include <src/libs/tjpgd/tjpgd.h>

namespace radarmap {
namespace {

const char* DIR = SD_ROOT "/mapas";

int s_side = 0;
float s_ppk = 0;
char s_key[9] = "";          // the wanted map
uint8_t* s_rgb = nullptr;    // its picture, s_side^2 x 3
bool s_have = false;
uint32_t s_seq = 0;
uint32_t s_askedAt = 0;      // 0 = not asked yet
bool s_active = false;

// The upload in progress
uint8_t* s_up = nullptr;
size_t s_upLen = 0;
bool s_upBad = false;
char s_upKey[9] = "";

String path(const char* key) { return String(DIR) + "/" + key + ".jpg"; }

// FNV-1a over what makes the picture: place, radius, disc.
void makeKey(char* out, const companion::Place& pl, int side, float ppk) {
  char b[64];
  snprintf(b, sizeof(b), "%.4f,%.4f,%u,%d,%.3f,v5", pl.lat, pl.lon, (unsigned)pl.radarKm, side, ppk);
  uint32_t h = 2166136261u;
  for (const char* c = b; *c; c++) h = (h ^ (uint8_t)*c) * 16777619u;
  snprintf(out, 9, "%08lx", (unsigned long)h);
}

struct In {
  const uint8_t* data;
  size_t len, pos;
};

size_t inRead(JDEC* jd, uint8_t* buf, size_t n) {
  In& in = *(In*)jd->device;
  n = std::min(n, in.len - in.pos);
  if (buf) memcpy(buf, in.data + in.pos, n);
  in.pos += n;
  return n;
}

int inWrite(JDEC* jd, void* bmp, JRECT* r) {
  const uint8_t* src = (const uint8_t*)bmp;
  for (int y = r->top; y <= r->bottom; y++)
    for (int x = r->left; x <= r->right; x++, src += 3)
      if (x < s_side && y < s_side) {
        uint8_t* d = s_rgb + (y * s_side + x) * 3;
        d[0] = src[2];  // LVGL's tjpgd gives B, G, R
        d[1] = src[1];
        d[2] = src[0];
      }
  return 1;
}

// Only a picture of exactly the disc's size is taken.
bool decode(const uint8_t* data, size_t len) {
  if (len < 4 || data[0] != 0xFF || data[1] != 0xD8) return false;
  if (!s_rgb) s_rgb = (uint8_t*)heap_caps_malloc((size_t)s_side * s_side * 3, MALLOC_CAP_SPIRAM);
  void* work = heap_caps_malloc(4096, MALLOC_CAP_SPIRAM);
  if (!s_rgb || !work) {
    free(work);
    return false;
  }
  In in = {data, len, 0};
  JDEC jd;
  bool ok = jd_prepare(&jd, inRead, work, 4096, &in) == JDR_OK && jd.width == s_side && jd.height == s_side;
  if (ok) ok = jd_decomp(&jd, inWrite, 0) == JDR_OK;
  free(work);
  return ok;
}

bool loadSd() {
  if (!deck::wallOnSd()) return false;
  File f = deck::wallFs().open(path(s_key), "r");
  if (!f) return false;
  const size_t n = f.size();
  uint8_t* buf = n && n <= JPEG_MAX ? (uint8_t*)heap_caps_malloc(n, MALLOC_CAP_SPIRAM) : nullptr;
  const bool read = buf && f.read(buf, n) == n;
  f.close();
  const bool ok = read && decode(buf, n);
  free(buf);
  return ok;
}

void ask() {
  const PcSource* pc = pcForApp("radar");
  if (!pc || !pc->paired || !pc->data.online || (!pc->cmdPort && !pc->viaSerial)) return;
  const companion::Place pl = companion::place();
  char cmd[72];
  snprintf(cmd, sizeof(cmd), "radarmap:%s:%.4f:%.4f:%d:%.3f", s_key, pl.lat, pl.lon, s_side, s_ppk);
  String err;
  if (pcSendCommand(pc->id, cmd, err)) s_askedAt = millis() | 1;
}

}  // namespace

void want(int side, float ppk) {
  char key[9];
  makeKey(key, companion::place(), side, ppk);
  s_active = true;
  if (!strcmp(key, s_key) && side == s_side) return;
  drop();
  s_active = true;
  s_side = side;
  s_ppk = ppk;
  strlcpy(s_key, key, sizeof(s_key));
  s_have = loadSd();
  s_seq++;
  if (!s_have) ask();
}

void drop() {
  uploadAbort();
  heap_caps_free(s_rgb);
  s_rgb = nullptr;
  s_have = false;
  s_key[0] = 0;
  s_askedAt = 0;
  s_active = false;
  s_seq++;
}

void tick() {
  if (!s_active || s_have || !s_key[0]) return;
  if (!s_askedAt || millis() - s_askedAt >= RETRY_MS) ask();  // a PC that came later, or a lost answer
}

void askResult(bool ok) {
  if (!ok && s_askedAt) s_askedAt = (millis() - RETRY_MS + 5000) | 1;  // again in 5 s
}

const uint8_t* rgb() { return s_have ? s_rgb : nullptr; }

bool matches(int side, float ppk) { return s_have && side == s_side && fabsf(ppk - s_ppk) < 0.001f; }

void release(int side, float ppk) {
  if (side == s_side && fabsf(ppk - s_ppk) < 0.001f) drop();
}
uint32_t seq() { return s_seq; }

bool uploadBegin(const String& pcId, const String& key, IPAddress from, String& err) {
  uploadAbort();
  const PcSource* pc = pcId.length() ? pcSource(pcId) : nullptr;
  if (!pc || !(pc->ip == from) || pc != pcForApp("radar")) {
    err = "unknown PC, or not the radar's";
    return false;
  }
  if (key.length() != 8) {
    err = "bad key";
    return false;
  }
  s_up = (uint8_t*)heap_caps_malloc(JPEG_MAX, MALLOC_CAP_SPIRAM);
  if (!s_up) {
    err = "out of memory";
    return false;
  }
  strlcpy(s_upKey, key.c_str(), sizeof(s_upKey));
  return true;
}

void uploadWrite(const uint8_t* data, size_t len) {
  if (!s_up || s_upBad) return;
  if (s_upLen + len > JPEG_MAX) {
    s_upBad = true;
    return;
  }
  memcpy(s_up + s_upLen, data, len);
  s_upLen += len;
}

bool uploadEnd(String& err) {
  if (!s_up) {
    err = "no upload";
    return false;
  }
  bool ok = !s_upBad && s_upLen > 4;
  if (!ok) err = s_upBad ? "the JPEG is larger than 96 KB" : "empty";
  if (ok && !strcmp(s_upKey, s_key)) {  // the map the app still wants
    ok = decode(s_up, s_upLen);
    if (ok) {
      s_have = true;
      s_seq++;
    } else {
      err = "the JPEG did not decode, or is not the disc's size";
    }
  }
  if (ok && deck::wallOnSd()) {
    fs::FS& fs = deck::wallFs();
    fs.mkdir(SD_ROOT);
    fs.mkdir(DIR);
    File f = fs.open(path(s_upKey), "w");
    if (f) {
      const bool wrote = f.write(s_up, s_upLen) == s_upLen;
      f.close();
      if (!wrote) fs.remove(path(s_upKey));
    }
  }
  uploadAbort();
  return ok;
}

void uploadAbort() {
  free(s_up);
  s_up = nullptr;
  s_upLen = 0;
  s_upBad = false;
  s_upKey[0] = 0;
}

}  // namespace radarmap
