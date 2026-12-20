"""Build the editable FindTrainRealTime model library, then bake its small web meshes.

blender --background --factory-startup -noaudio --python-exit-code 1 --python scripts/railway_models.py
Local metres, Z up, Y along the track. All the artwork is original.
"""

from pathlib import Path
from math import sin, cos, pi, radians
from mathutils import Vector
from random import Random
import bpy

root = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.use_stamp_filename = False
scene.unit_settings.system = 'METRIC'
bpy.context.preferences.filepaths.save_version = 0
rng = Random(1843)
import sys

sys.path.insert(0, str(root / 'scripts'))
from meshkit import Kit, meshes, tau, bake, save_library

cream, brick, blue, bright, steel = 0xFFF1CF, 0xB63A28, 0x23499C, 0x4D99DF, 0x505862
gold, dark, white, lamp, green = 0xFFB526, 0x252E38, 0xF5F6F2, -0xFFE9B3, 0x057158
# Standard platform bay. Tapered steel V posts, triangulated rafters, rain
# gutters, lamp bars, and the scalloped blue and cream edge to the canopy.
s = Kit('shelter')
for k in (-1, 1):
    x = k * 2.13
    s.box(0xACA79D, x, 0, 0.29, 0.46, 0.46, 0.58)
    s.box(blue, x, 0, 2.37, 0.19, 0.2, 3.7)
    s.box(white, x, 0, 1.55, 0.21, 0.21, 0.61)
    s.beam(blue, (x, 0, 2.9), (k * 3.52, 0, 4.19), 0.10)
    s.beam(blue, (x, 0, 2.9), (k * 0.42, 0, 4.19), 0.10)
    for j in range(5):
        x0 = k * j * 0.84
        x1 = x0 + 0.84 * k
        s.beam(0x274C77, (x0, 0, 4.18), (x1, 0, 5.24 - (j + 1) * 0.185), 0.062)
    s.beam(0x214673, (0, 0, 5.28), (4.22 * k, 0, 4.345), 0.117)
    s.beam(0x214673, (0, 0, 4.16), (4.22 * k, 0, 4.16), 0.11)
    s.box(0x60473C, 3.97 * k, 0, 4.24, 0.08, 16, 0.16)
    s.box(white, 4.17 * k, 0, 4.245, 0.13, 16, 0.2)
    for j in range(20):
        s.box(blue, 4.17 * k, j * 0.8 - 7.8, 4.248, 0.14, 0.41, 0.21)
    for j in range(24):
        y = -8 + j * 16 / 24
        s.face(
            0x3977AD if j % 3 else 0x407CB1,
            (k * 4.23, y, 4.41),
            (0, y, 5.38),
            (0, y + 16 / 24, 5.38),
            (k * 4.23, y + 16 / 24, 4.41),
        )
        s.beam(0x68A6C7, (k * 4.21, y, 4.43), (0, y, 5.4), 0.034, 0.057)
    for j in range(1, 5):
        s.box(0x255485, k * j, 0, 5.30 - j * 0.227, 0.092, 16, 0.095)
    for y in [-5.4, 1.9]:
        s.box(steel, k * 2.7, y, 4.53, 0.16, 1.89, 0.08)
        s.box(lamp, k * 2.7, y, 4.46, 0.13, 1.76, 0.07)
s.box(0x73C7EF, 0, 0, 5.37, 0.29, 16, 0.1)
s = Kit('bench')
for y in [-0.79, 0.79]:
    s.box(0x99968E, 0, y, 0.25, 0.54, 0.13, 0.5)
    s.beam(0xA8A49E, (0.19, y, 0.34), (0.34, y, 1.02), 0.11)
for i in range(4):
    s.box(brick, i * 0.142 - 0.195, 0, 0.505, 0.13, 2.12, 0.072)
for i in range(3):
    s.box(0xD05139, 0.215 + i * 0.03, 0, 0.64 + i * 0.122, 0.066, 2.12, 0.105)
