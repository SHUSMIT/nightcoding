"""Produce small, static, local-first map, timetable and station data bundles."""

import gzip
import json
import math
import re
import sys
from pathlib import Path
from collections import defaultdict
from tracks import length


# Conservative projection priors (km/h, acceleration, braking in m/s²).
# These are modelling assumptions, not certified limits for a rake or line.
CORE = Path(__file__).resolve().parents[1] / 'src/core'
PROFILES = json.loads((CORE / 'profiles.json').read_text())
UNITS = json.loads((CORE / 'units.json').read_text())


def motion_class(category, label):
    if category in ('MEX', 'TOD', 'PAS', 'SUF', 'TRST'):
        tokens = set(re.split('[^A-Z0-9]+', label.upper()))
        for code, words in UNITS.items():
            if tokens.intersection(words):
                return code
    return category


def minimum_minutes(km, category, cap=None):
    ceiling, accel, brake = PROFILES.get(category, PROFILES['default'])
    # The polylines are quantised to 1e-5 degrees for delivery. Leave a
    # few metres of slack for rounding before snapping to a 6-second tick.
    d = max(0.1, km * 1000) + max(4, 0.3 * km)
    ramps = 1 / accel + 1 / brake
    v = min((cap or ceiling) / 3.6, ceiling / 3.6, math.sqrt(2 * d / ramps))
    # Pack offsets in tenths of a minute. Round up to preserve the time floor.
    return math.ceil((d / v + v * ramps / 2) / 6) / 10


def timeline(targets, weights, intervals, earliest):
    """Least-squares time fit with minimum running, dwell and departure times.

    Subtracting cumulative minimum intervals makes the remaining constraint
    monotone. Pool adjacent violators, so a conflict moves both ends of the
    section in proportion to the evidence instead of hurrying the next train.
    """
    blocks = []
    minima = []
    offset = 0
    for target, weight, step, floor in zip(targets, weights, intervals, earliest):
        offset += round(10 * step)
        minima.append(offset)
        value = (target * 10 - offset) * weight
        low = floor * 10 - offset
        count = 1
        while blocks and blocks[-1][0] > max(low, value / weight):
            _, w, v, bound, n = blocks.pop()
            weight += w
            value += v
            low = max(low, bound)
            count += n
        blocks.append((max(low, value / weight), weight, value, low, count))
    residual = (round(x) for x, _, _, _, size in blocks for _ in range(size))
    return [(d + r) / 10 for d, r in zip(minima, residual)]


def forecast(stops, stats, distances, category, intervals):
    # Interpolate offsets for calls where no arrival or departure was recorded.
    delays = []
    for a, n, b, m, _, _ in stats:
        arr = max(-20, min(120, a)) if n >= 4 else None
        dep = max(0, min(120, b)) if m >= 4 else None
        delays.append([arr, dep])
    for i, (a, b) in enumerate(delays):
        if a is not None or b is not None:
            continue
        left = next(
            (j for j in range(i - 1, -1, -1) if any(v is not None for v in delays[j])), None
        )
        right = next(
            (j for j in range(i + 1, len(delays)) if any(v is not None for v in delays[j])), None
        )
        if left is None or right is None:
            a = 0
        else:
            scale = (stops[i][1] - stops[left][1]) / max(1, stops[right][1] - stops[left][1])
            l = next(v for v in delays[left][::-1] if v is not None)
            r = next(v for v in delays[right] if v is not None)
            a = round(l + (r - l) * scale)
        delays[i] = [a, max(0, a)]

    def confidence(n):
        return min(1, 0.46 + 0.04 * n) if n >= 4 else 0.18

    targets, weights, minima, floors = [], [], [], []
    for i, (km, report) in enumerate(zip(distances, intervals)):
        depart, arrive = stops[i][2], stops[i + 1][1]
        dt = depart + max(0, delays[i][1] if delays[i][1] is not None else delays[i][0])
        at = arrive + (delays[i + 1][0] if delays[i + 1][0] is not None else delays[i + 1][1])
        p, q = confidence(stats[i][3]), confidence(stats[i + 1][1])
        # A short timetable interval or a shrinking delay alone is weak
        # evidence for triple-digit speeds. Check the same train and section.
        typical, lower, samples = report or (0, 0, 0)
        observed = samples >= 4 and typical > 0
        strong = observed and km * 60 / typical >= 88 and km >= 12
        minimum = minimum_minutes(km, category, None if strong else 95)
        if observed:
            # Softly fit paired departure-to-arrival times on the same day.
            # Long unscheduled holds shouldn't become minimum running times.
            normal = min(typical, max(arrive - depart + 6, (arrive - depart) * 1.4, minimum))
            minimum = max(minimum, min(lower, normal * 0.92))
            # Solve the two-event, three-observation weighted least squares.
            w = confidence(samples) * 0.92
            drift = (at - dt - normal) / (1 / w + 1 / p + 1 / q)
            dt += drift / p
            at -= drift / q
        targets.extend([dt, at])
        weights.extend([p, q])
        minima.extend([0.3 if i and depart > stops[i][1] else 0, minimum])
        floors.extend([depart, -10000])
    fitted = timeline(targets, weights, minima, floors)
    events = [fitted[0], *fitted, fitted[-1]]
    return [
        round((events[2 * i + j] - s[j + 1]) * 10) for i, s in enumerate(stops) for j in range(2)
    ]


