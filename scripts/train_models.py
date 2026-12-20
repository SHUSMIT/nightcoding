"""Original, stylised 3D rail vehicles for FindTrainRealTime.

Build with Blender's background Python. Y points down the railway, Z is up.
The meshes are illustrative models, with a separate editable object per vehicle.
No image texture or network dependency is needed to export them.
"""

from math import pi, sin, cos, radians
from pathlib import Path
import sys
import bpy
from mathutils import Vector

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'scripts'))
from meshkit import Kit, bake, meshes, save_library, material

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.preferences.filepaths.save_version = 0
scene = bpy.context.scene
# Blender's default render stamp includes the absolute scene path.
scene.render.use_stamp_filename = False
scene.unit_settings.system = 'METRIC'
ink, rubber, steel, aluminium = 0x101921, 0x202A35, 0x4C616B, 0xACBCC2
axle, spring, tank, pipe = 0x596B77, 0x3A464D, 0x46535C, 0xC87042
glass, reflection, shade = 0x16324C, 0x7399B6, 0x284761
white, ivory, silver, roof = 0xFCFAF3, 0xFAEFD6, 0xDBE5E7, 0xA5B1B8
gold, yellow, crimson = 0xFFBA28, 0xFFCB31, 0xBE1D3C
cobalt, blue, royal = 0x094399, 0x125BA6, 0x08327A
lamp, lampwhite, redlamp = -0xFFE3A2, -0xFFF7D9, -0xFF3B25
# Palette slots read by the web renderer for service-specific trim and lighting.
passenger, passenger2, passenger3, shine = 0x174265, 0x193951, 0x1F4D69, 0x619ABC
express, local, local_yellow = 0xD83535, 0xBB245B, 0xFFC921
sides = (-1, 1)


def outline(x, y, w, h, r, steps=2):
    """A counter-clockwise path with genuine curved corners."""
    points = []
    for k, (a, b) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
        for i in range(steps + 1):
            angle = (k + i / steps) * pi / 2
            points.append(
                (x + a * (w / 2 - r) + r * cos(angle), y + b * (h / 2 - r) + r * sin(angle))
            )
    return points


def end_panel(s, col, x, y, z, w, h, radius=0.05, slope=0, sign=1):
    points = [
        (a, y - (b - z) * slope, b) for a, b in outline(x, z, w, h, min(radius, h * 0.44, w * 0.44))
    ]
    s.face(col, *(reversed(points) if sign > 0 else points))


def panel(s, col, side, x, y, z, w, h, radius=0.065):
    points = [(side * x, a, b) for a, b in outline(y, z, w, h, min(radius, h * 0.43, w * 0.43))]
    s.face(col, *(points if side > 0 else reversed(points)))


def shell(s, col, base, top, lower, upper, w=1.66, roof_z=4.04, bottom=0.98):
    # Slender skirt undercut and a multi-facet crown. A continuous strip of
    # each colour runs the full length of the car.
    outline_xz = [
        (-w + 0.22, bottom),
        (w - 0.22, bottom),
        (w - 0.045, bottom + 0.13),
        (w, bottom + 0.26),
        (w, roof_z - 0.55),
        (w - 0.028, roof_z - 0.372),
        (w - 0.104, roof_z - 0.234),
        (w - 0.25, roof_z - 0.119),
        (w - 0.52, roof_z - 0.054),
        (0, roof_z),
        (-w + 0.52, roof_z - 0.054),
        (-w + 0.25, roof_z - 0.119),
        (-w + 0.104, roof_z - 0.234),
        (-w + 0.028, roof_z - 0.372),
        (-w, roof_z - 0.55),
        (-w, bottom + 0.26),
        (-w + 0.045, bottom + 0.13),
    ]

    def ring(y):
        return [(x, y, z) for x, z in outline_xz]

    a, b = ring(lower), ring(upper)
    s.face(col, *a)
    s.face(col, *reversed(b))
    for i in range(len(a)):
        j = (i + 1) % len(a)
        colour = base if i in (0, 1, 2, 15, 16) else top if 6 <= i <= 11 else col
        s.face(colour, a[i], b[i], b[j], a[j])


