// IA app (app_ia.cpp): Claude plan usage (5 h and 7 d windows) and the context
// fill of the latest Claude Code session, from the PC companion.
#ifndef APP_IA_H
#define APP_IA_H

#include "apps/app.h"

namespace app {
extern const Def kIa;
// Bench hook (POST /api/deck/tap?ia=list|crew): the AI app's view, as its chip
// would set it. False when the app is not open.
bool iaTestView(bool crew);
}

#endif  // APP_IA_H
