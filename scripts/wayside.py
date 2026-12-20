"""Build small, attributed 3D platform and river indexes for the railway.

The input is the gzipped JSONL written by trackside.py. Source data and both
resulting databases are ODbL 1.0, © OpenStreetMap contributors via Geofabrik.
"""

import argparse
from collections import Counter, defaultdict
import gzip
import json
from pathlib import Path
import re
import subprocess

import numpy as np
from scipy.spatial import cKDTree
from shapely.geometry import LineString, Polygon
from shapely import STRtree, union_all

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = ROOT / 'public' / 'data'
SCALE = np.array([101300, 111195])


def rail_index():
    js = (
        "import {load} from './tests/data.mjs'; import {trackLines} from './src/core/geometry.ts';"
        'load(); process.stdout.write(JSON.stringify(trackLines()))'
    )
    lines = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', js], cwd=ROOT))
    return STRtree([LineString(np.array(p) * SCALE) for p in lines])


def station_shape(kind, p, tags):
    # A platform can be mapped as an area or as the centre line. Retain
    # this distinction. The latter needs a modelled width for rendering.
    if len(p) <= 1:
        return
    polygon = np.array_equal(p[0], p[-1])
    if polygon and len(p) < 4:
        return
    if not polygon and kind not in ('platform', 'footway'):
        return
    shape = Polygon(p).buffer(0) if polygon else LineString(p)
    if not shape.is_valid or shape.is_empty or shape.geom_type not in ('Polygon', 'LineString'):
        return
    if kind == 'platform' and not polygon:
        kind = 'line'
        shape = shape.buffer(3.15, cap_style='flat', join_style='bevel')
    if kind == 'footway' and polygon:
        return
    rect = shape.minimum_rotated_rectangle
    if rect.geom_type == 'LineString':
        length, width = rect.length, 0
    elif rect.geom_type == 'Polygon':
        sides = np.linalg.norm(np.diff(np.array(rect.exterior.coords), axis=0), axis=1)
        length, width = sides.max(), sides.min()
    else:
        return
    if kind == 'footway':
        if length < 15 or length > 300 or width > 22:
            return
    elif kind == 'hall':
        if (
            tags.get('building') not in ('train_station', 'transportation', 'yes')
            or tags.get('station') == 'subway'
        ):
            return
        if width > 85 or length > 465 or shape.area < 135:
            return
    else:
        if kind in ('line', 'platform'):
            if not (42 <= length <= 940 and 1.25 <= width <= 65):
                return
        elif not (7 <= length < 528 and 2 <= width < 50 and length >= width * 1.52):
            return
    return kind, shape.simplify(0.35)


def crossing_names(lines, rails):
    # An OSM river centreline must intersect the rail. At runtime this
    # label is only used on a section also marked as an actual bridge.
    points = defaultdict(list)
    for label, coords in lines:
        if not label or len(label) > 42 or not re.search('[A-Za-z]', label):
            continue
        path = LineString(np.array(coords) * SCALE)
        for j in rails.query(path, predicate='intersects'):
            hit = rails.geometries[j].intersection(path)
            if hit.geom_type != 'Point':
                continue
            clean = re.sub('^river | river$', '', label.strip(), flags=re.I)
            if not clean or re.search(
                r'\b(unknown|stream|river|ditch|canal|drain|nala|nallah|noname)\b', clean, re.I
            ):
                continue
            if any(p.distance(hit) < 90 for p in points[clean]):
                continue
            points[clean].append(hit)
    return {
        name: [[round(v, 5) for v in (p.coords[0] / SCALE)] for p in items]
        for name, items in sorted(points.items())
    }


def process(path):
    with gzip.open(PUBLIC / 'services.bin') as src:
        network = json.load(src)['stations']
    rails = rail_index()
    stations = list(network.keys())
    coords = np.array([network[k][:2] for k in stations]) * SCALE
    locations = cKDTree(coords)
    features = defaultdict(lambda: defaultdict(list))
    rivers = []
    with gzip.open(path) as handle:
        for line in handle:
            kind, obj, tags, points = json.loads(line)
            if kind == 'river' and len(points) > 1:
                rivers.append((tags.get('name:en') or tags.get('name', ''), points))
                continue
            if kind not in ('platform', 'canopy', 'hall', 'footway') or len(points) < 2:
                continue
            title = tags.get('name:en') or tags.get('name', '')
            if re.search(r'\b(metro|monorail|bus station|parking)\b', title, re.I):
                continue
            p = np.array(points) * SCALE
            center = (p.max(axis=0) + p.min(axis=0)) * 0.5
            distance, index = locations.query(center)
            if distance > 525:
                continue
            code = stations[index]
            result = station_shape(kind, p, tags)
            if not result:
                continue
            role, poly = result
            if poly.distance(rails.geometries[rails.nearest(poly)]) > (
                185 if role == 'hall' else 146
            ):
                continue
            features[code][role].append(poly)
    bundle = {}
    totals = Counter()
    for code, shapes in sorted(features.items()):
        datum = np.array(network[code][:2]) * SCALE
        out = []
        platforms = union_all(shapes['platform'])
        for role, polygons in sorted(shapes.items()):
            for form in polygons:
                if role == 'line' and form.intersection(platforms).area > 0.36 * form.area:
                    continue
                if role in ('canopy', 'footway'):
                    if len(shapes['platform']) + len(shapes['line']):
                        offset = min(form.distance(p) for p in shapes['platform'] + shapes['line'])
                        if offset > (8 if role == 'footway' else 4):
                            continue
                    elif role == 'canopy':
                        if (
                            form.distance(rails.geometries[rails.nearest(form)]) > 30
                            or form.area < 60
                        ):
                            continue
                    elif form.distance(rails.geometries[rails.nearest(form)]) > 1:
                        continue
                geo = form.coords if role == 'footway' else list(form.exterior.coords)[:-1]
                # Coordinates in microdegrees relative to this station's
                # own stored anchor, independent of later schedule updates.
                offsets = np.round((np.array(geo) - datum) / SCALE * 1e6).astype(int)
                if not (2 if role == 'footway' else 3) <= len(offsets) <= 135:
                    continue
                out.append([role, *offsets.ravel().tolist()])
                totals[role] += 1
        if out:
            bundle[code] = [*network[code][:2], out]
    types = Counter()
    for _, _, items in bundle.values():
        keys = {p[0] for p in items}
        types.update(keys)
        if keys.intersection({'platform', 'line'}):
            types['mapped'] += 1
    print('Districts', len(bundle), 'stations per feature', types, 'shapes', totals, flush=True)
    data = json.dumps(bundle, separators=(',', ':')).encode()
    (PUBLIC / 'platforms.bin').write_bytes(gzip.compress(data, compresslevel=9, mtime=0))
    index = crossing_names(rivers, rails)
    print('Rivers', len(index), 'crossings', sum(map(len, index.values())))
    (ROOT / 'src/core/waters.json').write_text(
        json.dumps(index, ensure_ascii=False, separators=(',', ':')) + '\n'
    )
    subprocess.run(['node', 'scripts/wayside-credits.mjs'], cwd=ROOT, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('scan', type=Path)
    process(parser.parse_args().scan)
