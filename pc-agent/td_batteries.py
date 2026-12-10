"""
CompaDeck agent: batteries for the deck's "PC stats" widget, Batteries
variants: this computer's own battery and, on macOS, its wireless
accessories' (keyboards, mice, trackpads, AirPods and their case, headsets,
game controllers...), what a Mac's Batteries widget shows.

macOS publishes accessory batteries as power sources (IOKit's
IOPSCopyPowerSourcesByType, Type "Accessory Source"; `pmset -g accps` lists the same), readable with no
permission. Only devices that report their battery to macOS show up: AirPods,
Apple's keyboards and mice, Bluetooth LE devices with the standard battery
service... A device that macOS shows without a battery has none here either.
Elsewhere: the computer's own battery only (psutil).

Plus, anywhere hidapi is installed (requirements.txt: Windows), a Corsair Void
Elite Wireless headset through its USB dongle, the protocol HeadsetControl and
Linux's hid-corsair-void use: write [0xC9, 0x64] to the dongle's vendor
collection (usage page 0xFFC5), it answers input report 0x64 =
[0x64, ?, percent | mic_up << 7, link, state]; state 0 the headset is off,
1 normal, 2 low, 3 critical, 4 on its cable (seen at 97 %), 5 charging.
iCUE running doesn't get in the way. The percent comes from the voltage and
wobbles (it drops 4 points the moment the cable comes out, then swings
92-95), so it only goes down while on battery and only up on the cable. A
headset that is off is left out.

And a Glorious Model O 2 Wireless mouse, on its dongle (093A:822D) or its
cable (093A:822A). It can't be asked: like Glorious CORE, the agent keeps its
vendor input collection (usage page 0xFF00, usage 0xFF00) open and waits for
the report the mouse sends now and then, [0x06, 0xFB, percent, charging]
(seen once in 14 minutes, the first 6 minutes after it connected). The last
one is kept in ~/.touchdeck/glorious_battery.json so a restart shows it at
once; on its cable it counts as charging. Gone from the list while neither the
dongle nor the cable is plugged in (a mouse switched off on its dongle keeps
its last value).

In pcstate as "batt": [[name, kind, percent, charging], ...], up to MAX, this
computer first. kind: l computer, k keyboard, m mouse, t trackpad, h
headphones, H headset with a mic, c a case, g game controller, s speaker, p phone,
w watch, "" other.
"""
import ctypes
import ctypes.util
import json
import os
import plistlib
import sys
import threading
import time

MAX = 6
READ_EVERY_S = 30
NAME_BYTES = 23


def _clip(text, n):
    return (text or "").encode("utf-8")[:n].decode("utf-8", "ignore").strip()


def _kind(category):
    c = (category or "").lower()
    for words, k in ((("case",), "c"), (("keyboard",), "k"), (("trackpad",), "t"), (("mouse",), "m"),
                     (("head", "ear", "audio"), "h"), (("game", "controller", "joystick"), "g"),
                     (("speaker",), "s"), (("phone",), "p"), (("watch",), "w")):
        if any(w in c for w in words):
            return k
    return ""