def running_gear(s, heavy=False, wide=False):
    # A visual broad-gauge wheelset, suspension and equipment cabinets.
    centre = 5.22 if heavy else 7.55
    s.box(ink, 0, 0, 0.97, 2.98, 18.94 if heavy else 22.98, 0.27)
    s.box(spring, 0, 0, 0.76, 1.91, 18.68 if heavy else 21.67, 0.22)
    for sign in sides:
        b = centre * sign
        s.box(rubber, 0, b, 0.59, 2.41, 5.04 if heavy else 3.91, 0.42)
        for dy in [-1.72, 0, 1.72] if heavy and not wide else [-1.215, 1.215]:
            y = b + dy
            for k in sides:
                s.pipe(axle, (0.764 * k, y, 0.464), (0.958 * k, y, 0.464), 0.454, n=12)
                s.pipe(rubber, (0.959 * k, y, 0.464), (0.987 * k, y, 0.464), 0.356, n=10)
                s.box(steel, 1.187 * k, y, 0.522, 0.31, 0.4, 0.32)
                s.pipe(aluminium, (1.33 * k, y, 0.512), (1.366 * k, y, 0.512), 0.126, n=8)
                s.box(spring, 1.128 * k, y, 0.748, 0.35, 0.52, 0.11)
        for k in sides:
            s.box(spring, k * 1.174, b, 0.783, 0.29, 4.44 if heavy else 3.61, 0.235)
            s.box(axle, k * 1.305, b, 0.825, 0.09, 4.36 if heavy else 3.56, 0.091)
            for off in (-0.685, 0.685):
                s.column(rubber, k * 1.236, b + off, 0.428, 0.172, 0.306, n=7)
                for i in range(3):
                    s.box(steel, k * 1.36, b + off, 0.494 + 0.075 * i, 0.095, 0.312, 0.029)
                s.beam(
                    0x7F5A36,
                    (k * 1.28, b + off - 0.16, 0.54),
                    (k * 1.32, b + off + 0.17, 1.03),
                    0.068,
                )
            s.beam(axle, (k * 1.403, b - 0.53, 0.584), (k * 1.403, b + 0.53, 0.584), 0.082)
    for j in range(-2, 3):
        y = j * (1.06 if heavy else 1.79)
        length = 0.98 if heavy else 1.70
        s.box(tank if j % 2 else spring, 0, y, 0.588, 2.6, length, 0.69)
        for k in sides:
            s.box(steel, k * 1.318, y, 0.60, 0.05, length - 0.06, 0.52)
            s.box(0x859098, k * 1.348, y, 0.84, 0.03, length - 0.1, 0.036)
            s.box(ink, k * 1.356, y, 0.58, 0.042, 0.14, 0.055)
            if j % 2:
                for n in range(4):
                    s.box(spring, k * 1.356, y, 0.43 + n * 0.093, 0.015, length * 0.79, 0.031)


def coupling(s, y, sign=1, guard=False):
    f = lambda dy: y + sign * dy
    s.box(ink, 0, f(0.09), 0.86, 2.6, 0.21, 0.35)
    s.box(steel, 0, f(0.274), 0.897, 0.64, 0.38, 0.357)
    s.box(ink, 0, f(0.479), 0.916, 0.51, 0.14, 0.279)
    if guard:
        s.box(steel, 0, f(0.10), 0.324, 2.69, 0.195, 0.079)
        for k in sides:
            s.pipe(steel, (k * 1.038, y, 1.015), (k * 1.038, f(0.313), 1.015), 0.18, n=9)
            s.pipe(ink, (k * 1.038, f(0.314), 1.015), (k * 1.038, f(0.39), 1.015), 0.26, n=14)
            for n in range(6):
                x = k * (0.134 + 0.211 * n)
                s.beam(axle, (x, f(0.024), 0.335), (x, f(0.24), 0.787), 0.057)
            s.beam(pipe, (k * 0.37, f(0.274), 1.053), (k * 0.39, f(0.311), 0.53), 0.069)
            s.beam(spring, (k * 0.39, f(0.311), 0.53), (k * 0.61, f(0.158), 0.58), 0.065)
        s.box(steel, 0, f(0.178), 0.528, 2.55, 0.046, 0.052)
        s.box(ink, 0, f(0.251), 0.697, 2.66, 0.061, 0.047)


def aircon(s, y):
    s.box(steel, 0, y, 4.01, 2.12, 3.975, 0.176)
    s.box(silver, 0, y, 4.119, 2.04, 3.86, 0.196)
    for sign in sides:
        x = sign * 0.499
        s.column(axle, x, y + 0.7, 4.201, 0.425, 0.048, n=14)
        s.column(spring, x, y + 0.7, 4.25, 0.362, 0.018, n=14)
        for n in range(4):
            dx, dy = 0.332 * cos(n * pi / 4), 0.332 * sin(n * pi / 4)
            s.beam(roof, (x - dx, y + 0.7 - dy, 4.281), (x + dx, y + 0.7 + dy, 4.281), 0.032, 0.01)
        s.column(aluminium, x, y + 0.7, 4.28, 0.092, 0.02, n=8)
    for i in range(7):
        s.box(steel, 0, y - 0.129 - i * 0.202, 4.227, 1.613, 0.091, 0.024)


