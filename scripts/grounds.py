"""Mapped grounds and public heritage buildings used to model three sites.
Run with trackside.py's scan followed by the matching PBF. Derived data
© OpenStreetMap contributors, ODbL 1.0. Positive identifiers are OSM ways,
negative ones are OSM nodes. The output is openly distributed with the map.
"""

from pathlib import Path
from shapely.geometry import LineString, Polygon
import osmium as osm
import math
import sys
import json
import gzip

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'public/data'
centres = {site['id']: site for site in json.loads((DATA / 'wayside.json').read_text())['places']}
features = {
    'fort': [
        264863907,
        80429794,
        80429815,
        80429830,
        80429887,
        80429900,
        80429915,
        223903620,
        223903623,
        320353008,
        698892682,
    ],
    'agra': [
        310318567,
        490103297,
        -3893485491,
        -5931059706,
        -6243460885,
        -6243460886,
        -6243483685,
        -6243460887,
        -6655840089,
    ],
    'taj': [27044943, 59156688, 376367510, -4430094389],
}
selected = {p: key for key, items in features.items() for p in items}


def local_coordinates(ref):
    x0, y0 = ref['point']
    theta = math.radians(ref['heading'])

    def project(lon, lat):
        x = (lon - x0) * 111195 * math.cos(math.radians(y0))
        y = (lat - y0) * 111195
        return (
            round(x * math.cos(theta) + y * math.sin(theta), 1),
            round(y * math.cos(theta) - x * math.sin(theta), 1),
        )

    return project


out = {k: [] for k in features}
with gzip.open(sys.argv[1]) as fh:
    for row in fh:
        category, identifier, tags, points = json.loads(row)
        if identifier not in selected:
            continue
        key = selected[identifier]
        project = local_coordinates(centres[key])
        xy = [project(*p) for p in points]
        obj = {'id': identifier, 'name': tags.get('name:en', tags.get('name'))}
        if len(xy) == 1:
            obj['centre'] = xy[0]
        else:
            shape = Polygon(xy).buffer(0)
            if shape.geom_type != 'Polygon':
                continue
            rec = shape.minimum_rotated_rectangle
            obj['centre'] = [round(x, 1) for x in rec.centroid.coords[0]]
            if identifier == features[key][0]:
                obj['boundary'] = list(shape.simplify(15).exterior.coords)[:-1]
            else:
                obj['outline'] = list(shape.simplify(2).exterior.coords)[:-1]
                obj['size'] = [
                    round(x, 1)
                    for x in (shape.bounds[2] - shape.bounds[0], shape.bounds[3] - shape.bounds[1])
                ]
        out[key].append(obj)
for key, v in out.items():
    missing = set(features[key]) - set(x['id'] for x in v)
    if missing:
        raise RuntimeError(f'Check these missing OSM features before exporting {key}: {missing}')
    v.sort(key=lambda x: features[key].index(x['id']))
# The heritage-site outline is larger than the Red Fort itself. The rail
# corridor divides Salimgarh and the northern rampart. Use the individual
# wall ways, connecting their ends across the two gates to model the latter.
raw = sys.argv[2]
edges = (973086030, 490516122, 973086029)
ways = {
    w.id: [n.ref for n in w.nodes]
    for w in osm.FileProcessor(raw, osm.osm.WAY).with_filter(osm.filter.IdFilter(set(edges)))
}
refs = {n for way in ways.values() for n in way}
project = local_coordinates(centres['fort'])
nodes = {
    n.id: project(n.location.lon, n.location.lat)
    for n in osm.FileProcessor(raw, osm.osm.NODE).with_filter(osm.filter.IdFilter(refs))
}
perimeter = LineString([nodes[node] for edge in edges for node in ways[edge]])
# South wall and gate returns are area ways. Trace the centre of each
# segment, including the entrances rather than closing over the fort grounds.
gates = [
    [-242, 78],
    [-253, 24],
    [-204, 19],
    [-259, -273],
    [-196, -366],
    [-132, -381],
    [-142, -429],
    [-85, -441],
    [-75, -390],
    [126, -428],
]
out['fort'][0]['wallWays'] = [*edges, 320351009, 320351011, 320353005, 320353009]
out['fort'][0]['walls'] = list(perimeter.simplify(7).coords) + gates
(DATA / 'grounds.json').write_text(
    json.dumps(out, ensure_ascii=False, separators=(',', ':')) + '\n'
)
