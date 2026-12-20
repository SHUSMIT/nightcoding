"""Resolve station codes against OSM, DataMeet and public railway station points."""

import json
import math
import pickle
import re
import sys
from collections import defaultdict, Counter
from pathlib import Path
import duckdb
from scipy.spatial import cKDTree

# Station code changes plus separately timetabled sections of the same junction.
LEGACY = {
    'VGLJ': 'JHS',
    'RKMP': 'HBJ',
    'CSMT': 'CSTM',
    'BNRS': 'MUV',
    'AYC': 'FD',
    'SHRN': 'BIH',
    'MSKT': 'KTHU',
    'NDPM': 'HBD',
    'MBDP': 'PBH',
    'MCTM': 'UHP',
    'CPSN': 'AWB',
    'TVCN': 'KCVL',
    'MMCT': 'BCT',
    'PDWA': 'SOH',
    'SJWB': 'JWB',
    'SMVJ': 'SMBJ',
    'PYGS': 'PYG',
    'SFMU': 'SFM',
    'DRSV': 'UMD',
    'EKNR': 'KDCY',
    'PRYJ': 'ALD',
    'PRRB': 'ALY',
    'DDU': 'MGS',
    'DPRY': 'DRGJ',
    'AADR': 'AADR',
    'SBIB': 'SBI',
    'BCL': 'BCT',
    'STMM': 'STM',
    'SMVB': 'SMVT',
}
# Common map labels for large or renamed stations.
LABELS = json.loads(Path(__file__).with_name('station-names.json').read_text(encoding='utf-8'))
NAMES = LABELS['english']
LANGS = {
    'Karnataka': 'kn',
    'Kerala': 'ml',
    'Tamil Nadu': 'ta',
    'Andhra Pradesh': 'te',
    'Telangana': 'te',
    'West Bengal': 'bn',
    'Maharashtra': 'mr',
    'Gujarat': 'gu',
    'Punjab': 'pa',
    'Odisha': 'or',
    'Assam': 'as',
    'Tripura': 'bn',
    'Manipur': 'mni',
    'Jammu and Kashmir': 'ur',
    'Puducherry': 'ta',
    'Sikkim': 'ne',
}

# Named passenger terminals. Through stations hosting some originating services
# are not terminals merely because a particular train starts or ends there.
TERMINALS = set('CSMT MAS MASS CCG LTT BDTS MMCT HWH SDAH KOAA SMVB ANVT HYB VSG'.split())

# Short local place names for prominent stations without a suitable name in
# the regional language. These are labels, not exact copies of platform signs.
LOCAL_LABELS = LABELS['localFallbacks']


def descriptors(code, near, tags, label, state):
    names = [label] + [m.get('raw') or m.get('name') or '' for _, _, _, m in near]
    names += [t.get('name:en') or t.get('name') or '' for t in tags]
    types = [str(m.get('kind') or '').strip().upper() for _, _, _, m in near]
    categories = [compact(str(m.get('grade') or '')).upper() for _, _, _, m in near]
    grade = next((g for g in categories + types if re.fullmatch(r'NSG[1-6]|[SH]G[1-3]', g)), '')
    role = ''
    if (
        code in TERMINALS
        or any(t.startswith('TERMINAL') for t in types)
        or any(re.search(r'\b(?:Terminus|Terminal)\b', n, re.I) for n in names)
    ):
        role = 'T'
    elif any(t.startswith(('JUNCTION', 'JUCTION')) for t in types) or any(
        re.search(r'\b(?:Junction|Jn|Jct)\b', n, re.I) for n in names
    ):
        role = 'J'
    elif (
        grade.startswith('HG')
        or any(t.startswith('HALT') for t in types)
        or any(t.get('railway') == 'halt' for t in tags)
        or any(re.search(r'\bHalt\b', n, re.I) for n in names)
    ):
        role = 'H'
    # Prefer the station's regional label, then a short local place name,
    # then Hindi. Skip English duplicates stored under local language keys.
    sources = [t.get('name:' + LANGS.get(state, 'hi'), '').strip() for t in tags]
    sources += [LOCAL_LABELS.get(code, '')] + [t.get('name:hi', '').strip() for t in tags]
    native = next(
        (s for s in sources if re.search(r'[\u0600-\u0dff\uabc0-\uabff]', s) and len(s) < 90), ''
    )
    return native, role, grade


