"""Original low-poly architecture for FindTrainRealTime. All dimensions are in metres.

The footprint and bearing of each installation live in src/core/places.ts.
This is an editable model library, not a survey of the structures. See the
project photo archive for references, including Katra and Chennai Central.
blender --background --factory-startup -noaudio --python-exit-code 1 --python scripts/landmark_models.py
"""

from pathlib import Path
from math import cos, sin, pi, radians
from mathutils import Vector
import bpy
import sys
import json

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'scripts'))
from meshkit import Kit, meshes, bake, save_library, tau

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.use_stamp_filename = False
scene.unit_settings.system = 'METRIC'
bpy.context.preferences.filepaths.save_version = 0
cream, pale, white, brick, red = 0xFFEDCE, 0xF4EBDD, 0xFBF9F2, 0xA34B35, 0xB73826
sand, marigold, gold = 0xDFB579, 0xFF9220, 0xF6B442
glass, ink, dusk, light = 0x244157, 0x16283D, 0x587081, -0xFFDF99
sky, teal, slate = 0x86B2C6, 0x306679, 0x36485A
blue, steel, grey = 0x175398, 0x96A9B7, 0x989999
bronze, roof, earth = 0x9F6B42, 0xB8452E, 0x95634C


def side(col, x, y, z, w, h, across=False):
    def xyz(u, v):
        return (y, x + u, z + v) if across else (x + u, y, z + v)

    s.face(col, xyz(-w / 2, 0), xyz(w / 2, 0), xyz(w / 2, h), xyz(-w / 2, h))


def ring(x, y, z, r, n, ry=None):
    return [(x + r * cos(i * tau / n), y + (ry or r) * sin(i * tau / n), z) for i in range(n)]


def turn(col, x, y, z, r, profile, n=16, scale_y=1):
    # Revolution surface. Avoid hidden end caps between successive rings.
    below = None
    for p, h in profile:
        above = ring(x, y, z + h * r, r * p, n, p * r * scale_y)
        if below:
            s.loft(col, below, above, cap=False)
        below = above
    s.face(col, *above)


def onion(x, y, z, r, col=white, n=14):
    turn(
        col,
        x,
        y,
        z,
        r,
        [
            (0.71, 0),
            (0.92, 0.22),
            (1, 0.54),
            (0.93, 0.81),
            (0.72, 1.04),
            (0.31, 1.26),
            (0.06, 1.59),
        ],
        n,
    )
    s.column(gold, x, y, z + r * 1.44, r * 0.14, r * 0.09, n=8)
    s.column(gold, x, y, z + r * 1.50, r * 0.07, r * 0.4, r * 0.015, n=8)


def round_top(x, y, z, r, col):
    turn(col, x, y, z, r, [(cos(v * pi / 14), sin(v * pi / 14)) for v in range(8)], n=20)


def chhatri(x, y, z, r, col=cream, dome=gold):
    s.column(col, x, y, z, r, r * 0.18, n=8)
    for j in range(6):
        a = tau * j / 6
        s.column(
            col,
            x + 0.74 * r * cos(a),
            y + 0.74 * r * sin(a),
            z + r * 0.14,
            r * 0.086,
            r * 1.04,
            n=4,
        )
    s.column(col, x, y, z + r * 1.13, r * 1.08, r * 0.19, r * 0.89, n=8)
    onion(x, y, z + 1.32 * r, r * 0.85, dome, 10)


def arch(x, y, z, w, h, panel=glass, outline=cream, across=False, pointed=False):
    # Raised opening on a facade. Flat insets keep the geometry light at
    # distance. The reveal, columns and eaves carry actual depth.
    sign = 1 if y > 0 else -1
    for j, (material, a) in enumerate(((outline, 1.0), (panel, 0.81))):
        v = y + sign * j * 0.034
        r = w * 0.5 * a
        u = h - 0.52 * w

        def p(dx, dz):
            return (v, x + dx, z + dz) if across else (x + dx, v, z + dz)

        pts = [p(-r, 0), p(r, 0)]
        for k in range(9):
            q = k * pi / 8
            rise = abs(sin(q)) ** (0.78 if pointed else 1)
            if pointed:
                rise *= 1 + 0.23 * (1 - abs(cos(q))) ** 3
            pts.append(p(r * cos(q), u + r * rise))
        s.face(material, *pts)


def clock(x, y, z, r, normal=1, across=False):
    def pt(u, h, d):
        return (y + normal * d, x + u, z + h) if across else (x + u, y + normal * d, z + h)

    for j, (size, c) in enumerate([(1.14, ink), (1.08, pale), (1, light)]):
        s.face(
            c,
            *[
                pt(r * size * cos(i * tau / 24), r * size * sin(i * tau / 24), 0.07 * j)
                for i in range(24)
            ],
        )
    for i in range(12):
        a = i * tau / 12
        s.beam(
            ink,
            pt(0.79 * r * cos(a), 0.79 * r * sin(a), 0.18),
            pt(0.96 * r * cos(a), 0.96 * r * sin(a), 0.18),
            0.064,
        )
    s.beam(ink, pt(0, 0, 0.19), pt(0.65 * r, 0.36 * r, 0.19), 0.099)
    s.beam(ink, pt(0, 0, 0.2), pt(-0.42 * r, 0.29 * r, 0.2), 0.125)


def pyramid(x, y, z, w, d, h, col):
    s.loft(
        col,
        [(x + a * w * 0.5, y + b * d * 0.5, z) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))],
        [
            (x + a * w * 0.12, y + b * d * 0.12, z + h)
            for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))
        ],
    )


def block(w, d, h, material, top=pale):
    s.box(material, 0, 0, h / 2 - 1.6, w, d, h + 3.2)
    s.box(top, 0, 0, h, w + 1.18, d + 1, 0.46)
    s.box(top, 0, 0, 0.4, w + 0.6, d + 0.6, 1.1)


