#!/usr/bin/env python3
"""
The radar's map background, made here so the deck only draws it: Esri's World
Dark Gray Base (no labels, no key; CARTO's dark map now wants one), the tiles
around the deck's place stitched, cut to the radar's disc at its scale and
coloured like a night chart: steel-blue water, dark navy land, the towns a
shade lighter and the roads in blue-grey, so the radar's green and the planes
stand out on it. A baseline JPEG the deck keeps on its SD.

The tiles (JPEG) are read and the picture written through sips (macOS), or
Pillow when it is installed; with neither there is no map.

Attribution the deck shows: Esri, (c) OpenStreetMap contributors.

Try it:   python td_radar_map.py 40.4621 -3.6766 50 241 2.2 out.jpg
"""
import io
import math
import os
import shutil
import struct
import subprocess
import tempfile
import urllib.request

# z, y, x
TILE_URL = "https://services.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/%d/%d/%d"
TILE = 256
UA = "desktop-companion-agent/1.0"
TIMEOUT_S = 15
MAX_TILES = 100
# Below zoom 10 the base map prints region names ("COMMUNITY OF MADRID") into
# the tiles: the 50 and 100 km maps are made from zoom 10 and averaged down.
MIN_ZOOM = 10

# The base map's grey levels (Esri Dark Gray): water ~34, land ~71, towns ~77,
# roads 90 and up, borders near black. Each level gets its colour; the pixels
# between two levels (edges, averaged lines) blend between theirs.
RAMP = [
    (0, (36, 52, 68)),     # borders: as land (they would read as rivers)
    (22, (36, 52, 68)),
    (30, (84, 136, 176)),  # water
    (42, (84, 136, 176)),
    (62, (36, 52, 68)),    # land
    (72, (36, 52, 68)),
    (79, (50, 68, 88)),    # towns
    (100, (82, 106, 130)), # roads
    (170, (112, 138, 164)),
    (255, (128, 154, 180)),
]


ROAD = 90  # the base map's roads, and lighter


def colour(v):
    for (l0, c0), (l1, c1) in zip(RAMP, RAMP[1:]):
        if v <= l1:
            t = (v - l0) / float(l1 - l0) if l1 > l0 else 0.0
            return tuple(int(c0[k] + (c1[k] - c0[k]) * t) for k in range(3))
    return RAMP[-1][1]


def available():
    if shutil.which("sips"):
        return True
    try:
        import PIL  # noqa: F401
        return True
    except ImportError:
        return False


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=TIMEOUT_S) as r:
        return r.read()


def read_bmp(data):
    """Rows of luminance from a 24 / 32-bit BMP, top to bottom."""
    start = struct.unpack_from("<I", data, 10)[0]
    w, h = struct.unpack_from("<ii", data, 18)
    bpp = struct.unpack_from("<H", data, 28)[0] // 8
    if bpp not in (3, 4):
        raise ValueError("BMP at %d bits" % (bpp * 8))
    stride = (w * bpp + 3) & ~3
    rows = []
    for y in range(abs(h)):
        o = start + (abs(h) - 1 - y if h > 0 else y) * stride
        row = data[o:o + w * bpp]
        rows.append([0.114 * row[i] + 0.587 * row[i + 1] + 0.299 * row[i + 2] for i in range(0, w * bpp, bpp)])
    return rows


def decode_tile(data):
    """A tile (JPEG / PNG) as rows of luminance (0 .. 255)."""
    if shutil.which("sips"):
        with tempfile.TemporaryDirectory() as d:
            src, out = os.path.join(d, "t"), os.path.join(d, "t.bmp")
            with open(src, "wb") as f:
                f.write(data)
            subprocess.run(["sips", "-s", "format", "bmp", src, "--out", out], check=True, capture_output=True, timeout=15)
            with open(out, "rb") as f:
                return read_bmp(f.read())
    from PIL import Image
    img = Image.open(io.BytesIO(data)).convert("L")
    px = img.load()
    return [[px[x, y] for x in range(img.width)] for y in range(img.height)]