def compact(text):
    return re.sub('[^a-z0-9]', '', text.lower())


def tidy(text):
    text = re.sub(r'\s+', ' ', str(text or '').strip()).replace('’', "'")
    text = re.sub(r'\s+(?:Junction|Jn\.?|Railway Station|Rly\.? Stn\.?)$', '', text, flags=re.I)
    if text == text.upper() or text == text.lower():
        text = text.title()
    return text


def dist(a, b):
    return 111.195 * math.hypot(
        (a[0] - b[0]) * math.cos((a[1] + b[1]) * math.pi / 360), a[1] - b[1]
    )


def station_points(osm):
    candidates = defaultdict(list)
    public = defaultdict(list)
    for xy, t in osm:
        label = t.get('name:en') or t.get('name') or ''
        if not re.search('[A-Za-z]', label):
            label = ''
        for key in ('ref', 'railway:ref', 'ref:IR', 'ref:ir', 'ref:Indian_Railways'):
            for code in re.split('[, ;/]+', t.get(key, '').upper()):
                if code:
                    candidates[code].append(('osm', xy, tidy(label), t))
    for f in json.loads(Path('datameet.json').read_text())['features']:
        p = f['properties']
        if f['geometry'] and p.get('code'):
            c = p['code'].upper().strip()
            xy = tuple(f['geometry']['coordinates'][:2])
            if xy and 66 < xy[0] < 100 and 7 < xy[1] < 39:
                public[c].append(('datameet', xy, tidy(p['name']), p))
    db = duckdb.connect()
    for prefix in ('GatiShakti_Railway_stations', 'IR_Stations'):
        for code, name, x, y, zone, division, state, lng, lat, kind, grade in db.execute(f"""
            select upper(trim(sttncode)),sttnname,try_cast(xcoord as double),try_cast(ycoord as double),
            railway,division,state,try_cast(longitude as double),try_cast(latitude as double),sttntype,category
            from 'references/{prefix}.parquet' where sttncode is not null""").fetchall():
            if x and y and 66 < x < 100 and 7 < y < 39:
                xy = (x, y)
            elif lng and lat and 66 < lng < 100 and 7 < lat < 39:
                xy = (lng, lat)
            else:
                continue
            public[code].append(
                (
                    'public',
                    xy,
                    tidy(name),
                    dict(
                        zone=zone, division=division, state=state, raw=name, kind=kind, grade=grade
                    ),
                )
            )
    db.close()
    return candidates, public


def feeder(trains):
    connections = defaultdict(Counter)
    counts = Counter()
    for n, label, cat, days, stops, metrics in trains:
        for code, a, b in stops:
            counts[code] += 1
        for (p, _, d), (q, a, _) in zip(stops, stops[1:]):
            connections[p][q] += 1 / max(1, a - d)
            connections[q][p] += 1 / max(1, a - d)
    return connections, counts