class _MacSources:
    """IOKit power sources as plain dicts (each one turned into a plist and parsed)."""

    def __init__(self):
        iokit = self.iokit = ctypes.cdll.LoadLibrary(ctypes.util.find_library("IOKit"))
        cf = self.cf = ctypes.cdll.LoadLibrary(ctypes.util.find_library("CoreFoundation"))
        vp, lg, i = ctypes.c_void_p, ctypes.c_long, ctypes.c_int
        iokit.IOPSCopyPowerSourcesByType.restype = vp
        iokit.IOPSCopyPowerSourcesByType.argtypes = [i]
        iokit.IOPSCopyPowerSourcesList.restype = vp
        iokit.IOPSCopyPowerSourcesList.argtypes = [vp]
        iokit.IOPSGetPowerSourceDescription.restype = vp
        iokit.IOPSGetPowerSourceDescription.argtypes = [vp, vp]
        cf.CFArrayGetCount.restype = lg
        cf.CFArrayGetCount.argtypes = [vp]
        cf.CFArrayGetValueAtIndex.restype = vp
        cf.CFArrayGetValueAtIndex.argtypes = [vp, lg]
        cf.CFPropertyListCreateData.restype = vp
        cf.CFPropertyListCreateData.argtypes = [vp, vp, i, lg, vp]
        cf.CFDataGetLength.restype = lg
        cf.CFDataGetLength.argtypes = [vp]
        cf.CFDataGetBytePtr.restype = vp
        cf.CFDataGetBytePtr.argtypes = [vp]
        cf.CFRelease.argtypes = [vp]

    def accessories(self):
        iokit, cf = self.iokit, self.cf
        out = []
        blob = iokit.IOPSCopyPowerSourcesByType(0)  # all; the accessories are picked by "Type" below
        if not blob:
            return out
        lst = iokit.IOPSCopyPowerSourcesList(blob)
        try:
            for n in range(cf.CFArrayGetCount(lst) if lst else 0):
                desc = iokit.IOPSGetPowerSourceDescription(blob, cf.CFArrayGetValueAtIndex(lst, n))
                if not desc:
                    continue
                data = cf.CFPropertyListCreateData(None, desc, 100, 0, None)  # kCFPropertyListXMLFormat_v1_0
                if not data:
                    continue
                try:
                    out.append(plistlib.loads(ctypes.string_at(cf.CFDataGetBytePtr(data), cf.CFDataGetLength(data))))
                except Exception:
                    pass
                finally:
                    cf.CFRelease(data)
        finally:
            if lst:
                cf.CFRelease(lst)
            cf.CFRelease(blob)
        return out


def _accessory(info):
    if info.get("Type") != "Accessory Source" or info.get("Is Present") is False:
        return None
    cur, top = info.get("Current Capacity"), info.get("Max Capacity") or 100
    if not isinstance(cur, (int, float)) or not top:
        return None
    pct = max(0, min(100, int(round(100.0 * cur / top))))
    kind, name = _kind(info.get("Accessory Category")), info.get("Name") or ""
    if kind == "c" and name.endswith(" Case"):  # "AirPods ... Case": keep the word the clip would cut
        name = _clip(name[:-5], NAME_BYTES - 5) + " Case"
    return [_clip(name, NAME_BYTES), kind, pct, bool(info.get("Is Charging"))]


class _CorsairVoid:
    """Corsair Void (Elite) Wireless headsets on their dongles, opened fresh at each read."""
    VID, PAGE = 0x1B1C, 0xFFC5
    NAMES = {0x0A51: "Void Elite"}
    CABLE = (4, 5)

    def __init__(self):
        import hid  # hidapi
        self.hid = hid
        self.shown = {}  # path -> [percent, on the cable] last shown

    def _status(self, path):
        h = self.hid.device()
        h.open_path(path)
        try:
            h.write([0xC9, 0x64])
            end = time.monotonic() + 0.5
            while time.monotonic() < end:
                r = h.read(64, 100)
                if len(r) >= 5 and r[0] == 0x64:
                    return r
        finally:
            h.close()
        return None

    def headsets(self):
        out = []
        for d in self.hid.enumerate(self.VID, 0):
            name = self.NAMES.get(d["product_id"])
            if not name or d["usage_page"] != self.PAGE:
                continue
            path = d["path"]
            try:
                r = self._status(path)
            except (OSError, IOError, ValueError):
                r = None
            if not r or not r[4]:  # no answer, or the headset is off
                self.shown.pop(path, None)
                continue
            pct, cable = min(100, r[2] & 0x7F), r[4] in self.CABLE
            last = self.shown.get(path)
            if last and last[1] == cable:  # same side of the cable: one way only
                pct = max(pct, last[0]) if cable else min(pct, last[0])
            self.shown[path] = [pct, cable]
            out.append([name, "H", pct, cable])
        return out


