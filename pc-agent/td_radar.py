#!/usr/bin/env python3
"""
Air traffic for the deck's Radar app and widget, fetched here so the deck only
draws it. The free ADS-B APIs of adsb.lol and adsb.fi (no key, same readsb v2
JSON), tried in that order; one that answers 429 is skipped until its quota
resets.

The deck asks while the radar is on screen, with the signed command
"radar:<lat>:<lon>:<km>", renewed every ~20 s. For a minute after each request
this fetches every 12 s and pushes the planes, already parsed:

    POST http://<deck>/api/pc/flights
    {"pc_id", "lat", "lon", "km", "src", "code", "total",
     "p": [[call, type, reg, dist_dm, bearing, alt, gs, track, vrate, squawk, kind, ground, hex], ...]}

dist_dm: tenths of a km from the centre. alt: feet, -1 = on the ground, null =
unknown. vrate: ft/min, null = unknown. squawk: its 4 digits as a number
(7700), 0 = none. kind: 0 airliner, 1 military, 2 cargo. It covers 1.5 times
the radius: the deck draws the planes past it on the disc's edge. code != 200:
every source failed (the deck's own fetch would too, from the same network).

When the deck stops asking (radar closed, PC asleep) this stops too, and the
deck fetches by itself.

The flight card. When it opens, the deck asks "flight:<hex>:<callsign>:<have
photo 0/1>:<registration>" and this looks the plane up on adsbdb.com (route and
airline by callsign, the operator by the callsign's ICAO prefix when there is
no route, as military flights; model and owner by hex, hexdb.io for the planes
adsbdb lacks;
cached in ~/.touchdeck/radar_cache.json) and finds a photo: planespotters.net
when ~/.touchdeck/radar.json names a contact (its API needs one in the
User-Agent; by hex, then by registration, which finds the military ones),
else the one adsbdb links (airport-data.com), else hexdb.io's.
Without planespotters most planes have no photo: the others hold few. The photo is resized here (sips on macOS, Pillow when
installed) to fit 224 x 150 and pushed; the deck keeps it on its SD card.

    POST http://<deck>/api/pc/flights/info    {"pc_id", "hex", "airline", "model", "owner",
                                               "from": [iata, city], "to": [iata, city], "photo", "by"}
    POST http://<deck>/api/pc/flights/photo?pc_id=&hex=&by=   multipart "photo", baseline JPEG
    POST http://<deck>/api/pc/flights/logo?pc_id=&code=       the airline's logo (IATA code)

The logos come from pics.avs.io by IATA code (no key), laid on white and
fitted to 66 x 22; kept in ~/.touchdeck/logos, and on the deck's SD card.

The map behind the disc. The deck asks "radarmap:<key>:<lat>:<lon>:<side>:<px
per km>" when its SD card has no map for that place and radius;
td_radar_map.py makes it and it goes back as a JPEG:

    POST http://<deck>/api/pc/flights/map?pc_id=&key=   multipart, baseline JPEG

~/.touchdeck/radar.json (optional):
{
  "contact": "https://example.org/you"   # or an email: planespotters.net's photos
}

Standard library only. touchdeck_agent.py starts it.

Try it without the deck:   python td_radar.py 40.4168 -3.7038 25
                           python td_radar.py --card 3444c4 IBE03GA
"""
import argparse
import json
import math
import os
import shutil
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid

REFRESH_S = 12        # as the deck's own fetch (flight_service.h REFRESH_MS)
HOLD_S = 60           # a request keeps it fetching this long
RIM_FACTOR = 1.5      # flight_service.h RIM_FACTOR
ALL, RIM = 80, 16     # nearest in the radius, and past it (flight_service.h)
BLOCK_DEFAULT_S = 3600
TIMEOUT_S = 10
UA = "desktop-companion-agent/1.0"
KMS = (10, 25, 50, 100)  # companion_settings.h RADAR_KMS

