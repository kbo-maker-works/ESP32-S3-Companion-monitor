// Radar app: air traffic around the companion's location (flight_service).
//
// Phosphor-green disc with a ~4 s sweep and a 70° trail; each plane lights up
// when the sweep passes it and fades over one turn. North up, centre = us.
// The disc fills the body's height; its square's corners hold the legend (top
// left), the place (top right), the radius (bottom right, tap to change) and
// the map's credit (bottom left: nothing to tap there, the app's swipe-back
// strip runs down the left edge and takes the touches). Planes
// are silhouettes turned to their heading, the nearest few with a tag
// (callsign, altitude in hundreds of feet) placed where it hides no other tag
// or plane and kept in its place while it fits. Side panel with the nearest
// planes and the selected one's details (tap a plane on the disc or a row).
// Military traffic is orange; a plane squawking an emergency (7500, 7600,
// 7700) blinks red, pops a toast, and says so in its details. Planes past the
// radius sit as dim dots on the disc's edge, at their bearing.
//
// Tapping the selected plane again (on the disc, its row or its details) opens
// its flight card over the app: photo, airline, route, model and live
// altitude, climb, speed and distance. The PC agent looks up the route and
// the photo (services/flight_info); without it the card shows the feed's data
// and a photo the SD card kept from before.
// The disc's background is a map of the area at the radar's scale, tinted
// green, made by the PC agent and kept on the SD card (services/radar_map).
//
// The disc is pixel work on an ARGB8888 canvas, ported from the companion
// firmware's RadarScreen: the parts that never move (disc, glow, rings) are
// drawn once into a base picture, and every frame copies it and adds the
// sweep and the planes. The angle of every disc pixel is precomputed (LUT).
// Everything else is LVGL widgets in the deck's style.
#include "apps/app_radar.h"
#include "core/companion_settings.h"
#include "services/flight_service.h"
#include "services/flight_info.h"
#include "services/radar_map.h"
#include <src/misc/cache/instance/lv_image_cache.h>
#include "ui/deck_ui_int.h"
#include <algorithm>
#include <math.h>

