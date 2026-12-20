"""Merge regional services without representing split GTFS legs as extra trains."""

import collections
import csv
import io
import json
from pathlib import Path
import sys
import zipfile

HERE = Path(__file__).parent
WR = 'CCG MEL CYR GTR BCL MX PL PBHD DDR MRU MM BA KHAR STC VLP ADH JOS RMAR GMN MDD KILE BVI DIC MIRA BYR NIG BSR NSP VR'.split()
CR = 'CSMT MSD SNRD BY CHG CRD PR DR MTN SIN CLA VVH GC VK KJRD BND NHU MLND TNA KLVA MBQ DIVA KOPR DI THK KYN'.split()
DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']


def source(key):
    with zipfile.ZipFile('feeds/' + key + '.zip') as z:

        def records(path):
            return csv.DictReader(io.TextIOWrapper(z.open(path + '.txt'), encoding='utf-8-sig'))

        days = {
            row['service_id']: sum(int(row[d]) << i for i, d in enumerate(DAYS))
            for row in records('calendar')
        }
        places = {x['stop_id']: x for x in records('stops')}
        trips = list(records('trips'))
        calls = collections.defaultdict(list)
        for r in records('stop_times'):
            calls[r['trip_id']].append(r)
    return days, places, trips, calls


def minutes(clock):
    hour, minute, seconds = map(int, clock.split(':'))
    return hour * 60 + minute


def stops(raw, mapping):
    result = []
    for item in sorted(raw, key=lambda r: int(r['stop_sequence'])):
        c = mapping[item['stop_id']]
        a = minutes(item['arrival_time'])
        b = minutes(item['departure_time'])
        if not c:
            return []
        if result and result[-1][2] - a > 600:
            a += 1440
            b += 1440
        result.append([c, a, b])
    return result


def join(parts):
    if not parts:
        return []
    result = parts[0]
    for piece in parts[1:]:
        if piece[-1][0] == result[0][0]:
            piece, result = result, piece
        if piece[0][0] != result[-1][0]:
            return []
        shift = 1440 if result[-1][1] - piece[0][2] > 600 else 0
        departure = piece[0][2] + shift
        if not 0 <= departure - result[-1][1] <= 15:
            return []
        result = (
            result[:-1]
            + [[piece[0][0], result[-1][1], departure]]
            + [[c, a + shift, d + shift] for c, a, d in piece[1:]]
        )
    return result