HOME = os.path.join(os.path.expanduser("~"), ".touchdeck")
CONFIG_FILE = os.path.join(HOME, "radar.json")
CACHE_FILE = os.path.join(HOME, "radar_cache.json")
ADSBDB = "https://api.adsbdb.com/v0"
HEXDB = "https://hexdb.io"  # more planes than adsbdb (light aircraft, regionals), few photos
PLANESPOTTERS = "https://api.planespotters.net/pub/photos/hex/%s"
PLANESPOTTERS_REG = "https://api.planespotters.net/pub/photos/reg/%s"
LOGO_URL = "https://pics.avs.io/198/66/%s.png"  # 3:1, as the deck's box
LOGO_W, LOGO_H = 66, 22                       # flight_info.h
LOGO_DIR = os.path.join(HOME, "logos")
ROUTE_TTL_S = 6 * 3600        # a callsign's route can change from day to day
AIRCRAFT_TTL_S = 30 * 86400   # a plane's model and owner hardly do
MISS_TTL_S = 3600             # "unknown" answers, asked again after this
CACHE_MAX = 3000              # entries per kind
PHOTO_W, PHOTO_H = 224, 150   # flight_info.h
PHOTO_MAX = 96 * 1024
# Deck field sizes in bytes, terminator included (flight_info.h Info)
MAX_AIRLINE, MAX_MODEL, MAX_OWNER, MAX_CODE, MAX_CITY, MAX_BY = 39, 39, 39, 4, 31, 47

# Same readsb v2 JSON, only the array's key differs.
SOURCES = [
    ("adsb.lol", "https://api.adsb.lol/v2/point/%.4f/%.4f/%d", "ac"),
    ("adsb.fi", "https://opendata.adsb.fi/api/v2/lat/%.4f/lon/%.4f/dist/%d", "aircraft"),
]

# Field sizes on the deck, terminator included (flight_service.h Plane).
MAX_CALL, MAX_TYPE, MAX_REG = 9, 5, 8

# Military callsign prefixes (variable length) and cargo operators (3-letter
# ICAO), as the deck's own fetch (flight_service.cpp).
MIL_PREFIX = ("AME", "ASCOT", "BAF", "CNV", "CTM", "DUKE", "FAF", "GAF", "HKY", "IAM",
              "KING", "MMF", "NATO", "PAT", "RCH", "REACH", "RRR", "SPAR")
CARGO_ICAO = {"ABR", "ABW", "AHK", "AJT", "ATN", "BCS", "BOX", "CAO", "CKS", "CLX", "DHK", "DHL",
              "FDX", "GEC", "GTI", "ICV", "LCO", "MPH", "MSX", "NCA", "SWN", "TAY", "TPA", "UPS"}


def clip(text, max_bytes):
    b = str(text or "").encode("utf-8")[:max_bytes]
    return b.decode("utf-8", "ignore")


def classify(call, db_flags):
    if db_flags & 1:  # dbFlags bit 0 = military
        return 1
    if call.startswith(MIL_PREFIX):
        return 1
    return 2 if call[:3] in CARGO_ICAO else 0


def squawk_of(sq):
    sq = str(sq or "")
    return int(sq) if len(sq) == 4 and all(c in "01234567" for c in sq) else 0


def num(v):
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) else None