s = Kit('lamp')
s.column(steel, 0, 0, -0.2, 0.145, 0.83)
s.column(0x6B747C, 0, 0, 0.55, 0.076, 5.74, 0.052, 7)
for k in [-1, 1]:
    s.beam(steel, (0, 0, 5.42), (0, k * 1.17, 6.43), 0.06)
    s.box(dark, 0, k * 1.22, 6.44, 0.28, 0.87, 0.12)
    s.box(lamp, 0, k * 1.22, 6.365, 0.25, 0.78, 0.063)
s = Kit('planter')
s.column(brick, 0, 0, 0, 0.24, 0.5, 0.36)
s.column(0xF4E5C5, 0, 0, 0.42, 0.36, 0.09, 0.36)
s.column(0x663F2B, 0, 0, 0.51, 0.325, 0.027)
for j in range(16):
    a = j * 2.4
    h = 0.7 + rng.random() * 0.52
    s.face(
        [0x779C23, 0x225839, 0x4B8029][j % 3],
        (0.05 * sin(a), 0.05 * cos(a), 0.49),
        (0.35 * sin(a) + 0.072 * cos(a), 0.35 * cos(a) - 0.072 * sin(a), h),
        (0.47 * sin(a), 0.47 * cos(a), h + 0.09),
        (0.30 * sin(a) - 0.09 * cos(a), 0.30 * cos(a) + 0.09 * sin(a), h - 0.05),
    )


# Platform tea stall with a scalloped orange awning, two tea urns, glasses,
# boxes of snacks and a stack of earthen cups.
s = Kit('chai')
s.box(blue, 0, 0, 0.66, 1.86, 2.74, 1.30)
s.box(0xE3A340, 0, 0, 0.75, 1.90, 2.77, 0.4)
s.box(steel, 0, 0, 1.28, 2, 2.92, 0.065)
s.box(0x1C4380, 0.862, 0, 1.96, 0.16, 2.76, 1.46)
for side in [-1, 1]:
    for x in [-0.89, 0.89]:
        s.box(cream, x, 1.33 * side, 2.04, 0.074, 0.074, 1.58)
    s.box(white, 0, 1.33 * side, 1.4, 1.82, 0.056, 0.29)
for k in range(12):
    y = -1.65 + 0.3 * k
    colour = 0xEB5718 if k % 2 else 0xFFDB82
    s.box(colour, -0.22, y, 2.8, 2.78, 0.303, 0.105)
    s.box(colour, -1.594, y, 2.67, 0.063, 0.303, 0.232)
for k in range(4):
    z = 1.45 + 0.3 * k
    s.box(cream, 0.61, 0, z - 0.126, 0.45, 2.73, 0.038)
    for j in range(10):
        s.box(
            [gold, 0xFA5C22, 0x28A175, 0xF3EADB, 0x2C6CCD][(j * 3 + k) % 5],
            0.6,
            -1.16 + 0.253 * j,
            z,
            0.28,
            0.20,
            0.19,
        )
for y in [-0.87, -0.26]:
    s.column(0xD5D8CD, -0.59, y, 1.3, 0.21, 0.5, 0.206, 12)
    s.column(0xABB4B7, -0.59, y, 1.795, 0.24, 0.09, 0.069, 12)
    s.column(dark, -0.59, y, 1.88, 0.04, 0.04)
    s.box(steel, -0.83, y, 1.46, 0.13, 0.046, 0.052)
    s.box(brick, -0.87, y, 1.5, 0.026, 0.074, 0.06)
for j in range(4):
    for x in [-0.69, -0.49]:
        s.column(0xB55431, x, 0.34 + 0.2 * j, 1.32, 0.055, 0.09 * (j + 1), 0.082, 7)
s.box(lamp, -0.68, 0, 2.7, 0.11, 1.6, 0.068)

# Suburban station overbridge, spanning a pair of tracks.
s = Kit('footway')
for x in (-6.5, 6.5):
    for y in (-1.4, 1.4):
        s.box(steel, x, y, 3.58, 0.23, 0.23, 7.18)
        s.box(cream, x, y, 0.65, 0.48, 0.48, 1.3)
        s.beam(steel, (x, y, 5.2), (x * 0.72, y, 7), 0.136)
