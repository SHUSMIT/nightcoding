"""Use the same official outline to draw a small, fast first frame."""

from pathlib import Path
from shapely.geometry import shape, box
from shapely.ops import linemerge
from shapely import get_parts
from math import asinh, tan, pi, radians
import json

root = Path(__file__).resolve().parents[1]


def lines(name, tol):
    source = shape(json.loads((root / 'public/data' / f'{name}.geojson').read_text()))
    geom = source.intersection(box(21, -12, 146, 59))
    if name in ['states', 'borders']:
        geom = linemerge(geom)
    result = []
    for part in get_parts(geom):
        if part.geom_type == 'Polygon':
            if part.area < 0.02:
                continue
            line = part.exterior
        elif part.geom_type == 'LineString' and part.length > 0.35:
            line = part
        else:
            continue
        coords = []
        for x, y in line.simplify(tol).coords:
            coords.extend(
                [round((x - 80) * 100), round((asinh(tan(radians(y))) * 180 / pi - 24) * 100)]
            )
        result.append(coords)
    return result


data = {
    k: lines(k, tol)
    for k, tol in [('land', 0.12), ('india', 0.055), ('states', 0.065), ('borders', 0.09)]
}
(root / 'src/overview.json').write_text(json.dumps(data, separators=(',', ':')))