def contact(s, y, mirrored=1):
    s.box(spring, 0, y, 4.055, 1.47, 2.479, 0.158)
    for k in sides:
        for o in (-0.791, 0.791):
            s.column(0x905135, 0.514 * k, y + o, 4.10, 0.122, 0.215, 0.092, 8)
            s.column(0xC37347, 0.514 * k, y + o, 4.22, 0.146, 0.053, n=8)
        s.beam(
            pipe,
            (0.42 * k, y - mirrored * 0.67, 4.329),
            (0.186 * k, y + mirrored * 0.873, 5.048),
            0.08,
        )
        s.beam(
            steel,
            (0.186 * k, y + mirrored * 0.873, 5.048),
            (0.39 * k, y - mirrored * 0.106, 5.642),
            0.052,
        )
        s.beam(
            ink,
            (0.39 * k, y - mirrored * 0.106, 5.642),
            (1.138 * k, y - mirrored * 0.106, 5.565),
            0.05,
        )
    s.beam(
        steel, (-0.186, y + mirrored * 0.873, 5.048), (0.186, y + mirrored * 0.873, 5.048), 0.071
    )
    s.box(ink, 0, y - mirrored * 0.106, 5.68, 2.22, 0.172, 0.074)


def lamp_ring(s, x, y, z, size, colour=lamp, sign=1):
    for a, b, r, col in (
        (-0.03, 0.024, size, ink),
        (0.025, 0.046, size * 0.84, aluminium),
        (0.047, 0.054, size * 0.71, colour),
    ):
        s.pipe(col, (x, y + a * sign, z), (x, y + b * sign, z), r, n=10)


def windows(s, side, start, finish, n, commuter=False):
    gap = (finish - start) / n
    for i in range(n):
        y = start + gap * (i + 0.5)
        w = gap - (0.092 if commuter else 0.107)
        panel(s, rubber, side, 1.688, y, 2.65, w, 1.035, 0.104)
        panel(
            s,
            (passenger, passenger2, passenger3)[i % 3],
            side,
            1.701,
            y,
            2.656,
            w - 0.103,
            0.921,
            0.075,
        )
        panel(s, shine, side, 1.716, y, 2.963, w - 0.133, 0.11, 0.017)
        if commuter:
            panel(s, aluminium, side, 1.721, y, 2.79, w - 0.053, 0.048, 0.006)
            for m in range(3):
                panel(s, steel, side, 1.722, y, 2.363 + m * 0.108, w - 0.11, 0.027, 0.006)


def door(s, k, y, col, double=False):
    w = 1.663 if double else 0.997
    panel(s, ink, k, 1.694, y, 2.23, w + 0.1, 2.197, 0.054)
    for d in [-1, 1] if double else [0]:
        centre = y + d * w / 4
        width = w * 0.5 if double else w
        panel(s, col, k, 1.728, centre, 2.25, width - 0.042, 2.109, 0.036)
        panel(s, ink, k, 1.743, centre, 2.738, width - 0.288, 0.891, 0.104)
        panel(s, glass, k, 1.75, centre, 2.738, width - 0.375, 0.808, 0.068)
        panel(s, reflection, k, 1.756, centre, 2.995, width - 0.395, 0.052, 0.021)
    for side in sides:
        pos = y + side * (w / 2 + 0.098)
        s.box(aluminium, k * 1.748, pos, 1.989, 0.039, 0.05, 1.091)
        for z in (1.456, 2.514):
            s.box(steel, k * 1.711, pos, z, 0.091, 0.058, 0.048)
    s.box(axle, 1.639 * k, y, 1.036, 0.263, w + 0.132, 0.151)
    s.box(aluminium, k * 1.64, y, 0.76, 0.33, w + 0.15, 0.063)
    s.box(gold, k * 1.779, y, 1.076, 0.045, w + 0.088, 0.067)


