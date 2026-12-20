"""Replay later NTES files against the installed map, without querying any live API."""

import argparse
from pathlib import Path
import subprocess
import tempfile

import duckdb


def export_events(files, output):
    with duckdb.connect() as db:
        db.execute("set timezone='Asia/Kolkata'")
        db.execute(
            """create temp table calls as select
                train_number num, start_date d, status, seq, station_code code,
                date_diff('minute',d::timestamp,scheduled_arrival::timestamp) a,
                date_diff('minute',d::timestamp,scheduled_departure::timestamp) b,
                if(arrival_reported, date_diff('minute',d::timestamp,actual_arrival::timestamp), null) x,
                if(departure_reported, date_diff('minute',d::timestamp,actual_departure::timestamp), null) y
            from read_parquet(?) where status='completed'""",
            [files],
        )
        if db.execute('select count(*) != count(distinct(num,d,seq)) from calls').fetchone()[0]:
            raise ValueError('Duplicate station events. Check for overlapping input files.')
        db.execute(
            """copy (
                select num, d, list(json_array(code,a,b,x,y) order by seq) calls
                from calls group by num,d order by d,num
            ) to ? (format json)""",
            [str(output)],
        )


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('files', nargs='+', help='Daily archive Parquet files')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as work:
        events = Path(work) / 'events.jsonl'
        export_events(args.files, events)
        subprocess.run(['node', Path(__file__).with_suffix('.mjs'), events], check=True)