def parse(planes, lat0, lon0, km):
    """readsb v2 planes -> the deck's rows, the ALL nearest in the radius and the
    RIM nearest past it, nearest first; and how many are in the radius."""
    reach = km * RIM_FACTOR
    kx = math.cos(math.radians(lat0))
    rows = []
    for a in planes:
        lat, lon = num(a.get("lat")), num(a.get("lon"))
        if lat is None or lon is None:
            continue
        if str(a.get("category") or "").startswith("C"):  # C1-C3: airport ground vehicles
            continue
        dy = (lat - lat0) * 111.32
        dx = (lon - lon0) * 111.32 * kx
        dist = math.hypot(dx, dy)
        if dist > reach:
            continue
        call = (a.get("flight") or "").strip() or (a.get("r") or "").strip() or a.get("hex") or "?"
        alt_raw = a.get("alt_baro")
        alt = int(alt_raw) if num(alt_raw) is not None else (-1 if isinstance(alt_raw, str) else None)
        gs = int(round(num(a.get("gs")) or 0))
        track = num(a.get("track"))
        if track is None:
            track = num(a.get("true_heading"))
        vr = num(a.get("baro_rate"))
        if vr is None:
            vr = num(a.get("geom_rate"))
        ground = alt == -1 or (alt is not None and 0 <= alt < 500 and gs < 40)
        rows.append((dist, [
            call[:MAX_CALL],
            str(a.get("t") or "")[:MAX_TYPE],
            str(a.get("r") or "")[:MAX_REG],
            int(round(dist * 10)),
            round(math.degrees(math.atan2(dx, dy)) % 360, 1),
            alt,
            gs,
            int(round(track)) % 360 if track is not None else None,
            int(max(-32000, min(32000, vr))) if vr is not None else None,
            squawk_of(a.get("squawk")),
            classify(call, int(num(a.get("dbFlags")) or 0)),
            1 if ground else 0,
            str(a.get("hex") or "")[:6],
        ]))
    rows.sort(key=lambda r: r[0])
    inside = [r for d, r in rows if d <= km]
    past = [r for d, r in rows if d > km]
    return inside[:ALL] + past[:RIM], len(inside)


class Fetcher:
    """The sources in order, skipping one that is rate limited."""

    def __init__(self, verbose=False):
        self.verbose = verbose
        self.blocked = {}  # name -> time.monotonic() it is usable again

    def get(self, lat, lon, km):
        """(planes, source name, 200) or (None, "", http code of the last try)."""
        nm = int(math.ceil(km * RIM_FACTOR / 1.852))
        code = 429  # all blocked
        for name, fmt, key in SOURCES:
            if self.blocked.get(name, 0) > time.monotonic():
                continue
            req = urllib.request.Request(fmt % (lat, lon, nm), headers={"User-Agent": UA})
            try:
                with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
                    return json.load(r).get(key) or [], name, 200
            except urllib.error.HTTPError as e:
                code = e.code
                if e.code == 429:
                    secs = int(e.headers.get("x-ratelimit-reset") or e.headers.get("retry-after") or 0) or BLOCK_DEFAULT_S
                    self.blocked[name] = time.monotonic() + secs
                    print("radar: %s rate limited, skipped for %d s" % (name, secs), flush=True)
                elif self.verbose:
                    print("radar: %s HTTP %d" % (name, e.code), flush=True)
            except (urllib.error.URLError, OSError, ValueError) as e:
                code = -1
                if self.verbose:
                    print("radar: %s: %s" % (name, e), flush=True)
        return None, "", code


def load_json(path, default):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def get_json(url, ua):
    """The JSON, or None when the API does not know it (404 or "unknown ...")."""
    req = urllib.request.Request(url, headers={"User-Agent": ua, "Accept": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return None
        raise


def get_bytes(url, ua, limit=4 * 1024 * 1024):
    req = urllib.request.Request(url, headers={"User-Agent": ua})
    with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
        return r.read(limit)


def fit_jpeg(data):
    """A baseline JPEG that fits PHOTO_W x PHOTO_H: sips (macOS) or Pillow, else
    the original when it is small enough for the deck to scale it itself."""
    if shutil.which("sips"):
        with tempfile.TemporaryDirectory() as d:
            src, mid, out = os.path.join(d, "in"), os.path.join(d, "mid.bmp"), os.path.join(d, "out.jpg")
            with open(src, "wb") as f:
                f.write(data)
            # Its size, to fit the box keeping the aspect (-z takes height, width)
            info = subprocess.run(["sips", "-g", "pixelWidth", "-g", "pixelHeight", src],
                                  capture_output=True, text=True, timeout=10).stdout
            w = int(info.split("pixelWidth:")[1].split()[0])
            h = int(info.split("pixelHeight:")[1].split()[0])
            scale = min(PHOTO_W / w, PHOTO_H / h, 1.0)
            # Through BMP: sips keeps a progressive JPEG progressive (planespotters'
            # are), and the deck's decoder takes baseline only
            subprocess.run(["sips", "-s", "format", "bmp", "-z", str(max(1, int(h * scale))),
                            str(max(1, int(w * scale))), src, "--out", mid], check=True, capture_output=True, timeout=15)
            subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "80", mid, "--out", out],
                           check=True, capture_output=True, timeout=15)
            with open(out, "rb") as f:
                return f.read()
    try:
        import io
        from PIL import Image
        img = Image.open(io.BytesIO(data)).convert("RGB")
        img.thumbnail((PHOTO_W, PHOTO_H))
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=80, progressive=False)
        return buf.getvalue()
    except ImportError:
        return data if len(data) <= PHOTO_MAX else None


