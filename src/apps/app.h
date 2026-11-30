// Apps: full-screen views opened from a tile ("tap": {"action": "app", "app": "<id>"}).
//
// An app gets an empty LVGL container below the deck's top bar (back = swipe in
// from the left edge)
// and builds whatever it wants in it. The deck opens and closes it like a
// detail card, with the same animation from and back into its tile.
//
// To add an app: write its open/tick/close (see app.cpp), then add a line to
// the registry there. It shows up in the portal's tile editor ("On tap > App")
// on its own.
#ifndef APP_H
#define APP_H

#include <lvgl.h>
#include <stddef.h>

namespace app {

struct Def {
  const char* id;    // used in deck.json: "app": "radar"
  const char* name;  // header title and default tile label
  const char* icon;  // default tile icon, "mdi:<name>"
  bool ready;        // false: not written yet, "Coming soon" in the "+" picker
  // Build the view in `body` (w x h, below the header). Called once per open.
  void (*open)(lv_obj_t* body, int w, int h);
  // Every loop while open (optional): refresh data, animate.
  void (*tick)();
  // On close, before the view is deleted (optional): stop work, free memory.
  void (*close)();
  bool pc = false;   // uses a PC agent: the portal lets it have a PC of its own
  bool awake = false;  // the screen does not go to sleep while it is open
};

const Def* find(const char* id);
// The registered apps, in portal order: get(0) .. get(count() - 1).
size_t count();
const Def* get(size_t i);

}  // namespace app

#endif  // APP_H