def encode_jpeg(side, pixels):
    """pixels: side * side (r, g, b), row by row -> baseline JPEG."""
    if shutil.which("sips"):
        stride = (side * 3 + 3) & ~3
        body = bytearray()
        for y in range(side - 1, -1, -1):  # bottom-up
            row = bytearray()
            for r, g, b in pixels[y * side:(y + 1) * side]:
                row += bytes((b, g, r))
            body += row + b"\0" * (stride - len(row))
        head = struct.pack("<2sIHHI", b"BM", 54 + len(body), 0, 0, 54)
        info = struct.pack("<IiiHHIIiiII", 40, side, side, 1, 24, 0, len(body), 2835, 2835, 0, 0)
        with tempfile.TemporaryDirectory() as d:
            src, out = os.path.join(d, "m.bmp"), os.path.join(d, "m.jpg")
            with open(src, "wb") as f:
                f.write(head + info + body)
            subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "85", src, "--out", out],
                           check=True, capture_output=True, timeout=15)
            with open(out, "rb") as f:
                return f.read()
    from PIL import Image
    img = Image.new("RGB", (side, side))
    img.putdata(pixels)
    buf = io.BytesIO()
    img.save(buf, "JPEG", quality=85, progressive=False)
    return buf.getvalue()


def world_px(lat, lon, z):
    n = TILE * (2 ** z)
    x = (lon + 180.0) / 360.0 * n
    s = math.sin(math.radians(lat))
    y = (0.5 - math.log((1 + s) / (1 - s)) / (4 * math.pi)) * n
    return x, y


def make(lat, lon, side, px_per_km):
    """The disc's picture: side x side JPEG, centre = (lat, lon), px_per_km as the
    deck draws the planes (its flat-earth km)."""
    m_per_px = 1000.0 / px_per_km
    # The zoom whose tiles are at least as fine as the picture (then averaged down)
    res0 = 156543.03392 * math.cos(math.radians(lat))
    z = max(MIN_ZOOM, min(16, math.ceil(math.log2(res0 / m_per_px))))
    res = res0 / (2 ** z)
    f = m_per_px / res  # tile pixels per picture pixel (>= 1)
    cx, cy = world_px(lat, lon, z)
    half = side / 2.0 * f + 2
    tx0, tx1 = int((cx - half) // TILE), int((cx + half) // TILE)
    ty0, ty1 = int((cy - half) // TILE), int((cy + half) // TILE)
    if (tx1 - tx0 + 1) * (ty1 - ty0 + 1) > MAX_TILES:
        raise ValueError("too many tiles")
    tiles = {}
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            tiles[(tx, ty)] = decode_tile(fetch(TILE_URL % (z, ty, tx % (2 ** z))))

    def at(x, y):
        tx, ty = int(x // TILE), int(y // TILE)
        t = tiles.get((tx, ty))
        if not t:
            return 0.0
        return t[int(y) - ty * TILE][int(x) - tx * TILE]

    # Luminance, a few samples per picture pixel
    sub = max(1, min(6, round(f)))  # enough samples that thin roads are not lost
    lum = [0.0] * (side * side)
    c = (side - 1) / 2.0
    for j in range(side):
        for i in range(side):
            acc = top = 0.0
            for sj in range(sub):
                for si in range(sub):
                    x = cx + (i - c + (si + 0.5) / sub - 0.5) * f
                    y = cy + (j - c + (sj + 0.5) / sub - 0.5) * f
                    v = at(x, y)
                    acc += v
                    top = max(top, v)
            v = acc / (sub * sub)
            # Shrunk a lot (a small disc, a wide radius) a road is a sliver of the
            # pixel and averages away into the land: let the road it crosses show
            if f >= 3 and top >= ROAD:
                v = max(v, 0.6 * top + 0.4 * v)
            lum[j * side + i] = v
    return encode_jpeg(side, [colour(v) for v in lum])


if __name__ == "__main__":
    import sys
    lat, lon, km, side, ppk, out = float(sys.argv[1]), float(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), \
        float(sys.argv[5]), sys.argv[6]
    data = make(lat, lon, side, ppk)
    with open(out, "wb") as f:
        f.write(data)
    print("%d B, %d km" % (len(data), km))
