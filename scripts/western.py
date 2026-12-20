"""Extract the Western Railway pocket schedules from the operator's UP/DN PDFs.

The layout changes between directions and page widths. Use the station names
as row guides and each train number as a column guide, reading glyphs within
that column so spaced-out times are retained. Reject incomplete page layouts.
"""

import json
from pathlib import Path
import re
import sys
from collections import Counter
import pdfplumber

CODES = 'CCG MEL CYR GTR BCL MX PL PBHD DDR MRU MM BA KHAR STC VLP ADH JOS RMAR GMN MDD KILE BVI DIC MIRA BYR NIG BSR NSP VR'.split()


def read(page, up):
    w = page.extract_words()
    start = next(t for t in w if t['text'] == 'STATIONS')['x0']
    rows = [t for t in w if abs(t['x0'] - start) < 4 and t['top'] > 95 and t['top'] < 545]
    rows = sorted(rows, key=lambda v: v['top'])
    cols = [t for t in w if re.match(r'^9[0-9]{4}[A-Z]?$', t['text']) and t['top'] < 78]
    if len(rows) != len(CODES):
        print('row issue', page.page_number, [(round(t['top']), t['text']) for t in rows])
        raise ValueError('Unexpected station rows')
    if not cols:
        raise ValueError('Missing service numbers')
    columns = [(t['x0'] + t['x1']) / 2 for t in cols]
    width = (
        min(right - left for left, right in zip(columns, columns[1:])) if len(columns) > 1 else 45
    )
    labels = CODES[::-1] if up else CODES
    for num, cx in zip(cols, columns):
        chars = [
            c
            for c in page.chars
            if abs((c['x0'] + c['x1']) / 2 - cx) < width * 0.50 and c['top'] > num['top'] + 8
        ]
        title = ''.join(c['text'] for c in chars if c['top'] < 95)
        count = re.search('12|15', title)
        if not count:
            continue
        stops = []
        meta = ''
        for row, code in zip(rows, labels):
            text = ''.join(c['text'] for c in chars if abs(c['top'] - row['top']) < 6.2).replace(
                ' ', ''
            )
            match = re.search(r'(\d?\d)[:.](\d\d)', text)
            if match:
                tm = 60 * int(match[1]) + int(match[2])
                if stops and stops[-1][1] - tm > 600:
                    tm += 1440
                stops.append([code, tm, tm])
            else:
                meta += text.upper()
        yield num['text'], [stops, int(count[0]), meta, page.page_number]


def parse(base):
    trains = {}
    for up, file in enumerate(['wrdn.pdf', 'wrup.pdf']):
        with pdfplumber.open(base / file) as f:
            for page in f.pages:
                for number, row in read(page, up):
                    if number in trains:
                        print('Repeated number', number)
                    trains[number] = row
                page.close()
    print('Found', len(trains), 'train columns', Counter(t[1] for t in trains.values()))
    print('Notes', Counter(t[2] for t in trains.values()).most_common(12))
    print(
        'Nonmonotone',
        [
            (n, i)
            for n, (stops, size, meta, i) in trains.items()
            if any(t[1] <= s[1] or t[1] - s[1] > 40 for s, t in zip(stops, stops[1:]))
        ][:20],
    )
    return trains


if __name__ == '__main__':
    Path(sys.argv[2]).write_text(json.dumps(parse(Path(sys.argv[1])), separators=(',', ':')))
