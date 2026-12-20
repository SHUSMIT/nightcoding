"""Build FindTrainRealTime's selected 2025 satellite texture tiles from Copernicus RGB bands.

Use the Source Cooperative mirror of the Sentinel-2 quarter 4 global mosaic.
This reads COG windows, not entire scenes. Local reflectance samples are cached
separately so adjusting the colour curve never downloads the source twice.
See docs/rides/sources.md for provenance, attribution and rebuild instructions.
"""

import argparse
import concurrent.futures
from functools import lru_cache
import json
import math
from pathlib import Path
import time

import duckdb
import numpy as np
from PIL import Image
from pyproj import Transformer
import rasterio as rio
from rasterio.warp import reproject, Resampling
from rasterio.transform import from_bounds
from rasterio.windows import from_bounds as window_for, Window

URL = 'https://data.source.coop/tge-labs/sentinel-2-quarterly-cloudless-mosaics'
YEAR, QUARTER = 2025, 'Q4'
LEVEL = 12
SIZE = 896
WORLD = math.pi * 6378137
GRID = 2**LEVEL
WIDTH = WORLD * 2 / GRID
STEP = WIDTH / SIZE
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'earth' / '25q4'
INDEX = ROOT / 'src' / 'render' / 'imagery.json'


def tile(x, y):
    return int((x + 180) / 360 * GRID), int(
        (1 - math.asinh(math.tan(math.radians(y))) / math.pi) * GRID / 2
    )


def limits(col, row):
    left = col * WIDTH - WORLD
    top = WORLD - row * WIDTH
    return left, top - WIDTH, left + WIDTH, top


def around(lon, lat, radius):
    dx = radius / 111195 / math.cos(math.radians(lat))
    dy = radius / 111195
    x1, y1 = tile(lon - dx, lat + dy)
    x2, y2 = tile(lon + dx, lat - dy)
    for x in range(x1, x2 + 1):
        for y in range(y1, y2 + 1):
            yield x, y


@lru_cache(maxsize=16)
def transformer(src, dst):
    return Transformer.from_crs(src, dst, always_xy=True)