def resolve(folder):
    data = json.loads((folder / 'schedules.json').read_text())
    connections, counts = feeder(data['trains'])
    _, _, tracks, osm = pickle.load(open('rail-cache.pickle', 'rb'))
    tree = cKDTree(list(tracks.values()))
    candidates, public = station_points(osm)
    print('Railway refs', len(candidates), 'public codes', len(public), flush=True)
    # Cases where OSM tags have the current name but still use an older code.
    lookup = defaultdict(list)
    for xy, t in osm:
        label = tidy(t.get('name:en') or t.get('name'))
        if compact(label):
            lookup[compact(label)].append(('name', xy, label, t))
    manual = json.loads(Path(__file__).with_name('locations.json').read_text())
    sources = Counter()
    selected = {}
    choices = {}
    for c in counts:
        group = candidates[c] + public[c]
        if c in LEGACY:
            group += candidates[LEGACY[c]] + public[LEGACY[c]]
        if c in NAMES:
            group += lookup[compact(NAMES[c])]
        if c in manual:
            target = manual[c]
            group.insert(0, ('checked', tuple(target[:2]), target[2], {}))
        if c in data.get('gtfs', {}):
            point = data['gtfs'][c]
            group.append(('regional', tuple(point[:2]), point[2], {}))
        if not group:
            continue
        options = {}
        for typ, xy, label, info in group:
            if xy in options:
                continue
            d = tree.query(xy)[0] * 105
            weight = {
                'checked': 200,
                'regional': 5,
                'osm': 7,
                'public': 4,
                'datameet': 3,
                'name': 2,
            }[typ]
            agree = len({t for t, p, _, _ in group if dist(xy, p) < 0.55})
            score = weight + 2 * agree - min(15, d * 6)
            options[xy] = (score, typ, xy, label, info)
        choices[c] = list(options.values())
        selected[c] = max(choices[c], key=lambda x: x[0])
    # Break ties between duplicate station codes using the nearest route neighbours.
    for _ in range(2):
        for c, options in choices.items():
            adjacent = [
                (selected[n][2], w) for n, w in connections[c].most_common(6) if n in selected
            ]

            def quality(o):
                return o[0] - min(
                    40,
                    sum(dist(o[2], p) * w for p, w in adjacent)
                    / max(0.1, sum(w for p, w in adjacent)),
                )

            selected[c] = max(options, key=quality)
    stations = {}
    for c, (_, src, xy, original, info) in selected.items():
        sources[src] += 1
        nearby = sorted(
            [
                (dist(xy, p), t, label, meta)
                for t, p, label, meta in public[c] + public[LEGACY.get(c, '')]
                if dist(xy, p) < 2
            ],
            key=lambda v: v[0],
        )
        state, zone, division = '', '', ''
        for _, kind, label, meta in nearby:
            if not state:
                state = tidy(meta.get('state'))
            if not zone and (meta.get('zone') or '').strip() and meta['zone'] != '?':
                zone = meta['zone'].upper()
            if not division and (meta.get('division') or '').strip():
                division = meta['division'].upper()
        state = {
            'Uttarpradesh': 'Uttar Pradesh',
            'Madhyapradesh': 'Madhya Pradesh',
            'Westbengal': 'West Bengal',
            'Andhrapradesh': 'Andhra Pradesh',
            'Orissa': 'Odisha',
            'Tamilnadu': 'Tamil Nadu',
            'Chhatisgarh': 'Chhattisgarh',
            'Jammu And Kashmir': 'Jammu and Kashmir',
        }.get(state, state)
        if c in data.get('gtfs', {}):
            state = 'Maharashtra'
            zone = zone or (
                'WR'
                if c
                in 'CCG MEL CYR GTR BCL MX PL PBHD DDR MRU MM BA KHAR STC VLP ADH JOS RMAR GMN MDD KILE BVI DIC MIRA BYR NIG BSR NSP VR VTN SAH KLV PLG UOI BOR VGN DRD'.split()
                else 'CR'
            )
        label = NAMES.get(c) or original or next((item[2] for item in nearby if item[2]), c)
        tags = [info] + [
            t for _, p, _, t in candidates[c] + candidates[LEGACY.get(c, '')] if dist(xy, p) < 1.5
        ]
        native, role, grade = descriptors(c, nearby, tags, label, state)
        stations[c] = [
            round(xy[0], 6),
            round(xy[1], 6),
            label,
            zone.strip(),
            division.strip(),
            state,
            native,
            role,
            grade,
        ]
    missing = [c for c, n in counts.most_common() if c not in stations]
    print(
        'Resolved',
        len(stations),
        sources,
        'unresolved',
        len(missing),
        sum(counts[c] for c in missing),
        'calls',
        missing[:30],
    )
    (folder / 'stations.json').write_text(
        json.dumps(stations, ensure_ascii=False, separators=(',', ':'))
    )
    (folder / 'osm.json').write_text(json.dumps(osm, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    resolve(Path(sys.argv[1]))
