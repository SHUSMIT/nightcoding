"""Stage and check a FindTrainRealTime railway snapshot. No deployment or scheduled jobs."""

import argparse
from datetime import date, timedelta
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
PUBLIC = ROOT / 'public' / 'data'
ARCHIVE = 'pjay-in/indian-railways-delays'
INDEX = 'https://huggingface.co/api/datasets/' + ARCHIVE + '?blobs=true'
INDIA = 'https://download.geofabrik.de/asia/india-latest.osm.pbf'
DAYS = 35
MAGIC = {'.parquet': b'PAR1', '.zip': b'PK', '.pdf': b'%PDF', '.json': b'{'}


def digest(path, algorithm='sha256'):
    h = hashlib.new(algorithm)
    with path.open('rb') as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b''):
            h.update(chunk)
    return h.hexdigest()


def curl(url):
    return [
        'curl',
        '--fail',
        '--silent',
        '--show-error',
        '--location',
        '--proto',
        '=https',
        '--retry',
        '3',
        '--connect-timeout',
        '25',
        '--speed-limit',
        '512',
        '--speed-time',
        '60',
        url,
    ]


def fetch(path, url, expected=None, update=False):
    algorithm = 'md5' if expected and len(expected) == 32 else 'sha256'
    if path.is_file() and not update and (not expected or digest(path, algorithm) == expected):
        return
    print('Downloading', path.name, flush=True)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        tmp = Path(f.name)
    try:
        subprocess.run([*curl(url), '-o', str(tmp)], check=True)
        with tmp.open('rb') as f:
            if not f.read(32).lstrip().startswith(MAGIC.get(path.suffix, b'')):
                raise ValueError(f'Unexpected content in {path.name}')
        if expected and digest(tmp, algorithm) != expected:
            raise ValueError(f'Checksum mismatch in {path.name}')
        tmp.replace(path)
    finally:
        tmp.unlink(missing_ok=True)


def archives(cache, through, offline):
    folder = cache / 'history'
    dates = {}
    if offline:
        dates = {date.fromisoformat(p.stem): None for p in folder.glob('????-??-??.parquet')}
    else:
        listing = json.loads(subprocess.check_output(curl(INDEX)))
        revision = listing['sha']
        if listing['id'] != ARCHIVE or not re.fullmatch('[0-9a-f]{40}', revision):
            raise ValueError('Unexpected archive index')
        for obj in listing['siblings']:
            value = obj['rfilename']
            if not re.fullmatch(r'data/\d{4}/\d{2}/\d{4}-\d{2}-\d{2}\.parquet', value):
                continue
            day = date.fromisoformat(Path(value).stem)
            if value == day.strftime('data/%Y/%m/%Y-%m-%d.parquet'):
                dates[day] = (
                    f'https://huggingface.co/datasets/{ARCHIVE}/resolve/{revision}/{value}',
                    obj['lfs']['sha256'],
                )
    if not dates:
        raise ValueError('No dated archives found. Run without --offline to fetch public data.')
    end = through or max(dates)
    files = []
    for i in reversed(range(DAYS)):
        day = end - timedelta(days=i)
        if day not in dates:
            raise ValueError(f'Missing {day}. Select a full {DAYS}-day window with --through.')
        local = folder / (day.isoformat() + '.parquet')
        if not offline:
            fetch(local, *dates[day])
        files.append(local)
    return files


def base_data(cache, args):
    sources = json.loads((HERE / 'sources.json').read_text())
    for filename, url in sources.items():
        path = cache / filename
        if args.offline:
            if not path.is_file():
                raise FileNotFoundError(path)
        else:
            fetch(path, url, update=args.references)
    rail = cache / 'rail-cache.pickle'
    if args.tracks or not rail.exists():
        pbf = cache / 'atlas-geo' / 'complete.pbf'
        if not args.offline:
            expected = subprocess.check_output(curl(INDIA + '.md5')).decode().split()[0]
            if not re.fullmatch('[a-f0-9]{32}', expected):
                raise ValueError('Geofabrik checksum unavailable')
            fetch(pbf, INDIA, expected)
        if not pbf.is_file():
            raise FileNotFoundError(pbf)
        # Only the local extractor creates the pickle. Never fetch Python objects.
        with tempfile.TemporaryDirectory(dir=cache) as temp:
            subprocess.run([sys.executable, HERE / 'extract.py', pbf], cwd=temp, check=True)
            (Path(temp) / rail.name).replace(rail)
    return [cache / name for name in sources] + [rail]


