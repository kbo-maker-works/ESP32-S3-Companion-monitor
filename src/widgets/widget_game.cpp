// Game widget ({"type": "widget", "widget": "game"}): the game the PC plays, as
// RTSS sees it drawing (pc-agent/td_game.py): its icon and name, the frame rate
// big, in green / amber / red by its pace, and the frame time and the GPU's
// temperature under it. Without a game, a gamepad and "No game running". From
// the tile's PC ("pc"), else the active one; an offline PC is dimmed.
//
// The icon comes from the agent's cover server (/icon, RGB565A8) at the size
// the tile shows it, once per game and size; the widgets share the last one.
#include "widgets/widget.h"
#include "ui/deck_ui_int.h"
#include <esp_heap_caps.h>
#include <math.h>
#include <memory>
#include <new>

namespace widget {
namespace {

using namespace deckui;

// The agent's metric ids (pc-agent/touchdeck_agent.py Metrics).
constexpr uint8_t M_GPU_TEMP = 5, M_FPS = 12, M_FRAMETIME = 13;
constexpr uint32_t RETRY_MS = 10000;  // an icon that didn't come: ask again after this
constexpr int GAP = 10;               // between the icon and the text

// A game's icon as LVGL draws it; the pixels go with it.
struct Icon {
  char id[9] = {};
  int px = 0;
  uint8_t* pixels = nullptr;
  lv_image_dsc_t dsc = {};
  ~Icon() {
    lv_image_cache_drop(&dsc);
    heap_caps_free(pixels);
  }
};
// The last icon fetched: a widget that wants it takes a share. Dropped once no
// game is shown and no widget holds it.
std::shared_ptr<Icon> s_last;

struct State {
  String pc;
  lv_obj_t *root = nullptr, *iconBox = nullptr, *img = nullptr, *glyph = nullptr;
  lv_obj_t *text = nullptr, *name = nullptr, *fpsRow = nullptr, *fps = nullptr, *unit = nullptr, *sub = nullptr;
  lv_obj_t* empty = nullptr;
  std::shared_ptr<Icon> icon;  // on screen
  int iconPx = 0;              // the icon box's side
  uint32_t glyphCp = 0;
  int glyphPx = 0;
  bool vertical = false, big = false, twoLines = false;
  bool playing = false;        // the layout shown: a game, or the empty state
  int nameW = 0;
  uint32_t asked = 0;          // millis() of the last fetch, 0 = none pending
  char askedId[9] = {};
  int w = 0, h = 0;
  uint32_t key = UINT32_MAX;   // pcVersion() and the icon shown
  bool relayout = true;
};

lv_obj_t* plain(lv_obj_t* parent) {
  lv_obj_t* o = lv_obj_create(parent);
  lv_obj_remove_style_all(o);
  lv_obj_remove_flag(o, (lv_obj_flag_t)(LV_OBJ_FLAG_SCROLLABLE | LV_OBJ_FLAG_CLICKABLE));
  return o;
}

lv_obj_t* label(lv_obj_t* parent, const lv_font_t* font, lv_opa_t opa = LV_OPA_COVER) {
  lv_obj_t* l = lv_label_create(parent);
  lv_obj_set_style_text_font(l, font, 0);
  lv_obj_set_style_text_opa(l, opa, 0);
  lv_label_set_text(l, "");
  lv_obj_remove_flag(l, LV_OBJ_FLAG_CLICKABLE);
  return l;
}

void show(lv_obj_t* o, bool on) {
  if (on) lv_obj_remove_flag(o, LV_OBJ_FLAG_HIDDEN);
  else lv_obj_add_flag(o, LV_OBJ_FLAG_HIDDEN);
}

void setText(lv_obj_t* l, const char* t) {
  if (strcmp(lv_label_get_text(l), t)) lv_label_set_text(l, t);
}

// The tile's PC, else the active one.
const PcSource* pick(const State* s) { return s->pc.length() ? pcSource(s->pc) : pcActive(); }

float value(const PcSource* pc, uint8_t id) {
  if (!pc) return NAN;
  for (uint8_t i = 0; i < pc->data.count; i++)
    if (pc->data.metrics[i].id == id) return pc->data.metrics[i].value;
  return NAN;
}

// The pace's colour: smooth, playable, choppy.
uint32_t fpsColor(float fps) { return fps >= 60 ? C_OK : fps >= 30 ? C_WARN : C_CRIT; }

// Icon font sizes the deck already draws elsewhere (deck_icons.cpp MAX_FONTS).
int glyphSize(int want) {
  static const int kSizes[] = {40, 28, 20, 16, 14};
  for (int px : kSizes)
    if (want >= px) return px;
  return 14;
}

// The gamepad: in the icon box while the icon is missing, and as the empty state.
void setGlyph(State* s, int px) {
  const uint32_t cp = iconsReady() ? iconCodepoint("mdi:gamepad-variant") : 0;
  const lv_font_t* f = cp ? iconFont(px, cp) : nullptr;
  if (!f || (cp == s->glyphCp && px == s->glyphPx)) return;
  char u[5];
  iconUtf8(cp, u);
  lv_obj_set_style_text_font(s->glyph, f, 0);
  lv_label_set_text(s->glyph, u);
  lv_obj_center(s->glyph);
  s->glyphCp = cp;
  s->glyphPx = px;
}

void* create(lv_obj_t* t, const char* variant, const char* pc) {
  (void)variant;
  State* s = new (std::nothrow) State();
  if (!s) return nullptr;
  s->pc = pc ? pc : "";
  s->root = plain(t);
  lv_obj_set_size(s->root, LV_PCT(100), LV_PCT(100));
  s->iconBox = plain(s->root);
  s->img = lv_image_create(s->iconBox);
  lv_obj_remove_flag(s->img, LV_OBJ_FLAG_CLICKABLE);
  lv_obj_center(s->img);
  show(s->img, false);
  s->glyph = label(s->iconBox, &deck_font_12, LV_OPA_60);
  s->text = plain(s->root);
  lv_obj_set_flex_flow(s->text, LV_FLEX_FLOW_COLUMN);
  lv_obj_set_style_pad_row(s->text, 1, 0);
  s->name = label(s->text, &deck_font_14);
  s->fpsRow = plain(s->text);
  lv_obj_set_size(s->fpsRow, LV_SIZE_CONTENT, LV_SIZE_CONTENT);
  lv_obj_set_flex_flow(s->fpsRow, LV_FLEX_FLOW_ROW);
  lv_obj_set_flex_align(s->fpsRow, LV_FLEX_ALIGN_START, LV_FLEX_ALIGN_END, LV_FLEX_ALIGN_END);
  lv_obj_set_style_pad_column(s->fpsRow, 4, 0);
  s->fps = label(s->fpsRow, &deck_font_28);
  s->unit = label(s->fpsRow, &deck_font_12, LV_OPA_60);
  lv_obj_set_style_pad_bottom(s->unit, 3, 0);  // on the number's baseline
  lv_label_set_text(s->unit, "FPS");
  s->sub = label(s->text, &deck_font_12, LV_OPA_70);
  s->empty = label(s->root, &deck_font_12, LV_OPA_60);
  lv_obj_set_style_text_align(s->empty, LV_TEXT_ALIGN_CENTER, 0);
  return s;
}

// The name in one line, or two in a big tile when it needs them; dots at the end.
void setName(State* s, const char* name) {
  const lv_font_t* f = lv_obj_get_style_text_font(s->name, LV_PART_MAIN);
  int lines = 1;
  if (s->twoLines) {
    lv_point_t sz;
    lv_text_get_size(&sz, name, f, 0, 0, s->nameW, LV_TEXT_FLAG_NONE);
    if (sz.y > lineH(f)) lines = 2;
  }
  lv_obj_set_height(s->name, lineH(f) * lines);
  setText(s->name, name);
}

// With a game: the icon on the left and the text beside it, or in a narrow,
// tall tile the icon on top and the text centred under it. Without one: the
// gamepad big in the middle and the words under it.
void layout(State* s) {
  s->glyphPx = 0;  // re-centred at the new size
  lv_obj_set_width(s->empty, s->w);
  lv_obj_align(s->empty, LV_ALIGN_BOTTOM_MID, 0, 0);
  if (!s->playing) {
    const int px = glyphSize(LV_MIN(s->w, s->h - 20) * 2 / 3);
    lv_obj_set_size(s->iconBox, px + 4, px + 4);
    lv_obj_align(s->iconBox, LV_ALIGN_CENTER, 0, s->h >= 60 ? -8 : 0);
    s->iconPx = 0;  // no icon wanted
    return;
  }
  s->vertical = s->w < 130 && s->h >= s->w;
  s->big = s->vertical ? s->h >= 150 : s->h >= 96 && s->w >= 160;
  const lv_font_t* fpsFont = s->big ? &deck_font_28 : &deck_font_20;
  const lv_font_t* nameFont = s->big ? &deck_font_14 : &deck_font_12;
  lv_obj_set_style_text_font(s->fps, fpsFont, 0);
  lv_obj_set_style_text_font(s->name, nameFont, 0);
  const int textH = lineH(nameFont) + lineH(fpsFont) + lineH(&deck_font_12) + 2;
  int side = s->vertical ? LV_MIN(s->w - 8, s->h - textH - 6) : LV_MIN(s->h - 8, s->w * 2 / 5);
  side = LV_MAX(16, LV_MIN(side, 96));
  s->iconPx = side;
  lv_obj_set_size(s->iconBox, side, side);
  lv_label_set_long_mode(s->name, LV_LABEL_LONG_MODE_DOTS);
  s->nameW = s->vertical ? s->w : LV_MAX(20, s->w - side - GAP);
  s->twoLines = s->big && !s->vertical && s->h >= 120;
  lv_obj_set_width(s->name, s->nameW);
  lv_obj_set_width(s->sub, s->nameW);
  lv_obj_set_size(s->text, s->nameW, LV_SIZE_CONTENT);
  if (s->vertical) {
    const int top = LV_MAX(0, (s->h - side - textH - 6) / 2);
    lv_obj_align(s->iconBox, LV_ALIGN_TOP_MID, 0, top);
    lv_obj_set_flex_align(s->text, LV_FLEX_ALIGN_START, LV_FLEX_ALIGN_CENTER, LV_FLEX_ALIGN_CENTER);
    lv_obj_set_style_text_align(s->name, LV_TEXT_ALIGN_CENTER, 0);
    lv_obj_set_style_text_align(s->sub, LV_TEXT_ALIGN_CENTER, 0);
    lv_obj_set_pos(s->text, 0, top + side + 6);
  } else {
    lv_obj_align(s->iconBox, LV_ALIGN_LEFT_MID, 0, 0);
    lv_obj_set_flex_align(s->text, LV_FLEX_ALIGN_START, LV_FLEX_ALIGN_START, LV_FLEX_ALIGN_START);
    lv_obj_set_style_text_align(s->name, LV_TEXT_ALIGN_LEFT, 0);
    lv_obj_set_style_text_align(s->sub, LV_TEXT_ALIGN_LEFT, 0);
    lv_obj_align(s->text, LV_ALIGN_LEFT_MID, side + GAP, 0);
  }
}

// Takes a finished fetch for every widget (any of them may take it).
void takeFetched() {
  String id;
  int px;
  uint8_t* pixels = nullptr;
  if (!httpIconTake(id, px, pixels) || !pixels) return;
  auto icon = std::shared_ptr<Icon>(new (std::nothrow) Icon());
  if (!icon) {
    heap_caps_free(pixels);
    return;
  }
  strlcpy(icon->id, id.c_str(), sizeof(icon->id));
  icon->px = px;
  icon->pixels = pixels;
  icon->dsc.header.magic = LV_IMAGE_HEADER_MAGIC;
  icon->dsc.header.cf = LV_COLOR_FORMAT_RGB565A8;
  icon->dsc.header.w = icon->dsc.header.h = px;
  icon->dsc.header.stride = px * 2;  // of the colour plane; the alpha plane follows it
  icon->dsc.data_size = px * px * 3;
  icon->dsc.data = pixels;
  s_last = icon;
}

// The icon the tile wants: shown when it is here, else asked for.
// True when what is on screen changed.
bool syncIcon(State* s, const PcSource* pc, const char* want) {
  bool changed = false;
  if (s->icon && (strcmp(s->icon->id, want) || s->icon->px != s->iconPx)) {
    lv_image_set_src(s->img, nullptr);  // before its pixels go
    s->icon.reset();
    changed = true;
  }
  if (!want[0]) {
    if (s_last && s_last.use_count() == 1) s_last.reset();
  } else if (!s->icon) {
    if (s_last && !strcmp(s_last->id, want) && s_last->px == s->iconPx) {
      s->icon = s_last;
      lv_image_set_src(s->img, &s->icon->dsc);
      lv_obj_center(s->img);
      changed = true;
    } else if (pc && pc->artPort && !pc->viaSerial &&
               (strcmp(s->askedId, want) || millis() - s->asked >= RETRY_MS)) {
      if (httpIconFetch(pc->ip, pc->artPort, want, s->iconPx)) {
        strlcpy(s->askedId, want, sizeof(s->askedId));
        s->asked = millis();
      }
    }
  }
  show(s->img, (bool)s->icon);
  return changed;
}

bool update(void* p) {
  State* s = (State*)p;
  if (!s || !s->w) return false;
  takeFetched();
  const PcSource* pc = pick(s);
  const PcState* st = pcStateOf(pc);  // null while offline
  const char* game = st ? st->game : "";
  const bool playing = game[0];
  bool changed = false;
  if (s->relayout || playing != s->playing) {  // a new size, or a game starts or ends
    s->relayout = false;
    s->playing = playing;
    layout(s);
    changed = true;
  }
  changed |= syncIcon(s, pc, playing ? st->gameIcon : "");
  // Only on a new packet, an icon or a new layout: the rest stays as it is.
  const uint32_t key = pcVersion() * 2 + (s->icon ? 1 : 0);
  if (key == s->key && !changed) return false;
  s->key = key;

  show(s->text, playing);
  lv_obj_set_style_opa(s->root, pc && pc->data.online ? LV_OPA_COVER : LV_OPA_50, 0);
  if (!playing) {
    setGlyph(s, glyphSize(LV_MIN(s->w, s->h - 20) * 2 / 3));
    show(s->glyph, true);
    show(s->empty, s->h >= 60);
    setText(s->empty, !pc ? "No PC yet" : pc->data.online ? "No game running" : "PC offline");
    return true;
  }
  show(s->empty, false);
  show(s->glyph, !s->icon);
  if (!s->icon) setGlyph(s, glyphSize(s->iconPx * 3 / 4));
  setName(s, game);
  const float fps = value(pc, M_FPS), ft = value(pc, M_FRAMETIME), gpuT = value(pc, M_GPU_TEMP);
  char b[40];
  if (isnan(fps) || fps <= 0) {
    setText(s->fps, "--");
    lv_obj_set_style_text_color(s->fps, lv_color_hex(C_TEXT), 0);
  } else {
    snprintf(b, sizeof(b), "%d", (int)lroundf(fps));
    setText(s->fps, b);
    lv_obj_set_style_text_color(s->fps, lv_color_hex(fpsColor(fps)), 0);
  }
  b[0] = 0;
  if (!isnan(ft) && ft > 0) snprintf(b, sizeof(b), "%.1f ms", ft);
  if (!isnan(gpuT) && s->w >= 140) {
    const size_t n = strlen(b);
    snprintf(b + n, sizeof(b) - n, "%sGPU %d\xC2\xB0" "C", n ? "  " : "", (int)lroundf(gpuT));
  }
  setText(s->sub, b);
  show(s->sub, b[0] && (s->big || s->h >= 64));
  show(s->name, s->h >= 44 || s->vertical);
  return true;
}

void resize(void* p, int w, int h) {
  State* s = (State*)p;
  if (!s || (s->w == w && s->h == h)) return;
  s->w = w;
  s->h = h;
  lv_obj_set_size(s->root, w, h);
  s->relayout = true;
}

// Its objects went with the tile before this: only the state is left.
void destroy(void* p) { delete (State*)p; }

const Variant kVariants[] = {{"card", "Game"}};

}  // namespace

// "pc": the editors offer the tile's PC (else the active one).
extern const Def kGameWidget = {"game", "Game", nullptr, kVariants, 1, create, update, resize, destroy,
                                nullptr, true};

}  // namespace widget