def arcade(w, d, h, bays, material=brick, trim=cream, upper=True, pointed=False):
    block(w, d, h, material, trim)
    step = w / bays
    for side_id in (-1, 1):
        y = (d * 0.5 + 0.09) * side_id
        s.box(trim, 0, y, h * 0.53, w + 0.8, 0.69, 0.54)
        s.box(dusk, 0, y, h * 0.53 - 0.44, w, 0.34, 0.23)
        for j in range(bays):
            x = (j + 0.5) * step - w / 2
            shade = glass if j % 5 else light
            arch(x, y, 0.92, step * 0.70, h * 0.41, ink, trim, pointed=pointed)
            if upper:
                arch(x, y, h * 0.57, step * 0.62, h * 0.37, shade, trim, pointed=pointed)
            s.box(trim, x - step * 0.48, y, h * 0.51, 0.31, 0.52, h * 0.99)


# Shri Mata Vaishno Devi Katra. Sandstone tile banding, ribbed arched entrance,
# blue fascia and a glazed concourse with the distinctive branching trusses.
s = Kit('katra')
block(139, 18, 9.6, 0xEEE0CF, 0xB78A7C)
for sign in (-1, 1):
    for k in range(-11, 12):
        x = 5.84 * k
        if abs(k) < 3:
            continue
        for floor in [1.4, 5.86]:
            side(glass, x, sign * 9.03, floor, 2.1, 2.41)
            side(sky, x + 0.39, sign * 9.07, floor + 0.22, 0.81, 2)
        s.box(0x895547, x - 2.79, sign * 9.11, 5, 0.38, 0.37, 9.97)
    for z in [1, 5.05, 9.6]:
        s.box(0x945749, 0, sign * 9.24, z, 139, 0.42, 0.38)
    s.box(glass, 0, sign * 9.48, 5.8, 29, 0.86, 11.45)
    for x in range(-14, 15, 2):
        s.box(dusk, x, sign * 9.995, 5.79, 0.15, 0.21, 11.4)
    s.box(ink, 0, sign * 10.06, 4.8, 30, 0.11, 0.69)
    for x in [-13, 13]:
        for y in [11, 17]:
            s.box(0x908676, x, sign * y, 0.71, 1.3, 1.3, 1.42)
            s.column(white, x, sign * y, 0.86, 0.26, 10, n=6)
            for k in [-1, 1]:
                s.beam(white, (x, sign * y, 7.4), (x + k * 3.4, sign * y, 11.1), 0.19)

    def arc(x):
        return 13.9 - 0.0108 * x * x

    for j in range(-8, 8):
        x = 2.14 * j
        u = x + 2.14
        h = arc(x)
        g = arc(u)
        s.face(0xBEC9CC, (x, sign * 9, h), (u, sign * 9, g), (u, sign * 18, g), (x, sign * 18, h))
        s.face(
            blue,
            (x, sign * 18, h),
            (u, sign * 18, g),
            (u, sign * 18, g - 1.72),
            (x, sign * 18, h - 1.72),
        )
        for v in [10, 13, 16, 17.4]:
            s.beam(white, (x, sign * v, h - 0.18), (u, sign * v, g - 0.18), 0.16)
            s.beam(white, (x, sign * v, h - 0.18), (u, sign * v, g - 1.04), 0.12)
for j in range(-8, 9):
    x = 8 * j
    s.box(0xCEBBA5, x, 0, 9.79, 7.6, 18.1, 1.21)
    pyramid(x, 0, 10.4, 7.8, 18.1, 1.12, 0xCBD1CD)

# Jammu Tawi
s = Kit('jammu')
block(111, 18, 9.5, 0xE18A41)
for sign in (-1, 1):
    y = sign * 9.04
    for x in range(-50, 51, 5):
        s.box(cream, x, y, 5.1, 0.45, 0.95, 10.2)
        side(glass, x + 2.5, y, 1, 3.78, 2.9)
        side(glass, x + 2.5, y, 5.7, 3.78, 2.66)
    s.box(pale, 0, sign * 12, 4.55, 106, 8, 0.43)
    for x in range(-50, 51, 10):
        s.column(white, x, sign * 14, 0.6, 0.22, 3.85, n=6)
for x in [-35, 35]:
    s.box(cream, x, 0, 5.2, 13, 20, 11)
    for j in range(5):
        s.box(brick if j % 2 == 0 else gold, x, 0, 10.9 + j * 1, 11 - j * 2, 14 - j * 2, 1.06)

# The ochre fascia, Y-shaped yellow braces and large clock at New Delhi.
s = Kit('delhi')
block(139, 22, 14.5, 0xDFB586, 0xE78140)
for sign in (-1, 1):
    y = sign * 11.1
    side(0x39526A, 0, y, 6.9, 124, 7.04)
    for j in range(-9, 10):
        x = j * 6.2
        side(ink, x, y, 1.13, 5.46, 4.5)
        s.box(cream, x - 3, y, 3.6, 0.42, 0.86, 6.8)
        s.box(0xBACCD1, x - 3, y, 10.49, 0.16, 0.22, 6.87)
        for k in [-1, 1]:
            s.beam(0xFFCC36, (x, sign * 11.8, 9.7), (x + k * 2.68, sign * 11.8, 13.91), 0.38)
        s.box(0xFCB524, x, sign * 11.8, 8.65, 0.4, 0.32, 2.3)
    s.box(0xEF8547, 0, sign * 11.96, 14.7, 141, 2.6, 1.86)
    s.box(0xF4B65E, 0, sign * 13.16, 6.84, 134, 5.74, 0.8)
    s.box(0x2478AD, -4, sign * 13.44, 14.2, 36, 0.35, 1.97)
    for x in [-63, 63]:
        s.box(0xE4BA94, x, sign * 11.8, 10.54, 11, 1.44, 6.94)
        clock(x, sign * 12.68, 10.45, 2.23, sign)

# Old Delhi's red arcades and crenellated turrets.
s = Kit('old-delhi')
arcade(335, 25, 12.5, 47, red, pale, pointed=True)
for x in [-162, -107, -20, 20, 107, 162]:
    for sign in [-1, 1]:
        y = sign * 12
        s.column(red, x, y, -0.64, 2.84, 20.5, n=8)
        for level in [6.6, 17.8, 19.8]:
            s.column(white, x, y, level, 3.23, 0.32, n=8)
        for j in range(8):
            s.box(
                red, x + 2.64 * cos(j * pi / 4), y + 2.64 * sin(j * pi / 4), 20.44, 1.1, 1.1, 1.54
            )

