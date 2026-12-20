"""Small height fields from public Mapzen terrain (see terrain-credits.txt).

Fetch just the DEM tiles surrounding the railway crossings. All coordinates
are local metres east/north of the listed point. No base map images are used.
Run in the data cache folder with an output directory as argument.
"""

from pathlib import Path
from urllib.request import urlopen
from concurrent.futures import ThreadPoolExecutor
from math import asinh, cos, tan, pi, radians
import gzip
import sys
import json
import numpy as np
from PIL import Image


def read_tile(xy):
    z, x, y = xy
    tile = cache / f'{z}-{x}-{y}.png'
    if not tile.exists():
        with urlopen(
            f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', timeout=25
        ) as response:
            value = response.read()
        if not value.startswith(b'\x89PNG'):
            raise ValueError('Unexpected DEM response')
        tile.write_bytes(value)
    data = np.array(Image.open(tile), dtype=np.float32)
    height = data[:, :, 0] * 256 + data[:, :, 1] + data[:, :, 2] / 256 - 32768
    return (x, y), height


def sample(lon, lat, scale, count, z=12):
    size = 256 * (2**z)
    x0 = (lon + 180) * size / 360
    y0 = 0.5 * (1 - asinh(tan(radians(lat))) / pi) * size
    step = scale * size / (40075016.7 * cos(radians(lat)))
    x = x0 + np.arange(-count, count + 1) * step
    y = y0 + np.arange(-count, count + 1) * step
    ix = x.astype(int)
    iy = y.astype(int)
    x1, x2 = ix[0] // 256, (ix[-1] + 1) // 256
    y1, y2 = iy[0] // 256, (iy[-1] + 1) // 256
    with ThreadPoolExecutor(max_workers=4) as pool:
        tiles = dict(
            pool.map(read_tile, [(z, a, b) for a in range(x1, x2 + 1) for b in range(y1, y2 + 1)])
        )
    grid = np.block([[tiles[a, b] for a in range(x1, x2 + 1)] for b in range(y1, y2 + 1)])
    dx = x - ix
    dy = y - iy
    ix -= x1 * 256
    iy -= y1 * 256
    top = grid[:, ix] * (1 - dx) + grid[:, ix + 1] * dx
    alt = top[iy, :] * (1 - dy[:, None]) + top[iy + 1, :] * dy[:, None]
    print(lon, lat, alt.min(), alt.max(), alt[count, count], len(tiles))
    return {
        'origin': [lon, lat],
        'step': scale,
        'size': count * 2 + 1,
        'height': np.rint(alt).astype(int).ravel().tolist(),
    }


if __name__ == '__main__':
    cache = Path('elevation')
    cache.mkdir(exist_ok=True)
    out = Path(sys.argv[1])
    out.mkdir(exist_ok=True, parents=True)
    for scene, longitude, latitude in [
        ('alpine', 74.882722, 33.150945),
        ('ocean', 79.205271, 9.283410),
        ('city', 72.851987, 19.32466),
        ('palm', 73.922597, 15.522498),
        ('valley', 76.674099, 12.421815),
    ]:
        data = sample(longitude, latitude, 38, 110)
        (out / (scene + '.bin')).write_bytes(
            gzip.compress(json.dumps(data, separators=(',', ':')).encode(), mtime=0)
        )