def install(data, stage):
    # Copy and check a complete replacement before touching the live development
    # data. Keep unrelated geographic layers and the previous build intact.
    (ROOT / '.cache').mkdir(exist_ok=True)
    folder = Path(tempfile.mkdtemp(prefix='release-', dir=ROOT / '.cache'))
    latest = folder / 'data'
    shutil.copytree(
        PUBLIC,
        latest,
        ignore=shutil.ignore_patterns(
            'map',
            'history',
            'alignments.bin',
            'services.bin',
            'station-delays.bin',
            'snapshot.json',
        ),
    )
    shutil.copytree(data, latest, dirs_exist_ok=True)
    backup = folder / 'previous'
    PUBLIC.rename(backup)
    try:
        latest.rename(PUBLIC)
    except BaseException:
        backup.rename(PUBLIC)
        raise
    print('Updated public/data. Previous snapshot at', backup)
    print('Source checksums and validation logs at', stage)


def build(args):
    cache = args.cache.expanduser().resolve()
    cache.mkdir(parents=True, exist_ok=True)
    files = archives(cache, args.through, args.offline)
    inputs = base_data(cache, args)
    stage = Path(tempfile.mkdtemp(prefix=files[-1].stem + '-', dir=cache))
    print('Staging', stage, flush=True)
    for path in files + inputs:
        link = stage / path.relative_to(cache)
        link.parent.mkdir(parents=True, exist_ok=True)
        link.symlink_to(path)
    hashes = {str(f.relative_to(cache)): digest(f) for f in files + inputs}
    (stage / 'inputs.json').write_text(json.dumps(hashes, indent=2))
    data = stage / 'data'
    env = dict(os.environ, PYTHONDONTWRITEBYTECODE='1', FINDTRAINREALTIME_DATA=str(data))

    def run(*cmd, cwd=stage):
        print('Running', ' '.join(str(c) for c in cmd), flush=True)
        with (stage / 'build.log').open('a') as log:
            p = subprocess.Popen(
                cmd, cwd=cwd, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True
            )
            for line in p.stdout:
                log.write(line)
                print(line, end='', flush=True)
            if p.wait():
                raise subprocess.CalledProcessError(p.returncode, cmd)

    run(args.pdf_python, HERE / 'western.py', 'tmp/pdfs', 'feeds/western.json')
    for task in ('timetable', 'commuter', 'stations', 'tracks', 'run_times'):
        run(sys.executable, HERE / (task + '.py'), 'build')
    run(sys.executable, HERE / 'pack.py', 'build', 'data')
    run(sys.executable, HERE / 'station_delays.py', 'history', 'data')
    run('node', HERE / 'delivery.mjs', data)
    snapshot = json.loads((data / 'snapshot.json').read_text())
    if (snapshot['asof'], snapshot['since']) != (files[-1].stem, files[0].stem):
        raise ValueError('The service calendar does not match the requested window')
    if args.evaluate:
        run(sys.executable, HERE / 'evaluate.py', 'build')
    run('npm', 'test', cwd=ROOT)
    before = json.loads((PUBLIC / 'snapshot.json').read_text())
    for key in (
        'asof',
        'services',
        'stations',
        'matched',
        'legs',
        'skipped',
        'missingCalls',
        'version',
    ):
        print(key, before.get(key), '→', snapshot.get(key))
    if args.install:
        if snapshot['asof'] < before['asof']:
            raise ValueError(
                'Refusing to install an older timetable. The staging files are available for review.'
            )
        install(data, stage)
    else:
        print('Validated snapshot at', data, '• public/data unchanged')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        '--cache',
        type=Path,
        default=ROOT / '.cache' / 'rail',
        help='Trusted private directory for inputs, local rail cache and builds.',
    )
    parser.add_argument(
        '--through', type=date.fromisoformat, help='Last calendar date (YYYY-MM-DD).'
    )
    parser.add_argument(
        '--offline', action='store_true', help='Use only existing public-source files.'
    )
    parser.add_argument(
        '--evaluate', action='store_true', help='Hold out seven days to measure timing error.'
    )
    parser.add_argument(
        '--install', action='store_true', help='Install validated railway files locally.'
    )
    parser.add_argument(
        '--pdf-python', default=sys.executable, help='Python executable with pdfplumber.'
    )
    parser.add_argument(
        '--tracks', action='store_true', help='Rebuild rail cache from the latest India extract.'
    )
    parser.add_argument(
        '--references', action='store_true', help='Re-download station and regional sources.'
    )
    opts = parser.parse_args()
    if opts.offline and opts.references:
        parser.error('--references requires a network connection')
    build(opts)