# Chennai Central. Red Indo-Saracenic facade with paired white arches.
s = Kit('chennai')
arcade(112, 11.9, 10.7, 25, 0xAE2823, white, pointed=True)
s.box(0xC4D2D9, 0, 0, 11.12, 112, 12.8, 0.6)
for x in [-52, 52, -40, 40, 0]:
    middle = x == 0
    span = 9.65 if middle else 8
    h = 24.7 if middle else 13
    s.box(red, x, 0, h * 0.5, span, 14, h)
    for level in [1, 5.52, 10.98, h - 0.42, h - 4.04]:
        s.box(white, x, 0, level, span + 0.63, 14.65, 0.36)
    for sign in (-1, 1):
        y = sign * 7.077
        for i in [-1, 1]:
            arch(x + i * 2, y, 1, 3, 4, ink, white, pointed=True)
            arch(x + i * 2, y, 6.41, 3, 4.91, glass, white, pointed=True)
            if middle:
                arch(x + i * 2, y, 12.1, 2.61, 6.92, glass, white, pointed=True)
        if middle:
            clock(x, y, 22.31, 1.96, sign)
            clock(0, x + sign * (span / 2 + 0.061), 22.31, 1.98, sign, True)
    pyramid(x, 0, h, span + 1, 14.6, 7.87 if middle else 4.27, 0xACC4CF)
    for u in [-1, 1]:
        for v in [-1, 1]:
            s.column(white, x + u * span * 0.5, v * 6.92, h - 0.27, 0.23, 2.37, 0.02, n=5)
    if middle:
        s.column(steel, x, 0, 32, 0.18, 3.48, 0.05)

# Lucknow Charbagh, Secunderabad, Howrah and the Bengaluru concourse.
s = Kit('charbagh')
arcade(411, 26, 12.74, 57, 0x9A412D, cream)
for x in [-204, -166, -120, -85, -40, 0, 40, 85, 120, 166, 204]:
    h = 21.61 if abs(x) in (40, 166) else 12.18
    s.box(brick, x, 0, h / 2, 13, 32, h)
    for sign in (-1, 1):
        arch(x, sign * 16.02, 0.8, 9.5, 10.82, ink, pale, pointed=True)
        if h > 16:
            arch(x, sign * 16.02, 12.7, 7, 7.9, glass, pale)
        for u in [-5.7, 5.7]:
            s.box(pale, x + u, sign * 16.23, h * 0.5, 0.54, 0.68, h)
    chhatri(x, 0, h, 5, cream, 0xE1BF76)
s = Kit('secunderabad')
arcade(199, 20, 10, 35, 0xF6E1B5, white)
for x in [-89, -21, 21, 89]:
    s.box(0xFFEDCF, x, 0, 7, 10, 22, 14)
    s.box(white, x, 0, 13.45, 11.5, 23, 0.84)
    for j in range(6):
        s.box(cream, x + j * 1.7 - 4.25, 0, 14.55, 1.11, 22, 0.84)
    for sign in (-1, 1):
        arch(x, sign * 11.05, 0.6, 7, 10.55, glass, brick, pointed=True)
s = Kit('howrah')
arcade(255, 24, 14, 37, 0x9E432B, 0xE6BDA2)
for x in [-119, -96, -45, -16, 16, 45, 96, 119]:
    s.box(brick, x, 0, 8.27, 10, 27, 17.2)
    s.box(cream, x, 0, 16.74, 11, 28, 0.52)
    for sign in [-1, 1]:
        arch(x, 13.56 * sign, 7.65, 7, 8, glass, cream)
    s.column(brick, x, 0, 17.23, 4.72, 0.82, n=12)
    round_top(x, 0, 18, 4.43, 0xAB5344)
s = Kit('bengaluru')
block(160, 17, 11.17, 0xDBE0DA)
for sign in [-1, 1]:
    s.box(cream, 0, sign * 10.62, 4.27, 160, 6.3, 0.6)
    side(glass, 0, sign * 8.62, 1.01, 156, 2.72)
    side(0x587184, 0, sign * 8.62, 5.31, 156, 4.42)
    for x in range(-77, 78, 5):
        s.box(0xDF6938, x, sign * 8.69, 7.69, 0.68, 0.63, 6.41)
        s.box(white, x + 0.72, sign * 8.7, 8, 0.65, 0.47, 6.52)
    s.box(0x265796, 0, sign * 9.08, 10.84, 34, 0.47, 2.14)

# The gothic spires and octagonal central dome of Mumbai CSMT.
s = Kit('mumbai')
arcade(104, 38, 19, 21, 0xB98C5E, cream, pointed=True)
for x in [-46, 46]:
    s.box(0xC49B62, x, 0, 10.51, 11, 64, 21.5)
    for y in [-30, 30]:
        s.column(0x9A7150, x, y, 18.17, 5.38, 9.74, n=8)
        s.column(cream, x, y, 27.56, 5.83, 0.83, n=8)
        s.column(0x61584C, x, y, 28.37, 5.89, 12.66, 0.11, n=8)
        for a in range(8):
            u = x + 5.27 * cos(a * pi / 4)
            v = y + 5.27 * sin(a * pi / 4)
            s.column(cream, u, v, 23.87, 0.44, 7.63, 0.08, n=4)
for x in [-26, 26, -7, 7]:
    for y in [-19, 19]:
        chhatri(x, y, 19.43, 2.7, 0xD1AD7A, 0x616462)
s.column(0xCCA775, 0, 0, 15, 12, 14, n=8)
s.column(cream, 0, 0, 28, 13, 0.96, n=8)
turn(0x626262, 0, 0, 28.8, 12, [(1, 0), (0.93, 0.36), (0.75, 0.64), (0.45, 0.85), (0.2, 1.04)], n=8)
s.column(0xCFB679, 0, 0, 40.26, 2.4, 6, 0.14, n=8)
for i in range(8):
    a = i * pi / 4
    s.column(0x94633E, 12 * cos(a), 12 * sin(a), 19, 1.05, 12.74, 0.06, n=6)