def flat_logo(png):
    """A logo (PNG with transparency) on white, fitted to LOGO_W x LOGO_H, as JPEG."""
    if shutil.which("sips"):
        with tempfile.TemporaryDirectory() as d:
            src, out = os.path.join(d, "l.png"), os.path.join(d, "l.jpg")
            with open(src, "wb") as f:
                f.write(png)
            # JPEG has no alpha: sips lays it on white
            subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "90", "-z", str(LOGO_H), str(LOGO_W),
                            src, "--out", out], check=True, capture_output=True, timeout=15)
            with open(out, "rb") as f:
                return f.read()
    try:
        import io
        from PIL import Image
        img = Image.open(io.BytesIO(png)).convert("RGBA")
        bg = Image.new("RGBA", img.size, (255, 255, 255, 255))
        bg.alpha_composite(img)
        bg = bg.convert("RGB").resize((LOGO_W, LOGO_H), Image.LANCZOS)
        buf = io.BytesIO()
        bg.save(buf, "JPEG", quality=90, progressive=False)
        return buf.getvalue()
    except ImportError:
        return None


class Cards:
    """The flight card's lookups, cached on disk."""

    def __init__(self, verbose=False):
        self.verbose = verbose
        self.lock = threading.Lock()
        self.cache = load_json(CACHE_FILE, {})
        self.cache.setdefault("routes", {})
        self.cache.setdefault("aircraft", {})
        self.cache.setdefault("airlines", {})

    def contact(self):
        return str(load_json(CONFIG_FILE, {}).get("contact") or "").strip()

    def ua(self):
        c = self.contact()
        return "%s (+%s)" % (UA, c) if c else UA

    def _cached(self, kind, key, fetch, ttl):
        now = time.time()
        with self.lock:
            hit = self.cache[kind].get(key)
        if hit and now - hit[0] < (ttl if hit[1] else MISS_TTL_S):
            return hit[1]
        val = fetch()
        with self.lock:
            table = self.cache[kind]
            table[key] = [now, val]
            if len(table) > CACHE_MAX:  # the oldest go
                for k in sorted(table, key=lambda k: table[k][0])[: len(table) - CACHE_MAX]:
                    del table[k]
            self._save()
        return val

    def _save(self):
        try:
            os.makedirs(HOME, exist_ok=True)
            tmp = CACHE_FILE + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump(self.cache, f, separators=(",", ":"))
            os.replace(tmp, CACHE_FILE)
        except OSError as e:
            print("radar: cache not saved: %s" % e, flush=True)

    def route(self, call):
        def fetch():
            j = get_json("%s/callsign/%s" % (ADSBDB, urllib.parse.quote(call)), self.ua())
            r = (j or {}).get("response")
            return r.get("flightroute") if isinstance(r, dict) else None
        return self._cached("routes", call, fetch, ROUTE_TTL_S) if call else None

    def airline(self, call):
        """The operator by the callsign's ICAO prefix ("AME" -> Spanish Air Force)."""
        icao = call[:3]
        if len(icao) != 3 or not icao.isalpha() or not call[3:4].isdigit():
            return None  # a registration as callsign (ECJQS), not an operator's flight

        def fetch():
            j = get_json("%s/airline/%s" % (ADSBDB, icao), self.ua())
            r = (j or {}).get("response")
            return r[0] if isinstance(r, list) and r else None
        return self._cached("airlines", icao, fetch, AIRCRAFT_TTL_S)

    def aircraft(self, hexid):
        def fetch():
            j = get_json("%s/aircraft/%s" % (ADSBDB, hexid), self.ua())
            r = (j or {}).get("response")
            if isinstance(r, dict) and r.get("aircraft"):
                return r["aircraft"]
            h = get_json("%s/api/v1/aircraft/%s" % (HEXDB, hexid), self.ua())  # adsbdb does not know it
            if not h or not h.get("ModeS"):
                return None
            owner = h.get("RegisteredOwners") or ""
            return {"manufacturer": h.get("Manufacturer"), "type": h.get("Type"),
                    "registration": h.get("Registration"), "registered_owner": "" if owner == "Private" else owner,
                    "source": "hexdb"}
        return self._cached("aircraft", hexid, fetch, AIRCRAFT_TTL_S)

    def photo(self, hexid, ac, reg=""):
        """(JPEG bytes fitted to the card, credit) or (None, "")."""
        ua = self.ua()
        if self.contact():
            urls = [PLANESPOTTERS % hexid]
            if reg:  # military planes are filed by registration, not by their address
                urls.append(PLANESPOTTERS_REG % urllib.parse.quote(reg))
            for url in urls:
                j = get_json(url, ua) or {}
                for p in j.get("photos") or []:
                    src = (p.get("thumbnail_large") or p.get("thumbnail") or {}).get("src")
                    if src:
                        return fit_jpeg(get_bytes(src, ua)), "(c) %s / planespotters.net" % (p.get("photographer") or "?")
        url = (ac or {}).get("url_photo") or (ac or {}).get("url_photo_thumbnail")
        if url:
            return fit_jpeg(get_bytes(url, ua)), "airport-data.com"
        req = urllib.request.Request("%s/hex-image?hex=%s" % (HEXDB, hexid), headers={"User-Agent": ua})
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
                url = r.read(512).decode(errors="replace").strip()
        except urllib.error.HTTPError as e:  # 404 "n/a" when it has none
            if e.code != 404:
                raise
            url = ""
        if url.startswith("https://"):
            return fit_jpeg(get_bytes(url, ua)), "hexdb.io"
        return None, ""

    def logo(self, iata):
        """The airline's logo as the deck takes it (JPEG, LOGO_W x LOGO_H on white),
        from the disk when fetched before; None when there is none."""
        if len(iata) != 2 or not iata.isalnum():
            return None
        path = os.path.join(LOGO_DIR, iata + ".jpg")
        miss = path + ".none"
        if os.path.exists(path):
            with open(path, "rb") as f:
                return f.read()
        if os.path.exists(miss) and time.time() - os.path.getmtime(miss) < AIRCRAFT_TTL_S:
            return None
        try:
            png = get_bytes(LOGO_URL % iata, self.ua(), 256 * 1024)
        except urllib.error.HTTPError as e:
            if e.code != 404:
                raise
            png = b""  # no logo for that code
        os.makedirs(LOGO_DIR, exist_ok=True)
        if not png.startswith(b"\x89PNG"):
            open(miss, "w").close()
            return None
        jpeg = flat_logo(png)
        if jpeg:
            with open(path, "wb") as f:
                f.write(jpeg)
        return jpeg

    def info(self, hexid, call):
        """The card's text: {"airline", "model", "owner", "from", "to"} (blank when unknown)."""
        out = {"airline": "", "model": "", "owner": "", "from": ["", ""], "to": ["", ""], "logo": ""}
        ac = None
        try:
            ac = self.aircraft(hexid)
        except (urllib.error.URLError, OSError, ValueError) as e:
            print("radar: adsbdb aircraft %s: %s" % (hexid, e), flush=True)
        # A callsign that is a registration ("T.21-06", Spanish Air Force) has no
        # route or airline to look up
        flight = call if call.isalnum() else ""
        try:
            rt = self.route(flight) if flight else None
        except (urllib.error.URLError, OSError, ValueError) as e:
            rt = None
            print("radar: adsbdb callsign %s: %s" % (call, e), flush=True)
        if ac:
            # "Airbus A330 302"; a long maker name ("Avions de Transport Regional") only
            # crowds the line: its type ("ATR 72 600") says it already
            maker, typ = ac.get("manufacturer") or "", ac.get("type") or ""
            out["model"] = clip(typ if typ and len(maker) > 14 else " ".join(x for x in (maker, typ) if x), MAX_MODEL)
            owner = ac.get("registered_owner") or ""
            out["owner"] = "" if owner.lower() == "private" else clip(owner, MAX_OWNER)
        if rt:
            out["airline"] = clip((rt.get("airline") or {}).get("name"), MAX_AIRLINE)
            out["logo"] = str((rt.get("airline") or {}).get("iata") or "")[:2]
            for k, key in (("from", "origin"), ("to", "destination")):
                a = rt.get(key) or {}
                out[k] = [clip(a.get("iata_code") or a.get("icao_code"), MAX_CODE), clip(a.get("municipality"), MAX_CITY)]
        if not out["airline"] and flight:  # no route (military, private): the operator by the callsign's prefix
            try:
                al = self.airline(call)
                out["airline"] = clip((al or {}).get("name"), MAX_AIRLINE)
                out["logo"] = str((al or {}).get("iata") or "")[:2]
            except (urllib.error.URLError, OSError, ValueError) as e:
                print("radar: adsbdb airline %s: %s" % (call[:3], e), flush=True)
        if out["owner"] and out["airline"] and out["owner"].split()[0] == out["airline"].split()[0]:
            out["owner"] = ""  # "Iberia" for "Iberia Airlines": nothing new
        return out, ac