def vande_nose(s):
    # Rings run across the front from the centre of the windscreen into
    # the side of the driving car. Hand-set curves also define the livery.
    rows = [
        (0.59, 10.55, 11.788, 1.214, 0.77),
        (0.85, 10.38, 11.963, 1.379, 0.77),
        (1.11, 10.159, 12.067, 1.495, 0.762),
        (1.39, 10.002, 12.149, 1.554, 0.748),
        (1.76, 9.944, 12.088, 1.599, 0.73),
        (1.99, 9.897, 12.012, 1.635, 0.727),
        (2.233, 9.83, 11.896, 1.646, 0.73),
        (2.39, 9.733, 11.796, 1.653, 0.738),
        (2.58, 9.65, 11.651, 1.66, 0.746),
        (2.984, 9.51, 11.31, 1.66, 0.75),
        (3.315, 9.42, 10.974, 1.654, 0.756),
        (3.399, 9.37, 10.877, 1.636, 0.758),
        (3.667, 9.257, 10.513, 1.587, 0.77),
        (3.747, 9.21, 10.364, 1.536, 0.781),
        (3.861, 9.087, 10.188, 1.428, 0.804),
        (3.975, 8.898, 9.68, 1.144, 0.819),
        (4.04, 8.188, 8.924, 0.072, 0.895),
    ]

    def half(row, side):
        z, edge, tip, w, trim = row
        return [
            (side * w * ratio, edge + (tip - edge) * max(0, 1 - ratio**2.7) ** 0.468, z)
            for ratio in (0, 0.218, 0.43, 0.598, 0.665, trim, 0.875, 0.953, 0.987, 1)
        ] + [(side * w, 7.63, z)]

    for k in sides:
        rings = [half(row, k) for row in rows]
        for i in range(len(rings) - 1):
            a, b = rings[i : i + 2]
            for j in range(len(a) - 1):
                col = white
                if i < 2:
                    col = 0xD8E0DB if j < 4 else royal
                elif 5 <= j <= 6 and i <= 14:
                    col = blue if j == 6 and i > 6 else cobalt
                elif j == 7 and i < 5:
                    col = cobalt
                elif 7 <= i < 13 and j < 4:
                    col = ink if i in (7, 10, 12) else glass if i in (8, 11) else shade
                elif j == 4 and 7 <= i < 12:
                    col = ink
                elif j < 5 and i == 5:
                    col = 0xF0F0E9
                pts = (a[j], a[j + 1], b[j + 1], b[j])
                s.face(col, *(reversed(pts) if k > 0 else pts))
        # Haunches, cab windows, drop-shaped lights and wipers.
        panel(s, ink, k, 1.672, 8.68, 2.866, 1.369, 1.02, 0.195)
        panel(s, glass, k, 1.686, 8.68, 2.866, 1.246, 0.908, 0.15)
        panel(s, reflection, k, 1.699, 8.68, 3.116, 1.156, 0.097, 0.045)
        s.face(
            cobalt,
            (k * 1.679, 7.59, 1.50),
            (k * 1.679, 9.46, 1.799),
            (k * 1.679, 9.28, 1.633),
            (k * 1.679, 7.59, 1.321),
        )
        s.beam(ink, (k * 0.784, 11.791, 2.457), (k * 0.533, 11.317, 3.019), 0.038)
        s.beam(ink, (k * 0.83, 11.7, 2.555), (k * 0.5, 11.174, 3.181), 0.037)
        # Sloping lamp bezel follows the curvature of the front.
        s.beam(ink, (k * 1.19, 11.557, 1.951), (k * 1.088, 11.389, 2.569), 0.285, 0.178)
        for j in range(2):
            lamp_ring(
                s, k * (1.166 - j * 0.038), 11.666 - j * 0.049, 2.057 + j * 0.186, 0.098, lampwhite
            )
        s.face(
            royal,
            (k * 1.67, 7.64, 1.16),
            (k * 1.628, 9.85, 1.11),
            (k * 1.46, 10.44, 0.799),
            (k * 1.47, 7.64, 0.802),
        )
    s.box(royal, 0, 10.567, 0.771, 2.651, 2.06, 0.341)
    s.box(white, 0, 11.661, 0.781, 1.889, 0.2, 0.333)
    s.box(ink, 0, 10.397, 3.736, 0.67, 0.163, 0.147)
    for k in sides:
        lamp_ring(s, 0.104 * k, 10.481, 3.749, 0.079, lampwhite)
    # Narrow amber destination band and centre roundel.
    end_panel(s, ink, 0, 10.809, 3.509, 1.295, 0.19, 0.055, 1.33)
    end_panel(s, -0xFFC571, 0, 10.819, 3.513, 0.939, 0.032, 0.008, 1.33)
    s.pipe(0xCC4527, (0, 11.909, 2.126), (0, 11.991, 2.126), 0.13, n=16)
    s.pipe(gold, (0, 11.992, 2.126), (0, 12.011, 2.126), 0.095, n=16)
    s.pipe(white, (0, 12.012, 2.126), (0, 12.023, 2.126), 0.059, n=14)


def bar_grid(s, sign, x, y, z, w, h, slope=0, count=9):
    point = lambda dx, dz: (x + dx, sign * (y - dz * slope), z + dz)
    for j in range(count):
        dx = (j / (count - 1) - 0.5) * w
        s.beam(steel, point(dx, -h / 2), point(dx, h / 2), 0.023)
    for k in sides:
        s.beam(aluminium, point(-w / 2, k * h / 2), point(w / 2, k * h / 2), 0.035)