namespace app {
namespace {

using namespace deckui;
using flights::Plane;
using flights::Snapshot;

// --- Geometry (the app body is 480 x 272) ---------------------------------------------
constexpr int R = 128;                       // disc radius
constexpr int GLOW = 4;
constexpr int LUT_R = R + GLOW, LUT_S = 2 * LUT_R + 1;  // canvas side (265: the body's height)
constexpr int DISC_X = 2, DISC_Y = 3;        // canvas position in the body
constexpr int PX = DISC_X + LUT_S + 6;       // side panel
constexpr int PW = 480 - PX - 6;
constexpr int TAGS = 8;                      // tags on the disc, at most
constexpr int TAG_H = 14;
constexpr int ROWS = 5, ROW_H = 26, LIST_Y = 44;
constexpr int DET_Y = LIST_Y + ROWS * ROW_H + 10;
constexpr uint32_t FRAME_MS = 40;            // ~25 fps
constexpr uint32_t SWEEP_MS = LED_RADAR_SWEEP_MS;  // one turn (4 s), in step with the LED strip and the widget
constexpr int ANG = 1024;                    // angle units per turn
constexpr int TRAIL = ANG * 70 / 360;        // 70° trail
constexpr uint16_t OUT = 0xFFFF;             // outside the disc in the LUT

// Colours (RGB888)
constexpr uint32_t GREEN = 0x34F5A0, LABEL = 0x9DF7CF, FOOT = 0x7FA89A, DISC = 0x021410;
constexpr uint32_t KIND_COL[3] = {0x7DFFC8, 0xFFA040, 0x58A6FF};  // commercial, military, cargo
constexpr uint32_t EMERG = 0xFF3B3B;                               // squawking 7500 / 7600 / 7700
constexpr uint32_t BLINK_MS = 400;
const char* const KIND_NAME[3] = {"AIRLINER", "MILITARY", "CARGO"};
const char* const KIND_SHORT[3] = {"AIR", "MIL", "CGO"};
const char* const FILTER_NAME[3] = {"AIRBORNE", "GROUND", "ALL"};

// The flight card (over the whole body)
struct CardUi {
  lv_obj_t *root = nullptr, *photoBox, *photo, *photoNote, *credit;
  lv_obj_t *call, *kind, *airline, *route, *cities, *model, *reg, *status;
  lv_obj_t* logo;
  lv_image_dsc_t logoDsc = {};
  lv_obj_t* val[4];
  lv_image_dsc_t dsc = {};
  char hex[7] = "", call0[10] = "";
  uint32_t infoSeq = 0xFFFFFFFF;
  bool timedOut = false;
  Plane last = {};  // its latest reading (kept when it leaves the list)
};

struct RowUi {
  lv_obj_t *box, *bar, *call, *alt, *dist;
};

struct State {
  uint32_t *base = nullptr, *px = nullptr;  // ARGB8888, LUT_S x LUT_S
  uint16_t* lut = nullptr;
  lv_obj_t *canvas = nullptr, *msg = nullptr;
  lv_obj_t* ring[2] = {};
  lv_obj_t *radius = nullptr, *chip = nullptr, *chipText = nullptr, *count = nullptr;
  RowUi rows[ROWS] = {};
  lv_obj_t *detCall = nullptr, *detKind = nullptr, *detL1 = nullptr, *detL2 = nullptr, *detTrack = nullptr,
           *detHint = nullptr;
  Snapshot snap;
  flights::State lastState = flights::State::Idle;
  uint32_t seq = 0xFFFFFFFF, frameAt = 0;
  uint32_t litAt[flights::MAX] = {};
  uint8_t slot[flights::MAX] = {};  // each plane's tag place last frame (1..4), 0 = none
  int prevSweep = 0;
  char sel[10] = "";
  struct Tag {
    int16_t x, y, w;
    uint32_t col;
    lv_opa_t opa;
    char t[24];
  } tags[TAGS];
  int tagCount = 0;
  char told[4][10] = {};  // emergencies already announced (callsign)
  lv_obj_t* body = nullptr;
  int bodyH = 0;
  lv_obj_t* mapCredit = nullptr;
  uint32_t mapSeq = 0;
  lv_obj_t* place = nullptr;  // the town at the centre (top right corner)
  CardUi card;
};
State* s = nullptr;

int textW(const char* t, const lv_font_t* f) {
  lv_point_t sz;
  lv_text_get_size(&sz, t, f, 0, 0, LV_COORD_MAX, LV_TEXT_FLAG_NONE);
  return sz.x;
}

// --- Pixels ------------------------------------------------------------------------
inline uint32_t argb(uint32_t rgb, uint8_t a) { return (uint32_t)a << 24 | (rgb & 0xFFFFFF); }

// Paint `rgb` over the pixel at `alpha`; the pixel's own alpha only grows.
inline void blend(uint32_t& p, uint32_t rgb, uint8_t alpha) {
  if (!alpha) return;
  const uint32_t inv = 255 - alpha;
  const uint32_t r = (((rgb >> 16) & 0xFF) * alpha + ((p >> 16) & 0xFF) * inv) / 255;
  const uint32_t g = (((rgb >> 8) & 0xFF) * alpha + ((p >> 8) & 0xFF) * inv) / 255;
  const uint32_t b = ((rgb & 0xFF) * alpha + (p & 0xFF) * inv) / 255;
  uint32_t a = p >> 24;
  if (alpha > a) a = alpha;
  p = a << 24 | r << 16 | g << 8 | b;
}

inline void blendAt(uint32_t* buf, int x, int y, uint32_t rgb, uint8_t alpha) {
  if (x < 0 || y < 0 || x >= LUT_S || y >= LUT_S) return;
  blend(buf[y * LUT_S + x], rgb, alpha);
}

void fillRect(uint32_t* buf, int x, int y, int w, int h, uint32_t rgb, uint8_t alpha) {
  for (int j = y; j < y + h; j++)
    for (int i = x; i < x + w; i++) blendAt(buf, i, j, rgb, alpha);
}

void line(uint32_t* buf, int x0, int y0, int x1, int y1, uint32_t rgb, uint8_t a) {
  int dx = abs(x1 - x0), dy = -abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
  for (;;) {
    blendAt(buf, x0, y0, rgb, a);
    if (x0 == x1 && y0 == y1) break;
    const int e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

// A filled triangle (pixel centres inside it).
void fillTri(uint32_t* buf, float ax, float ay, float bx, float by, float cx, float cy, uint32_t rgb, uint8_t a) {
  const int x0 = (int)floorf(std::min({ax, bx, cx})), x1 = (int)ceilf(std::max({ax, bx, cx}));
  const int y0 = (int)floorf(std::min({ay, by, cy})), y1 = (int)ceilf(std::max({ay, by, cy}));
  const float area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (fabsf(area) < 0.01f) return;
  for (int y = y0; y <= y1; y++)
    for (int x = x0; x <= x1; x++) {
      const float px = x + 0.5f, py = y + 0.5f;
      const float w0 = (bx - ax) * (py - ay) - (by - ay) * (px - ax);
      const float w1 = (cx - bx) * (py - by) - (cy - by) * (px - bx);
      const float w2 = (ax - cx) * (py - cy) - (ay - cy) * (px - cx);
      if ((w0 >= 0 && w1 >= 0 && w2 >= 0) || (w0 <= 0 && w1 <= 0 && w2 <= 0)) blendAt(buf, x, y, rgb, a);
    }
}

// A plane's silhouette (nose up = north), turned to its heading: fuselage,
// swept wings, tailplane; 15 units long, scaled by k pixels per unit.
void silhouette(uint32_t* buf, int cx, int cy, float headingDeg, float k, uint32_t rgb, uint8_t a) {
  static const float T[][6] = {
      {-1, -7, 1, -7, 1, 6},  {-1, -7, 1, 6, -1, 6},  // fuselage
      {0, -3, -7, 2, 7, 2},                            // wings
      {0, 3, -3.5f, 7, 3.5f, 7},                       // tailplane
  };
  const float h = headingDeg * DEG_TO_RAD, c = cosf(h) * k, sn = sinf(h) * k;
  for (const auto& t : T) {
    float v[6];
    for (int i = 0; i < 3; i++) {
      const float x = t[2 * i], y = t[2 * i + 1];
      v[2 * i] = cx + 0.5f + x * c - y * sn;
      v[2 * i + 1] = cy + 0.5f + x * sn + y * c;
    }
    fillTri(buf, v[0], v[1], v[2], v[3], v[4], v[5], rgb, a);
  }
}

void circle(uint32_t* buf, int r, uint32_t rgb, uint8_t a) {
  // Midpoint circle around the disc centre
  int x = r, y = 0, e = 1 - r;
  while (x >= y) {
    const int pts[8][2] = {{x, y}, {y, x}, {-y, x}, {-x, y}, {-x, -y}, {-y, -x}, {y, -x}, {x, -y}};
    for (auto& p : pts) blendAt(buf, LUT_R + p[0], LUT_R + p[1], rgb, a);
    y++;
    if (e < 0) e += 2 * y + 1;
    else {
      x--;
      e += 2 * (y - x) + 1;
    }
  }
}

void buildLut() {
  for (int j = 0; j < LUT_S; j++)
    for (int i = 0; i < LUT_S; i++) {
      const int dx = i - LUT_R, dy = j - LUT_R;
      uint16_t v = OUT;
      if (dx * dx + dy * dy <= R * R) {
        float a = atan2f((float)dx, (float)-dy);  // 0 = north, clockwise
        if (a < 0) a += 2 * PI;
        v = (uint16_t)(a / (2 * PI) * ANG) % ANG;
      }
      s->lut[j * LUT_S + i] = v;
    }
}

// The parts that never move: disc, edge glow, rings, cross, centre.
void buildBase() {
  uint32_t* b = s->base;
  for (int j = 0; j < LUT_S; j++)
    for (int i = 0; i < LUT_S; i++) {
      const int dx = i - LUT_R, dy = j - LUT_R, d2 = dx * dx + dy * dy;
      uint32_t& p = b[j * LUT_S + i];
      if (d2 <= R * R) {  // the map when there is one, else the plain disc
        const uint8_t* m = radarmap::rgb();
        p = m ? argb((uint32_t)m[(j * LUT_S + i) * 3] << 16 | m[(j * LUT_S + i) * 3 + 1] << 8 | m[(j * LUT_S + i) * 3 + 2], 255)
              : argb(DISC, 235);  // the map opaque: the frosted page would dull it
      } else {
        p = 0;
      }
      const float e = fabsf(sqrtf((float)d2) - R);  // glow both sides of the edge
      if (e < GLOW) blend(p, GREEN, (uint8_t)(e < 1 ? 230 : 120 / (e * e)));
    }
  circle(b, R / 3, GREEN, 70);
  circle(b, 2 * R / 3, GREEN, 70);
  line(b, LUT_R - R + 2, LUT_R, LUT_R + R - 2, LUT_R, GREEN, 40);
  line(b, LUT_R, LUT_R - R + 2, LUT_R, LUT_R + R - 2, GREEN, 40);
  fillRect(b, LUT_R - 1, LUT_R - 1, 3, 3, GREEN, 255);
}

int sweepAngle(uint32_t now) { return (int)((now % SWEEP_MS) * ANG / SWEEP_MS); }

int angleOf(int x, int y) {
  float a = atan2f((float)(x - LUT_R), (float)(LUT_R - y));
  if (a < 0) a += 2 * PI;
  return (int)(a / (2 * PI) * ANG) % ANG;
}

// Canvas position, extrapolated with speed and heading since the last reading.
void planeXY(const Plane& p, uint32_t now, int& x, int& y) {
  const float b = p.bearing * DEG_TO_RAD;
  float ex = p.distKm * sinf(b), ny = p.distKm * cosf(b);
  if (p.track >= 0 && p.gsKt > 0 && s->snap.at) {
    const float t = std::min(30.0f, (now - s->snap.at) / 1000.0f);
    const float km = p.gsKt * 1.852f / 3600.0f * t;
    ex += km * sinf(p.track * DEG_TO_RAD);
    ny += km * cosf(p.track * DEG_TO_RAD);
  }
  const float k = (R - 6) / (float)companion::settings().radarKm;
  x = LUT_R + (int)lroundf(ex * k);
  y = LUT_R - (int)lroundf(ny * k);
}

uint32_t colorOf(const Plane& p) { return flights::emergency(p) ? EMERG : KIND_COL[p.kind % 3]; }

void drawSweep(uint32_t now) {
  const int sw = sweepAngle(now);
  for (int j = 0; j < LUT_S; j++) {
    const uint16_t* row = s->lut + j * LUT_S;
    uint32_t* out = s->px + j * LUT_S;
    for (int i = 0; i < LUT_S; i++) {
      const uint16_t a = row[i];
      if (a == OUT) continue;
      const int diff = (sw - a) & (ANG - 1);  // how long ago the sweep passed
      if (diff >= TRAIL) continue;
      blend(out[i], GREEN, diff < 3 ? 210 : 120 * (TRAIL - diff) / TRAIL);
    }
  }
}

// A tag's text: callsign and altitude in hundreds of feet ("IBE03GA 350"),
// with an arrow when it climbs or descends.
void tagText(const Plane& p, char* out, size_t n) {
  const int c = flights::climb(p);
  const char* arrow = c > 0 ? " " LV_SYMBOL_UP : c < 0 ? " " LV_SYMBOL_DOWN : "";
  if (p.altFt >= 0) snprintf(out, n, "%s %03ld%s", p.call, (long)((p.altFt + 50) / 100), arrow);
  else snprintf(out, n, "%s", p.call);
}

// The tags, in order of importance: the selected plane, emergencies, then the
// nearest. Each one tries the place it had, then the four around its plane,
// and takes the first that stays on the disc and covers no tag or plane.
void layoutTags(const int* xs, const int* ys, const bool* shown) {
  struct Box { int x0, y0, x1, y1; };
  Box placed[TAGS];
  s->tagCount = 0;
  const int n = s->snap.count;
  int order[flights::MAX], no = 0;
  for (int pass = 0; pass < 3; pass++)
    for (int i = 0; i < n; i++) {
      if (!shown[i]) continue;
      const Plane& p = s->snap.planes[i];
      const bool sel = s->sel[0] && !strcmp(p.call, s->sel), em = flights::emergency(p);
      if ((pass == 0 && sel) || (pass == 1 && em && !sel) || (pass == 2 && !sel && !em && !p.ground)) order[no++] = i;
    }
  uint8_t newSlot[flights::MAX] = {};
  for (int k = 0; k < no && s->tagCount < TAGS; k++) {
    const int i = order[k];
    const Plane& p = s->snap.planes[i];
    State::Tag& t = s->tags[s->tagCount];
    tagText(p, t.t, sizeof(t.t));
    t.w = textW(t.t, &deck_font_12);
    const int x = xs[i], y = ys[i];
    const int cand[4][2] = {{x + 8, y - TAG_H - 2}, {x + 8, y + 3}, {x - 8 - t.w, y - TAG_H - 2}, {x - 8 - t.w, y + 3}};
    int tryOrder[5] = {s->slot[i] ? s->slot[i] - 1 : 0, 0, 1, 2, 3};
    int got = -1;
    for (int c : tryOrder) {
      const Box bx = {cand[c][0], cand[c][1], cand[c][0] + t.w, cand[c][1] + TAG_H};
      // On the disc: its far corner within the radius
      const int fx = std::max(abs(bx.x0 - LUT_R), abs(bx.x1 - LUT_R)), fy = std::max(abs(bx.y0 - LUT_R), abs(bx.y1 - LUT_R));
      if (fx * fx + fy * fy > (R - 3) * (R - 3)) continue;
      bool clear = true;
      for (int q = 0; q < s->tagCount && clear; q++)
        clear = bx.x1 < placed[q].x0 || bx.x0 > placed[q].x1 || bx.y1 < placed[q].y0 || bx.y0 > placed[q].y1;
      for (int j = 0; j < n && clear; j++)  // no plane under it
        if (j != i && shown[j]) clear = xs[j] + 5 < bx.x0 || xs[j] - 5 > bx.x1 || ys[j] + 5 < bx.y0 || ys[j] - 5 > bx.y1;
      if (clear) {
        got = c;
        placed[s->tagCount] = bx;
        break;
      }
    }
    if (got < 0) continue;
    newSlot[i] = got + 1;
    t.x = cand[got][0];
    t.y = cand[got][1];
    const bool sel = s->sel[0] && !strcmp(p.call, s->sel);
    t.col = flights::emergency(p) ? EMERG : sel ? GREEN : LABEL;
    t.opa = sel || flights::emergency(p) ? LV_OPA_COVER : LV_OPA_70;
    s->tagCount++;
  }
  memcpy(s->slot, newSlot, sizeof(newSlot));
}

void drawPlanes(uint32_t now) {
  const int sw = sweepAngle(now);
  const int span = (sw - s->prevSweep) & (ANG - 1);  // swept since the last frame
  int xs[flights::MAX], ys[flights::MAX];
  bool shown[flights::MAX] = {};
  for (int i = 0; i < s->snap.count; i++) {
    const Plane& p = s->snap.planes[i];
    int x, y;
    planeXY(p, now, x, y);
    xs[i] = x;
    ys[i] = y;
    const int dx = x - LUT_R, dy = y - LUT_R;
    if (dx * dx + dy * dy > (R - 2) * (R - 2)) continue;  // left the radius
    shown[i] = true;

    // Phosphor: lights when the sweep passes, fades over a turn
    if (((angleOf(x, y) - s->prevSweep) & (ANG - 1)) <= span) s->litAt[i] = now;
    const bool sel = !strcmp(p.call, s->sel);
    float b = s->litAt[i] ? 1.0f - (now - s->litAt[i]) / (float)(SWEEP_MS - 300) : 0.0f;
    if (b < 0.22f) b = 0.22f;
    if (sel && b < 0.75f) b = 0.75f;
    const uint8_t al = (uint8_t)(255 * b);
    const uint32_t col = colorOf(p);
    if (flights::emergency(p) && (now / BLINK_MS) % 2 == 0)  // blinking halo, whatever the sweep
      fillRect(s->px, x - 9, y - 9, 19, 19, EMERG, 110);
    if (p.ground || p.track < 0) {  // on the ground, or no heading: a square
      fillRect(s->px, x - 4, y - 4, 9, 9, col, (uint8_t)(55 * b));
      fillRect(s->px, x - 2, y - 2, 5, 5, col, al);
    } else {
      fillRect(s->px, x - 6, y - 6, 13, 13, col, (uint8_t)(35 * b));  // glow
      silhouette(s->px, x, y, p.track, 0.85f, col, al);
    }
    if (!sel) continue;
    // Selected: corner marks
    for (int k = 0; k < 4; k++) {
      const int cx = x + ((k & 1) ? 9 : -9), cy = y + ((k & 2) ? 9 : -9);
      line(s->px, (k & 1) ? cx - 3 : cx, cy, (k & 1) ? cx : cx + 3, cy, GREEN, 255);
      line(s->px, cx, (k & 2) ? cy - 3 : cy, cx, (k & 2) ? cy : cy + 3, GREEN, 255);
    }
  }
  layoutTags(xs, ys, shown);
  // Past the radius: a dot on the edge, at its bearing
  for (int i = 0; i < s->snap.rimCount; i++) {
    const Plane& p = s->snap.rim[i];
    const float b = p.bearing * DEG_TO_RAD;
    const int x = LUT_R + (int)lroundf((R - 4) * sinf(b)), y = LUT_R - (int)lroundf((R - 4) * cosf(b));
    const bool em = flights::emergency(p);
    fillRect(s->px, x - 1, y - 1, 3, 3, colorOf(p), em && (now / BLINK_MS) % 2 ? 60 : 170);
  }
  s->prevSweep = sw;
}

// The tags, drawn over the canvas as it is drawn (LVGL's own text).
void onDiscDraw(lv_event_t* e) {
  if (!s) return;
  lv_layer_t* layer = lv_event_get_layer(e);
  lv_area_t a;
  lv_obj_get_coords(s->canvas, &a);
  for (int i = 0; i < s->tagCount; i++) {
    const State::Tag& t = s->tags[i];
    lv_draw_label_dsc_t d;
    lv_draw_label_dsc_init(&d);
    d.text = t.t;
    d.font = &deck_font_12;
    d.color = lv_color_hex(t.col);
    d.opa = t.opa;
    const lv_area_t r = {a.x1 + t.x, a.y1 + t.y, a.x1 + t.x + t.w + 2, a.y1 + t.y + TAG_H};
    lv_draw_label(layer, &d, &r);
  }
}

void drawFrame(uint32_t now) {
  memcpy(s->px, s->base, LUT_S * LUT_S * 4);
  drawSweep(now);
  drawPlanes(now);
  lv_image_cache_drop(lv_image_get_src(s->canvas));
  lv_obj_invalidate(s->canvas);
}

// --- Widgets ---------------------------------------------------------------------
lv_obj_t* text(lv_obj_t* parent, const lv_font_t* font, uint32_t color, const char* t = "") {
  lv_obj_t* l = lv_label_create(parent);
  lv_obj_set_style_text_font(l, font, 0);
  lv_obj_set_style_text_color(l, lv_color_hex(color), 0);
  lv_label_set_text(l, t);
  return l;
}

void fmtAlt(int32_t ft, char* out, size_t n) {
  if (ft == -2) snprintf(out, n, "--");
  else if (ft < 0) snprintf(out, n, "ground");
  else if (ft >= 10000) snprintf(out, n, "FL%03ld", (long)(ft / 100));
  else snprintf(out, n, "%ld ft", (long)ft);
}

void radiusText() {
  // Second line "PC": the PC agent fetched it
  lv_label_set_text_fmt(s->radius, "%u KM\n%s", (unsigned)companion::settings().radarKm,
                        s->snap.viaPc && s->snap.at ? "PC" : "");
  const int km = companion::settings().radarKm;
  // LVGL's own printf has no floats: format with snprintf
  char b[12];
  for (int k = 0; k < 2; k++) {
    const float v = km * (k + 1) / 3.0f;
    if (v < 10) snprintf(b, sizeof(b), "%.1f", v);
    else snprintf(b, sizeof(b), "%d", (int)lroundf(v));
    lv_label_set_text(s->ring[k], b);
  }
}

// A row's altitude, short ("2325", "FL350") with an arrow when it climbs or
// descends; the squawk when it is an emergency.
void altText(const Plane& p, char* out, size_t n) {
  char a[12];
  if (p.altFt >= 0 && p.altFt < 10000) snprintf(a, sizeof(a), "%ld", (long)p.altFt);
  else fmtAlt(p.altFt, a, sizeof(a));
  const int c = flights::climb(p);
  if (flights::emergency(p)) snprintf(out, n, "%04u", (unsigned)p.squawk);
  else snprintf(out, n, "%s%s", a, c > 0 ? " " LV_SYMBOL_UP : c < 0 ? " " LV_SYMBOL_DOWN : "");
}

void toggleSel(const char* call) {
  if (!strcmp(s->sel, call)) s->sel[0] = 0;
  else strlcpy(s->sel, call, sizeof(s->sel));
}

void refreshPanel() {
  const Snapshot& sn = s->snap;
  lv_label_set_text_fmt(s->count, "%d", sn.count);
  lv_label_set_text(s->chipText, FILTER_NAME[companion::settings().radarGnd % 3]);
  for (int i = 0; i < ROWS; i++) {
    RowUi& r = s->rows[i];
    if (i >= sn.count) {
      lv_obj_add_flag(r.box, LV_OBJ_FLAG_HIDDEN);
      continue;
    }
    lv_obj_remove_flag(r.box, LV_OBJ_FLAG_HIDDEN);
    const Plane& p = sn.planes[i];
    const bool sel = !strcmp(p.call, s->sel);
    char alt[24], d[12];
    altText(p, alt, sizeof(alt));
    if (p.distKm < 10) snprintf(d, sizeof(d), "%.1f km", p.distKm);
    else snprintf(d, sizeof(d), "%d km", (int)lroundf(p.distKm));
    lv_obj_set_style_bg_opa(r.box, sel ? LV_OPA_COVER : LV_OPA_TRANSP, 0);
    lv_obj_set_style_bg_color(r.bar, lv_color_hex(colorOf(p)), 0);
    const lv_color_t c = lv_color_hex(sel ? C_TEXT_ON : C_TEXT), m = lv_color_hex(sel ? C_TEXT_ON : C_DIM);
    lv_label_set_text(r.call, p.call);
    lv_obj_set_style_text_color(r.call, c, 0);
    lv_obj_set_x(r.alt, std::max(80, 12 + textW(p.call, &deck_font_14) + 6));  // a long callsign pushes it
    lv_label_set_text(r.alt, alt);
    lv_obj_set_style_text_color(r.alt, m, 0);
    lv_label_set_text(r.dist, d);
    lv_obj_set_style_text_color(r.dist, c, 0);
  }

  const Plane* sp = nullptr;
  for (int i = 0; i < sn.count; i++)
    if (s->sel[0] && !strcmp(sn.planes[i].call, s->sel)) sp = &sn.planes[i];
  lv_obj_t* det[] = {s->detCall, s->detKind, s->detL1, s->detL2, s->detTrack};
  for (lv_obj_t* o : det) {
    if (sp) lv_obj_remove_flag(o, LV_OBJ_FLAG_HIDDEN);
    else lv_obj_add_flag(o, LV_OBJ_FLAG_HIDDEN);
  }
  if (!sp) {
    lv_obj_remove_flag(s->detHint, LV_OBJ_FLAG_HIDDEN);
    return;
  }
  lv_obj_add_flag(s->detHint, LV_OBJ_FLAG_HIDDEN);
  char alt[12];
  fmtAlt(sp->altFt, alt, sizeof(alt));
  lv_label_set_text(s->detCall, sp->call);
  if (flights::emergency(*sp)) {
    lv_label_set_text_fmt(s->detKind, "%04u %s", (unsigned)sp->squawk, flights::emergencyName(sp->squawk));
    lv_obj_set_style_text_color(s->detKind, lv_color_hex(EMERG), 0);
  } else {
    lv_label_set_text(s->detKind, KIND_NAME[sp->kind % 3]);
    lv_obj_set_style_text_color(s->detKind, lv_color_hex(KIND_COL[sp->kind % 3]), 0);
  }
  // Line 1: what it is. Line 2: how it flies, and how far.
  char l1[32];
  if (sp->type[0] && sp->reg[0] && strcmp(sp->reg, sp->call)) snprintf(l1, sizeof(l1), "%s · %s", sp->type, sp->reg);
  else snprintf(l1, sizeof(l1), "%s", sp->type[0] ? sp->type : sp->reg);
  lv_label_set_text(s->detL1, l1);
  char l2[40];
  const int c = flights::climb(*sp);
  if (c) snprintf(l2, sizeof(l2), "%s %s%d · %d kt", alt, c > 0 ? "+" : "", sp->vrate, sp->gsKt);
  else snprintf(l2, sizeof(l2), "%s · %d kt", alt, sp->gsKt);
  lv_label_set_text(s->detL2, l2);
  char d[16];
  snprintf(d, sizeof(d), "%.1f km", sp->distKm);
  lv_label_set_text(s->detTrack, d);
}

// A toast for each plane that starts squawking an emergency (once per callsign
// while it lasts).
void announceEmergencies() {
  for (auto& t : s->told) {  // forget the ones no longer squawking it
    bool still = false;
    for (int i = 0; t[0] && i < s->snap.count; i++)
      still |= !strcmp(t, s->snap.planes[i].call) && flights::emergency(s->snap.planes[i]);
    if (!still) t[0] = 0;
  }
  for (int i = 0; i < s->snap.count; i++) {
    const Plane& p = s->snap.planes[i];
    if (!flights::emergency(p)) continue;
    bool known = false;
    for (auto& t : s->told) known |= !strcmp(t, p.call);
    if (known) continue;
    for (auto& t : s->told)
      if (!t[0]) {
        strlcpy(t, p.call, sizeof(t));
        break;
      }
    char msg[64];
    snprintf(msg, sizeof(msg), "Radar: %s squawks %04u (%s)", p.call, (unsigned)p.squawk, flights::emergencyName(p.squawk));
    deckToastShow(msg, 4000);
  }
}

void refreshMessage() {
  const char* msg = nullptr;
  char buf[32];
  const Snapshot& sn = s->snap;
  switch (sn.state) {
    case flights::State::NoNet: msg = "NO NETWORK"; break;
    case flights::State::Idle:
    case flights::State::Loading:
      if (!sn.at) msg = "LOADING...";
      break;
    case flights::State::Error:
      if (!sn.at) {
        snprintf(buf, sizeof(buf), "API ERROR %d", sn.httpCode);
        msg = buf;
      }
      break;
    case flights::State::Ok:
      if (!sn.count) {
        static const char* const NONE[3] = {"NO FLIGHTS", "NONE ON THE GROUND", "NO TRAFFIC"};
        msg = NONE[companion::settings().radarGnd % 3];
      }
      break;
  }
  if (msg) {
    lv_label_set_text(s->msg, msg);
    lv_obj_remove_flag(s->msg, LV_OBJ_FLAG_HIDDEN);
  } else {
    lv_obj_add_flag(s->msg, LV_OBJ_FLAG_HIDDEN);
  }
}

// --- Flight card -------------------------------------------------------------------
void cardClose() {
  CardUi& c = s->card;
  if (!c.root) return;
  // Hidden now, deleted after this event (a tap on the card itself closes it)
  lv_obj_add_flag(c.root, LV_OBJ_FLAG_HIDDEN);
  lv_obj_delete_async(c.root);
  lv_image_cache_drop(&c.dsc);
  lv_image_cache_drop(&c.logoDsc);
  c = CardUi();
  flightinfo::close();
}

void onCard(lv_event_t*) { cardClose(); }

lv_obj_t* cardText(lv_obj_t* parent, const lv_font_t* f, uint32_t col, int x, int y, int w) {
  lv_obj_t* l = text(parent, f, col);
  lv_obj_set_pos(l, x, y);
  if (w) {  // one line, cut with dots
    lv_obj_set_size(l, w, lv_font_get_line_height(f));
    lv_label_set_long_mode(l, LV_LABEL_LONG_MODE_DOTS);
  }
  return l;
}

const char* const STAT_NAME[4] = {"ALTITUDE", "VERTICAL", "SPEED", "DISTANCE"};

// The live part: the plane's latest reading.
void cardLive() {
  CardUi& c = s->card;
  const Plane& p = c.last;
  char b[24];
  fmtAlt(p.altFt, b, sizeof(b));
  lv_label_set_text(c.val[0], b);
  if (p.vrate == flights::VRATE_UNKNOWN) snprintf(b, sizeof(b), "--");
  else snprintf(b, sizeof(b), "%s%d", p.vrate > 0 ? "+" : "", p.vrate);
  lv_label_set_text(c.val[1], b);
  snprintf(b, sizeof(b), "%d kt", p.gsKt);
  lv_label_set_text(c.val[2], b);
  snprintf(b, sizeof(b), "%.1f km", p.distKm);
  lv_label_set_text(c.val[3], b);
  if (flights::emergency(p)) {
    lv_label_set_text_fmt(c.kind, "%04u %s", (unsigned)p.squawk, flights::emergencyName(p.squawk));
    lv_obj_set_style_text_color(c.kind, lv_color_hex(EMERG), 0);
  } else {
    lv_label_set_text(c.kind, KIND_NAME[p.kind % 3]);
    lv_obj_set_style_text_color(c.kind, lv_color_hex(KIND_COL[p.kind % 3]), 0);
  }
}

// What the agent found, and the photo.
void cardInfo() {
  CardUi& c = s->card;
  const flightinfo::Info& in = flightinfo::info();
  const Plane& p = c.last;
  lv_label_set_text(c.airline, in.airline);
  // The airline's logo before its name (white, rounded), when there is one
  int lw, lh;
  const uint16_t* lp = flightinfo::logo(lw, lh);
  const int X = 250, W = 480 - X - 12;
  if (lp) {
    lv_image_cache_drop(&c.logoDsc);
    c.logoDsc = {};
    c.logoDsc.header.magic = LV_IMAGE_HEADER_MAGIC;
    c.logoDsc.header.cf = LV_COLOR_FORMAT_RGB565;
    c.logoDsc.header.w = lw;
    c.logoDsc.header.h = lh;
    c.logoDsc.header.stride = lw * 2;
    c.logoDsc.data_size = (uint32_t)lw * lh * 2;
    c.logoDsc.data = (const uint8_t*)lp;
    lv_image_set_src(c.logo, &c.logoDsc);
    lv_obj_set_pos(c.logo, X, 38 + (flightinfo::LOGO_H - lh) / 2);
    lv_obj_remove_flag(c.logo, LV_OBJ_FLAG_HIDDEN);
    lv_obj_set_pos(c.airline, X + lw + 8, 40);
    lv_obj_set_width(c.airline, W - lw - 8);
  } else {
    lv_obj_add_flag(c.logo, LV_OBJ_FLAG_HIDDEN);
    lv_obj_set_pos(c.airline, X, 40);
    lv_obj_set_width(c.airline, W);
  }
  if (in.from[0] || in.to[0]) {
    lv_label_set_text_fmt(c.route, "%s  " LV_SYMBOL_RIGHT "  %s", in.from[0] ? in.from : "?", in.to[0] ? in.to : "?");
    lv_label_set_text_fmt(c.cities, "%s - %s", in.fromCity, in.toCity);
  } else {
    lv_label_set_text(c.route, "");
    lv_label_set_text(c.cities, "");
  }
  lv_label_set_text(c.model, in.model[0] ? in.model : p.type);
  char b[64];
  if (p.reg[0] && in.owner[0] && strcmp(in.owner, in.airline)) snprintf(b, sizeof(b), "%s · %s", p.reg, in.owner);
  else snprintf(b, sizeof(b), "%s", p.reg);
  lv_label_set_text(c.reg, b);

  int w, h;
  const uint16_t* px = flightinfo::photo(w, h);
  if (px) {
    lv_image_cache_drop(&c.dsc);
    c.dsc = {};
    c.dsc.header.magic = LV_IMAGE_HEADER_MAGIC;
    c.dsc.header.cf = LV_COLOR_FORMAT_RGB565;
    c.dsc.header.w = w;
    c.dsc.header.h = h;
    c.dsc.header.stride = w * 2;
    c.dsc.data_size = (uint32_t)w * h * 2;
    c.dsc.data = (const uint8_t*)px;
    lv_image_set_src(c.photo, &c.dsc);
    lv_obj_center(c.photo);
    lv_obj_remove_flag(c.photo, LV_OBJ_FLAG_HIDDEN);
    lv_obj_add_flag(c.photoNote, LV_OBJ_FLAG_HIDDEN);
    lv_label_set_text(c.credit, in.by);
  } else {
    lv_obj_add_flag(c.photo, LV_OBJ_FLAG_HIDDEN);
    lv_obj_remove_flag(c.photoNote, LV_OBJ_FLAG_HIDDEN);
    const bool waiting = in.photo == flightinfo::PHOTO_WAIT && !flightinfo::timedOut();
    lv_label_set_text(c.photoNote, waiting ? "Loading photo..." : "No photo");
    lv_label_set_text(c.credit, "");
  }
  const char* st = "";
  if (!in.asked) st = "No PC: data from the radar only";
  else if (!in.got) st = flightinfo::timedOut() ? "The PC did not answer" : "Looking it up...";
  else if (!in.airline[0] && !in.model[0] && !flightinfo::photo(w, h)) st = "Not found online";
  lv_label_set_text(c.status, st);
}

void cardOpen(const Plane& p) {
  cardClose();
  CardUi& c = s->card;
  c.last = p;
  strlcpy(c.hex, p.hex, sizeof(c.hex));
  strlcpy(c.call0, p.call, sizeof(c.call0));
  c.root = lv_obj_create(s->body);
  lv_obj_remove_style_all(c.root);
  lv_obj_set_size(c.root, LV_PCT(100), LV_PCT(100));
  lv_obj_set_style_bg_color(c.root, lv_color_hex(C_TILE), 0);
  lv_obj_set_style_bg_opa(c.root, LV_OPA_COVER, 0);  // the radar must not show through
  lv_obj_set_style_radius(c.root, 16, 0);
  lv_obj_add_flag(c.root, LV_OBJ_FLAG_CLICKABLE);
  lv_obj_remove_flag(c.root, LV_OBJ_FLAG_SCROLLABLE);
  lv_obj_add_event_cb(c.root, onCard, LV_EVENT_CLICKED, nullptr);

  // Photo
  c.photoBox = lv_obj_create(c.root);
  lv_obj_remove_style_all(c.photoBox);
  lv_obj_set_pos(c.photoBox, 12, 10);
  lv_obj_set_size(c.photoBox, flightinfo::PHOTO_W, flightinfo::PHOTO_H);
  lv_obj_set_style_bg_color(c.photoBox, lv_color_hex(DISC), 0);
  lv_obj_set_style_bg_opa(c.photoBox, LV_OPA_COVER, 0);
  lv_obj_set_style_radius(c.photoBox, 12, 0);
  lv_obj_set_style_clip_corner(c.photoBox, true, 0);
  lv_obj_remove_flag(c.photoBox, (lv_obj_flag_t)(LV_OBJ_FLAG_CLICKABLE | LV_OBJ_FLAG_SCROLLABLE));
  c.photo = lv_image_create(c.photoBox);
  lv_obj_add_flag(c.photo, LV_OBJ_FLAG_HIDDEN);
  c.photoNote = text(c.photoBox, &deck_font_14, C_DIM);
  lv_obj_center(c.photoNote);
  c.credit = cardText(c.root, &deck_font_12, C_DIM, 12, 14 + flightinfo::PHOTO_H, flightinfo::PHOTO_W);

  // Who and where
  const int X = 250, W = 480 - X - 12;
  c.call = cardText(c.root, &deck_font_28, GREEN, X, 4, 0);
  lv_label_set_text(c.call, p.call);
  c.kind = text(c.root, &deck_font_12, C_DIM);
  lv_obj_align(c.kind, LV_ALIGN_TOP_RIGHT, -12, 16);
  c.airline = cardText(c.root, &deck_font_14, C_TEXT, X, 40, W);
  c.logo = lv_image_create(c.root);
  lv_obj_set_style_radius(c.logo, 4, 0);
  lv_obj_set_style_clip_corner(c.logo, true, 0);
  lv_obj_add_flag(c.logo, LV_OBJ_FLAG_HIDDEN);
  c.route = cardText(c.root, &deck_font_20, C_TEXT, X, 64, W);
  c.cities = cardText(c.root, &deck_font_12, C_DIM, X, 90, W);
  c.model = cardText(c.root, &deck_font_14, C_TEXT, X, 114, W);
  c.reg = cardText(c.root, &deck_font_12, C_DIM, X, 136, W);

  // Live numbers
  for (int i = 0; i < 4; i++) {
    const int x = 12 + i * 116;
    lv_obj_t* name = cardText(c.root, &deck_font_12, C_DIM, x, 188, 0);
    lv_label_set_text(name, STAT_NAME[i]);
    c.val[i] = cardText(c.root, &deck_font_20, C_TEXT, x, 204, 110);
  }
  c.status = cardText(c.root, &deck_font_12, C_DIM, 12, s->bodyH - 22, 300);
  lv_obj_t* hint = text(c.root, &deck_font_12, C_DIM, "Tap to close");
  lv_obj_align(hint, LV_ALIGN_BOTTOM_RIGHT, -12, -6);

  flightinfo::open(p.hex, p.call, p.reg);
  cardLive();
  cardInfo();
  c.infoSeq = flightinfo::info().seq;
}

// Every tick while it is open: what the agent sends, or that it never came.
void cardTick() {
  CardUi& c = s->card;
  if (!c.root) return;
  flightinfo::tick();
  const bool out = flightinfo::timedOut();
  if (flightinfo::info().seq != c.infoSeq || out != c.timedOut) {
    c.infoSeq = flightinfo::info().seq;
    c.timedOut = out;
    cardInfo();
  }
}

// New readings: the card's plane, found by its address (or callsign).
void cardData() {
  CardUi& c = s->card;
  if (!c.root) return;
  for (int i = 0; i < s->snap.count; i++) {
    const Plane& p = s->snap.planes[i];
    if (c.hex[0] ? !strcmp(p.hex, c.hex) : !strcmp(p.call, c.call0)) {
      c.last = p;
      cardLive();
      return;
    }
  }
}

// A tap on the selected plane opens its card.
void openSelected() {
  for (int i = 0; i < s->snap.count; i++)
    if (s->sel[0] && !strcmp(s->snap.planes[i].call, s->sel)) {
      cardOpen(s->snap.planes[i]);
      return;
    }
}

// --- Events ----------------------------------------------------------------------
void onDisc(lv_event_t* e) {
  lv_point_t pt;
  lv_indev_get_point(lv_indev_active(), &pt);
  lv_area_t a;
  lv_obj_get_coords(s->canvas, &a);
  const int x = pt.x - a.x1, y = pt.y - a.y1;
  int best = -1, bestD = 24 * 24;
  for (int i = 0; i < s->snap.count; i++) {
    int px, py;
    planeXY(s->snap.planes[i], millis(), px, py);
    const int d = (px - x) * (px - x) + (py - y) * (py - y);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  if (best >= 0 && !strcmp(s->snap.planes[best].call, s->sel)) {
    openSelected();
    return;
  }
  if (best >= 0) toggleSel(s->snap.planes[best].call);
  else s->sel[0] = 0;
  refreshPanel();
}

void onRow(lv_event_t* e) {
  const int i = (int)(intptr_t)lv_event_get_user_data(e);
  if (i < s->snap.count && !strcmp(s->snap.planes[i].call, s->sel)) {
    openSelected();
    return;
  }
  if (i < s->snap.count) toggleSel(s->snap.planes[i].call);
  refreshPanel();
}

void onDetails(lv_event_t*) { openSelected(); }

void onFilter(lv_event_t*) {
  companion::Settings& cs = companion::settings();
  cs.radarGnd = (cs.radarGnd + 1) % 3;  // airborne -> ground -> both
  companion::save();
  s->seq = 0xFFFFFFFF;  // the snapshot is filtered again on the next tick
}

// The town at the centre: the place's name up to its first comma.
void placeText() {
  String c = companion::settings().city;
  const int comma = c.indexOf(',');
  if (comma >= 0) c = c.substring(0, comma);
  c.trim();
  if (strcmp(lv_label_get_text(s->place), c.c_str())) lv_label_set_text(s->place, c.c_str());
}

// The map for the disc at its scale (planeXY's px per km).
void wantMap() { radarmap::want(LUT_S, (R - 6) / (float)companion::settings().radarKm); }

// A new map (or none): the base picture again, and its credit.
void mapSync() {
  if (radarmap::seq() == s->mapSeq) return;
  s->mapSeq = radarmap::seq();
  buildBase();
  if (radarmap::rgb()) lv_obj_remove_flag(s->mapCredit, LV_OBJ_FLAG_HIDDEN);
  else lv_obj_add_flag(s->mapCredit, LV_OBJ_FLAG_HIDDEN);
}

void onRadius(lv_event_t*) {
  companion::Settings& cs = companion::settings();
  int i = 0;
  const int n = sizeof(companion::RADAR_KMS);
  while (i < n && companion::RADAR_KMS[i] != cs.radarKm) i++;
  cs.radarKm = companion::RADAR_KMS[(i + 1) % n];
  companion::save();
  for (auto& t : s->litAt) t = 0;
  flights::refreshSoon();
  radiusText();
  wantMap();
  mapSync();
}

// --- App -------------------------------------------------------------------------
void close() {
  flights::setActive(false);
  radarmap::drop();
  if (!s) return;
  if (s->card.root) {  // its widgets go with the app's view
    lv_image_cache_drop(&s->card.dsc);
    lv_image_cache_drop(&s->card.logoDsc);
    flightinfo::close();
  }
  heap_caps_free(s->base);
  heap_caps_free(s->px);
  heap_caps_free(s->lut);
  delete s;  // the widgets go with the app's view
  s = nullptr;
}

void open(lv_obj_t* body, int w, int h) {
  close();
  s = new (std::nothrow) State();
  if (s) {
    s->base = (uint32_t*)heap_caps_aligned_alloc(64, LUT_S * LUT_S * 4, MALLOC_CAP_SPIRAM);
    s->px = (uint32_t*)heap_caps_aligned_alloc(64, LUT_S * LUT_S * 4, MALLOC_CAP_SPIRAM);
    s->lut = (uint16_t*)heap_caps_malloc(LUT_S * LUT_S * 2, MALLOC_CAP_SPIRAM);
  }
  if (!s || !s->base || !s->px || !s->lut) {
    close();
    lv_obj_center(text(body, &deck_font_20, C_DIM, "Not enough memory"));
    return;
  }
  s->body = body;
  s->bodyH = h;
  buildLut();
  wantMap();  // from the SD card at once when it was made before
  buildBase();
  s->mapSeq = radarmap::seq();
  memcpy(s->px, s->base, LUT_S * LUT_S * 4);

  // Disc
  s->canvas = lv_canvas_create(body);
  lv_canvas_set_buffer(s->canvas, s->px, LUT_S, LUT_S, LV_COLOR_FORMAT_ARGB8888);
  lv_obj_set_pos(s->canvas, DISC_X, DISC_Y);
  lv_obj_add_flag(s->canvas, LV_OBJ_FLAG_CLICKABLE);
  lv_obj_add_event_cb(s->canvas, onDisc, LV_EVENT_CLICKED, nullptr);
  lv_obj_add_event_cb(s->canvas, onDiscDraw, LV_EVENT_DRAW_POST, nullptr);
  const lv_color_t dimGreen = lv_color_hex(0x3E8A6A);
  lv_obj_t* n = text(body, &deck_font_14, 0, "N");
  lv_obj_set_style_text_color(n, dimGreen, 0);
  lv_obj_set_pos(n, DISC_X + LUT_R - 5, DISC_Y + LUT_R - R + 4);
  for (int k = 0; k < 2; k++) {
    s->ring[k] = text(body, &deck_font_12, 0);
    lv_obj_set_style_text_color(s->ring[k], dimGreen, 0);
    lv_obj_set_pos(s->ring[k], DISC_X + LUT_R + 4, DISC_Y + LUT_R - R * (k + 1) / 3 + 2);
  }
  s->msg = text(body, &deck_font_14, LABEL);
  lv_obj_set_width(s->msg, LUT_S);
  lv_obj_set_style_text_align(s->msg, LV_TEXT_ALIGN_CENTER, 0);
  lv_obj_set_pos(s->msg, DISC_X, DISC_Y + LUT_R + 26);
  // The square's corners. Bottom left: the map's credit, while there is a map
  s->mapCredit = text(body, &deck_font_12, 0, "Esri\nOSM");
  lv_obj_set_style_text_color(s->mapCredit, dimGreen, 0);
  lv_obj_set_style_text_opa(s->mapCredit, LV_OPA_60, 0);
  lv_obj_set_pos(s->mapCredit, DISC_X + 2, DISC_Y + LUT_S - 30);
  if (!radarmap::rgb()) lv_obj_add_flag(s->mapCredit, LV_OBJ_FLAG_HIDDEN);
  // Bottom right: the radius (tap to change), "PC" under it when the agent fetched the data
  s->radius = text(body, &deck_font_12, FOOT);
  lv_obj_set_style_text_align(s->radius, LV_TEXT_ALIGN_RIGHT, 0);
  lv_obj_set_width(s->radius, 46);
  lv_obj_set_pos(s->radius, DISC_X + LUT_S - 48, DISC_Y + LUT_S - 30);
  lv_obj_add_flag(s->radius, LV_OBJ_FLAG_CLICKABLE);
  lv_obj_set_ext_click_area(s->radius, 12);
  lv_obj_add_event_cb(s->radius, onRadius, LV_EVENT_CLICKED, nullptr);
  // Top right: the town at the centre, cut with dots when long (the disc's edge is near)
  s->place = text(body, &deck_font_12, FOOT);
  lv_obj_set_size(s->place, 76, lv_font_get_line_height(&deck_font_12));
  lv_label_set_long_mode(s->place, LV_LABEL_LONG_MODE_DOTS);
  lv_obj_set_style_text_align(s->place, LV_TEXT_ALIGN_RIGHT, 0);
  lv_obj_set_pos(s->place, DISC_X + LUT_S - 78, DISC_Y);
  placeText();
  // Top left: the legend
  for (int k = 0; k < 3; k++) {
    lv_obj_t* sq = lv_obj_create(body);
    lv_obj_remove_style_all(sq);
    lv_obj_set_size(sq, 7, 7);
    lv_obj_set_style_bg_color(sq, lv_color_hex(KIND_COL[k]), 0);
    lv_obj_set_style_bg_opa(sq, LV_OPA_COVER, 0);
    lv_obj_set_pos(sq, DISC_X + 3, DISC_Y + 5 + k * 13);
    lv_obj_t* l = text(body, &deck_font_12, FOOT, KIND_SHORT[k]);
    lv_obj_set_pos(l, DISC_X + 14, DISC_Y + k * 13);
  }

  // Side panel
  lv_obj_t* panel = lv_obj_create(body);
  lv_obj_remove_style_all(panel);
  lv_obj_set_pos(panel, PX, 4);
  lv_obj_set_size(panel, PW, h - 8);
  lv_obj_set_style_bg_color(panel, lv_color_hex(C_TILE), 0);
  lv_obj_set_style_bg_opa(panel, s_theme == THEME_GLASS ? LV_OPA_50 : LV_OPA_COVER, 0);
  lv_obj_set_style_radius(panel, 16, 0);
  lv_obj_remove_flag(panel, LV_OBJ_FLAG_SCROLLABLE);

  lv_obj_t* hdr = text(panel, &deck_font_14, C_DIM, "NEARBY");
  lv_obj_set_pos(hdr, 12, 14);
  s->count = text(panel, &deck_font_14, GREEN);
  lv_obj_set_pos(s->count, 12 + textW("NEARBY", &deck_font_14) + 8, 14);
  s->chip = qpButton(panel, PW - 8 - 78, 6, 78, "", false);
  lv_obj_set_height(s->chip, 30);
  s->chipText = lv_obj_get_child(s->chip, 0);
  lv_obj_set_style_text_font(s->chipText, &deck_font_12, 0);
  lv_obj_add_event_cb(s->chip, onFilter, LV_EVENT_CLICKED, nullptr);

  for (int i = 0; i < ROWS; i++) {
    RowUi& r = s->rows[i];
    r.box = lv_obj_create(panel);
    lv_obj_remove_style_all(r.box);
    lv_obj_set_pos(r.box, 6, LIST_Y + i * ROW_H);
    lv_obj_set_size(r.box, PW - 12, ROW_H - 2);
    lv_obj_set_style_radius(r.box, 8, 0);
    lv_obj_set_style_bg_color(r.box, lv_color_hex(GREEN), 0);
    lv_obj_add_flag(r.box, LV_OBJ_FLAG_CLICKABLE);
    lv_obj_remove_flag(r.box, LV_OBJ_FLAG_SCROLLABLE);
    lv_obj_add_event_cb(r.box, onRow, LV_EVENT_CLICKED, (void*)(intptr_t)i);
    r.bar = lv_obj_create(r.box);
    lv_obj_remove_style_all(r.bar);
    lv_obj_set_size(r.bar, 3, ROW_H - 12);
    lv_obj_set_pos(r.bar, 4, 5);
    lv_obj_set_style_bg_opa(r.bar, LV_OPA_COVER, 0);
    r.call = text(r.box, &deck_font_14, C_TEXT);
    lv_obj_set_pos(r.call, 12, 4);
    r.alt = text(r.box, &deck_font_12, C_DIM);
    lv_obj_set_pos(r.alt, 80, 6);
    r.dist = text(r.box, &deck_font_14, C_TEXT);
    lv_obj_align(r.dist, LV_ALIGN_TOP_RIGHT, -6, 4);
    lv_obj_add_flag(r.box, LV_OBJ_FLAG_HIDDEN);
  }

  lv_obj_t* sep = lv_obj_create(panel);
  lv_obj_remove_style_all(sep);
  lv_obj_set_size(sep, PW - 24, 1);
  lv_obj_set_pos(sep, 12, DET_Y - 6);
  lv_obj_set_style_bg_color(sep, lv_color_hex(C_DIM), 0);
  lv_obj_set_style_bg_opa(sep, LV_OPA_40, 0);
  // The details open the selected plane's card
  lv_obj_t* det = lv_obj_create(panel);
  lv_obj_remove_style_all(det);
  lv_obj_set_pos(det, 0, DET_Y - 4);
  lv_obj_set_size(det, PW, h - 8 - (DET_Y - 4));
  lv_obj_add_flag(det, LV_OBJ_FLAG_CLICKABLE);
  lv_obj_add_event_cb(det, onDetails, LV_EVENT_CLICKED, nullptr);
  s->detHint = text(panel, &deck_font_14, C_DIM, "Tap a plane");
  lv_obj_set_pos(s->detHint, 12, DET_Y + 8);
  s->detCall = text(panel, &deck_font_20, GREEN);
  lv_obj_set_pos(s->detCall, 12, DET_Y);
  s->detKind = text(panel, &deck_font_12, C_DIM);
  lv_obj_align(s->detKind, LV_ALIGN_TOP_RIGHT, -12, DET_Y + 6);
  s->detL1 = text(panel, &deck_font_14, C_TEXT);
  lv_obj_set_pos(s->detL1, 12, DET_Y + 26);
  s->detL2 = text(panel, &deck_font_14, C_DIM);
  lv_obj_set_pos(s->detL2, 12, DET_Y + 46);
  s->detTrack = text(panel, &deck_font_14, C_DIM);
  lv_obj_align(s->detTrack, LV_ALIGN_TOP_RIGHT, -12, DET_Y + 46);

  radiusText();
  refreshPanel();
  refreshMessage();
  flights::setActive(true);
  (void)w;
}

void tick() {
  if (!s || !s->canvas) return;
  const uint32_t now = millis();
  if (now - s->frameAt < FRAME_MS) return;
  s->frameAt = now;

  // New data: brightness follows the callsign, not the position in the list
  char prevCall[flights::MAX][10];
  uint32_t prevLit[flights::MAX];
  uint8_t prevSlot[flights::MAX];
  const int prevN = s->snap.count;
  for (int i = 0; i < prevN; i++) {
    strlcpy(prevCall[i], s->snap.planes[i].call, 10);
    prevLit[i] = s->litAt[i];
    prevSlot[i] = s->slot[i];
  }
  flights::snapshot(s->snap, companion::settings().radarGnd);
  if (s->snap.seq != s->seq) {
    for (int i = 0; i < s->snap.count; i++) {
      s->litAt[i] = 0;
      s->slot[i] = 0;
      for (int k = 0; k < prevN; k++)
        if (!strcmp(prevCall[k], s->snap.planes[i].call)) {
          s->litAt[i] = prevLit[k];
          s->slot[i] = prevSlot[k];
          break;
        }
    }
    s->seq = s->snap.seq;
    if (s->snap.state == flights::State::Error && s->lastState != flights::State::Error)
      deckToastShow(s->snap.httpCode >= 400 && s->snap.httpCode < 500 ? "Radar: the API rejected the request"
                                                                       : "Radar: the API is not responding",
                    2500);
    s->lastState = s->snap.state;
    announceEmergencies();
    radiusText();
    refreshPanel();
    refreshMessage();
    cardData();
  }
  cardTick();
  static uint32_t mapCheckAt = 0;  // the place may change in the portal while it is open
  if (now - mapCheckAt >= 1000) {
    mapCheckAt = now;
    wantMap();
    placeText();
  }
  mapSync();
  if (!s->card.root) drawFrame(now);  // hidden under the card
}

}  // namespace

const Def kRadar = {"radar", "Radar", "mdi:radar", true, open, tick, close};

String radarTestHit(int x, int y) {
  if (!s || !s->canvas) return "radar not open";
  lv_point_t pt = {(int32_t)x, (int32_t)y};
  lv_obj_t* o = lv_indev_search_obj(lv_layer_top(), &pt);
  if (!o) o = lv_indev_search_obj(lv_screen_active(), &pt);
  if (!o) return "nothing";
  if (o == s->radius) return "radius";
  if (o == s->canvas) return "canvas";
  lv_area_t a;
  lv_obj_get_coords(o, &a);
  lv_obj_get_coords(s->radius, &a);
  char b[96];
  lv_area_t o2;
  lv_obj_get_coords(o, &o2);
  snprintf(b, sizeof(b), "other %p at %d,%d-%d,%d (radius at %d,%d-%d,%d)", (void*)o, (int)o2.x1, (int)o2.y1,
           (int)o2.x2, (int)o2.y2, (int)a.x1, (int)a.y1, (int)a.x2, (int)a.y2);
  return b;
}

bool radarTestCard(int n) {
  if (!s || !s->canvas) return false;
  if (n < 0) {
    cardClose();
    return true;
  }
  if (n >= s->snap.count) return false;
  cardOpen(s->snap.planes[n]);
  return true;
}

}  // namespace app
