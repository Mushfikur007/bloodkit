#!/usr/bin/env python3
"""Draws the bugcut mascot, a stag beetle with scissors for jaws, on a fixed pixel grid. Standard library only.
Also draws the strip between the sections of the website and its tick. Writes to site/art.
Usage: python3 art/snip.py"""

import math, pathlib, struct, zlib

OUT = pathlib.Path(__file__).resolve().parent.parent / "site/art"
W, H, CX = 76, 84, 38.0
RAMP = {  # dark to light; the first color is the outline
    "red": "#3A0716 #7C1029 #B01A38 #DB2B45 #F4586C #FFA3A8",
    "steel": "#1E2530 #56657A #8C9CB0 #C3CFDB #E8EEF4 #FFFFFF",
    "belly": "#1A1420 #33293B #4A3C52 #66546C #86728A #A894AC",
    "grip": "#210A14 #4A1222 #6E1A30 #922640 #B23A53 #D0647A",
}
RAMP = {k: v.split() for k, v in RAMP.items()}


class Sheet:
    def __init__(s, w=W, h=H, none=b"\0\0\0\0"):
        s.w, s.h, s.px, s.none = w, h, {}, none

    def dot(s, x, y, c):
        if 0 <= x < s.w and 0 <= y < s.h:
            s.px[x, y] = c

    def part(s, inside, tone, ramp):
        """Fills a shape with its ramp and puts a one pixel outline around it."""
        r = RAMP[ramp]
        got = [(x, y) for y in range(s.h) for x in range(s.w) if inside(x + 0.5, y + 0.5)]
        have = set(got)
        for x, y in got:
            for p in ((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)):
                if p not in have:
                    s.dot(*p, r[0])
        for x, y in got:
            s.dot(x, y, r[1 + min(4, max(0, int(tone(x + 0.5, y + 0.5) * 5)))])

    def rows(s, x, y, art, colors):
        for j, line in enumerate(art):
            for i, c in enumerate(line):
                if c != ".":
                    s.dot(x + i, y + j, colors[c])


def oval(cx, cy, rx, ry):
    """A round shape and its light, from the upper left."""

    def inside(x, y):
        return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1

    def tone(x, y):
        a, b = (x - cx) / rx, (y - cy) / ry
        z = math.sqrt(max(0, 1 - a * a - b * b))
        return 0.12 + 0.86 * max(0, (-0.42 * a - 0.62 * b) + 0.66 * z) ** 1.15

    return inside, tone


def limb(x1, y1, x2, y2, r1, r2):
    L = math.hypot(x2 - x1, y2 - y1)

    def at(x, y):
        t = min(1, max(0, ((x - x1) * (x2 - x1) + (y - y1) * (y2 - y1)) / L**2))
        return t, x - x1 - t * (x2 - x1), y - y1 - t * (y2 - y1)

    def inside(x, y):
        t, a, b = at(x, y)
        return math.hypot(a, b) <= r1 + t * (r2 - r1)

    def tone(x, y):
        t, a, b = at(x, y)
        return 0.5 - 0.16 * (a + b)

    return inside, tone


def blade(side, angle, px, py, length=29):
    """One half of the scissors: curved outside, straight and sharp inside. side is -1 or 1."""
    s, c = math.sin(math.radians(angle)), math.cos(math.radians(angle))

    def local(x, y):
        dx, dy = (x - px) * side, py - y
        return dx * s + dy * c, dx * c - dy * s  # along the blade, and outwards

    def outer(u):
        return 1.2 + 7.4 * math.sin(math.pi * min(1, max(0, (u + 3) / (length + 3)))) ** 0.8 * (1 - 0.30 * u / length)

    def inner(u):
        return -0.6 + (-1.7 if 0.40 < u / length < 0.50 else 0) - 0.6 * math.sin(math.pi * max(0, u) / length)

    def inside(x, y):
        u, v = local(x, y)
        return -3 <= u <= length and inner(u) <= v <= outer(u)

    def tone(x, y):
        u, v = local(x, y)
        k = (v - inner(u)) / max(1, outer(u) - inner(u))
        return 0.99 if k < 0.22 else (0.62 if k < 0.5 else 0.42 if k < 0.8 else 0.2) + (0.18 if side < 0 else 0)

    return inside, tone


def scissors(s, angle, dy=0):
    px, py = CX, 32 + dy
    for side in (1, -1):
        s.part(*blade(side, angle, px, py), "steel")


def pivot(s, dy=0):
    s.part(*oval(CX, 32 + dy, 3.3, 3.3), "steel")
    for x, y in ((-2, 0), (-1, 0), (0, -1), (1, -1)):
        s.dot(int(CX) + x, int(32 + dy) + y, RAMP["steel"][1])


