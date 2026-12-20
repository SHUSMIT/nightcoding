"""Shared Blender primitives for FindTrainRealTime. Units are metres, exported as mm."""

from math import cos, sin, pi
from mathutils import Vector
import bpy
import gzip
import json

meshes = {}
materials = {}
tau = pi * 2


def srgb(v):
    v /= 255
    return v / 12.92 if v < 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def material(colour):
    if colour not in materials:
        name = ('Light ' if colour < 0 else '') + ('#%06x' % abs(colour))
        m = bpy.data.materials.new(name)
        colour4 = [srgb(abs(colour) >> k & 255) for k in (16, 8, 0)] + [1]
        m.diffuse_color = colour4
        m.roughness = 0.82
        if m.node_tree:
            shader = m.node_tree.nodes.get('Principled BSDF')
            if shader:
                shader.inputs['Base Color'].default_value = colour4
                shader.inputs['Roughness'].default_value = 0.74
                if colour < 0:
                    shader.inputs['Emission Color'].default_value = colour4
                    shader.inputs['Emission Strength'].default_value = 0.82
        m['colour'] = colour
        materials[colour] = m
    return materials[colour]


class Kit:
    def __init__(self, key):
        self.key = key
        self.points = []
        self.index = {}
        self.faces = []
        self.colours = []
        meshes[key] = self

    def vertex(self, xyz):
        q = tuple(round(value, 3) for value in xyz)
        idx = self.index.get(q)
        if idx is None:
            idx = self.index[q] = len(self.points)
            self.points.append(q)
        return idx

    def face(self, colour, *points):
        ids = list(dict.fromkeys(self.vertex(p) for p in points))
        if len(ids) >= 3:
            self.faces.append(ids)
            self.colours.append(colour)

    def loft(self, colour, a, b, cap=True):
        if cap:
            self.face(colour, *reversed(a))
            self.face(colour, *b)
        for i in range(len(a)):
            self.face(colour, a[i - 1], a[i], b[i], b[i - 1])

    def box(self, colour, x, y, z, w, l, h):
        rings = [
            [
                (x + dx * w / 2, y + dy * l / 2, z + k * h / 2)
                for dx, dy in ((-1, -1), (1, -1), (1, 1), (-1, 1))
            ]
            for k in (-1, 1)
        ]
        self.loft(colour, *rings)

    def beam(self, colour, a, b, width, depth=None):
        da, db = Vector(a), Vector(b)
        u = (db - da).normalized()
        side = u.cross(Vector((0, 0, 1) if abs(u.z) < 0.96 else (0, 1, 0))).normalized()
        up = u.cross(side)
        rings = [
            [
                p + side * (x * width * 0.5) + up * (y * (depth or width) * 0.5)
                for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1))
            ]
            for p in (da, db)
        ]
        self.loft(colour, *rings)

    def pipe(self, colour, a, b, r, tip=None, n=9):
        da, db = Vector(a), Vector(b)
        u = (db - da).normalized()
        side = u.cross(Vector((0, 0, 1) if abs(u.z) < 0.96 else (0, 1, 0))).normalized()
        normal = u.cross(side)

        def ring(point, radius):
            return [
                point + radius * (side * cos(i * tau / n) + normal * sin(i * tau / n))
                for i in range(n)
            ]

        self.loft(colour, ring(da, r), ring(db, r if tip is None else tip))

    def column(self, colour, x, y, z, r, h, tip=None, n=9):
        self.pipe(colour, (x, y, z), (x, y, z + h), r, tip, n)

    def finish(self, x, y):
        mesh = bpy.data.meshes.new(self.key)
        slots = list(dict.fromkeys(self.colours))
        for key in slots:
            mesh.materials.append(material(key))
        mesh.from_pydata(self.points, [], self.faces)
        for p, c in zip(mesh.polygons, self.colours):
            p.material_index = slots.index(c)
        mesh.validate()
        mesh.update()
        item = bpy.data.objects.new(self.key, mesh)
        bpy.context.scene.collection.objects.link(item)
        item.location = (x, y, 0)
        item['library_id'] = self.key
        return item


def bake(obj):
    geo = obj.data
    geo.calc_loop_triangles()
    xyz = [round(p * 1000) for vertex in geo.vertices for p in vertex.co]
    cells = [
        value
        for tri in geo.loop_triangles
        for value in (*tri.vertices, geo.materials[tri.material_index]['colour'])
    ]
    print(obj.name, len(geo.vertices), len(cells) // 4)
    return [xyz, cells]


def save_library(path, library):
    path.parent.mkdir(parents=True, exist_ok=True)
    data = json.dumps(library, separators=(',', ':')).encode()
    packed = gzip.compress(data, 9, mtime=0)
    path.write_bytes(packed)
    print(path.name, 'size', len(packed))