def merge(folder):
    data = json.loads((folder / 'schedules-base.json').read_text())
    trains = {t[0]: t for t in data['trains']}
    notes, stations = {}, {}
    agency = collections.Counter()

    def add(num, route, mask, calls, ac=0, cars=0, verified=False):
        if (
            not mask
            or len(calls) < 2
            or calls[-1][1] <= calls[0][2]
            or any(q[1] < p[2] for p, q in zip(calls, calls[1:]))
        ):
            return False
        # GTFS sometimes represents an after-midnight departure as 24:xx.
        if calls[0][2] >= 1440:
            calls = [[c, a - 1440, d - 1440] for c, a, d in calls]
            mask = ((mask << 1) & 127) | (mask >> 6)
        label = {
            'wr': 'Western',
            'cr': 'Central',
            'hb': 'Harbour',
            'th': 'Trans-Harbour',
            'uran': 'Uran',
            'sr': 'Chennai',
        }[route]
        prev = trains.get(num)
        # Keep punctuality from the archive only when it describes the same
        # station calls at the same times, even for a through-running local.
        stats = {}
        if prev:
            for call, stat in zip(prev[4], prev[5]):
                stats[tuple(call)] = stat
            if prev[4][-1][:2] != calls[-1][:2]:
                data['recent'].pop(num, None)
        details = [stats.get(tuple(s), [None, 0, None, 0, 0, None]) for s in calls]
        fast = False
        trunk = WR if route == 'wr' else CR if route == 'cr' else []
        if trunk:
            for a, b in zip(calls, calls[1:]):
                if (
                    a[0] in trunk
                    and b[0] in trunk
                    and abs(trunk.index(b[0]) - trunk.index(a[0])) > 1
                ):
                    fast = True
        title = label + (' AC' if ac == 1 else '') + (' Fast' if fast else '') + ' Local'
        if not prev:
            agency[route] += 1
        trains[num] = [num, title, 'SUB', mask, calls, details]
        notes[num] = [route, ac, cars, int(fast), int(verified)]
        return True

    mapping = json.loads((HERE / 'mumbai.json').read_text())
    days, places, trips, raw = source('maharashtra')
    for slug, place in places.items():
        c = mapping[slug]
        stations[c] = [float(place['stop_lon']), float(place['stop_lat']), place['stop_name']]
    branches = collections.defaultdict(list)
    for t in trips:
        number = t['trip_short_name'].split()[0]
        route = t['route_id'].split('_')[0]
        if not number.startswith('9') or (number == '91491' and route == 'wr'):
            continue
        calls = stops(raw[t['trip_id']], mapping)
        if route == 'cr':
            calls = [['DR' if c == 'DDR' else c, a, d] for c, a, d in calls]
        branches[number].append(
            [route, days[t['service_id']], calls, int(' AC' in t['trip_short_name'])]
        )

    western = json.loads(Path('feeds/western.json').read_text())
    for number, items in branches.items():
        route, mask, _, ac = items[0]
        calls = join([row[2] for row in items])
        if route == 'wr' and number not in western and not number.startswith('93'):
            continue
        if not add(number, route, mask, calls, ac):
            print('Review split', number, route, [t[2][0] for t in items])

    for num, (timetable, cars, remark, page) in western.items():
        if len(timetable) < 2:
            continue
        if num in ('90534', '90280'):
            # Two transposed digits in the published table break chronology.
            index = next(
                i
                for i, s in enumerate(timetable)
                if i and (s[1] <= timetable[i - 1][2] or s[1] - timetable[i - 1][2] > 40)
            )
            if num == '90280':
                index -= 1
            a, b = timetable[index - 1][2], timetable[index + 1][1]
            timetable[index][1:] = [round((a + b) / 2)] * 2
        mask = (
            126 if 'NOTON' in remark or 'NOTSUN' in remark else 1 if remark == 'ONSUNONLY' else 127
        )
        ac = 2 if 'NONAC' in remark else int('AIRCONDITION' in remark)
        # The pocket table stops at Virar, so retain the Dahanu branch.
        prev = trains.get(num)
        if prev and num.startswith('93'):
            other = prev[4]
            if 'VR' in [x[0] for x in other] and 'DRD' in (other[0][0], other[-1][0]):
                split = next(i for i, s in enumerate(other) if s[0] == 'VR')
                if other[-1][0] == 'DRD' and timetable[-1][0] == 'VR':
                    timetable = join([timetable, other[split:]]) or other
                elif other[0][0] == 'DRD' and timetable[0][0] == 'VR':
                    timetable = join([other[: split + 1], timetable]) or other
        if not add(num, 'wr', mask, timetable, ac, cars, True):
            print('Review WR', num)

    days, places, trips, raw = source('tamil-nadu')
    mapping = {slug: row['stop_code'] for slug, row in places.items()}
    for t in trips:
        n = t['route_id']
        if n in trains:
            continue
        calls = stops(raw[t['trip_id']], mapping)
        if calls:
            add(n, 'sr', days[t['service_id']], calls)
    data.update(trains=sorted(trains.values(), key=lambda t: t[0]), suburban=notes, gtfs=stations)
    print('Merged', len(trains), 'new', agency, 'regional schedules', len(notes))
    (folder / 'schedules.json').write_text(json.dumps(data, separators=(',', ':')))


if __name__ == '__main__':
    merge(Path(sys.argv[1]))
