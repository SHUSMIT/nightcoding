"""Backtest the complete projection on comparable calls in an unseen week.

Run from the working data directory with 'python3 scripts/evaluate.py build'.
Uses dated observations for times, fixed alignment distances for geometry.
No downloads, reports or diagnostics from the held-out week enter the fit.
"""

import argparse
import csv
import json
from pathlib import Path


def score_calls(db, cutoff):
    """Compare the fitted clocks to reported events for later, enabled runs.

    An archive date is not a service date. A multi-day journey can be in a
    later file even though it left before the end of the training period.
    Keep forecasts on the original timetable if the test timetable changes.
    """
    db.execute(
        """
        create temp table scores as
        with report as (
            select num, cat, d, code, a, arr, lag(code) over w prev, lag(b) over w depart,
                lag(dep) over w prev_delay from raw where status='completed' and d > ?::date
                window w as (partition by num,d order by seq)
        )
        select cat, a+arr-arrival as actual_delay, aa as forecast_delay,
            a+arr-depart-prev_delay as observed, arrival-departure as booked,
            arrival+aa-departure-dd as predicted, km
        from report join fit using(num,code,prev)
        where arr is not null and abs(a-arrival)<=10 and abs(depart-departure)<=10
          and (mask & (1 << dayofweek(d)::int)) != 0
        """,
        [cutoff],
    )


def compare(folder, reuse=False):
    from timetable import source, generate
    from run_times import generate as intervals
    from pack import forecast, length, motion_class

    days = [str(p) for p in sorted(Path('history').glob('*.parquet'))[-35:]]
    if len(days) < 28:
        raise ValueError('Need at least three training weeks and one test week')
    training, testing = days[:-7], days[-7:]
    work = folder.parent / 'holdout'
    if not reuse:
        generate(training, work)
        intervals(training, work)
    timetable = json.loads((work / 'schedules-base.json').read_text())
    assert (timetable['since'], timetable['asof']) == (
        Path(training[0]).stem,
        Path(training[-1]).stem,
    )
    measured = json.loads((work / 'intervals.json').read_text())
    distances = json.loads((folder / 'distances.json').read_text())
    places = json.loads((folder / 'matched.json').read_text())
    # Import small rows through CSV rather than one SQL statement per call.
    with (work / 'forecasts.csv').open('w', newline='') as f:
        writer = csv.writer(f)
        for n, title, cat, mask, stops, stats in timetable['trains']:
            if not all(c in places for c, _, _ in stops):
                continue
            pairs = [(s[0], e[0]) for s, e in zip(stops, stops[1:])]
            legs = [
                distances.get('-'.join(sorted([a, b]))) or length(places[a], places[b])
                for a, b in pairs
            ]
            running = [measured.get(n, {}).get(a + '-' + b) for a, b in pairs]
            shifts = forecast(stops, stats, legs, motion_class(cat, title), running)
            for i, (code, a, b) in enumerate(stops):
                if i == 0:
                    continue
                j = i * 2
                writer.writerow(
                    [
                        n,
                        stops[i - 1][0],
                        code,
                        a,
                        stops[i - 1][2],
                        shifts[j] / 10,
                        shifts[j - 1] / 10,
                        legs[i - 1],
                        mask,
                    ]
                )
    db = source(testing)
    db.execute(
        """create temp table fit as select * from read_csv(
            ?,header=false, columns={'num':'VARCHAR','prev':'VARCHAR','code':'VARCHAR',
            'arrival':'INTEGER','departure':'INTEGER','aa':'DOUBLE','dd':'DOUBLE','km':'DOUBLE',
            'mask':'INTEGER'})""",
        [str(work / 'forecasts.csv')],
    )
    score_calls(db, timetable['asof'])
    for what, actual, predicted, baseline, constraint in [
        ('Arrival', 'actual_delay', 'forecast_delay', '0', 'true'),
        (
            'Running time',
            'observed',
            'predicted',
            'booked',
            'observed>0 and observed<=greatest(180,booked*3)',
        ),
    ]:
        print(
            what,
            'minutes | Calls | Median error | Mean error | P90 error | Within 5 min % (timetable then model)',
        )
        for row in db.execute(f"""
          with alerts as (select cat,abs({actual}-{baseline}) x,abs({actual}-{predicted}) y
                 from scores where {constraint})
          select coalesce(cat,'ALL'),count(*),round(median(x),2),round(median(y),2),
            round(avg(x),2),round(avg(y),2),
            round(quantile_cont(x,.9),2),round(quantile_cont(y,.9),2),
            round(avg((x<=5)::int)*100,2),round(avg((y<=5)::int)*100,2)
            from alerts group by rollup(cat) order by 2 desc
        """).fetchall():
            print(*row)
    db.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', type=Path, nargs='?', default=Path('build'))
    parser.add_argument(
        '--reuse', action='store_true', help='Use the matching local 28-day training set.'
    )
    args = parser.parse_args()
    compare(args.folder, args.reuse)
