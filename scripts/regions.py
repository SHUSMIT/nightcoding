"""Build a location index for text searches only, never a map layer.

Use the 1:10m Admin 1 polygons from Natural Earth, the companion dataset
to the state lines in basemap.py. Supply the zip file as the first argument.
https://www.naturalearthdata.com/downloads/10m-cultural-vectors/10m-admin-1-states-provinces/
"""

from pathlib import Path
import gzip
import json
import sys
import shapefile
from shapely import get_parts, make_valid, set_precision
from shapely.geometry import shape


def encode(ring):
    path = []
    x, y = 0, 0
    for lon, lat in ring.coords:
        u, v = round(lon * 10000), round(lat * 10000)
        path.extend((u - x, v - y))
        x, y = u, v
    return path


def build(source):
    data = {}
    for feature in shapefile.Reader(str(source)).iterShapeRecords():
        if feature.record['adm0_a3'] != 'IND':
            continue
        name = feature.record['name']
        state = make_valid(shape(feature.shape.__geo_interface__))
        state = set_precision(state.simplify(0.001), 0.0001)
        polygons = []
        for p in get_parts(state):
            if p.geom_type != 'Polygon':
                continue
            polygons.append([encode(p.exterior), *[encode(hole) for hole in p.interiors]])
        if polygons:
            data[name] = polygons
    if len(data) != 36:
        raise ValueError('Expected the 36 states and union territories')
    return dict(sorted(data.items()))


if __name__ == '__main__':
    raw = build(Path(sys.argv[1]))
    path = Path(__file__).resolve().parents[1] / 'public/data/regions.bin'
    path.write_bytes(gzip.compress(json.dumps(raw, separators=(',', ':')).encode(), mtime=0))
    print(len(raw), 'regions,', path.stat().st_size, 'bytes')
