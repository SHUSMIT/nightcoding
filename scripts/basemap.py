"""Prepare the political overlay independently of terrain and vector street tiles.

Inputs in the current directory
  Survey of India, https://surveyofindia.gov.in/documents/Outline_of_India.rar
  (extract the shapefile with its .prj, for non-commercial website use only)
  Natural Earth 10m cultural admin_0_boundary_lines_land.zip and
  admin_1_states_provinces_lines.zip, 10m cultural admin_0_countries.zip as countries.zip and 50m physical land as worldLand.zip.
Usage: python3 scripts/basemap.py public/data
Dependencies: pyshp, pyproj, shapely 2, numpy.
"""

from pathlib import Path
import json
import sys

from pyproj import Transformer
import shapefile
from shapely import make_valid, set_precision, union_all, get_parts
from shapely.geometry import mapping, shape, Point, box
from shapely.ops import transform

out = Path(sys.argv[1])
stem = Path('Outline_of_India/Outline_of_India')
project = Transformer.from_crs(stem.with_suffix('.prj').read_text(), 'EPSG:4326', always_xy=True)
source = shapefile.Reader(str(stem.with_suffix('.shp')))
india = transform(project.transform, shape(source.shape(0).__geo_interface__))
if not india.is_valid:
    india = make_valid(india)
india = union_all([p for p in get_parts(india) if p.geom_type == 'Polygon'])
india = union_all([set_precision(p.simplify(0.001), 0.0001) for p in get_parts(india)])
assert india.is_valid
# Guard against accidentally substituting an administrative-control outline.
for place, lon, lat in [
    ('Aksai Chin', 79.2, 35.2),
    ('Muzaffarabad', 73.47, 34.37),
    ('Gilgit', 74.31, 35.92),
    ('Leh', 77.58, 34.15),
    ('Tawang', 91.86, 27.59),
    ('Port Blair', 92.74, 11.65),
]:
    assert india.contains(Point(lon, lat)), place
for place, lon, lat in [('Islamabad', 73.05, 33.72), ('Kathmandu', 85.32, 27.7)]:
    assert not india.contains(Point(lon, lat)), place


def save(name, geometry):
    (out / name).write_text(json.dumps(mapping(geometry), separators=(',', ':')))


save('india.geojson', india)
print('India', india.bounds, india.geom_type)
# Never allow another source to redraw India's perimeter or lines of control.
international = []
states = []
buffer = india.simplify(0.01).buffer(0.025)
for row in shapefile.Reader('admin_0_boundary_lines_land.zip').iterShapeRecords():
    codes = {row.record['ADM0_A3_L'], row.record['ADM0_A3_R']}
    if 'IND' in codes or 'KAS' in codes or codes == {'CHN', 'PAK'}:
        continue
    g = shape(row.shape.__geo_interface__).simplify(0.012).difference(buffer)
    if not g.is_empty:
        international.append(g)
for row in shapefile.Reader('admin_1_states_provinces_lines.zip').iterShapeRecords():
    if row.record['ADM0_A3'] != 'IND' or not row.shape.shapeType:
        continue
    g = shape(row.shape.__geo_interface__).simplify(0.006).intersection(india)
    if not g.is_empty:
        states.append(g)
for group, filename in [(international, 'borders.geojson'), (states, 'states.geojson')]:
    result = set_precision(union_all(group), 0.0001)
    save(filename, result)
    if group is international:
        assert result.intersection(india).length == 0
# Land only, without any embedded political boundaries, for network interruptions.
land = [
    shape(s.__geo_interface__).simplify(0.08) for s in shapefile.Reader('worldLand.zip').shapes()
]
save('land.geojson', set_precision(union_all([p for p in land if p.area > 0.05]), 0.001))

# Keep a coarse index of adjacent country names for close-up labels.
# Never use this layer for drawing a boundary.
import numpy as np
from shapely import distance, line_interpolate_point

ring = max(get_parts(india), key=lambda p: p.area).exterior
samples = line_interpolate_point(ring, np.arange(0, ring.length, 0.018))
index = {}
for feature in shapefile.Reader('countries.zip').iterShapeRecords():
    if feature.record['ADM0_A3'] not in {'CHN', 'BTN', 'PAK', 'MMR', 'BGD', 'AFG', 'NPL'}:
        continue
    polygon = shape(feature.shape.__geo_interface__).intersection(box(67, 19, 99, 38))
    outline = polygon.simplify(0.004).boundary
    for p, d in zip(samples, distance(outline, samples)):
        if d < 0.08:
            key = (round(p.x, 3), round(p.y, 3))
            if key not in index or d < index[key][0]:
                index[key] = d, feature.record['NAME']
(out / 'neighbours.json').write_text(
    json.dumps([[x, y, v[1]] for (x, y), v in index.items()], separators=(',', ':'))
)