s.box(0xB9B1A6, 0, 0, 7.21, 16.5, 3.2, 0.35)
for side in (-1, 1):
    y = side * 1.58
    s.box(blue, 0, y, 7.18, 16.7, 0.12, 0.44)
    s.box(0x42779D, 0, y, 9.75, 16.85, 0.13, 0.23)
    for j in range(10):
        x = -8.15 + 1.63 * j
        s.box(steel, x, y, 8.56, 0.082, 0.082, 2.32)
        s.beam(0xF2DEB6, (x, y, 7.39), (x + 1.63, y, 9.7), 0.071)
        s.beam(0xF2DEB6, (x, y, 9.7), (x + 1.63, y, 7.39), 0.071)
    s.box(0x5781A6, 0, y, 7.78, 16.5, 0.13, 0.85)
    s.face(
        0x3682C6,
        (-8.48, side * 1.8, 9.81),
        (8.48, side * 1.8, 9.81),
        (8.48, 0, 10.44),
        (-8.48, 0, 10.44),
    )
    for j in range(33):
        x = -8.15 + 0.51 * j
        s.beam(0x74B9DD, (x, 0, 10.46), (x, side * 1.8, 9.82), 0.032)
    for i in range(32):
        h = i * 0.206 + 0.94
        s.box(0xC6B7A2, side * 6.65, 11.08 - i * 0.3, h, 2.4, 0.307, 0.22)
    for edge in [-1, 1]:
        x = side * 6.65 + edge * 1.22
        s.beam(0x305493, (x, 11.3, 0.93), (x, 1.4, 7.25), 0.21, 0.27)
        s.beam(blue, (x, 11.3, 1.98), (x, 1.4, 8.34), 0.065)
        for i in range(10):
            s.box(steel, x, 11.3 - i, 1.45 + i * 0.64, 0.075, 0.075, 1.05)

# Raised reinforced concrete water tank with a ladder, balcony and painted ring.
s = Kit('tank')
for k in range(8):
    a = k * tau / 8
    x, y = 2.85 * cos(a), 2.85 * sin(a)
    s.column(0xD4C9AB, x, y, -1.7, 0.257, 14.3, 0.205, 6)
    for z in [3.4, 7.5, 11.8]:
        s.beam(0xC4BAA2, (x, y, z), (2.85 * cos(a + pi / 4), 2.85 * sin(a + pi / 4), z), 0.29, 0.35)
    s.column(steel, 4.71 * cos(a), 4.71 * sin(a), 16.48, 0.04, 0.91)
s.column(0xC5B8A3, 0, 0, 11.35, 2.8, 1.64, 4.4, 24)
s.column(0xEEE4CA, 0, 0, 12.96, 4.38, 3.55, 4.38, 24)
s.column(0x3779B3, 0, 0, 13.11, 4.421, 0.41, 4.421, 24)
s.column(0x2567A1, 0, 0, 15.66, 4.421, 0.34, 4.421, 24)
s.column(0x918F88, 0, 0, 16.42, 4.9, 0.23, 4.9, 24)
s.column(0xC8C0B3, 0, 0, 16.63, 4.04, 0.56, 0.43, 24)
for k in range(24):
    a = k * tau / 24
    s.beam(
        steel,
        (4.71 * cos(a), 4.71 * sin(a), 17.37),
        (4.71 * cos(a + pi / 12), 4.71 * sin(a + pi / 12), 17.37),
        0.061,
    )
for side in (-0.32, 0.32):
    s.column(steel, side, -4.52, -0.05, 0.044, 17.64, n=5)
for i in range(41):
    s.box(steel, 0, -4.52, i * 0.43, 0.64, 0.044, 0.042)

# Three-wheeler. Coordinates put the headlamp on +Y.
s = Kit('auto')
for x, y in [(-0.642, -0.68), (0.642, -0.68), (0, 1.02)]:
    s.pipe(dark, (x - 0.096, y, 0.304), (x + 0.096, y, 0.304), 0.304, n=14)
    s.pipe(0xAEB5BD, (x - 0.1, y, 0.304), (x + 0.1, y, 0.304), 0.147, n=10)