# Ludhiana's Ghanta Ghar.
s = Kit('ghanta-ghar')
s.column(0x71463A, 0, 0, -4, 7, 4.88, n=8)
for j in range(3):
    r = 4.07 - j * 0.21
    z = 0.68 + j * 6.66
    s.box(red, 0, 0, z + 3.33, r * 2, r * 2, 6.66)
    s.box(cream, 0, 0, z + 6.55, r * 2 + 0.58, r * 2 + 0.58, 0.38)
    for side_id in [-1, 1]:
        for along in [-1, 1]:
            x, y = along * (r - 0.36), side_id * (r - 0.36)
            s.column(brick, x, y, z, 0.68, 6.84, n=6)
            s.column(cream, x, y, z + 6, 0.78, 0.23, n=6)
        for k in (False, True):
            if j == 1:
                clock(0, (r + 0.04) * side_id, z + 4.38, 1.72, side_id, k)
            elif j == 2:
                arch(0, side_id * (r + 0.04), z + 0.55, 3.27, 5.41, glass, cream, k, True)
                for u in [-0.52, 0.52]:
                    a = (side_id * (r + 0.14), u) if k else (u, side_id * (r + 0.14))
                    s.column(cream, *a, z + 0.55, 0.093, 4.63, n=5)
            else:
                arch(0, side_id * (r + 0.04), z - 0.33, 3.01, 5.68, 0x6E3332, brick, k, True)
s.column(brick, 0, 0, 20.61, 4.1, 1.12, 3.47, n=8)
s.column(cream, 0, 0, 21.55, 3.78, 0.46, n=8)
for j in range(8):
    x = 3.07 * cos(j * pi / 4)
    y = 3.07 * sin(j * pi / 4)
    s.column(cream, x, y, 21.85, 0.24, 3.42, n=6)
s.column(cream, 0, 0, 25.14, 3.71, 0.47, n=8)
turn(
    cream, 0, 0, 25.55, 3.94, [(1, 0), (0.94, 0.32), (0.74, 0.62), (0.41, 0.78), (0.09, 1.05)], n=12
)
s.column(ink, 0, 0, 29.64, 0.27, 2.67, 0.06)

# Gurdwara in Ludhiana. Scalloped arches, marble drum, domed pavilions.
s = Kit('gurdwara')
arcade(50, 31, 11.29, 11, 0xEADCD0, white, pointed=True)
for sign in [-1, 1]:
    s.box(cream, 0, sign * 16.1, 5.61, 51, 0.91, 0.47)
    s.box(white, 0, sign * 16.3, 11.41, 51, 0.81, 0.43)
    for j in range(21):
        s.column(white, -24 + j * 2.4, sign * 16.21, 11.47, 0.24, 1.25, 0.15, n=6)
    s.box(0xEBE1D5, 0, sign * 16, 6.56, 12.3, 3, 13.19)
    arch(0, sign * 17.56, 0.3, 9.55, 11.28, 0x344358, white, pointed=True)
    for x in (-22, -8, 8, 22):
        s.column(white, x, sign * 14.7, 11.26, 2.63, 3.48, n=12)
        s.column(gold, x, sign * 14.7, 14.42, 2.93, 0.24, n=12)
        onion(x, sign * 14.7, 14.6, 2.94, 0xFFFBF1)
for x in [-15, 15]:
    onion(x, 0, 11.41, 4.45, white)
s.column(pale, 0, 0, 11, 7.24, 3.4, n=16)
s.column(gold, 0, 0, 14.19, 7.36, 0.33, n=16)
onion(0, 0, 14.32, 7.91, white, 24)
s.column(marigold, 23, -18, 0, 0.2, 29, 0.09, n=8)
s.face(0xF68111, (23, -18, 29), (23, -18, 25), (29, -17, 26))

# Ajmeri Gate.
s = Kit('gate')
block(18, 10, 10, 0xA55D48, 0xC18A65)
for sign in [-1, 1]:
    arch(0, sign * 5.08, 0.15, 9, 9, ink, 0x774132, pointed=True)
    for j in [-7, 7]:
        s.column(0x91513A, j, sign * 4.7, -2, 1.31, 12.52, n=8)
        s.column(0xD59D78, j, sign * 4.7, 10.45, 1.59, 0.52, n=8)
    for j in range(17):
        s.box(0xB06C46, j - 8, sign * 4.8, 10.52, 0.68, 0.72, 1.05)

# Public heritage grounds in metres around each site. Derived from OSM
# landmarks and distributed alongside the other geographic lookup tables.
grounds = json.loads((root / 'public/data/grounds.json').read_text())


def courtyard(key):
    # Building centres and plan sizes come from the geographic model.
    # Where only a point was mapped, use a simple pavilion at that point.
    for j, place in enumerate(grounds[key][1:]):
        x, y = place['centre']
        width, depth = place.get('size', (26, 22))
        main = 'Aam' in place['name'] or 'Palace' in place['name']
        if 'Palace' in place['name']:
            width, depth = 68, 55
        if 'Bagh' in place['name']:
            for u in [-1, 1]:
                for v in [-1, 1]:
                    s.box(0x619051, x + 18 * u, y + 11 * v, 0.67, 33, 20, 3)
            s.box(0x4694A7, x, y, 1.75, 3, 44, 0.3)
            continue
        h = 16 if main else 10
        s.box(sand, x, y, -10, width + 3, depth + 3, 24)
        s.box(brick if main else cream, x, y, h * 0.5, width, depth, h)
        s.box(white, x, y, h, width + 1.3, depth + 1.3, 1.07)
        for hand in [-1, 1]:
            face = x + hand * (width / 2 + 0.06)
            for i in range(7):
                u = y + depth * (i - 3) / 7
                s.box(0x614543, face, u, h * 0.5, 0.3, depth / 11, h * 0.59)
            if main or 'Masjid' in place['name']:
                chhatri(x + hand * width * 0.37, y + depth * 0.32, h + 0.4, 2.55, cream, pale)
                chhatri(x + hand * width * 0.37, y - depth * 0.32, h + 0.4, 2.55, cream, pale)
        if 'Masjid' in place['name']:
            onion(x, y, h + 0.39, min(width, depth) * 0.29, white)
        if 'Aam' in place['name']:
            s.box(0xD09D72, x - width * 0.75, y, -1, width * 0.51, depth + 5, 5.9)
            for side in [-1, 1]:
                s.box(brick, x - width * 0.69, y + side * depth * 0.56, 1.5, width * 2.4, 5, 9)
        if 'Khas' in place['name']:
            s.box(0xF6F0D9, x, y, h + 1.6, width * 0.82, depth * 0.76, 2.7)
    # Small trees set the scale of the courtyard. These are drawn only
    # inside the generalised complex and away from the modelled buildings.
    from random import Random

    trees = Random(872 if key == 'agra' else 1221)
    for i in range(130):
        x = trees.uniform(-182, 191)
        y = trees.uniform(-120, 235)
        if any(
            abs(p['centre'][0] - x) < 38 and abs(p['centre'][1] - y) < 42 for p in grounds[key][1:]
        ):
            continue
        h = trees.uniform(6, 12)
        s.column(earth, x, y, -14, 0.63, 14 + h * 0.61, n=4)
        s.column(
            trees.choice([0x36714C, 0x719146, 0x517649]),
            x,
            y,
            h * 0.49,
            h * 0.51,
            h * 0.63,
            1.21,
            n=6,
        )


