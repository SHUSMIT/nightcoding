"""The reference week and the rated week must be independent."""

from datetime import date, timedelta
import unittest

import duckdb

from scripts.station_delays import comparison


class StationDelays(unittest.TestCase):
    def setUp(self):
        self.db = duckdb.connect()
        self.addCleanup(self.db.close)
        self.db.execute(
            'create table raw (num varchar, code varchar, a integer, d date, seq integer, '
            'status varchar, arr integer)'
        )
        self.first = date(2026, 11, 12)
        self.through = self.first + timedelta(days=34)
        self.first_display = self.through - timedelta(days=8)

    def add(self, code, minute, day, seq, delay, status='completed'):
        self.db.execute(
            "insert into raw values ('12121',?,?,?,?,?,?)", [code, minute, day, seq, status, delay]
        )

    def test_midnight_repeated_stop_and_archived_outcomes(self):
        stops = [('A', 1200, 1200), ('B', 1380, 1382), ('B', 1450, 1452), ('C', 1560, 1560)]
        for i, late in enumerate([0, 15, 16]):
            self.add('B', 1380, self.first + timedelta(days=i), 2, late)
            self.add('B', 1450, self.first + timedelta(days=i), 3, 20)
        d = self.first_display
        self.add('B', 1450, d - timedelta(days=1), 3, 0)
        self.add('B', 1380, d, 2, 19)
        self.add('B', 1380, d, 2, 19)
        self.add('B', 1450, d, 3, 48, 'cancelled')
        self.add('B', 1380, d + timedelta(days=1), 2, None)
        self.add('C', 1560, d, 4, 120)
        self.add('C', 1571, d + timedelta(days=1), 4, 600)
        self.add('C', 1560, d + timedelta(days=2), 4, -1000)
        self.add('C', 1560, d + timedelta(days=3), 1, 120)
        result = comparison(self.db, [('12121', stops, 127)], self.first, self.through)
        self.assertNotIn('A', result['stations'])
        self.assertEqual(result['dates'][0], d.isoformat())
        self.assertEqual(result['profiles']['12121'], [None, [3, 1], [3, 3], None])
        self.assertEqual(result['stations']['B'][0], [2, 0, 2, 1, 2, 1, 1.333])
        self.assertEqual(result['stations']['B'][1], [2, 1, 0, 0, 0, 0, 0])
        self.assertEqual(result['stations']['C'][1], [1, 0, 1, 1, 0, 0, 0])
        for i in [2, 3, 4]:
            self.assertEqual(result['stations']['C'][i], [1, 0, 0, 0, 0, 0, 0])

    def test_train_calendar_uses_origin_day(self):
        d = self.first_display
        self.add('B', 1450, d, 2, 28)
        mask = 1 << ((d.weekday() + 1) % 7)
        trains = [('12121', [('A', 1320, 1320), ('B', 1450, 1450)], mask)]
        week = comparison(self.db, trains, self.first, self.through)['stations']['B']
        self.assertEqual([row[0] for row in week], [0, 1, 0, 0, 0, 0, 0])
        self.assertEqual(week[1][2], 1)