def classic_cab(s, locomotive, sign=1):
    # A cream electric locomotive and a blue suburban unit have separate
    # light clusters, windscreens, handrails, skirts and grilles.
    y = 9.624 if locomotive else 11.519

    def at(d):
        return sign * (y + d)

    face = white if locomotive else 0xFFDF7E
    s.box(face, 0, at(0.054), 2.443, 3.11, 0.156, 2.431)
    s.box(roof if locomotive else face, 0, at(0.072), 3.636, 2.856, 0.121, 0.337)
    if locomotive:
        s.box(0xDD251B, 0, at(0.145), 2.056, 3.143, 0.05, 0.32)
        s.box(steel, 0, at(0.146), 1.356, 3.16, 0.045, 0.238)
        s.box(0x2B5789, 0, at(0.183), 1.861, 1.666, 0.12, 0.113)
        s.box(aluminium, 0, at(0.222), 2.06, 0.674, 0.088, 0.298)
        lamp_ring(s, -0.122, at(0.289), 2.067, 0.106, lamp, sign)
        lamp_ring(s, 0.122, at(0.289), 2.067, 0.106, lamp, sign)
        for j, colour in enumerate([0x138653, white, 0xF4822E]):
            s.box(colour, 0, at(0.144), 2.332 + j * 0.054, 0.458, 0.04, 0.053)
        for k in sides:
            lamp_ring(s, k * 1.285, at(0.189), 2.078, 0.092, lampwhite, sign)
            lamp_ring(s, k * 1.285, at(0.19), 1.884, 0.075, redlamp, sign)
            s.box(steel, k * 0.933, at(0.19), 1.748, 0.12, 0.115, 0.219)
            s.beam(aluminium, (k * 1.34, at(0.143), 1.41), (k * 1.34, at(0.145), 1.747), 0.043)
    else:
        for k in sides:
            s.face(
                blue,
                (0, at(0.158), 1.195),
                (k * 1.599, at(0.158), 1.195),
                (k * 1.599, at(0.158), 2.464),
                (0, at(0.158), 1.309),
            )
            lamp_ring(s, k * 0.806, at(0.172), 1.947, 0.131, lampwhite, sign)
            s.box(royal, k * 1.42, at(0.193), 1.644, 0.159, 0.083, 0.397)
            end_panel(s, ink, k * 0.728, at(0.159), 3.496, 1.116, 0.167, 0.06, sign=sign)
        s.box(blue, 0, at(0.158), 1.22, 3.215, 0.042, 0.173)
    for k in sides:
        x = k * 0.758
        end_panel(s, rubber, x, at(0.149), 2.914, 1.368, 0.953, 0.155, sign=sign)
        end_panel(s, glass, x, at(0.166), 2.914, 1.253, 0.861, 0.123, sign=sign)
        end_panel(s, reflection, x, at(0.172), 3.144, 1.154, 0.094, 0.039, sign=sign)
        bar_grid(s, sign, x, y + 0.204, 2.914, 1.18, 0.794, 0, 12)
        s.beam(ink, (k * 0.981, at(0.241), 2.443), (k * 0.633, at(0.244), 3.015), 0.042)
        s.beam(ink, (k * 1.065, at(0.244), 2.649), (k * 0.507, at(0.244), 3.152), 0.046)
        s.pipe(
            steel, (k * 0.824, at(-0.496), 3.978), (k * 0.824, at(0.176), 3.978), 0.044, 0.119, n=10
        )
        s.pipe(ink, (k * 0.824, at(0.18), 3.978), (k * 0.824, at(0.189), 3.978), 0.083, n=9)
    lamp_ring(s, 0, at(0.171), 3.716, 0.158, lampwhite, sign)
    coupling(s, at(0.103), sign, True)


def local_cab(s):
    # Suburban local with a raked, yellow driving end.
    def loc(z):
        return 11.817 - (z - 1.29) * 0.294

    span = [
        (1.096, 1.449),
        (1.317, 1.578),
        (1.608, 1.615),
        (2.287, 1.587),
        (3.35, 1.56),
        (3.713, 1.486),
        (3.927, 1.158),
        (4.03, 0.39),
    ]
    for i in range(len(span) - 1):
        (z, w), (h, v) = span[i : i + 2]
        s.face(
            local if i == 0 else local_yellow,
            (-w, loc(z), z),
            (-v, loc(h), h),
            (v, loc(h), h),
            (w, loc(z), z),
        )
        for k in sides:
            s.face(
                white,
                (k * w, loc(z), z),
                (k * v, loc(h), h),
                (k * 1.656, 10.65, h),
                (k * 1.656, 10.65, z),
            )
    for k in sides:
        for col, w, h, d in (
            (rubber, 1.27, 0.994, 0.018),
            (aluminium, 1.19, 0.924, 0.028),
            (glass, 1.139, 0.871, 0.039),
        ):
            end_panel(s, col, k * 0.735, loc(2.783) + d, 2.783, w, h, 0.13, 0.294)
        end_panel(s, reflection, k * 0.735, loc(2.981) + 0.05, 2.981, 1.067, 0.126, 0.023, 0.294)
        end_panel(s, ink, k * 0.735, loc(3.492) + 0.039, 3.492, 1.18, 0.202, 0.041, 0.294)
        s.beam(
            ink,
            (k * 0.739, loc(3.247) + 0.063, 3.247),
            (k * 0.949, loc(2.592) + 0.059, 2.592),
            0.045,
        )
        s.pipe(crimson, (k * 0.986, 10.224, 4.034), (k * 0.986, 10.927, 4.034), 0.049, 0.123, n=9)
    end_panel(s, ink, 0, loc(1.847) + 0.029, 1.847, 2.906, 0.591, 0.24, 0.294)
    for k in sides:
        lamp_ring(s, k * 1.12, loc(1.845) + 0.116, 1.845, 0.147, lampwhite)
        lamp_ring(s, k * 0.772, loc(1.845) + 0.08, 1.845, 0.083, lamp)
    lamp_ring(s, 0, loc(3.785) + 0.082, 3.785, 0.17, lampwhite)
    s.box(0xC0CAD2, 0, 11.864, 1.11, 3.009, 0.167, 0.15)
    coupling(s, 11.83, 1, True)