# Generalise wall runs between a small number of outline vertices.


def fort(outline, high, col, palace=False):
    for i, (x, y) in enumerate(outline):
        a, b = outline[(i + 1) % len(outline)]
        # Deep foundations meet sloping banks and the depressed track bed.
        s.beam(col, (x, y, high / 2 - 14), (a, b, high / 2 - 14), 5.8, high + 28)
        s.beam(0x8C4334, (x, y, high * 0.2 - 5), (a, b, high * 0.2 - 5), 6.4, 10)
        for level, c, w, d in (
            (0.2, 0xBF7654, 6.6, 0.42),
            (0.78, 0x8D3C29, 6.05, 0.54),
            (0.84, 0xCB7851, 6.2, 0.64),
            (0.93, 0x7C3527, 6.1, 0.28),
            (1, 0xEAAB7C, 6.5, 0.87),
        ):
            s.beam(c, (x, y, high * level), (a, b, high * level), w, d)
        s.column(col, x, y, -28, high * 0.72, high + 30, high * 0.61, n=12)
        s.column(0x8C4334, x, y, -27, high * 0.76, high * 0.24 + 27, high * 0.71, n=12)
        s.column(0xBF7654, x, y, high * 0.24, high * 0.72, 0.56, n=12)
        s.column(0xF2A473, x, y, high * 0.82, high * 0.68, 0.6, n=12)
        s.column(0xEFBA91, x, y, high + 1.9, high * 0.65, 0.67, n=12)
        if i % 2 == 0 and palace:
            chhatri(x, y, high + 2.21, 3.5, pale, red)
        count = min(40, max(2, int(((a - x) ** 2 + (b - y) ** 2) ** 0.5 / 5)))
        for t in range(count):
            v = t / count
            s.box(col, x + (a - x) * v, y + (b - y) * v, high + 1.15, 2.36, 2.36, 1.68)


s = Kit('fort')
# The northern corner is beside the Delhi–Shahdara corridor. Use the
# inside face of the parapet and leave the tracks clear of the turrets.
rampart = [(x, y) for x, y in grounds['fort'][0]['walls'] if y < 526]
fort(rampart, 13.5, 0xB15038, True)
courtyard('fort')
s = Kit('agra')
fort(grounds['agra'][0]['boundary'], 16.1, 0xA54D35, True)
courtyard('agra')
s = Kit('bahu')
fort([(-54, -39), (-21, -46), (46, -31), (54, 14), (26, 42), (-41, 46), (-59, 8)], 12, 0xA28062)


# Mughal mausoleums. Recessed iwans on all four elevations.
def tomb(w, h, col, accent, dome, base=4):
    s.box(col, 0, 0, base / 2 - 2, w * 1.76, w * 1.76, base + 4)
    s.box(accent, 0, 0, base, w * 1.8, w * 1.8, 0.6)
    s.box(col, 0, 0, base + h / 2, w, w, h)
    s.box(accent, 0, 0, h + base, 1.02 * w, 1.02 * w, 1)
    for k in [-1, 1]:
        for flip in [False, True]:
            v = k * (w * 0.5 + 0.51)
            s.box(
                accent,
                v if flip else 0,
                0 if flip else v,
                base + h * 0.54,
                1 if flip else w * 0.39,
                w * 0.39 if flip else 1,
                h * 1.08,
            )
            arch(0, v + k * 0.55, base + 0.25, w * 0.36, h * 0.95, 0x625357, col, flip, True)
            for sign in [-1, 1]:
                for j in [0, 1]:
                    arch(
                        w * 0.35 * sign,
                        v - k * 0.41,
                        base + j * h * 0.5 + 1,
                        w * 0.16,
                        0.415 * h,
                        0x785B56,
                        accent,
                        flip,
                        True,
                    )
        for m in [-1, 1]:
            chhatri(0.38 * w * k, 0.38 * w * m, h + base + 0.61, w * 0.071, accent, dome)
    s.column(accent, 0, 0, h + base, w * 0.234, w * 0.1, n=24)
    onion(0, 0, h + base + w * 0.1, w * 0.262, dome, 24)


s = Kit('humayun')
tomb(53, 15.4, 0xB34733, cream, white, 6)
s = Kit('taj')
tomb(56, 23.8, white, pale, white, 7)
# Formal quadrants and axial water channel between the plinth and the
# southern gateway. Keep the entire plan in the monument's local frame.
gx, gy = grounds['taj'][1]['centre']
s.box(0xD49D79, gx / 2, gy / 2, -2.6, 308, abs(gy), 6.1)
for i in range(4):
    for j in range(4):
        x = gx * 0.5 + (i - 1.5) * 74
        y = -90 - j * 75
        s.box(0x79A75D if (i + j) % 2 else 0x6B974F, x, y, 0.5, 68, 70, 0.36)
        for side in [-1, 1]:
            s.box(0x4A7744, x + side * 33, y, 0.88, 1.4, 67, 0.77)
            s.box(0x4A7744, x, y + side * 34, 0.88, 67, 1.4, 0.77)
s.box(cream, gx * 0.5, -206, 1, 14, 310, 0.55)
s.box(0x4498A9, gx * 0.5, -206, 1.3, 6, 308, 0.25)
s.box(white, gx * 0.5, -202, 1.56, 26, 26, 0.65)
s.box(0x5BACB3, gx * 0.5, -202, 1.93, 20, 20, 0.18)
for side in [-1, 1]:
    for i in range(24):
        x = gx * 0.5 + side * 10.21
        y = -62 - i * 12.46
        s.column(0x305C39, x, y, 1, 1.91, 7.9, 0.26, n=6)
    for i in range(12):
        s.column(0x59824D, gx * 0.5 + side * 137, -63 - i * 24, 1, 3.41, 7.14, 0.57, n=6)