class Radar:
    def __init__(self, deck_addr, pc_id, verbose=False):
        self.deck_addr, self.pc_id, self.verbose = deck_addr, pc_id, verbose
        self.fetcher = Fetcher(verbose)
        self.lock = threading.Lock()
        self.wake = threading.Event()
        self.want = None   # (lat, lon, km) the deck asked for
        self.until = 0.0   # time.monotonic() the request lapses
        self.done = None   # (lat, lon, km) last pushed, to fetch at once when it changes
        self.cards = Cards(verbose)
        self.card_busy = 0
        self.map_busy = False

    def start(self):
        threading.Thread(target=self.run, daemon=True, name="td_radar").start()

    def card_command(self, rest):
        """The deck's "flight:<hex>:<callsign>:<have photo>[:<registration>]": look it up and push it."""
        parts = (rest or "").split(":")
        if len(parts) not in (3, 4):
            return False, "bad flight request"
        hexid, call, have = parts[0].lower(), parts[1].strip().upper(), parts[2] == "1"
        reg = parts[3].strip().upper() if len(parts) == 4 else ""
        if len(hexid) != 6 or any(c not in "0123456789abcdef" for c in hexid) or len(call) > 9 \
                or any(not (c.isalnum() or c in ".-") for c in call) or len(reg) > 8 or any(not (c.isalnum() or c in ".-") for c in reg):
            return False, "bad flight request"
        with self.lock:
            if self.card_busy >= 2:
                return False, "busy, try again"
            self.card_busy += 1
        threading.Thread(target=self._card, args=(hexid, call, have, reg), daemon=True, name="td_radar_card").start()
        return True, ""

    def _card(self, hexid, call, have, reg=""):
        try:
            info, ac = self.cards.info(hexid, call)
            photo, by = None, ""
            if not have:
                try:
                    photo, by = self.cards.photo(hexid, ac, reg or (ac or {}).get("registration") or "")
                except (urllib.error.URLError, OSError, ValueError, subprocess.SubprocessError) as e:
                    print("radar: photo %s: %s" % (hexid, e), flush=True)
            if photo and len(photo) > PHOTO_MAX:
                photo = None
            addr = self.deck_addr()
            if addr == "255.255.255.255":
                return
            out = dict({"pc_id": self.pc_id, "hex": hexid, "photo": 1 if photo else 0, "by": clip(by, MAX_BY)}, **info)
            post(addr, "/api/pc/flights/info", json.dumps(out, separators=(",", ":")), self.verbose)
            if photo:
                q = urllib.parse.urlencode({"pc_id": self.pc_id, "hex": hexid, "by": clip(by, MAX_BY)})
                post_file(addr, "/api/pc/flights/photo?" + q, hexid + ".jpg", photo, self.verbose)
            if info.get("logo"):  # a few KB: sent each time, the deck keeps the first on its SD
                try:
                    logo = self.cards.logo(info["logo"])
                except (urllib.error.URLError, OSError, ValueError, subprocess.SubprocessError) as e:
                    logo = None
                    print("radar: logo %s: %s" % (info["logo"], e), flush=True)
                if logo:
                    q = urllib.parse.urlencode({"pc_id": self.pc_id, "code": info["logo"]})
                    post_file(addr, "/api/pc/flights/logo?" + q, info["logo"] + ".jpg", logo, self.verbose)
            if self.verbose:
                print("radar: card %s %s: %s, photo %s" % (hexid, call, info.get("model") or "?",
                                                         "%d B" % len(photo) if photo else "no"), flush=True)
        finally:
            with self.lock:
                self.card_busy -= 1

    def map_command(self, rest):
        """The deck's "radarmap:<key>:<lat>:<lon>:<side>:<px per km>": make the map, push it."""
        try:
            key, lat, lon, side, ppk = rest.split(":")
            lat, lon, side, ppk = float(lat), float(lon), int(side), float(ppk)
        except ValueError:
            return False, "bad map request"
        if len(key) != 8 or any(c not in "0123456789abcdef" for c in key) or not (-85 <= lat <= 85) \
                or not (-180 <= lon <= 180) or not (32 <= side <= 480) or not (0.05 <= ppk <= 100):
            return False, "bad map request"
        import td_radar_map
        if not td_radar_map.available():
            return False, "no sips or Pillow here"
        with self.lock:
            if self.map_busy:
                return True, ""  # one at a time: the deck asks again later if it gets nothing
            self.map_busy = True
        threading.Thread(target=self._map, args=(key, lat, lon, side, ppk), daemon=True, name="td_radar_map").start()
        return True, ""

    def _map(self, key, lat, lon, side, ppk):
        import td_radar_map
        try:
            t0 = time.monotonic()
            jpeg = td_radar_map.make(lat, lon, side, ppk)
            addr = self.deck_addr()
            if addr != "255.255.255.255":
                q = urllib.parse.urlencode({"pc_id": self.pc_id, "key": key})
                post_file(addr, "/api/pc/flights/map?" + q, key + ".jpg", jpeg, self.verbose)
            print("radar: map %s made, %d B in %.1f s" % (key, len(jpeg), time.monotonic() - t0), flush=True)
        except Exception as e:
            print("radar: map %s: %s" % (key, e), flush=True)
        finally:
            with self.lock:
                self.map_busy = False

    def command(self, rest):
        """The deck's "radar:<lat>:<lon>:<km>": fetch for that place for a while."""
        try:
            lat, lon, km = rest.split(":")
            lat, lon, km = float(lat), float(lon), int(km)
        except ValueError:
            return False, "bad radar request"
        if not (-90 <= lat <= 90 and -180 <= lon <= 180) or km not in KMS:
            return False, "bad radar request"
        with self.lock:
            self.want = (lat, lon, km)
            self.until = time.monotonic() + HOLD_S
        self.wake.set()
        return True, ""

    def run(self):
        while True:
            with self.lock:
                want = self.want if time.monotonic() < self.until else None
            if not want:
                self.done = None
                self.wake.wait()
                self.wake.clear()
                continue
            self.push(want)
            # Again in REFRESH_S, or at once when the deck asks for another place
            self.wake.wait(REFRESH_S)
            self.wake.clear()
            with self.lock:
                if self.want != want:
                    continue

    def push(self, want):
        lat, lon, km = want
        planes, src, code = self.fetcher.get(lat, lon, km)
        out = {"pc_id": self.pc_id, "lat": lat, "lon": lon, "km": km, "src": src, "code": code}
        if planes is not None:
            out["p"], out["total"] = parse(planes, lat, lon, km)
        addr = self.deck_addr()
        if addr == "255.255.255.255":
            return
        body = json.dumps(out, separators=(",", ":"))
        if post(addr, "/api/pc/flights", body, self.verbose) and self.verbose:
            print("radar: %s planes from %s, %d B" % (out.get("total", "no"), src or "none", len(body)), flush=True)
        self.done = want


