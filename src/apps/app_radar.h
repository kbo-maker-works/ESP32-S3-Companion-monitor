// Radar app (app_radar.cpp): air traffic around the companion's location.
#ifndef APP_RADAR_H
#define APP_RADAR_H

#include <Arduino.h>
#include "apps/app.h"

namespace app {
extern const Def kRadar;
// Bench hook (POST /api/deck/tap?radar=<n>): with the Radar app open, opens the
// flight card of its n-th nearest plane (-1 closes it). False when it cannot.
bool radarTestCard(int n);
// Bench hook (?radar=hit&x=&y=): what a touch at that screen point would hit.
String radarTestHit(int x, int y);
}

#endif  // APP_RADAR_H
