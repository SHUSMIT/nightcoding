"""Small original station figures and luggage for the editable railway pack."""

from math import sin, cos, pi
from meshkit import Kit


# Local +y faces down the rail. Eight-sided elliptical cross sections give
# the clothing a clear silhouette even in a three-quarter view.
def traveller(key, shirt, accent, skin, style):
    body = Kit(key)
    hair, shoes, metal = 0x2C2325, 0x322A27, 0xC5C2B7
    trouser = 0x263B51 if style != 3 else 0xE6D3AE

    def profile(col, x, y, points, count=8):
        last = None
        for z, w, d in points:
            shape = [
                (x + w * sin(2 * pi * i / count), y + d * cos(2 * pi * i / count), z)
                for i in range(count)
            ]
            if last:
                body.loft(col, shape, last, cap=False)
            last = shape
        body.face(col, *reversed(shape))

    for hand in (-1, 1):
        stride = hand * (0.048 if style % 2 else 0.028)
        body.box(shoes, hand * 0.102, stride + 0.035, 0.059, 0.115, 0.248, 0.108)
        if style != 1:
            body.pipe(
                trouser,
                (hand * 0.102, stride, 0.105),
                (hand * 0.094, 0.012, 0.495),
                0.069,
                0.078,
                6,
            )
            body.pipe(
                trouser, (hand * 0.094, 0.012, 0.48), (hand * 0.091, 0, 0.94), 0.078, 0.099, 6
            )
    if style == 1:
        profile(
            shirt,
            0,
            0,
            [(0.115, 0.218, 0.158), (0.56, 0.175, 0.13), (0.86, 0.194, 0.14), (1, 0.16, 0.117)],
        )
        profile(accent, 0, 0, [(0.12, 0.222, 0.162), (0.17, 0.218, 0.161)])
        for x in [-0.05, 0.008, 0.062]:
            body.face(accent, (x, 0.146, 0.12), (x + 0.031, 0.146, 0.12), (x * 0.36, 0.142, 0.87))
    hem = 0.686 if style == 3 else 0.873
    profile(
        shirt,
        0,
        0,
        [
            (hem, 0.197, 0.133),
            (1.07, 0.165, 0.124),
            (1.331, 0.195, 0.135),
            (1.411, 0.186, 0.098),
            (1.45, 0.068, 0.072),
        ],
    )
    body.column(skin, 0, 0.008, 1.431, 0.066, 0.108, n=7)
    profile(
        skin,
        0,
        0.012,
        [(1.477, 0.049, 0.062), (1.55, 0.088, 0.096), (1.661, 0.088, 0.089), (1.701, 0.064, 0.071)],
    )
    profile(
        hair,
        0,
        -0.012,
        [(1.616, 0.096, 0.101), (1.687, 0.103, 0.11), (1.737, 0.057, 0.071), (1.741, 0.018, 0.021)],
    )
    body.box(hair, 0, -0.073, 1.58, 0.143, 0.053, 0.14)
    body.pipe(skin, (0, 0.088, 1.573), (0, 0.126, 1.562), 0.018, 0.007, 5)
    if style == 1:
        body.column(hair, 0, -0.11, 1.461, 0.067, 0.154, 0.081, n=6)
        body.beam(accent, (-0.145, 0.087, 1.40), (0.163, 0.126, 0.996), 0.133, 0.052)
        body.beam(accent, (-0.148, -0.088, 1.41), (-0.201, -0.160, 0.779), 0.112, 0.055)
        body.box(accent, -0.153, 0.0, 1.405, 0.107, 0.23, 0.064)
    if style == 3:
        profile(
            accent,
            0,
            0.004,
            [
                (1.605, 0.106, 0.11),
                (1.68, 0.13, 0.122),
                (1.737, 0.082, 0.10),
                (1.784, 0.024, 0.068),
            ],
        )
        body.pipe(hair, (0, 0.08, 1.538), (0, 0.092, 1.424), 0.07, 0.03, 7)
    # One passenger reads a phone. Other poses hold a strap or wait by a
    # suitcase, with the elbows tucked so that no hand intersects the bag.
    for hand in [-1, 1]:
        phone = style == 2 and hand == 1
        strap = style == 0 and hand == -1
        shoulder = (hand * 0.18, 0, 1.36)
        elbow = (hand * 0.219, 0.022 if not phone else 0.104, 1.113)
        wrist = (hand * 0.234, 0.061, 0.869)
        if phone:
            wrist = (0.116, 0.279, 1.279)
            body.beam(0x172632, (0.111, 0.301, 1.26), (0.112, 0.34, 1.401), 0.082, 0.02)
        if strap:
            wrist = (-0.105, 0.138, 1.231)
        body.pipe(shirt, shoulder, elbow, 0.067, 0.047, 6)
        body.pipe(skin if style < 3 else shirt, elbow, wrist, 0.045, 0.034, 6)
        body.column(skin, wrist[0], wrist[1], wrist[2] - 0.055, 0.039, 0.095, 0.032, 6)
    if style in (0, 2):
        body.box(accent, 0, -0.176, 1.154, 0.316, 0.188, 0.441)
        body.box(0x254255, 0, -0.271, 1.077, 0.293, 0.06, 0.228)
        for hand in (-1, 1):
            body.beam(accent, (hand * 0.122, -0.152, 1.336), (hand * 0.111, 0.101, 1.427), 0.046)
            body.beam(accent, (hand * 0.111, 0.101, 1.427), (hand * 0.127, 0.143, 0.973), 0.04)
    elif style == 3:
        body.box(0x5E422B, 0.168, -0.037, 0.907, 0.137, 0.249, 0.254)
        body.beam(0x493527, (-0.162, 0.121, 1.38), (0.167, 0.134, 0.887), 0.038, 0.028)
    else:
        body.box(accent, 0.403, 0.041, 0.341, 0.275, 0.37, 0.54)
        for i in (0, 1):
            body.box(0x383534, 0.403, 0.041, 0.135 + i * 0.397, 0.282, 0.377, 0.029)
            body.column(metal, 0.405, 0.116 - i * 0.16, 0.61, 0.015, 0.32, n=5)
            body.box(shoes, 0.403, 0.146 - i * 0.205, 0.052, 0.226, 0.078, 0.093)
        body.box(shoes, 0.405, 0.037, 0.924, 0.041, 0.214, 0.039)
    return body


def travellers():
    traveller('backpack', 0xFFF0CD, 0x146362, 0xA56242, 0)
    traveller('luggage', 0xC44354, 0xF7AD32, 0xAD7050, 1)
    traveller('reader', 0x4794BD, 0x834328, 0x844D31, 2)
    traveller('kurta', 0xF7E7CB, 0x2473A3, 0xB8764B, 3)