def post(addr, path, body, verbose=False):
    req = urllib.request.Request("http://%s%s" % (addr, path), data=body.encode("utf-8"),
                                 headers={"Content-Type": "application/json"}, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=5) as r:
            r.read()
        return True
    except urllib.error.HTTPError as e:  # 403: another place, another PC... the deck says why
        if verbose:
            print("radar: push refused: %s" % e.read().decode(errors="replace")[:120], flush=True)
        return False
    except (urllib.error.URLError, OSError) as e:
        if verbose:
            print("radar: push to %s failed: %s" % (addr, e), flush=True)
        return False


def post_file(addr, path, name, data, verbose=False):
    boundary = uuid.uuid4().hex
    body = (("--%s\r\nContent-Disposition: form-data; name=\"photo\"; filename=\"%s\"\r\n"
             "Content-Type: image/jpeg\r\n\r\n" % (boundary, name)).encode() + data
            + ("\r\n--%s--\r\n" % boundary).encode())
    req = urllib.request.Request("http://%s%s" % (addr, path), data=body, method="POST",
                                 headers={"Content-Type": "multipart/form-data; boundary=" + boundary})
    try:
        with urllib.request.urlopen(req, timeout=15) as r:
            r.read()
        return True
    except urllib.error.HTTPError as e:
        print("radar: photo refused: %s" % e.read().decode(errors="replace")[:120], flush=True)
        return False
    except (urllib.error.URLError, OSError) as e:
        if verbose:
            print("radar: photo to %s failed: %s" % (addr, e), flush=True)
        return False