class _GloriousO2:
    """A Glorious Model O 2 Wireless: a thread listens for the battery reports the mouse sends."""
    VID, PAGE, USAGE = 0x093A, 0xFF00, 0xFF00
    PIDS = {0x822D: "dongle", 0x822A: "cable"}
    NAME = "Model O 2"
    CACHE = os.path.join(os.path.expanduser("~"), ".touchdeck", "glorious_battery.json")
    CACHE_MAX_AGE_S = 24 * 3600
    FIND_EVERY_S = 5

    def __init__(self):
        import hid  # hidapi
        self.hid = hid
        self.lock = threading.Lock()
        self.mode = None   # "dongle", "cable", None = not plugged in
        self.pct, self.charging = None, False
        try:
            with open(self.CACHE, encoding="utf-8") as f:
                c = json.load(f)
            if time.time() - float(c["at"]) < self.CACHE_MAX_AGE_S:
                self.pct, self.charging = int(c["pct"]), bool(c["charging"])
        except (OSError, ValueError, KeyError, TypeError):
            pass
        threading.Thread(target=self._run, name="glorious-o2", daemon=True).start()

    def _find(self):
        for d in self.hid.enumerate(self.VID, 0):
            if d["product_id"] in self.PIDS and d["usage_page"] == self.PAGE and d["usage"] == self.USAGE:
                return d
        return None

    def _got(self, pct, charging):
        with self.lock:
            self.pct, self.charging = pct, charging
        try:
            os.makedirs(os.path.dirname(self.CACHE), exist_ok=True)
            with open(self.CACHE, "w", encoding="utf-8") as f:
                json.dump({"pct": pct, "charging": charging, "at": time.time()}, f)
        except OSError:
            pass

    def _run(self):
        while True:
            d = None
            try:
                d = self._find()
            except Exception:
                pass
            with self.lock:
                mode = self.PIDS[d["product_id"]] if d else None
                if mode == "dongle" and self.mode == "cable":
                    self.charging = False  # off the cable: not charging until it says otherwise
                self.mode = mode
            if not d:
                time.sleep(self.FIND_EVERY_S)
                continue
            h = self.hid.device()
            try:
                h.open_path(d["path"])
                while True:
                    r = h.read(65, 1000)
                    if len(r) >= 4 and r[0] == 0x06 and r[1] == 0xFB and r[2] <= 100:
                        self._got(r[2], bool(r[3]))
            except (OSError, IOError, ValueError):
                time.sleep(1)  # unplugged, or switching between the dongle and the cable
            finally:
                h.close()

    def mice(self):
        with self.lock:
            if not self.mode or self.pct is None:
                return []
            return [[self.NAME, "m", self.pct, self.charging or self.mode == "cable"]]


class Batteries:
    def __init__(self, pc_name):
        self.pc_name = pc_name
        self.lock = threading.Lock()
        self.items, self.at = [], -READ_EVERY_S
        self.mac = None
        self.void = self.o2 = None
        self.error = None
        if sys.platform == "darwin":
            try:
                self.mac = _MacSources()
            except OSError as e:
                print("batteries: accessories off: %s" % e, flush=True)
        try:
            self.void = _CorsairVoid()
            self.o2 = _GloriousO2()
        except ImportError:
            pass  # no hidapi: no headset, no mouse

    def _read(self):
        items = []
        try:
            import psutil
            b = psutil.sensors_battery()
            if b:
                items.append([_clip(self.pc_name, NAME_BYTES), "l", int(round(b.percent)),
                              bool(b.power_plugged) and b.percent < 100])
        except Exception:
            pass
        if self.mac:
            for info in self.mac.accessories():
                a = _accessory(info)
                if a and a[0]:
                    items.append(a)
        if self.void:
            items.extend(self.void.headsets())
        if self.o2:
            items.extend(self.o2.mice())
        return items[:MAX]

    def get(self):
        """The list for pcstate, re-read every READ_EVERY_S."""
        with self.lock:
            if time.monotonic() - self.at >= READ_EVERY_S:
                self.at = time.monotonic()
                try:
                    self.items = self._read()
                    self.error = None
                except Exception as e:  # never break the packet
                    if str(e) != self.error:
                        print("batteries: %s" % e, flush=True)
                        self.error = str(e)
            return [list(x) for x in self.items]


if __name__ == "__main__":
    import json
    print(json.dumps(Batteries("This computer").get(), ensure_ascii=False, indent=1))