s.box(green, 0, -0.18, 0.546, 1.4, 2.01, 0.40)
s.box(green, 0, -0.96, 0.891, 1.39, 0.61, 0.56)
s.box(dark, 0, -0.36, 0.85, 1.18, 0.59, 0.18)
s.box(gold, 0, -1.19, 1.35, 1.43, 0.18, 0.7)
s.box(0x29455A, 0, -1.297, 1.38, 0.86, 0.03, 0.31)
for k in [-1, 1]:
    s.beam(green, (k * 0.668, 0.88, 0.57), (k * 0.485, 0.65, 1.65), 0.09)
    s.box(gold, k * 0.681, -0.48, 1.31, 0.075, 1.15, 0.78)
    s.box(0x2E4051, k * 0.723, -0.45, 1.38, 0.04, 0.875, 0.42)
    s.box(0xDD4315, k * 0.47, -1.28, 0.694, 0.25, 0.035, 0.13)
s.face(0x3C6472, (-0.664, 0.91, 0.73), (0.664, 0.91, 0.73), (0.49, 0.68, 1.69), (-0.49, 0.68, 1.69))
s.box(gold, 0, -0.257, 1.721, 1.49, 1.97, 0.17)
s.box(green, 0, 0.928, 0.76, 1.09, 0.37, 0.42)
s.pipe(lamp, (0, 1.10, 0.798), (0, 1.14, 0.798), 0.14)
s.box(gold, 0, 1.15, 0.62, 0.38, 0.021, 0.10)


# Deodar, broad-leaf shade tree and a bent coconut palm. Keep the silhouettes
# irregular and the draw costs low so that a bank can carry many instances.
def crown(s, x, y, z, r, seed):
    rgen = Random(seed)
    p = [0x234E37, 0x37682E, 0x649632, 0x91AE47]
    low = [
        (x + cos(a) * r * 0.8, y + sin(a) * r * 0.8, z - r * (0.1 + 0.28 * rgen.random()))
        for a in [j * tau / 7 for j in range(7)]
    ]
    high = [
        (x + cos(a) * r * 0.94, y + sin(a) * r * 0.94, z + r * (0.27 + 0.26 * rgen.random()))
        for a in [j * tau / 7 + 0.22 for j in range(7)]
    ]
    for i in range(7):
        s.face(p[0], (x, y, z - r * 0.56), low[i], low[i - 1])
        s.face(p[1 + (i % 3 == 1)], low[i - 1], low[i], high[i], high[i - 1])
        s.face(p[2 + (i % 3 == 1)], high[i - 1], high[i], (x + 0.16 * r, y, z + 0.85 * r))


s = Kit('neem')
s.column(0x6A4A37, 0, 0, -1.25, 0.42, 6, 0.18, 6)
for j in range(5):
    a = 2.42 * j
    p = (cos(a) * 2.47, sin(a) * 2.47, 5.27 + j * 0.54)
    s.pipe(0x6A4739, (0, 0, 2.7 + j * 0.34), p, 0.18, 0.085, n=4)
    crown(s, *p, 2.3 + (j % 3) * 0.36, j * 87 + 9)
crown(s, 0, 0, 8.7, 3.02, 537)
s = Kit('cedar')
s.column(0x664432, 0, 0, -1.44, 0.33, 14, 0.13, 5)
for layer in range(6):
    base = 2.21 + 1.67 * layer
    radius = 3.81 - layer * 0.44
    pts = []
    for i in range(10):
        a = layer * 0.41 + tau * i / 10
        r = radius * (0.64 + 0.45 * rng.random())
        pts.append((r * cos(a), r * sin(a), base + rng.random() - 0.5))
    for i in range(10):
        s.face(0x123F30, (0, 0, base - 0.25), pts[i], pts[i - 1])
        s.face(
            [0x1C5944, 0x37724E, 0x2A6244, 0x42805A][(i + layer) % 4],
            pts[i - 1],
            pts[i],
            (0.1, 0.04, base + 4.5),
        )