def main():
    import sys
    if len(sys.argv) >= 2 and sys.argv[1] == "--card":
        ap = argparse.ArgumentParser(description="Look up a flight card")
        ap.add_argument("hex")
        ap.add_argument("callsign")
        ap.add_argument("reg", nargs="?", default="")
        ap.add_argument("--save", metavar="FILE.jpg", help="write the fitted photo here")
        args = ap.parse_args(sys.argv[2:])
        cards = Cards(True)
        info, ac = cards.info(args.hex.lower(), args.callsign.upper())
        print(json.dumps(info, ensure_ascii=False))
        photo, by = cards.photo(args.hex.lower(), ac, args.reg.upper())
        print("photo: %s %s" % ("%d B" % len(photo) if photo else "none", by))
        if photo and args.save:
            with open(args.save, "wb") as f:
                f.write(photo)
        return
    ap = argparse.ArgumentParser(description="Air traffic for the deck's radar (adsb.lol, adsb.fi)")
    ap.add_argument("lat", type=float)
    ap.add_argument("lon", type=float)
    ap.add_argument("km", type=int, choices=KMS)
    args = ap.parse_args()
    planes, src, code = Fetcher(True).get(args.lat, args.lon, args.km)
    if planes is None:
        raise SystemExit("no source answered (HTTP %d)" % code)
    rows, total = parse(planes, args.lat, args.lon, args.km)
    print("%d planes within %d km from %s, %d past it" % (total, args.km, src, len(rows) - min(total, ALL)))
    for r in rows:
        print(json.dumps(r, ensure_ascii=False))


if __name__ == "__main__":
    main()
