"""Small centreline and bridge guides for five scenic rides, from OSM.

Run in the local data cache. Retain source IDs in the working output to
compare real crossings where there are several parallel railway bridges.
"""

from array import array
from pathlib import Path
import json
import sys
import osmium as osm
from shapely.geometry import LineString, box
from shapely import get_parts

areas = {
    'alpine': (74.88221, 33.15124),
    'ocean': (79.19481, 9.28333),
    'palm': (73.92102, 15.52478),
    'city': (72.85211, 19.32355),
    'valley': (76.67457, 12.42210),
}


def extract(file):
    interest = osm.filter.TagFilter(
        ('waterway', 'river'),
        ('natural', 'coastline'),
        ('water', 'river'),
        ('waterway', 'riverbank'),
        ('bridge', 'movable'),
        ('bridge', 'yes'),
        ('water', 'tidal'),
    )
    ways = []
    sample = set()
    for w in osm.FileProcessor(file, osm.osm.WAY).with_filter(interest):
        if len(w.nodes) < 2:
            continue
        tags = w.tags
        if tags.get('bridge') and not (
            tags.get('railway')
            or tags.get('highway') in ['motorway', 'trunk', 'primary', 'secondary', 'trunk_link']
        ):
            continue
        ids = array('q', (n.ref for n in w.nodes))
        sample.update(ids[::22])
        sample.add(ids[-1])
        kind = (
            tags.get('railway')
            or tags.get('highway')
            or tags.get('waterway')
            or tags.get('water')
            or 'shore'
        )
        ways.append((w.id, kind, tags.get('name:en') or tags.get('name', ''), ids))
    print('Water and roads', len(ways), 'samples', len(sample), flush=True)
    nodes = set()
    for n in osm.FileProcessor(file, osm.osm.NODE).with_filter(osm.filter.IdFilter(list(sample))):
        x, y = n.location.lon, n.location.lat
        if any(abs(x - a) < 0.075 and abs(y - b) < 0.075 for a, b in areas.values()):
            nodes.add(n.id)
    sample.clear()
    ways = [w for w in ways if any(v in nodes for v in w[-1][::22]) or w[-1][-1] in nodes]
    points = {v for w in ways for v in w[-1]}
    print('Local elements', len(ways), 'points', len(points), flush=True)
    xy = {}
    for n in osm.FileProcessor(file, osm.osm.NODE).with_filter(osm.filter.IdFilter(list(points))):
        xy[n.id] = (n.location.lon, n.location.lat)
    result = {}
    for key, (x, y) in areas.items():
        square = box(x - 0.038, y - 0.036, x + 0.038, y + 0.036)
        items = []
        for wid, kind, name, ids in ways:
            if any(i not in xy for i in ids):
                continue
            for line in get_parts(LineString([xy[i] for i in ids]).intersection(square)):
                if line.geom_type != 'LineString' or line.length < 0.00045:
                    continue
                coords = [[round(a, 6), round(b, 6)] for a, b in line.simplify(0.00006).coords]
                items.append(dict(id=wid, kind=kind, name=name, coords=coords))
        result[key] = items
    return result


if __name__ == '__main__':
    content = extract(sys.argv[1])
    Path('crossings.json').write_text(json.dumps(content, separators=(',', ':')))
    for k, v in content.items():
        print(k, len(v), sum(len(s['coords']) for s in v))
    # The nearest major river centreline, and the parallel road on Pamban.
    # The published guide contains only the relevant portion of each feature.
    if len(sys.argv) > 2:
        ids = {
            'alpine': 27781092,
            'ocean': 157361871,
            'palm': 200707246,
            'city': 44363584,
            'valley': 24928003,
        }
        lines = {}
        for key, identifier in ids.items():
            matching = [s['coords'] for s in content[key] if s['id'] == identifier]
            lines[key] = max(matching, key=lambda line: LineString(line).length)
        Path(sys.argv[2]).write_text(json.dumps(lines, separators=(',', ':')))