s = Kit('palm')
s.pipe(0x745A45, (0, 0, -0.9), (0.9, 0.13, 4.2), 0.38, 0.24, n=7)
s.pipe(0x966F4B, (0.9, 0.13, 4.2), (1.41, 0.22, 9.85), 0.24, 0.19, n=7)
s.pipe(0x6E8B2F, (1.41, 0.22, 9.85), (1.25, 0.24, 11.04), 0.26, 0.38, n=7)
for j in range(13):
    a = j * 2.4
    dx, dy = cos(a), sin(a)
    l = 3.24 + rng.random() * 1.5
    rise = 1.91 - ((j + 1) % 4) * 0.64
    color = [0x388244, 0x1B613E, 0x739934, 0x88A332][j % 4]

    def leaf(t, u=0):
        d = t * l
        return (
            1.25 + dx * d + dy * u,
            0.24 + dy * d - dx * u,
            10.97 + rise * t + sin(pi * t) * 1.17 - 1.29 * t * t - abs(u) * 0.58,
        )

    for i in range(4):
        a0 = i / 4
        a1 = (i + 1) / 4
        for k in [-1, 1]:
            s.face(
                color,
                leaf(a0),
                leaf(a1),
                leaf(a1, 0.57 * k * sin(pi * a1)),
                leaf(a0, 0.56 * k * sin(pi * a0)),
            )
s = Kit('bush')
crown(s, 0, 0, 0.42, 1.2, 45)

# Western coast fishing trawler. Curved hull with a raised bow, rubbing
# strake, wheelhouse, cabin windows, cabin rail, derrick, mast and flags.
s = Kit('trawler')
profile = [
    (-6.9, 1.46, 1.21),
    (-4.3, 2.02, 1.34),
    (0, 2.14, 1.34),
    (3.1, 1.91, 1.49),
    (5.42, 1.11, 1.87),
    (7.54, 0.018, 2.42),
]
for side in (-1, 1):
    for prev, now in zip(profile, profile[1:]):

        def section(p, f, h):
            y, w, z = p
            return (w * f * side, y, z * h)

        for colour, l, h, wl, wh in [
            (brick, -0.17, 0.19, 0.72, 0.84),
            (0x087493, 0.19, 0.78, 0.84, 1),
            (cream, 0.78, 0.91, 1, 1),
            (0x07526E, 0.91, 1, 1, 1),
        ]:
            s.face(
                colour,
                section(prev, wl, l),
                section(now, wl, l),
                section(now, wh, h),
                section(prev, wh, h),
            )
        s.face(
            0xA8865A,
            section(prev, 1, 1),
            section(now, 1, 1),
            section(now, 0, 1),
            section(prev, 0, 1),
        )
        s.beam(gold, section(prev, 1, 1), section(now, 1, 1), 0.105)
    for k in range(4):
        y = -4.47 + 2.24 * k
        s.pipe(dark, (side * 2.01, y, 0.8), (side * 2.2, y, 0.8), 0.39, n=11)
        s.pipe(0x465264, (side * 2.21, y, 0.8), (side * 2.22, y, 0.8), 0.19, n=9)
    for y in (-4.9, 3.26):
        s.column(steel, side * 1.82, y, 1.4, 0.051, 0.68)
    s.beam(cream, (side * 1.82, -4.9, 2.08), (side * 1.82, 3.26, 2.08), 0.064)
    s.beam(gold, (0, 1.25, 5.12), (side * 3.35, -3.5, 5.32), 0.118)
    s.beam(steel, (0, 1.25, 7.98), (side * 3.35, -3.5, 5.34), 0.036)
s.box(0x087493, 0, -6.89, 0.65, 2.9, 0.036, 1.12)
s.box(cream, 0, 0.64, 2.25, 2.71, 3.49, 1.83)
s.box(0xE77724, 0, 0.59, 3.25, 3.07, 3.86, 0.17)
s.box(0x136F84, 0, 0.57, 3.40, 2.7, 3.7, 0.19)
for j in [-1, 0, 1]:
    s.box(0x213E54, 0.78 * j, 2.402, 2.67, 0.68, 0.05, 0.71)
    for k in [-1, 1]:
        s.box(0x29465C, 1.36 * k, 0.56 + 0.97 * j, 2.64, 0.058, 0.77, 0.74)