s.box(brick, gx, gy, 11, 42, 32, 26)
for side in [-1, 1]:
    arch(gx, gy + 16.1 * side, 0.41, 14, 22, ink, cream, pointed=True)
    chhatri(gx + 18 * side, gy, 24, 3, cream, white)
    x = side * 137
    s.box(0xB65D3D, x, 5, 5.9, 26, 56, 18)
    s.box(cream, x, 5, 15, 28, 58, 1.15)
    for y in (-13, 5, 23):
        onion(x, y, 15.6, 7, pale)
        arch(y, x - side * 13.14, 1, 9.4, 12.2, ink, cream, True, True)
s.column(gold, 0, 0, 62, 0.69, 9, 0.14)
for u in [-46.5, 46.5]:
    for v in [-46.5, 46.5]:
        s.column(pale, u, v, 6, 3.18, 36, 1.92, n=12)
        for j in range(1, 4):
            s.column(white, u, v, 6 + 11.7 * j, 3.46 - 0.22 * j, 0.8, n=12)
        chhatri(u, v, 42.5, 1.94, white, pale)
s = Kit('itimad')
block(28, 28, 10, cream, white)
for k in [-1, 1]:
    for flip in [False, True]:
        for x in range(-8, 9, 4):
            arch(x, k * 14.12, 0.65, 3.82, 7.48, glass, white, flip, True)
    for j in [-1, 1]:
        s.column(cream, k * 13, j * 13, -3, 2.56, 16, 2.14, n=8)
        chhatri(k * 13, j * 13, 13, 2.31, pale, white)
s.box(pale, 0, 0, 12, 12, 12, 4)
pyramid(0, 0, 14.3, 14, 14, 3, 0xCEB492)

s = Kit('lotus')
s.column(0xE9E4D8, 0, 0, -3, 60, 3.31, n=54)
s.column(0xE4DBCE, 0, 0, 0.19, 34, 1.27, n=54)
for k in range(9):
    # Nine reflecting pools around three concentric rings of folded petals.
    a = tau * k / 9

    def polar(r, u, z):
        return (r * cos(a + u), r * sin(a + u), z)

    for i in range(8):
        u = (i / 8 - 0.5) * 0.58
        v = ((i + 1) / 8 - 0.5) * 0.58
        edge = lambda u: 57.6 - 45 * u * u
        s.face(
            0x50B1BB,
            polar(34, u, 0.42),
            polar(edge(u), u, 0.42),
            polar(edge(v), v, 0.42),
            polar(34, v, 0.42),
        )
        s.beam(white, polar(edge(u), u, 0.48), polar(edge(v), v, 0.48), 0.81, 0.62)
    s.beam(cream, polar(30, 0.348, 0.63), polar(61, 0.348, 0.63), 2.41, 0.68)
    for row in range(3):
        angle = a + (0.35 if row == 1 else 0)

        def leaf(t, u):
            # Bow the spine outwards and narrow it towards a single tip.
            base = [24, 22, 13][row]
            end = [35, 20, 3][row]
            r = base + (end - base) * t + [2.6, 5.2, 6.55][row] * sin(pi * t)
            zl = [14.5, 26.8, 34.9][row]
            h = 1.37 + (zl - 1.37) * t
            width = [11.4, 10.3, 8.36][row] * (1 - t**2) ** 0.83
            across = width * u
            r -= abs(u) ** 1.3 * width * 0.59
            return (
                r * cos(angle) - across * sin(angle),
                r * sin(angle) + across * cos(angle),
                h - abs(u) * min(width * 0.583, (h - 1.37) * 0.68),
            )

        for j in range(10):
            t = j / 10
            for q in range(6):
                u = q / 3 - 1
                v = u + 1 / 3
                tint = [0xB9C9D3, 0xD6E1E6, 0xEDF1F3, white, 0xF5F4EE, 0xE4E4DB][q]
                s.face(tint, leaf(t, u), leaf(t, v), leaf(t + 0.1, v), leaf(t + 0.1, u))
s = Kit('akshardham')
arcade(76, 56, 12, 15, 0xE1AE8B, 0xFADABE, pointed=True)
for x in [-27, -14, 0, 14, 27]:
    for y in [-19, 0, 19]:
        size = 3.54 if y else 6.14
        h = 5.88 if y else 12 - abs(x) * 0.2
        s.column(0xF3C4A4, x, y, 12, size * 1.16, h, size, n=12)
        round_top(x, y, 12 + h, size, 0xEEB294)
        s.column(gold, x, y, 12 + h + size, 0.52, 3, 0.19)
for j in range(9):
    s.column(0xFFDBBE, 0, 0, 22 + j * 2.12, 10 - j, 2.34, 9 - j, n=12)
s.column(gold, 0, 0, 40, 0.45, 3.6, 0.1)

# Cantilever silhouette on the Hooghly, deck suspended below the truss.
s = Kit('howrah-bridge')
s.box(0x697682, 0, 0, 11.3, 668, 24, 2.73)
for side_id in [-1, 1]:
    y = side_id * 14.6

    def truss(x):
        t = abs(x)
        if t > 231:
            return 89 - (t - 231) * 0.59
        if t < 86:
            return 32
        return 32 + 57 * ((t - 86) / 145) ** 1.4

    for j in range(36):
        a = -333 + j * 18.5
        b = a + 18.5
        h, g = truss(a), truss(b)
        s.beam(steel, (a, y, h), (b, y, g), 1.92)
        s.beam(steel, (a, y, 18), (b, y, 18), 1.69)
        s.beam(steel, (a, y, 11), (a, y, h), 0.82)
        s.beam(steel, (a, y, h), (b, y, 18), 1.06)
        s.beam(0x788590, (a, y, 18), (b, y, g), 0.64)
        s.beam(steel, (a, 0, h), (a, y, h), 1.08)
        s.beam(steel, (a, 0, 11), (a, y, 11), 1.49)
    for sign in [-1, 1]:
        x = sign * 231
        s.box(0x95775E, x, y, -2, 22, 8, 25)
        for u in [-11, 11]:
            s.beam(0x8895A3, (x + u, y, 9), (x + u * 0.35, y, 90), 3.12)
        for j in range(6):
            s.beam(steel, (x - 9, y, 16 + j * 11), (x + 9, y, 27 + j * 11), 1.31)
            s.beam(steel, (x + 9, y, 16 + j * 11), (x - 9, y, 27 + j * 11), 1.31)
        s.beam(steel, (x - 5, y, 90), (x + 5, y, 90), 3.51)
        s.beam(steel, (x, y, 90), (x, 0, 90), 2.7)