def locomotive(short=False):
    s = Kit('wap5' if short else 'wap7')
    running_gear(s, True, short)
    shell(s, white, steel, roof, -9.616, 9.616, bottom=1.17)
    for k in sides:
        classic_cab(s, True, k)
        s.box(0xDD251B, k * 1.67, 0, 2.056, 0.036, 19.24, 0.32)
        if short:
            s.box(0xF5842B, k * 1.69, 0, 1.719, 0.038, 19.24, 0.226)
            s.box(0xFF9E36, k * 1.69, 0, 3.656, 0.044, 19.24, 0.103)
            s.box(0xF5842B, 0, k * 9.79, 1.723, 3.127, 0.052, 0.227)
        s.box(steel, k * 1.67, 0, 1.331, 0.034, 19.23, 0.206)
        for end in sides:
            panel(s, ink, k, 1.683, end * 8.896, 2.922, 0.856, 0.911, 0.107)
            panel(s, glass, k, 1.692, end * 8.896, 2.922, 0.734, 0.84, 0.082)
            panel(s, reflection, k, 1.703, end * 8.896, 3.155, 0.71, 0.11, 0.008)
            panel(s, steel, k, 1.682, end * 7.742, 2.444, 0.962, 2.08, 0.04)
            panel(s, white, k, 1.694, end * 7.742, 2.437, 0.902, 1.993, 0.04)
            panel(s, 0xDD251B, k, 1.702, end * 7.742, 2.056, 0.91, 0.32, 0.005)
            panel(s, glass, k, 1.714, end * 7.742, 2.921, 0.542, 0.755, 0.054)
            for dx in sides:
                s.box(steel, k * 1.736, end * 7.742 + dx * 0.525, 1.992, 0.049, 0.051, 1.205)
            for j in range(3):
                s.box(steel, k * 1.482, end * 7.742, 0.422 + 0.264 * j, 0.508, 0.712, 0.065)
            panel(s, spring, k, 1.713, end * 4.416, 2.931, 2.078, 1.027, 0.06)
            for j in range(10):
                panel(s, aluminium, k, 1.727, end * 4.416, 2.513 + j * 0.091, 1.907, 0.036, 0.008)
        panel(s, steel, k, 1.683, 0, 1.411, 1.42, 0.158, 0.02)
        for n in range(5):
            y = n * 2.137 - 4.274
            s.column(0x894123, k * 0.792, y, 4.01, 0.145, 0.321, 0.097, 8)
            for j in range(3):
                s.column(pipe, k * 0.792, y, 4.05 + j * 0.097, 0.173, 0.039, n=7)
        s.beam(pipe, (k * 0.792, -5.54, 4.324), (k * 0.792, 5.54, 4.324), 0.06)
    s.box(roof, 0, 0, 4.019, 1.22, 10.822, 0.181)
    contact(s, -5.59)
    s.box(spring, 0, 5.66, 4.074, 1.39, 2.279, 0.129)
    for k in sides:
        s.beam(pipe, (k * 0.493, 4.678, 4.24), (k * 0.284, 6.549, 4.295), 0.093)
    s.box(ink, 0, 4.681, 4.261, 2.082, 0.21, 0.086)


def gangway(s, sign):
    # Corrugated vestibule around the passage between coupled vehicles.
    for i in range(4):
        s.box(
            ink if i % 2 == 0 else spring,
            0,
            sign * (11.516 + i * 0.064),
            2.363,
            1.581 if i % 2 else 1.667,
            0.074,
            2.481 if i % 2 else 2.554,
        )
    s.box(rubber, 0, sign * 11.667, 0.889, 1.359, 0.269, 0.233)


def band(s, side, col, first, last, z, h, level=1.675):
    panel(s, col, side, level, (first + last) / 2, z, last - first, h, 0.008)


