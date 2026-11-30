"""The game in front (Windows): its name and icon, for the deck's Game widget.

RTSS (td_hwmon.py) gives the full path of the .exe it sees drawing, the one
whose FPS the agent sends. The icon comes from that file (PrivateExtractIconsW,
the largest size it holds), the name from its version information (ProductName,
else FileDescription, else the Steam folder or the file's name). Only the file
on disk is read: nothing touches the game's process, so no anti-cheat sees
anything. ctypes and Pillow only (Pillow is in requirements.txt on Windows).

The deck gets {"name", "icon"} in pcstate["game"] while the game draws, and
fetches the icon from the cover server (td_pc.py):
    GET /icon?id=<crc32>&s=<px> -> px x px RGB565A8, LVGL's layout: the RGB565
    plane (little-endian) and then the alpha plane, one byte a pixel.

`python td_game.py <exe>` prints what the deck would get, and saves the icon
as game_icon.png in the temp folder.
"""
import ctypes
import ctypes.wintypes as wt
import os
import re
import sys
import threading
import zlib

ICON_PX = 256  # extracted once per game; the deck's sizes are cut from it
CACHE = 8      # games remembered (each holds its 256 px icon, 256 KB)
NAME_MAX = 48  # characters, as the deck keeps them

# Version information that names the engine, not the game.
GENERIC = {"", "unreal engine", "unrealgame", "unreal game", "unity", "bootstrappackagedgame",
           "game", "launcher", "client"}
# Endings of the .exe that say how it was built, not what it is.
EXE_TAIL = re.compile(r"([-_](win64|win32|x64|x86|shipping|dx1[12]|vulkan|retail|game))+$", re.I)

_u32 = ctypes.WinDLL("user32", use_last_error=True)
_g32 = ctypes.WinDLL("gdi32", use_last_error=True)
_ver = ctypes.WinDLL("version", use_last_error=True)


class _IconInfo(ctypes.Structure):
    _fields_ = [("fIcon", wt.BOOL), ("xHotspot", wt.DWORD), ("yHotspot", wt.DWORD),
                ("hbmMask", wt.HBITMAP), ("hbmColor", wt.HBITMAP)]


class _BitmapInfoHeader(ctypes.Structure):
    _fields_ = [("biSize", wt.DWORD), ("biWidth", wt.LONG), ("biHeight", wt.LONG), ("biPlanes", wt.WORD),
                ("biBitCount", wt.WORD), ("biCompression", wt.DWORD), ("biSizeImage", wt.DWORD),
                ("biXPelsPerMeter", wt.LONG), ("biYPelsPerMeter", wt.LONG), ("biClrUsed", wt.DWORD),
                ("biClrImportant", wt.DWORD)]


_u32.PrivateExtractIconsW.argtypes = [wt.LPCWSTR, ctypes.c_int, ctypes.c_int, ctypes.c_int,
                                      ctypes.POINTER(wt.HICON), ctypes.POINTER(wt.UINT), wt.UINT, wt.UINT]
_u32.PrivateExtractIconsW.restype = wt.UINT
_u32.GetIconInfo.argtypes = [wt.HICON, ctypes.POINTER(_IconInfo)]
_u32.DestroyIcon.argtypes = [wt.HICON]
_u32.GetDC.argtypes = [wt.HWND]
_u32.GetDC.restype = wt.HDC
_u32.ReleaseDC.argtypes = [wt.HWND, wt.HDC]
_g32.GetDIBits.argtypes = [wt.HDC, wt.HBITMAP, wt.UINT, wt.UINT, ctypes.c_void_p, ctypes.c_void_p, wt.UINT]
_g32.DeleteObject.argtypes = [wt.HGDIOBJ]
_ver.GetFileVersionInfoSizeW.argtypes = [wt.LPCWSTR, ctypes.POINTER(wt.DWORD)]
_ver.GetFileVersionInfoW.argtypes = [wt.LPCWSTR, wt.DWORD, wt.DWORD, ctypes.c_void_p]
_ver.VerQueryValueW.argtypes = [ctypes.c_void_p, wt.LPCWSTR, ctypes.POINTER(ctypes.c_void_p),
                                ctypes.POINTER(wt.UINT)]


def _bits(dc, bmp, px):
    """A bitmap's pixels as a px x px RGBA image, top row first."""
    from PIL import Image
    head = _BitmapInfoHeader(ctypes.sizeof(_BitmapInfoHeader), px, -px, 1, 32, 0)
    buf = ctypes.create_string_buffer(px * px * 4)
    if _g32.GetDIBits(dc, bmp, 0, px, buf, ctypes.byref(head), 0) != px:
        return None
    return Image.frombuffer("RGBA", (px, px), buf.raw, "raw", "BGRA", 0, 1)


def extract_icon(exe, px=ICON_PX):
    """The .exe's first icon at px x px (Windows scales the nearest size it
    holds) as an RGBA image, None when it has none."""
    from PIL import ImageChops
    icon, iid = wt.HICON(), wt.UINT()
    if _u32.PrivateExtractIconsW(exe, 0, px, px, ctypes.byref(icon), ctypes.byref(iid), 1, 0) != 1 or not icon:
        return None
    info = _IconInfo()
    try:
        if not _u32.GetIconInfo(icon, ctypes.byref(info)):
            return None
        dc = _u32.GetDC(None)
        try:
            img = _bits(dc, info.hbmColor, px) if info.hbmColor else None
            # An icon without an alpha channel keeps its transparency in the AND mask.
            if img is not None and img.getchannel("A").getextrema()[1] == 0 and info.hbmMask:
                mask = _bits(dc, info.hbmMask, px)
                if mask is None:
                    return None
                img.putalpha(ImageChops.invert(mask.convert("L")))
        finally:
            _u32.ReleaseDC(None, dc)
        if img is None or not img.getchannel("A").getbbox():
            return None  # fully transparent: nothing to show
        return img
    finally:
        if info.hbmColor:
            _g32.DeleteObject(info.hbmColor)
        if info.hbmMask:
            _g32.DeleteObject(info.hbmMask)
        _u32.DestroyIcon(icon)