def stadium(rx, ry, h, colour, count):
    def ellipse(r, z):
        return [(rx * r * cos(i * tau / 44), ry * r * sin(i * tau / 44), z) for i in range(44)]

    s.face(0x589456, *ellipse(0.82, 1.12))
    if count:
        # The pitch and outfield use the same metre scale as the railway.
        s.box(0xC6B37C, 0, 0, 1.215, 5.4, 23, 0.15)
        s.loft(pale, ellipse(0.565, 1.28), ellipse(0.572, 1.28), cap=False)
        for hand in [-1, 1]:
            s.box(white, 0, hand * 9.04, 1.31, 5.43, 0.21, 0.031)
            for x in [-0.11, 0, 0.11]:
                s.column(sand, x, hand * 10.06, 1.31, 0.046, 0.74, n=4)
    s.loft(0xB8B7AB, ellipse(0.964, -6), ellipse(1, h), cap=False)
    for j in range(3):
        radius = 0.62 + 0.11 * j
        s.loft(
            colour,
            ellipse(radius, 2 + h * j * 0.28),
            ellipse(radius + 0.11, 2 + h * (j + 1) * 0.28),
            cap=False,
        )
        s.loft(pale, ellipse(1, j * h / 3 + 0.3), ellipse(1.02, j * h / 3 + 0.85), cap=False)
        for level in range(1, 4):
            u = j + level / 4
            s.loft(
                0x6783A0,
                ellipse(0.62 + 0.11 * u, 2 + h * u * 0.28 + 0.06),
                ellipse(0.622 + 0.11 * u, 2 + h * u * 0.28 + 0.06),
                cap=False,
            )
    for n in range(44):

        def at(t, z, r=1):
            a = (n + t) * tau / 44
            return (rx * r * cos(a), ry * r * sin(a), z)

        # Recessed bays, open gallery decks and outer diagonal trusses.
        for j in range(3):
            base = j * h / 3 + 1.01
            level = base + h * 0.20
            opening = 0x18416C if n % 6 else colour
            s.face(
                opening,
                at(0.09, base, 1.006),
                at(0.92, base, 1.006),
                at(0.92, level, 1.006),
                at(0.09, level, 1.006),
            )
            s.beam(cream, at(0.06, level, 1.01), at(0.92, level, 1.01), 0.44)
            for v in (0.28, 0.56, 0.81):
                s.beam(steel, at(v, base, 1.011), at(v, level, 1.011), 0.205)
        s.beam(pale, at(0, 0, 1.035), at(0, h * 1.1, 1.028), 1.3)
        s.beam(steel, at(0, h * 0.4, 1.033), at(1, h * 1.1, 1.033), 0.63)
        s.beam(steel, at(1, h * 0.4, 1.033), at(0, h * 1.1, 1.033), 0.63)
        if count:
            s.beam(white, at(0, h * 1.38, 1.029), at(0, h * 1.21, 0.76), 0.79)
            s.beam(white, at(0, h * 1.38, 1.029), at(0, h * 0.83, 1.029), 0.73)
            s.beam(pale, at(0, h * 1.31, 1.02), at(1, h * 1.31, 1.02), 0.46)
    if count:
        s.loft(white, ellipse(0.79, h * 1.19), ellipse(1.04, h * 1.07), cap=False)
    for k in range(count or 4):
        a = (k + 0.5) * tau / (count or 4)
        x = 0.94 * rx * cos(a)
        y = 0.94 * ry * sin(a)
        s.column(steel, x, y, 0, 0.98, h * 1.94, 0.68, n=6)
        s.box(steel, x, y, 1.85 * h, 11, 2.2, 5.6)
        for i in range(6):
            for j in range(3):
                s.box(light, x + 1.71 * i - 4.28, y, h * 1.85 + (j - 1) * 1.63, 1.35, 2.56, 1.34)


s = Kit('wankhede')
stadium(86, 102, 20, blue, 6)
s = Kit('eden')
stadium(110, 125, 23, 0x477FB0, 4)
s = Kit('kochi')
stadium(51, 82, 9, 0xA04536, 0)

s = Kit('minar')
s.column(cream, 0, 0, -3, 5, 42, 2.1, n=16)
for z in [38, 41, 44]:
    s.column(white, 0, 0, z, 3.2, 0.57, n=16)
    s.column(0xE5DEC8, 0, 0, z + 0.53, 2.31, 2.53, n=16)
round_top(0, 0, 46.7, 2.4, 0x9B685A)

s = Kit('sanchi')
s.column(earth, 0, 0, -5, 20, 7, n=24)
round_top(0, 0, 2, 17.3, 0xAF7B53)
s.box(sand, 0, 0, 19.3, 5, 5, 2)
s.column(sand, 0, 0, 20, 0.33, 4.45)
for i in range(3):
    s.column(sand, 0, 0, 20.5 + i * 1.5, 2.8 - 0.5 * i, 0.43)
for dir_id in range(4):
    a = pi * dir_id / 2
    x = 20 * cos(a)
    y = 20 * sin(a)
    for j in [-2, 2]:
        s.box(0xD1A374, x + j * sin(a), y - j * cos(a), 4.32, 0.83, 0.83, 8.67)
    for h in [6.61, 7.86, 9.1]:
        s.beam(
            sand,
            (x + 3.9 * sin(a), y - 3.9 * cos(a), h),
            (x - 3.9 * sin(a), y + 3.9 * cos(a), h),
            0.78,
        )