def carriage(key):
    s = Kit(key)
    vande = key in ('vande', 'vandeCoach')
    localunit = key in ('local', 'memu', 'localCoach')
    head = key in ('local', 'memu', 'vande')
    running_gear(s)
    top = 7.68 if key == 'vande' else 10.67 if key == 'local' else 11.51
    lower = -11.51
    skin = white if vande or localunit else express
    shell(s, skin, royal if vande else steel, white if vande else roof, lower, top)
    if key == 'vande':
        vande_nose(s)
    if key == 'local':
        local_cab(s)
    if key == 'memu':
        classic_cab(s, False)
    gangway(s, -1)
    if not head:
        gangway(s, 1)
    if not localunit:
        aircon(s, -7.329)
        aircon(s, 4.117 if head else 7.329)
        # The roof has seam strips and a shallow wiring duct along the centre.
        for n in range(-2, 2 if head else 3):
            s.box(aluminium, 0, n * 1.94, 4.027, 1.841, 0.037, 0.049)
        s.box(roof, 0, -1.698 if head else 0, 4.046, 0.382, 7.659 if head else 11.392, 0.079)
    else:
        for y in (-8.488, -5.824, -3.217, 3.217, 5.824, 8.488):
            s.box(steel, 0, y, 4.034, 1.302, 0.902, 0.126)
            s.box(silver, 0, y, 4.124, 1.401, 0.99, 0.071)
            for i in (0, 1, 2):
                s.box(spring, 0, y - 0.29 + i * 0.265, 4.164, 0.736, 0.111, 0.017)
        for k in sides:
            s.beam(aluminium, (0.941 * k, -10.34, 3.995), (0.941 * k, 10.34, 3.995), 0.055)
    for k in sides:
        if vande:
            band(s, k, cobalt, lower, top, 1.459, 0.291)
            band(s, k, blue, lower, top, 1.741, 0.114)
            band(s, k, royal, lower + 0.071, top - 0.063, 2.653, 1.193)
            band(s, k, blue, lower, top, 3.418, 0.073)
            windows(s, k, -9.414, 5.473 if head else 9.414, 11 if head else 14)
            door(s, k, -10.287, white)
            door(s, k, 6.477 if head else 10.287, white)
            # Curved blue and silver strokes below the driving window.
            if head:
                for j in range(5):
                    a = 7.26 + 0.327 * j
                    b = a + 0.327
                    low = lambda t: 1.792 + 0.06 * (t - 7.25) + 0.053 * (t - 7.25) ** 2
                    s.face(
                        blue,
                        (k * 1.704, a, low(a)),
                        (k * 1.704, b, low(b)),
                        (k * 1.704, b, low(b) + 0.078),
                        (k * 1.704, a, low(a) + 0.078),
                    )
            for z, col in ((1.849, 0xF98434), (1.792, white), (1.735, 0x098E4C)):
                panel(s, col, k, 1.699, -8.921, z, 0.582, 0.056, 0.008)
            for y in (lower + 0.23, top - 0.26):
                panel(s, steel, k, 1.687, y, 3.319, 0.147, 0.079, 0.012)
            for y in (-8.55, 4.256):
                panel(s, spring, k, 1.696, y, 3.383, 1.309, 0.179, 0.042)
                panel(s, -0xFFB242, k, 1.707, y, 3.39, 0.945, 0.051, 0.009)
        elif localunit:
            trim = blue if key == 'memu' else local
            band(s, k, trim, lower, top, 1.732, 0.719)
            band(s, k, trim, lower, top, 3.471, 0.093)
            band(s, k, aluminium, lower, top, 1.243, 0.114)
            doors = [-8.748, -2.924, 2.919] if head else [-8.748, -2.924, 2.919, 8.748]
            positions = [
                (-11.258, -9.833, 1),
                (-7.647, -4.041, 3),
                (-1.828, 1.819, 3),
                (4.029, 7.641, 3),
            ]
            if not head:
                positions.append((9.831, 11.25, 1))
            for a, b, n in positions:
                windows(s, k, a, b, n, True)
                for j in range(5):
                    band(s, k, trim, a, b, 1.369 + j * 0.129, 0.039, 1.702)
            for y in doors:
                door(s, k, y, trim, True)
                for j in range(3):
                    panel(s, white, k, 1.738, y - 0.34, 1.408 + j * 0.191, 0.421, 0.057, 0.007)
            if head:
                door(s, k, 8.438, white if key == 'local' else blue)
                panel(s, ink, k, 1.689, 9.803, 2.789, 1.187, 1.067, 0.146)
                panel(s, glass, k, 1.701, 9.803, 2.788, 1.072, 0.959, 0.114)
                panel(s, reflection, k, 1.711, 9.803, 3.065, 1.032, 0.154, 0.027)
                panel(s, trim, k, 1.71, 9.74, 1.76, 0.721, 0.312, 0.07)
            panel(s, ink, k, 1.697, -5.634, 3.383, 1.25, 0.204, 0.064)
            panel(s, -0xFFC571, k, 1.707, -5.634, 3.383, 0.93, 0.046, 0.011)
        else:
            # An LHB-style saloon. Colour slots are changed by service.
            band(s, k, aluminium, lower, top, 1.447, 0.49)
            band(s, k, ivory, lower, top, 1.745, 0.063)
            band(s, k, ivory, lower, top, 3.474, 0.063)
            windows(s, k, -9.146, 9.146, 13)
            for sign in sides:
                y = 10.345 * sign
                door(s, k, y, express)
                panel(s, gold, k, 1.698, sign * 7.347, 3.405, 1.628, 0.279, 0.029)
                panel(s, rubber, k, 1.704, sign * 7.347, 3.418, 1.324, 0.059, 0.014)
                panel(s, rubber, k, 1.704, sign * 7.347, 3.337, 0.741, 0.026, 0.011)
                for j in range(6):
                    panel(s, axle, k, 1.696, sign * 9.421, 1.343 + j * 0.051, 0.381, 0.029, 0.006)
                    panel(s, white, k, 1.709, sign * 11.24, 2.591 + j * 0.098, 0.169, 0.044, 0.008)
                for j in range(2):
                    s.box(roof, 1.536 * k, sign * 10.345, 0.533 - j * 0.207, 0.45, 0.951, 0.051)
    return s