def candidates(col, row, manifest):
    """Find intersecting 100 km MGRS squares, including split latitudinal bands."""
    west, south, east, north = limits(col, row)
    to_ll = transformer(3857, 4326)
    l, b = to_ll.transform(west, south)
    r, t = to_ll.transform(east, north)
    # The mosaic grid chooses a single MGRS name for a 100 km square on
    # a latitude band boundary. Near a zone boundary, use a neighbouring
    # UTM zone for the whole texture if it covers the requested bounds.
    partial = []
    zone0 = 31 + math.floor((l + r) / 12)
    for zone in (zone0, zone0 - 1, zone0 + 1):
        parts = []
        epsg = 32600 + zone
        left, bottom, right, top = transformer(3857, epsg).transform_bounds(
            west, south, east, north
        )
        if left <= 100000 or right >= 900000:
            continue
        cols = ['ABCDEFGH', 'JKLMNPQR', 'STUVWXYZ'][(zone - 1) % 3]
        rows = 'ABCDEFGHJKLMNPQRSTUV'
        # Nominal tile is 100 km. Each COG includes a 40 m overlap.
        for i in range(int(left // 1e5), 1 + int(right // 1e5)):
            for j in range(int(bottom // 1e5), 1 + int(top // 1e5)):
                m, n = i * 100000, j * 100000
                x1, y1, x2, y2 = (
                    max(m, left),
                    max(n, bottom),
                    min(m + 100000, right),
                    min(n + 100000, top),
                )
                if x2 <= x1 or y2 <= y1:
                    continue
                bounds = (x1 - 32, y1 - 32, x2 + 32, y2 + 32)
                band = int((t + b) / 16)
                for q in (band, band + 1, band - 1):
                    tile_id = f'{zone}{"NPQRSTUVWX"[q]}{cols[i - 1]}{rows[(j + (5 if zone % 2 == 0 else 0)) % 20]}'
                    if tile_id in manifest:
                        parts.append((tile_id, bounds))
                        break
                else:
                    parts.append(None)
        if parts and all(parts):
            yield from parts
            return
        partial.extend(p for p in parts if p)
    # Straddles a meridian. Fill from the available pieces on both sides.
    yield from partial


def sample(tile_id, bounds, dst, transform, quarter=QUARTER):
    for channel, band in enumerate(('B04', 'B03', 'B02')):
        url = f'{URL}/{YEAR}/{quarter}/{tile_id}_0_0/{band}.tif'
        with rio.open(url) as src:
            a = window_for(*bounds, src.transform)
            endx = min(src.width, math.ceil(a.col_off + a.width))
            endy = min(src.height, math.ceil(a.row_off + a.height))
            x = max(0, math.floor(a.col_off))
            y = max(0, math.floor(a.row_off))
            if x >= endx or y >= endy:
                continue
            window = Window(x, y, endx - x, endy - y)
            data = src.read(1, window=window)
            reproject(
                source=data,
                destination=dst[channel],
                src_transform=src.window_transform(window),
                src_crs=src.crs,
                src_nodata=src.nodata,
                dst_crs='EPSG:3857',
                dst_transform=transform,
                dst_nodata=-32768,
                init_dest_nodata=False,
                resampling=Resampling.bilinear,
            )


def develop(rgb):
    """Fixed exposure for the whole network to avoid visible seams."""
    values = np.moveaxis(rgb, 0, -1).astype(np.float32) * 0.0001
    linear = np.maximum((values - (0.002, 0.004, 0.006)) * (3.06, 3.14, 3.14), 0)
    mean = linear[..., 0] * 0.24 + linear[..., 1] * 0.63 + linear[..., 2] * 0.13
    vibrant = np.maximum(mean[:, :, None] + (linear - mean[:, :, None]) * 1.15, 0)
    return np.round(255 * np.clip(vibrant, 0, 1) ** 0.55).astype(np.uint8)


def build(key, cache, manifest, develop_only=False):
    col, row = key
    tile_id = f'{col}-{row}'
    raw = cache / (tile_id + '.npz')
    output = OUT / (tile_id + '.webp')
    if raw.exists():
        data = np.load(raw)['data']
    elif develop_only:
        return
    else:
        data = np.full((3, SIZE, SIZE), -32768, dtype=np.int16)
        transform = from_bounds(*limits(col, row), SIZE, SIZE)
        sources = list(candidates(col, row, manifest))
        with rio.Env(
            GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',
            GDAL_HTTP_MAX_RETRY='2',
            GDAL_HTTP_RETRY_DELAY='1',
            GDAL_HTTP_TIMEOUT='32',
            GDAL_HTTP_MULTIRANGE='SERIAL',
            CPL_VSIL_CURL_USE_HEAD='NO',
            GDAL_HTTP_VERSION='1.1',
        ):
            for name, bounds in sources:
                sample(name, bounds, data, transform)
            missing = (data == -32768).any(axis=0)
            # Monsoon cloud and snow leave occasional optical gaps. Take a
            # valid sample at that exact pixel from a drier 2025 quarter.
            for quarter in ('Q1', 'Q2'):
                if missing.mean() < 0.0005:
                    break
                other = np.full_like(data, -32768)
                for name, bounds in sources:
                    sample(name, bounds, other, transform, quarter)
                data[:, missing] = other[:, missing]
                missing = (data == -32768).any(axis=0)
        if missing.mean() > 0.001:
            raise ValueError(f'{tile_id} missing {missing.mean():.2%} from {sources}')
        if missing.any():
            from scipy.ndimage import distance_transform_edt

            i, j = distance_transform_edt(missing, return_indices=True, return_distances=False)
            data[:, missing] = data[:, i[missing], j[missing]]
        np.savez_compressed(raw, data=data)
    image = Image.fromarray(develop(data))
    image.save(output, quality=82, method=5)
    return f'{tile_id} {output.stat().st_size // 1024} KB {tuple(int(q) for q in np.percentile(data, [1, 50, 99]))}'


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('cache', type=Path, help='Scratch directory with manifest.parquet')
    parser.add_argument('points', type=Path, help='JSON list of [lon, lat, radius in metres]')
    parser.add_argument('--threads', type=int, default=3)
    parser.add_argument('--dry-run', action='store_true')
    parser.add_argument('--develop-only', action='store_true')
    args = parser.parse_args()
    start = time.monotonic()
    cols = duckdb.read_parquet(str(args.cache / 'manifest.parquet'))
    manifest = {row[0][-9:-4] for row in cols.filter("band='B02'").project('item_id').fetchall()}
    points = json.loads(args.points.read_text())
    ordered = list(dict.fromkeys(k for p in points for k in around(*p)))
    missing = [k for k in ordered if not list(candidates(*k, manifest))]
    print('tiles', len(ordered), 'missing from catalogue', missing[:20], flush=True)
    if args.dry_run:
        for k in ordered[:4]:
            print(k, list(candidates(*k, manifest)))
        return
    cache = args.cache / 'samples'
    cache.mkdir(exist_ok=True)
    OUT.mkdir(exist_ok=True, parents=True)
    # The public image table is published only after all requested tiles have finished.
    errors = []
    with concurrent.futures.ThreadPoolExecutor(args.threads) as pool:
        jobs = {pool.submit(build, key, cache, manifest, args.develop_only): key for key in ordered}
        for i, job in enumerate(concurrent.futures.as_completed(jobs)):
            try:
                message = job.result()
                print(
                    f'{i + 1}/{len(jobs)} | {time.monotonic() - start:.1f}s | {message}', flush=True
                )
            except Exception as error:
                errors.append(jobs[job])
                print('failed', jobs[job], str(error)[:460], flush=True)
    catalog = sorted(
        int(f.stem.split('-')[0]) * GRID + int(f.stem.split('-')[1]) for f in OUT.glob('*.webp')
    )
    INDEX.write_text(json.dumps(catalog, separators=(',', ':')) + '\n')
    print('completed', len(catalog), 'failures', errors)
    if errors:
        raise SystemExit(1)


if __name__ == '__main__':
    run()