s.column(gold, 0, 1.25, 3.44, 0.093, 4.89, 0.071, n=7)
s.column(lamp, 0, 1.25, 8.29, 0.105, 0.2)
s.box(0x036674, 0, -3.86, 1.65, 2.38, 2.71, 0.63)
s.box(brick, 0, -3.86, 2.03, 2.5, 2.83, 0.15)
s.face(0xF87224, (0, 1.25, 8.34), (0.3, -0.92, 7.73), (0, 1.25, 7.49))
s.box(cream, 0, 1.25, 5.93, 2.24, 0.12, 0.1)
for k in [-1, 1]:
    s.box(-0x59FFBF if k == 1 else -0xFF5031, k * 1.04, 1.25, 6.05, 0.22, 0.23, 0.23)
s = Kit('lighthouse')
s.column(0xE8DFC2, 0, 0, -1.5, 3.32, 3.2, 3.18, 16)
for i in range(5):
    s.column(
        0xC54333 if i % 2 == 0 else 0xFFEDCE,
        0,
        0,
        1.7 + i * 3.6,
        2.95 - 0.26 * i,
        3.6,
        2.69 - 0.26 * i,
        16,
    )
s.column(0x514439, 0, 0, 19.7, 2.63, 0.38, n=16)
s.column(lamp, 0, 0, 20.05, 1.52, 2.8, n=12)
s.column(brick, 0, 0, 22.85, 2.04, 1.67, 0.17, 16)
for j in range(12):
    a = j * tau / 12
    s.column(dark, 1.51 * sin(a), 1.51 * cos(a), 20.04, 0.075, 2.84, n=4)
    s.column(steel, 2.45 * sin(a), 2.45 * cos(a), 20.04, 0.047, 1, n=4)
    s.beam(
        dark,
        (2.45 * sin(a), 2.45 * cos(a), 21.04),
        (2.45 * sin(a + pi / 6), 2.45 * cos(a + pi / 6), 21.04),
        0.071,
    )
s.column(steel, 0, 0, 24.5, 0.056, 1.9)


from travellers import travellers

travellers()

# Export the actual triangulated Blender meshes. The second array holds vertex
# triples and sRGB face colours. A negative colour means a lit window or bulb.
library = {}
layout = {
    'backpack': (5.4, -6),
    'luggage': (6.55, -6),
    'reader': (7.85, -6),
    'kurta': (9, -6),
    'shelter': (2, 1),
    'footway': (-18, 9),
    'bench': (10, -9),
    'lamp': (14, 1),
    'planter': (6, -9),
    'auto': (18, -8),
    'chai': (3, -12),
    'tank': (-32, 7),
    'trawler': (33, 2),
    'lighthouse': (-1, 30),
    'neem': (15, 26),
    'cedar': (-23, 31),
    'bush': (26, -8),
    'palm': (30, 26),
}
for key, m in meshes.items():
    obj = m.finish(*layout[key])
    library[key] = bake(obj)
save_library(root / 'public' / 'models' / 'railway.bin', library)

# A neutral studio view for artists who open the source.
camdata = bpy.data.cameras.new('Library camera')
cam = bpy.data.objects.new('Library camera', camdata)
scene.collection.objects.link(cam)
cam.location = (-38, -59, 44)
cam.rotation_euler = (Vector((0, 10.5, 8.5)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
camdata.type = 'ORTHO'
camdata.ortho_scale = 94
scene.camera = cam
lightdata = bpy.data.lights.new('Window light', 'SUN')
lightdata.energy = 2.8
light = bpy.data.objects.new('Window light', lightdata)
light.rotation_euler = (radians(36), radians(-20), radians(36))
scene.collection.objects.link(light)
world = bpy.data.worlds.new('Hazy sky')
world.color = (0.48, 0.57, 0.64)
if world.node_tree:
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = (0.7, 0.81, 1, 1)
        bg.inputs['Strength'].default_value = 0.59
scene.world = world
scene.render.resolution_x = 1750
scene.render.resolution_y = 1000
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'Standard'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 5
scene.cycles.use_denoising = True
scene.render.image_settings.file_format = 'PNG'
scene.render.film_transparent = True
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.shading.type = 'SOLID'
            area.spaces.active.shading.color_type = 'MATERIAL'
            area.spaces.active.region_3d.view_distance = 65
            area.spaces.active.region_3d.view_location = (0, 8, 4)
out = root / 'art'
out.mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'FindTrainRealTime.blend'), compress=True)
