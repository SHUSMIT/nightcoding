"""Build a seven-day, station-by-station comparison from the NTES archive.

Files are partitioned by journey completion. Allow two extra days for overnight
runs. Group by the scheduled day at each stop in IST, never by the file date.
The historical reference ends before the first displayed day.
"""

from collections import defaultdict
from datetime import date, timedelta
import gzip
import json
from pathlib import Path
import sys

DAYS = 7
LAG = 2
MIN_HISTORY = 3


def comparison(db, trains, first, through):
    last = through - timedelta(days=LAG)
    dates = [last - timedelta(days=i) for i in reversed(range(DAYS))]
    if dates[0] - first < timedelta(days=21):
        raise ValueError('Need at least three weeks of earlier arrival reports')

    # The same station can occur twice on a service. Use scheduled minutes from
    # the train's origin day to distinguish both calls and match the weekday.
    rows = [(num, code, minute) for num, stops, _ in trains for code, minute, _ in stops[1:]]
    numbers, codes, minutes = zip(*rows)
    db.execute(
        'create temp table calls as select unnest(?) num, unnest(?) code, unnest(?) due',
        [numbers, codes, minutes],
    )
    # Each reported event matches at most one timetable call and vice versa.
    # No arrival on a cancelled service and no inference from a departure.
    db.execute("""
        create temp table matched as
        with linked as (
            select r.num,r.code,c.due,r.d,r.seq,r.a,r.status,r.arr,
                r.d + (c.due // 1440)::int service_day
            from raw r join calls c using (num,code)
            where r.seq>1 and abs(r.a-c.due)<=10
            qualify row_number() over (
                partition by r.num,r.d,r.seq order by abs(r.a-c.due),c.due
            )=1
        )
        select num,code,due,service_day,status='cancelled' cancelled,
            case when status!='cancelled' and arr between -180 and 2880 then arr end delay
        from linked
        qualify row_number() over (
            partition by num,d,code,due order by abs(a-due),seq
        )=1
    """)
    reference = {
        (num, code, due): [count, late]
        for num, code, due, count, late in db.execute(
            """select num,code,due,count(delay),countif(delay>15)
            from matched where service_day>=? and service_day<?
            group by 1,2,3 having count(delay)>=?""",
            [first, dates[0], MIN_HISTORY],
        ).fetchall()
    }
    outcomes = {
        (num, code, due, day): (cancelled, delay)
        for num, code, due, day, cancelled, delay in db.execute(
            'select * from matched where service_day between ? and ?', [dates[0], last]
        ).fetchall()
    }
    # One entry per scheduled day. The seventh value sums the expected number
    # late over exactly the same services as the sixth value (actual late).
    boards = defaultdict(lambda: [[0] * 7 for _ in dates])
    examples = defaultdict(list)
    profiles = {}
    for num, stops, mask in trains:
        profiles[num] = [None]
        for code, due, _ in stops[1:]:
            profile = reference.get((num, code, due))
            profiles[num].append(profile)
            for index, day in enumerate(dates):
                origin = day - timedelta(days=due // 1440)
                if not mask & (1 << ((origin.weekday() + 1) % 7)):
                    continue
                row = boards[code][index]
                row[0] += 1
                cancelled, delay = outcomes.get((num, code, due, day), (False, None))
                if cancelled:
                    row[1] += 1
                    continue
                if delay is None:
                    continue
                row[2] += 1
                row[3] += delay > 15
                if not profile:
                    continue
                row[4] += 1
                row[5] += delay > 15
                row[6] += profile[1] / profile[0]
                if delay > 15:
                    examples[code, index].append([num, due, int(delay)])
    for code, week in boards.items():
        for i, row in enumerate(week):
            row[6] = round(row[6], 3)
            if row[4] >= 10 and row[5]:
                row.append(sorted(examples[code, i], key=lambda trip: (-trip[2], trip[0]))[:3])
    return dict(
        dates=list(map(str, dates)),
        fromDate=str(first),
        throughDate=str(dates[0] - timedelta(days=1)),
        sourceDate=str(through),
        stations=boards,
        profiles=profiles,
    )


def build(folder, output):
    from pack import motion_class
    from timetable import source

    files = sorted(folder.glob('????-??-??.parquet'))[-35:]
    days = [date.fromisoformat(p.stem) for p in files]
    if len(days) != 35 or days[-1] - days[0] != timedelta(days=34):
        raise ValueError('Expected 35 consecutive archive dates')
    network = json.loads(gzip.decompress((output / 'services.bin').read_bytes()))
    eligible = [
        (num, stops, mask)
        for num, title, cat, mask, stops, _, *regional in network['trains']
        if not regional and motion_class(cat, title) not in ('SUB', 'EMU', 'PEXP')
    ]
    with source([str(p) for p in files]) as db:
        data = comparison(db, eligible, days[0], days[-1])
    data['timetable'] = network['asof']
    raw = json.dumps(data, separators=(',', ':'), sort_keys=True).encode()
    payload = gzip.compress(raw, compresslevel=9, mtime=0)
    (output / 'station-delays.bin').write_bytes(payload)
    print(
        len(data['stations']), 'station archives through', data['dates'][-1], len(payload), 'bytes'
    )


if __name__ == '__main__':
    build(Path(sys.argv[1]), Path(sys.argv[2]))