def save(path, data, zipped=False):
    content = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode()
    if zipped:
        content = gzip.compress(content, compresslevel=7, mtime=0)
    path.write_bytes(content)


def build(folder, out):
    out.mkdir(parents=True, exist_ok=True)

    def read(f):
        return json.loads((folder / f'{f}.json').read_text())

    stations = read('matched')
    distances = read('distances')
    gaps = read('gaps')
    schedule = read('schedules')
    times = read('intervals')
    performance = defaultdict(dict)
    trains = []
    omitted = 0
    covered, calls, missing = 0, 0, 0
    examples = []
    for n, label, category, mask, stops, stats in schedule['trains']:
        if any(s[0] not in stations for s in (stops[0], stops[-1])):
            omitted += 1
            continue
        series = [(stop, r) for stop, r in zip(stops, stats) if stop[0] in stations]
        missing += len(stops) - len(series)
        stops, stats = zip(*series)
        legs = []
        for (a, _, _), (b, _, _) in zip(stops, stops[1:]):
            key = '-'.join(sorted([a, b]))
            covered += int(key in distances and key not in gaps)
            calls += 1
            legs.append(distances.get(key) or length(stations[a], stations[b]))
        durations = [times.get(n, {}).get(a[0] + '-' + b[0]) for a, b in zip(stops, stops[1:])]
        shifts = forecast(stops, stats, legs, motion_class(category, label), durations)
        if max(shifts) > 1500:
            examples.append((max(shifts) / 10, n))
        row = [n, label, category, mask, stops, shifts]
        if n in schedule.get('suburban', {}):
            row.append(schedule['suburban'][n])
        trains.append(row)
        performance[n[:2]][n] = dict(
            stops=stats, history=schedule['recent'].get(n, []), legs=durations
        )
    needed = {s[0] for t in trains for s in t[4]}
    station_data = {k: v for k, v in stations.items() if k in needed}
    network = dict(
        stations=station_data, trains=trains, asof=schedule['asof'], since=schedule['since']
    )
    save(out / 'services.bin', network, True)
    save(out / 'alignments.bin', read('rails'), True)
    (out / 'history').mkdir(exist_ok=True)
    for key, items in performance.items():
        save(out / 'history' / f'{key}.bin', items, True)
    print(
        'Trains',
        len(trains),
        'Stations',
        len(station_data),
        'Matched',
        covered,
        calls,
        'Skipped trains',
        omitted,
        'Missing calls',
        missing,
    )
    print('Check cumulative timings', len(examples), sorted(examples, reverse=True)[:10])
    print('Base transfer', sum(p.stat().st_size for p in out.glob('*.bin')), 'bytes')
    save(
        out / 'snapshot.json',
        dict(
            asof=network['asof'],
            since=network['since'],
            services=len(trains),
            stations=len(station_data),
            matched=covered,
            legs=calls,
            skipped=omitted,
            missingCalls=missing,
        ),
    )


if __name__ == '__main__':
    build(Path(sys.argv[1]), Path(sys.argv[2]))