def version_name(exe):
    """ProductName, else FileDescription, from the file's version information; "" if none."""
    size = _ver.GetFileVersionInfoSizeW(exe, None)
    if not size:
        return ""
    data = ctypes.create_string_buffer(size)
    if not _ver.GetFileVersionInfoW(exe, 0, size, data):
        return ""
    p, n = ctypes.c_void_p(), wt.UINT()
    langs = []
    if _ver.VerQueryValueW(data, r"\VarFileInfo\Translation", ctypes.byref(p), ctypes.byref(n)) and n.value >= 4:
        pairs = ctypes.cast(p, ctypes.POINTER(wt.WORD * (n.value // 2))).contents
        langs = ["%04x%04x" % (pairs[i], pairs[i + 1]) for i in range(0, len(pairs) - 1, 2)]
    langs += ["040904b0", "040904e4", "000004b0"]  # US English, Unicode / Western; neutral
    for key in ("ProductName", "FileDescription"):
        for lang in langs:
            if _ver.VerQueryValueW(data, r"\StringFileInfo\%s\%s" % (lang, key), ctypes.byref(p), ctypes.byref(n)) \
                    and n.value > 1:
                text = clean(ctypes.wstring_at(p, n.value - 1))
                if text.lower() not in GENERIC:
                    return text
    return ""


def clean(text):
    """Without the trademark signs, on one line, at most NAME_MAX characters."""
    text = re.sub(r"[®™©℠]", "", text or "")
    text = " ".join(text.split())
    return text[:NAME_MAX].rstrip()


def path_name(exe):
    """The game's name from where it is: its folder under steamapps\\common, else the .exe's."""
    parts = os.path.normpath(exe).split(os.sep)
    low = [x.lower() for x in parts]
    for i in range(len(low) - 2):
        if low[i] == "steamapps" and low[i + 1] == "common":
            return clean(parts[i + 2])
    stem = os.path.splitext(parts[-1])[0]
    return clean(EXE_TAIL.sub("", stem).replace("_", " ")) or clean(stem)


def game_name(exe):
    try:
        name = version_name(exe)
    except (OSError, ValueError):
        name = ""
    return name or path_name(exe)


def rgb565a8(img, px):
    """An RGBA image as px x px RGB565A8 for the deck: the RGB565 plane, then alpha."""
    from PIL import Image
    small = img.resize((px, px), Image.LANCZOS)  # Pillow resizes RGBA premultiplied
    rgb = small.convert("RGB").tobytes()
    out = bytearray(px * px * 3)
    for i in range(px * px):
        r, g, b = rgb[3 * i], rgb[3 * i + 1], rgb[3 * i + 2]
        v = ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3)
        out[2 * i] = v & 0xFF
        out[2 * i + 1] = v >> 8
    out[px * px * 2:] = small.getchannel("A").tobytes()
    return bytes(out)


class Games:
    """Name and icon per .exe, read once each (the main loop asks every second,
    the cover server's threads ask for the icon)."""

    def __init__(self):
        self.lock = threading.Lock()
        self.known = {}  # exe path -> {"name", "icon": crc32 hex or "", "img": RGBA or None, "sizes": {px: bytes}}

    def lookup(self, exe):
        """{"name"[, "icon"]} for pcstate["game"]; None without an .exe."""
        if not exe:
            return None
        with self.lock:
            g = self.known.get(exe)
        if g is None:
            g = self._read(exe)
            with self.lock:
                while len(self.known) >= CACHE:
                    self.known.pop(next(iter(self.known)))
                self.known[exe] = g
        out = {"name": g["name"]}
        if g["icon"]:
            out["icon"] = g["icon"]
        return out

    def icon(self, icon_id, px):
        """The icon as px x px RGB565A8, None when no game has that id."""
        with self.lock:
            g = next((x for x in self.known.values() if x["icon"] and x["icon"] == icon_id), None)
            if not g:
                return None
            data = g["sizes"].get(px)
            img = g["img"]
        if data is None:
            data = rgb565a8(img, px)
            with self.lock:
                g["sizes"][px] = data
        return data

    @staticmethod
    def _read(exe):
        img = None
        try:
            img = extract_icon(exe)
        except (OSError, ValueError) as e:
            print("game icon: %s: %s" % (os.path.basename(exe), e), flush=True)
        icon = "%08x" % zlib.crc32(img.tobytes()) if img is not None else ""
        name = game_name(exe)
        print("game: %s (%s)%s" % (name, os.path.basename(exe), "" if icon else ", no icon"), flush=True)
        return {"name": name, "icon": icon, "img": img, "sizes": {}}


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: python td_game.py <path to the game's .exe>")
    games = Games()
    print(games.lookup(sys.argv[1]))
    g = games.known[sys.argv[1]]
    if g["img"] is not None:
        import tempfile
        out = os.path.join(tempfile.gettempdir(), "game_icon.png")
        g["img"].save(out)
        print("icon:", out, "%d bytes at 96 px" % len(games.icon(g["icon"], 96)))
