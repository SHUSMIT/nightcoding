"""Turn recent daily NTES archives into a recurring service calendar.

Run in a scratch workspace using history/YYYY-MM-DD.parquet. The compact public
snapshot is created later, after map matching. See scripts/README.md.
"""

import collections
from datetime import date, timedelta
import json
from pathlib import Path
import sys
import duckdb


def calendar(evidence, last_day, end_offset, special):
    # Long trains may not yet appear in the day's archive. Only judge days we
    # can observe. Require repeat operation, not just a published timetable.
    reliable = last_day - timedelta(days=end_offset)
    started = [d for d, status in evidence if status == 'completed']
    if len(started) < (3 if special else 2) or max(started) < reliable - timedelta(days=8):
        return 0
    weekdays = collections.defaultdict(list)
    for d, status in sorted(evidence, reverse=True):
        if d <= reliable or status == 'completed':
            weekdays[(d.weekday() + 1) % 7].append((d, status))
    mask = 0
    for weekday, obs in weekdays.items():
        completed = [d for d, status in obs if status == 'completed']
        # Use the two most recent weeks to catch seasonal withdrawals.
        if not completed or max(completed) < reliable - timedelta(days=13):
            continue
        if len(obs) >= 2 and all(status == 'cancelled' for d, status in obs[:2]):
            continue
        if len(completed) >= (3 if special else 2):
            mask |= 1 << weekday
        elif not special and len(started) >= 4 and (reliable - min(started)).days < 8:
            mask |= 1 << weekday
    return mask


def midnight_calls(db):
    """Correct only reversals that fit the neighbouring stops on the same run.

    NTES sometimes assigns the departure date to both times at a midnight
    stop. The scheduled arrival is then one day late, and the reported delay
    is one day too small. Do not touch the two adjacent station calls.
    """
    return db.execute("""
        with neighbours as (
          select num, d, seq, status, a, b,
              lag(b) over w as prev, lead(a) over w as following
          from raw
          window w as (partition by num, d, status order by seq)
        )
        update raw as r
        set a=r.a-1440, arr=case when r.arr < -600 then r.arr+1440 else r.arr end
        from neighbours n
        where r.num=n.num and r.d=n.d and r.seq=n.seq and r.status=n.status
          and n.a>n.b and n.a>=1440 and n.a%1440>=1380 and n.b%1440<60
          and n.prev<=n.a-1440 and n.a-1440<=n.b and n.b<=n.following
          and n.b-(n.a-1440)<=90
        """).fetchone()[0]


def source(files):
    db = duckdb.connect()
    db.execute("set timezone='Asia/Kolkata'")
    db.execute(
        """create temp table raw as select
       train_number num, train_name as title, category cat, start_date d, status, seq, station_code code,
       date_diff('minute',start_date::timestamp,coalesce(scheduled_arrival,scheduled_departure)::timestamp)::int a,
       date_diff('minute',start_date::timestamp,coalesce(scheduled_departure,scheduled_arrival)::timestamp)::int b,
       if(arrival_reported,arrival_delay_min,null) arr, if(departure_reported,departure_delay_min,null) dep
       from read_parquet(?)""",
        [files],
    )
    print('Midnight calls reconciled:', midnight_calls(db))
    return db


def generate(files, out):
    db = source(files)
    db.execute("""create temp table runs as
        select num,d,status,min(a) s,max(b) e,min_by(code,seq) src,max_by(code,seq) dst,
        arg_max(cat,seq) cat, count(*) n from raw group by 1,2,3""")
    # A schedule on a completed day captures a complete route, incl. late night trips.
    db.execute("""create temp table latest as select * from runs
      where status='completed' and n>1 and s>=0 and s<1440 and e>s and e<6*1440
      qualify row_number() over(partition by num order by d desc)=1""")
    db.execute("""create temp table canonical as
      select r.num,r.title,r.cat,r.seq,r.code,r.a,r.b from raw r join latest l using(num,d)
      where r.a is not null and r.b is not null""")
    db.execute("""create temp table observed as
      select r.num,r.d,c.seq,r.arr,r.dep,c.a,c.b from raw r join canonical c using(num,seq,code)
      where r.status='completed' and abs(r.a-c.a)<=10 and abs(r.b-c.b)<=10""")
    last_day = date.fromisoformat(Path(files[-1]).stem)
    evidence = collections.defaultdict(list)
    for n, d, status in db.execute("""select r.num,r.d,r.status from runs r join latest l using(num)
        where r.src=l.src and r.dst=l.dst""").fetchall():
        evidence[n].append((d, status))
    masks = {}
    for n, cat, end in db.execute('select num,cat,e from latest').fetchall():
        mask = calendar(evidence[n], last_day, end // 1440, cat in ('TOD', 'TRST', 'PEXP'))
        if mask:
            masks[n] = mask
    stats = db.execute("""select num,seq,median(arr),count(arr),median(dep),count(dep),
        count(*) filter (where arr<=15),quantile_cont(arr,0.8) from observed group by 1,2""").fetchall()
    by_stop = {(n, seq): (a, x, b, y, p, z) for n, seq, a, x, b, y, p, z in stats}
    recent = collections.defaultdict(list)
    for n, d, arr in db.execute("""with final as (select num,max(seq) seq from canonical group by 1)
      select num,d,arr from observed join final using(num,seq) where arr is not null
      qualify row_number() over(partition by num order by d desc)<=10 order by num,d""").fetchall():
        recent[n].append([str(d), arr])
    records = {}
    for n, title, cat, seq, code, a, b in db.execute(
        'select * from canonical order by num,seq'
    ).fetchall():
        if n not in masks:
            continue
        r = records.setdefault(n, [n, title.strip(), cat, masks[n], [], []])
        if r[4] and code == r[4][-1][0]:
            r[4][-1][2] = max(r[4][-1][2], b)
            continue
        med_a, count_a, med_b, count_b, ontime, q80 = by_stop.get(
            (n, seq), (None, 0, None, 0, 0, None)
        )
        values = [
            round(med_a) if med_a is not None else None,
            count_a,
            round(med_b) if med_b is not None else None,
            count_b,
            ontime,
            round(q80) if q80 is not None else None,
        ]
        r[4].append([code, a, b])
        r[5].append(values)

    def valid(t):
        x = t[4]
        return (
            len(x) >= 2
            and 0 <= x[0][1] < 1440
            and x[-1][1] > x[0][2]
            and all(q[1] >= p[2] >= p[1] for p, q in zip(x, x[1:]))
        )

    trains = [t for t in records.values() if valid(t)]
    codes = {x[0] for t in trains for x in t[4]}
    out.mkdir(exist_ok=True, parents=True)
    data = dict(trains=trains, asof=str(last_day), since=Path(files[0]).stem, recent=recent)
    (out / 'schedules-base.json').write_text(json.dumps(data, separators=(',', ':')))
    print('Timetable', len(trains), 'trains,', len(codes), 'stations, archive through', last_day)
    print('Categories', collections.Counter(t[2] for t in trains))
    print('Projected starts a day', round(sum(bin(t[3]).count('1') for t in trains) / 7))
    db.close()


if __name__ == '__main__':
    generate([str(p) for p in sorted(Path('history').glob('*.parquet'))[-35:]], Path(sys.argv[1]))