for key in ('vande', 'vandeCoach', 'lhb', 'local', 'memu', 'localCoach'):
    carriage(key)
locomotive()
locomotive(True)
panto = Kit('panto')
contact(panto, 0)

# The showcase scene contains assembled train fronts and connected sample
# coaches, plus a parked second electric locomotive. Only the individual
# local-coordinate meshes are exported for the real-time viewer.
positions = {
    'vande': (-2.6, 0),
    'vandeCoach': (-2.6, -23.52),
    'wap7': (2.6, 1.75),
    'lhb': (2.6, -19.95),
    'memu': (7.8, 0),
    'localCoach': (7.8, -23.52),
    'local': (-7.8, 0),
    'wap5': (13.0, 1.75),
    'panto': (-2.6, -23.52),
}
objects = {key: s.finish(*positions[key]) for key, s in meshes.items()}
library = {key: bake(obj) for key, obj in objects.items()}
# Keep trains independent of the map and download just the chosen family.
for family, keys in {
    'vande': ('vande', 'vandeCoach', 'panto'),
    'suburban': ('local', 'memu', 'localCoach', 'panto'),
    'electric': ('wap5', 'wap7', 'lhb'),
}.items():
    save_library(
        root / 'public' / 'models' / (family + '.bin'), {key: library[key] for key in keys}
    )


# Add duplicates and studio tracks after exporting. These are independent of
# the ground, track and lighting meshes made by the browser.
def duplicate(key, label, x, y):
    obj = objects[key].copy()
    obj.name = label
    obj.location = (x, y, 0)
    scene.collection.objects.link(obj)
    return obj


duplicate('localCoach', 'Local paired coach', -7.8, -23.52)


def livery(obj, previous, new):
    obj.data = obj.data.copy()
    for i, m in enumerate(obj.data.materials):
        if m['colour'] == previous:
            obj.data.materials[i] = material(new)


livery(objects['localCoach'], local, blue)
livery(duplicate('lhb', 'WAP-5 paired coach', 13, -19.95), express, 0xF47C2D)
duplicate('panto', 'Local pantograph', -7.8, -23.52)
duplicate('panto', 'MEMU pantograph', 7.8, -23.52)
stand = Kit('Showcase')
stand.box(0xD6E0E8, 0, 0, -0.495, 126, 146, 0.507)
for x in (-7.8, -2.6, 2.6, 7.8, 13):
    stand.box(0x9BA7AC, x, -8, -0.243, 4.125, 79, 0.162)
    for j in range(-64, 42):
        stand.box(0x687687, x, j * 0.699, -0.149, 2.836, 0.211, 0.153)
    for sign in sides:
        stand.box(0x414B53, x + sign * 0.835, -8, -0.058, 0.101, 73, 0.119)
        stand.box(0xADC4D0, x + sign * 0.835, -8, 0.004, 0.111, 73, 0.032)
stand.finish(0, 0)
camdata = bpy.data.cameras.new('Rolling stock gallery')
cam = bpy.data.objects.new('Rolling stock gallery', camdata)
scene.collection.objects.link(cam)
cam.location = (-21.7, 40, 14.48)
cam.rotation_euler = (
    (Vector((1.84, 6.56, 1.952)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
)
camdata.type = 'ORTHO'
camdata.ortho_scale = 30.75
scene.camera = cam
lightdata = bpy.data.lights.new('North light', 'SUN')
lightdata.energy = 2.95
lightdata.angle = radians(6.5)
light = bpy.data.objects.new('North light', lightdata)
light.rotation_euler = (radians(-28), radians(-30), radians(-14))
scene.collection.objects.link(light)
world = bpy.data.worlds.new('Delhi sky')
world.color = (0.65, 0.71, 0.84)
if world.node_tree:
    bg = world.node_tree.nodes.get('Background')
    if bg:
        bg.inputs['Color'].default_value = (0.84, 0.93, 1, 1)
        bg.inputs['Strength'].default_value = 0.72
scene.world = world
scene.render.resolution_x = 1810
scene.render.resolution_y = 1090
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = 'Standard'
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.render.image_settings.file_format = 'PNG'
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.shading.type = 'SOLID'
            view.shading.color_type = 'MATERIAL'
            view.region_3d.view_distance = 29
            view.region_3d.view_location = (2.6, 3, 1.8)
            view.region_3d.view_rotation = cam.rotation_euler.to_quaternion()
out = root / 'art'
out.mkdir(exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(out / 'FindTrainRealTime-Trains.blend'), compress=True)