def feelers(s, dy=0):
    for side in (-1, 1):
        s.part(*limb(CX + side * 16, 39 + dy, CX + side * 23, 34 + dy, 1, 1), "grip")
        s.part(*limb(CX + side * 23, 34 + dy, CX + side * 28, 37 + dy, 1, 1), "grip")
        s.part(*oval(CX + side * 28.5, 39.5 + dy, 2.7, 3.2), "red")


def legs(s):
    for side in (-1, 1):
        s.part(*limb(CX + side * 6, 73, CX + side * 6.6, 78, 3, 2.6), "grip")
        s.part(*oval(CX + side * 7.6, 80, 5, 2.5), "grip")


def arms(s, pose="rest"):
    for side in (-1, 1):
        s.part(*limb(CX + side * 16, 69, CX + side * 21.5, 73, 2, 1.7), "grip")
        if pose == "wave" and side == 1:
            a, b = (CX + 16, 63), (CX + 26, 57)
        elif pose == "hold":
            a, b = (CX + side * 14, 62), (CX + side * 8, 67)
        else:
            a, b = (CX + side * 16, 62), (CX + side * 23, 67)
        s.part(*limb(*a, *b, 2.6, 2.2), "red")
        s.part(*oval(*b, 3, 3), "red")


def face(s, angle=24, eyes="open", dy=0, look=0):
    """The finger rings of the scissors are its goggles. They come closer when the blades shut."""
    for side in (-1, 1):
        s.part(*limb(CX + side * 1.5, 33 + dy, CX + side * 8.2, 39 + dy, 1.9, 2.3), "steel")
    for side in (-1, 1):
        ex, ey = CX + side * (8.7 + (angle - 24) * 0.05), 46.5 + dy
        ring, tone = oval(ex, ey, 8.4, 8.6)
        s.part(ring, lambda x, y: 0.25 + 0.7 * tone(x, y), "steel")
        lens = oval(ex, ey, 5.7, 6)[0]
        pupil = oval(ex - side * 1.1 + look, ey + 0.5, 3.3, 4.1)[0]
        for y in range(s.h):
            for x in range(s.w):
                at = (x + 0.5, y + 0.5)
                if not lens(*at):
                    if any(lens(at[0] + a, at[1] + b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                        s.dot(x, y, RAMP["steel"][0])
                elif eyes == "open":
                    s.dot(x, y, "#14161A" if pupil(*at) else "#FFFFFF" if y < ey + 3 else "#C3CFDB")
                else:
                    s.dot(x, y, RAMP["red"][3] if y < ey + 2 else RAMP["red"][2])
        hx = math.floor(ex - side * 1.1 + look)
        if eyes == "open":
            for p in ((-1, -2), (0, -2), (-1, -1), (0, -1)):
                s.dot(hx + p[0], int(ey) + p[1], "#FFFFFF")
            s.dot(hx + 1, int(ey) + 2, "#8C9CB0")
        else:
            up = eyes == "happy"
            for i in range(-4, 4):
                j = {4: 2, 3: 1, 2: 0, 1: 0}[max(-i, i + 1)] * (1 if up else -1)
                for k in (0, 1):
                    s.dot(math.floor(ex) + i, int(ey) + j + k + (-1 if up else 1), RAMP["red"][0])
    y = int(56 + dy)
    s.rows(
        int(CX) - 5,
        y - (eyes == "happy"),
        (
            ["o........o", "oo......oo", ".oooooooo."]
            if eyes != "happy"
            else ["oooooooooo", "oppppppppo", ".oppppppo.", "..oooooo.."]
        ),
        {"o": RAMP["red"][0], "p": RAMP["red"][5]},
    )


def head(s, dy=0):
    inside, tone = oval(CX, 46.5 + dy, 20, 14)
    s.part(inside, lambda x, y: 0.9 * tone(x, y) - 0.04, "red")


def front(angle=24, eyes="open", pose="rest", dy=0, look=0):
    s = Sheet()
    legs(s)
    shell, tone = oval(CX, 65, 18.5, 14)
    s.part(shell, lambda x, y: 0.85 * tone(x, y), "red")
    s.part(*oval(CX, 67, 10.5, 11), "belly")
    for y in (64, 69, 74):
        for x in range(s.w):
            if oval(CX, 67, 9.6, 10)[0](x + 0.5, y + 0.5):
                s.dot(x, y, RAMP["belly"][1])
    feelers(s, dy)
    scissors(s, angle, dy)
    head(s, dy)
    face(s, angle, eyes, dy, look)
    pivot(s, dy)
    arms(s, pose)
    return s


def back(angle=24, dy=0):
    s = Sheet()
    legs(s)
    arms(s)
    feelers(s, dy)
    scissors(s, angle, dy)
    pivot(s, dy)
    head(s, dy)
    shell, tone = oval(CX, 65, 19.5, 15.5)
    s.part(shell, lambda x, y: 0.88 * tone(x, y), "red")
    for y in range(50, 80):
        if oval(CX, 65, 19.5, 15.5)[0](CX, y + 0.5):
            s.dot(int(CX) - 1, y, RAMP["red"][1])
            s.dot(int(CX), y, RAMP["red"][1])
    for bx, by in ((-9, 54), (-2, 54), (5, 54), (-5.5, 61), (1.5, 61)):
        x0, y0 = int(CX + bx), by
        for j in range(5):
            for i in range(5):
                s.dot(x0 + i, y0 + j, "#F3F4F6" if j < 4 and i < 4 else "#B4BAC4")
    s.rows(
        int(CX) - 4,
        68,
        ["...oo...", "..oppo..", "..oppo..", ".oppppo.", "opwppppo", "oppppppo", "oppppppo", ".oppppo.", "..oooo.."],
        {"o": RAMP["red"][0], "p": "#FFA3A8", "w": "#FFFFFF"},
    )
    return s


def block(s, x, y, left=True, right=True, size=12):
    h = size // 2
    for j in range(size):
        for i in range(size):
            if (i < h and left) or (i >= h and right):
                edge = i in (0, size - 1) or j in (0, size - 1)
                c = "#2A2F37" if edge else "#F3F4F6" if j not in (4, 7) else "#8A919D"
                s.dot(x + i, y + j, c)


ICON = [
    "..dd........dd..",
    "..dSd......dSd..",
    "..dSSd....dSSd..",
    "...dSSd..dSSd...",
    "....dSSddSSd....",
    ".....dSSSSd.....",
    "..rrrrSddSrrrr..",
    ".rRssssRRssssRr.",
    "rRsSSSSssSSSSsRr",
    "rRsSkkSssSkkSsRr",
    "rRsSkkSssSkkSsRr",
    "rRsSSSSssSSSSsRr",
    ".rRssssRRssssRr.",
    ".rRRRRkkkkRRRRr.",
    "..rRRRRRRRRRRr..",
    "...rrrrrrrrrr...",
]


def icon():
    """The head alone, 16 by 16, drawn by hand."""
    s = Sheet(16, 16)
    s.rows(0, 0, ICON, {"d": "#56657A", "s": "#8C9CB0", "S": "#FFFFFF", "r": "#7C1029", "R": "#DB2B45", "k": "#14161A"})
    return s


def png(s, name, scale=1):
    def color(x, y):
        c = s.px.get((x, y))
        return bytes.fromhex(c[1:]) + b"\xff" if c else s.none

    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    raw = b"".join((b"\0" + b"".join(color(x, y) * scale for x in range(s.w))) * scale for y in range(s.h))
    size = struct.pack(">IIBBBBB", s.w * scale, s.h * scale, 8, 6, 0, 0, 0)
    (OUT / f"{name}.png").write_bytes(
        b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", size) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")
    )


def poses():
    cut = front(34)
    block(cut, int(CX) - 6, 5)
    done = front(4, "happy")
    block(done, int(CX) - 20, 8, True, False)
    block(done, int(CX) + 8, 8, False, True)
    return {
        "front": front(),
        "breathe": front(dy=1),
        "blink": front(eyes="shut"),
        "look-left": front(look=-2),
        "look-right": front(look=2),
        "half": front(14),
        "snip": front(5),
        "wave": front(eyes="happy", pose="wave"),
        "cut-before": cut,
        "cut-after": done,
        "back": back(),
        "back-breathe": back(dy=1),
    }


LETTERS = {
    "B": "####. ##.## ##.## ####. ##.## ##.## ####.",
    "U": "##.## ##.## ##.## ##.## ##.## ##.## .###.",
    "G": ".#### ##... ##... ##.## ##.## ##.## .####",
    "C": ".#### ##... ##... ##... ##... ##... .####",
    "T": "##### ##### .##.. .##.. .##.. .##.. .##..",
}


def title():
    word = "BUGCUT"
    s = Sheet(len(word) * 6 - 1, 8)
    for n, c in enumerate(word):
        for j, row in enumerate(LETTERS[c].split()):
            for i, p in enumerate(row):
                if p == "#":
                    s.px.setdefault((n * 6 + i, j + 1), "#8C9CB0")
                    s.dot(n * 6 + i, j, "#FFFFFF")
    return s


DITHER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]


def fade():
    """The edge between two sections, 8 by 8, for a tile that repeats."""
    s = Sheet(8, 8, bytes.fromhex("0c172100"))
    for y in range(8):
        for x in range(8):
            if DITHER[(y & 3) * 4 + (x & 3)] < (y + 0.5) * 2:
                s.dot(x, y, "#0c1721")
    return s


def tick():
    s = Sheet(7, 6, bytes.fromhex("f1fbf700"))
    s.rows(0, 0, ["......#", ".....##", "#...##.", "##.##..", ".###...", "..#...."], {"#": "#f1fbf7"})
    return s


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    for name, s in {**poses(), "title": title(), "fade": fade(), "tick": tick()}.items():
        png(s, name)
    png(icon(), "icon-32", 2)
