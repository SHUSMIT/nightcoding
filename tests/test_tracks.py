"""Small route examples independent of the national map cache."""

from collections import Counter
import unittest

import networkx as nx
from scripts.tracks import aligned_parts, anchor, length, through_path


class AlignmentTests(unittest.TestCase):
    def test_long_running_line_among_many_siding_vertices(self):
        coords = {1: (74.995, 33), 2: (75.005, 33)}
        ways = [([1, 2], 1, 4)]
        # The station sign sits closer to a yard with many short tracks.
        for i in range(20):
            n = 3 + 2 * i
            lat = 33.0003 + i * 0.00001
            coords[n], coords[n + 1] = (74.9998, lat), (75.0002, lat)
            ways.append(([n, n + 1], 2.8, 0))
        pin = anchor({'A': [75, 33.0008]}, ways, Counter(), coords)['A']
        self.assertIn(pin, ways[0][0])
        self.assertAlmostEqual(coords[pin][1], 33)

    def test_search_remembers_the_direction_of_entry_to_a_switch(self):
        g = nx.Graph()
        xy = [(0, 0), (0.01, 0), (0.005, 0.0003), (0.004, 0.0001)]
        for a, b, w in [(0, 1, 1), (1, 2, 0.5), (0, 3, 1), (3, 2, 1)]:
            g.add_edge(a, b, points=[xy[a], xy[b]], start=a, weight=w)
        self.assertEqual(through_path(g, [0, 1, 2], lambda a, b: 0), [0, 3, 2])
        g.remove_edge(3, 2)
        self.assertEqual(through_path(g, [0, 1, 2], lambda a, b: 0), [0, 1, 2])

    def test_platform_offset_preserves_endpoints_alignment_and_original_flags(self):
        g = nx.Graph()
        xy = [(0, 0.00015), (0, 0), (0.01, 0), (0.01, 0.00008)]
        for a, b in [(0, 1), (1, 2), (2, 3)]:
            g.add_edge(
                a, b, start=a, points=[xy[a], xy[b]], connector=a != 1, flags=4 if a == 1 else 0
            )
        ((pts, flags),) = aligned_parts(g, [0, 1, 2, 3])
        self.assertEqual(flags, 4)
        self.assertEqual(pts[0], xy[0])
        self.assertEqual(pts[-1], xy[-1])
        self.assertTrue(all(a[0] < b[0] for a, b in zip(pts, pts[1:])))
        self.assertLess(sum(length(a, b) for a, b in zip(pts, pts[1:])), 1.12)
        self.assertEqual(g[1][2]['points'], xy[1:3])