s = Kit('patna')
s.column(grey, 0, 0, -3, 24, 10, 23, n=28)
round_top(0, 0, 7, 21, pale)
s.column(0xC4B696, 0, 0, 24, 9, 6, 8, n=18)
for i in range(9):
    s.column(gold, 0, 0, 30 + 2.2 * i, 6 - 0.61 * i, 2.3, 5.24 - 0.61 * i, n=16)

s = Kit('palace')
arcade(76, 35, 13, 11, 0xB89562, cream)
for i in [-32, -12, 12, 32]:
    for j in [-21, 19]:
        s.column(0xA88557, i, j, -2.41, 6, 23.5, 5.4, n=14)
        s.column(cream, i, j, 20.93, 5.93, 0.62, n=14)
        for k in range(10):
            x, y = i + 5.16 * cos(k * tau / 10), j + 5.16 * sin(k * tau / 10)
            s.box(0xC8A369, x, y, 22.02, 1.38, 1.4, 1.67)
            s.column(0x866B4D, x, y, 12.31, 0.61, 4.36, n=6)
        if i in [-32, 32]:
            s.column(0x91513D, i, j, 21.41, 5.24, 6.67, 0.18, n=14)

s = Kit('gumbaz')
block(48, 48, 26, 0xB5886B, 0xEAAF80)
for sign in [-1, 1]:
    for flip in [False, True]:
        arch(0, 24.15 * sign, 1, 20, 21, 0x6F4335, 0xD5A674, flip, True)
    for j in [-1, 1]:
        x, y = 25 * sign, 25 * j
        s.column(0x9F6847, x, y, -2, 5, 37, n=8)
        for k in range(7):
            s.column(0xDDA46D, x, y, 5 * k + 4.55, 5.5, 0.58, n=8)
        onion(x, y, 34.8, 4.89, 0x8C7966)
s.column(earth, 0, 0, 26, 23, 3.4, n=24)
round_top(0, 0, 29.4, 22.1, 0xBCA081)
s.column(gold, 0, 0, 51, 0.83, 3.19, 0.16)

s = Kit('meenakshi')
s.box(0xDBB792, 0, 0, 3, 214, 223, 10)
for a in [-1, 1]:
    for x, y in [(0, a * 108), (a * 102, 0)]:
        flip = x != 0
        for j in range(12):
            w = 42 - 2.35 * j
            d = 21 - j * 1.17
            z = 5 + j * 3.84
            s.box(
                [teal, 0x717FA0, 0xA87257, 0x9A8865][j % 4],
                x,
                y,
                z,
                d if flip else w,
                w if flip else d,
                4.12,
            )
            s.box(cream, x, y, z + 1.62, (d if flip else w) + 1, (w if flip else d) + 1, 0.47)
            for k in range(8):
                u = (k - 3.5) * w / 8
                for q in (-1, 1):
                    s.box(
                        [0xD68B5C, 0xA8B7E0, 0xF0CF7E, 0x4E8858][(j + q * k) % 4],
                        x + (q * d * 0.5 if flip else u),
                        y + (u if flip else q * d * 0.5),
                        z,
                        1.24,
                        1.24,
                        2.5,
                    )
        for k in range(-3, 4):
            s.column(
                gold,
                x + (0 if flip else 2.25 * k),
                y + (2.25 * k if flip else 0),
                49,
                0.56,
                2.68,
                0.1,
            )

for name, h, body, top in [
    ('alleppey', 28, red, ink),
    ('nagapattinam', 32, ink, brick),
    ('madras-light', 46, red, red),
]:
    s = Kit(name)
    n = 3 if name == 'madras-light' else 16
    r = 6.1 if n == 3 else 4.3
    for i in range(7):
        z = i * (h - 5) / 7
        s.column(
            white if i % 2 else body,
            0,
            0,
            z - 0.14,
            r - i * 0.26,
            (h - 5) / 7 + 0.16,
            r - (i + 1) * 0.26,
            n=n,
        )
    s.column(ink, 0, 0, h - 5, r, 0.61, n=16)
    s.column(light, 0, 0, h - 4.4, 1.76, 2.7, n=12)
    s.column(top, 0, 0, h - 1.7, 2.26, 1.86, 0.12, n=12)
    for i in range(12):
        x = 1.8 * cos(i * pi / 6)
        y = 1.8 * sin(i * pi / 6)
        s.column(ink, x, y, h - 4.53, 0.13, 3.12, n=5)
    s.box(cream, 0, 5, 1.3, 10, 8, 4.21)

# Keep each model independently loadable. A trip across Punjab never
# downloads assets from Tamil Nadu, Bengal or Karnataka.
out = root / 'public/models/sights'
built = []
for i, (key, model) in enumerate(meshes.items()):
    col = i % 5
    row = i // 5
    item = model.finish(col * 760, row * 940)
    item['source'] = 'FindTrainRealTime · architectural interpretation'
    data = bake(item)
    save_library(out / (key + '.bin'), data)
    built.append(item)
scene.world = bpy.data.worlds.new('Soft daylight')
scene.world.color = (0.52, 0.65, 0.82)
scene.render.engine = 'CYCLES'
scene.cycles.samples = 6
scene.cycles.use_denoising = True
scene.view_settings.view_transform = 'Standard'
scene.render.resolution_x = 1440
scene.render.resolution_y = 810
scene.render.resolution_percentage = 100
sun = bpy.data.lights.new('Sun', 'SUN')
sun.energy = 3.1
light_obj = bpy.data.objects.new('Sun', sun)
light_obj.rotation_euler = (radians(29), radians(-20), radians(-50))
scene.collection.objects.link(light_obj)
cam = bpy.data.cameras.new('Katra')
camera = bpy.data.objects.new('Katra viewpoint', cam)
scene.collection.objects.link(camera)
camera.location = (68, -144, 37)
camera.rotation_euler = (Vector((0, 0, 5)) - camera.location).to_track_quat('-Z', 'Y').to_euler()
cam.lens = 42
cam.clip_end = 10400
scene.camera = camera
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.shading.type = 'SOLID'
            area.spaces.active.shading.color_type = 'MATERIAL'
            area.spaces.active.clip_end = 20000
            area.spaces.active.region_3d.view_distance = 158
            area.spaces.active.region_3d.view_location = (0, 0, 7)
(root / 'art').mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(root / 'art/FindTrainRealTime-Landmarks.blend'), compress=True)
