"""Measure travel time from paired reports on the same dated journey.

Usage: python3 scripts/run_times.py build
Use the same dated archive selection as timetable.py. Do not derive these
intervals by subtracting independently aggregated delay estimates.
"""

import json
from pathlib import Path
import sys
import duckdb


def generate(files, folder):
    db = duckdb.connect()
    db.execute("set timezone='Asia/Kolkata'")
    result = db.execute(
        """
        with departures as (
            select train_number n, station_code a, lead(station_code) over w b,
               actual_departure d, lead(actual_arrival) over w e,
               departure_reported and lead(arrival_reported) over w measured,
               scheduled_departure booked,
               lead(case when scheduled_arrival>scheduled_departure and
                           hour(scheduled_arrival)=23 and hour(scheduled_departure)=0
                    then scheduled_arrival-interval 1 day else scheduled_arrival end) over w due
            from read_parquet(?) where status='completed'
            window w as (partition by train_number,start_date order by seq)
        ), spans as (
            select n,a,b,(epoch(e)-epoch(d))/60 travel_mins,
                 (epoch(due)-epoch(booked))/60 expected
            from departures where measured and d<e and a<>b
        )
        select n,a,b,median(travel_mins),quantile_cont(travel_mins,.20),count(*)
        from spans where travel_mins>0 and travel_mins<=greatest(180,expected*3)
        group by n,a,b having count(*)>=4""",
        [files],
    ).fetchall()
    intervals = {}
    for train, a, b, med, fast, count in result:
        intervals.setdefault(train, {})[a + '-' + b] = [round(med, 1), round(fast, 1), count]
    folder.mkdir(exist_ok=True, parents=True)
    (folder / 'intervals.json').write_text(json.dumps(intervals, separators=(',', ':')))
    print('Paired reports for', len(result), 'sections across', len(intervals), 'trains')
    db.close()


if __name__ == '__main__':
    generate([str(p) for p in sorted(Path('history').glob('*.parquet'))[-35:]], Path(sys.argv[1]))
