"""Check station name corrections independently of the national data refresh."""

import json
import unittest
from pathlib import Path

from scripts.stations import descriptors


class StationNames(unittest.TestCase):
    def test_label_file(self):
        def unique(pairs):
            result = {}
            for key, value in pairs:
                self.assertNotIn(key, result, f'Duplicate station name key {key}')
                result[key] = value
            return result

        path = Path(__file__).parents[1] / 'scripts' / 'station-names.json'
        labels = json.loads(path.read_text(encoding='utf-8'), object_pairs_hook=unique)
        self.assertEqual(set(labels), {'english', 'localFallbacks'})
        for group, names in labels.items():
            for code, name in names.items():
                with self.subTest(code=code, group=group):
                    self.assertRegex(code, r'^[A-Z0-9]+$')
                    self.assertIsInstance(name, str)
                    self.assertTrue(name and name == name.strip())
                    self.assertNotRegex(name, r'[\x00-\x1f\x7f]')
                    if group == 'localFallbacks':
                        self.assertLess(len(name), 90)
                        self.assertEqual(descriptors(code, [], [], '', '')[0], name)

    def test_regional_source_precedes_fallback(self):
        tags = [{'name:bn': 'হাওড়া জংশন', 'name:hi': 'हावड़ा'}]
        name, role, _ = descriptors('HWH', [], tags, 'Howrah', 'West Bengal')
        self.assertEqual(name, 'হাওড়া জংশন')
        self.assertEqual(role, 'T')
        tags[0]['name:bn'] = 'Howrah'
        self.assertEqual(descriptors('HWH', [], tags, 'Howrah', 'West Bengal')[0], 'হাওড়া')

    def test_station_roles_from_public_labels(self):
        self.assertEqual(descriptors('AAA', [], [], 'Example Junction', '')[1], 'J')
        self.assertEqual(descriptors('AAA', [], [{'railway': 'halt'}], 'Example', '')[1], 'H')
        self.assertEqual(descriptors('AAA', [], [], 'Example', '')[1], '')
