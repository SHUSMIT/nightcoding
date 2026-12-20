"""Fit stops onto passenger rail lines and pack a reversible shared path graph."""

from collections import Counter, defaultdict
from heapq import heappop, heappush
import json
import math
from pathlib import Path
import pickle
import sys

import networkx as nx
from scipy.spatial import cKDTree
from shapely import STRtree, box, linestrings
from shapely.geometry import LineString


def length(p, q):
    return 111.195 * math.hypot(
        (p[0] - q[0]) * math.cos((p[1] + q[1]) * math.pi / 360), p[1] - q[1]
    )


def projection(p, a, b):
    c = math.cos(p[1] * math.pi / 180)
    dx, dy = c * (b[0] - a[0]), b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * c * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy or 1)))
    return t, (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def encode(pts):
    x = y = 0
    result = []
    for lon, lat in pts:
        u, v = round(lon * 100000), round(lat * 100000)
        if x == u and y == v:
            continue
        for delta in (u - x, v - y):
            val = delta * 2 if delta >= 0 else -delta * 2 - 1
            while val >= 32:
                result.append(chr(63 + (32 | (val & 31))))
                val >>= 5
            result.append(chr(63 + val))
        x, y = u, v
    return ''.join(result)


def nearby_segments(ways, coords):
    # A station yard can contain dozens of vertices on sidings and none
    # on a straight passenger line. At Katra that line spans about 900 m.
    # Index the extent of each segment, then project onto the actual line.
    parts = [
        (index, j, a, b)
        for index, (ids, _, _) in enumerate(ways)
        for j, (a, b) in enumerate(zip(ids, ids[1:]))
        if a in coords and b in coords and a != b
    ]
    tree = STRtree(linestrings([(coords[a], coords[b]) for _, _, a, b in parts]))

    def near(p, km):
        x, y = p[:2]
        dy = km / 111.195
        dx = dy / math.cos(math.radians(y))
        return (parts[k] for k in sorted(tree.query(box(x - dx, y - dy, x + dx, y + dy))))

    return near


def anchor(stations, ways, refs, coords):
    near = nearby_segments(ways, coords)
    inserts = defaultdict(list)
    pins = {}
    far = []
    extra = -len(stations)
    for serial, (code, place) in enumerate(stations.items(), 1):
        best = math.inf
        for radius in (0.21, 1.11):
            for index, start, u, v in near(place, radius):
                t, xy = projection(place, coords[u], coords[v])
                d = length(place, xy)
                if d > 1.1:
                    continue
                score = d + (ways[index][1] - 1) * 0.063
                if score < best:
                    best, choice = score, (u, v, index, start, t, xy, d)
            if best <= radius:
                break
        if best == math.inf:
            continue
        u, v, index, start, t, xy, d = choice
        if d > 0.4:
            far.append((code, round(d, 2)))
        if length(xy, coords[u]) < 0.003:
            node = u
        elif length(xy, coords[v]) < 0.003:
            node = v
        else:
            node = -serial
            inserts[index].append((start, t, node))
            coords[node] = xy
        refs[node] += 3
        pins[code] = node
        # Stations frequently sit on multiple parallel pairs of running lines.
        # Project the platform centre onto each one before simplifying: there
        # need not be an OSM vertex on the adjacent line at the same chainage.
        for other, j, a, b in near(coords[node], 0.083):
            if (other, j) == (index, start) or ways[other][1] > 1.4:
                continue
            along, pt = projection(coords[node], coords[a], coords[b])
            if length(coords[node], pt) > 0.082:
                continue
            if length(pt, coords[a]) < 0.003:
                refs[a] += 1
            elif length(pt, coords[b]) < 0.003:
                refs[b] += 1
            elif 0 < along < 1:
                extra -= 1
                inserts[other].append((j, along, extra))
                coords[extra] = pt
                refs[extra] += 2
    for index, items in inserts.items():
        for j, t, n in sorted(items, reverse=True):
            ways[index][0].insert(j + 1, n)
    print('Anchors', len(pins), 'far', len(far), sorted(far, key=lambda x: -x[1])[:20], flush=True)
    return pins


def network(ways, refs, coords, pins):
    g = nx.Graph()
    for ids, cost, flags in ways:
        start = 0
        for i, n in enumerate(ids):
            if i and refs[n] > 1:
                part = ids[start : i + 1]
                start = i
                if part[0] == n or any(k not in coords for k in part):
                    continue
                pts = [coords[k] for k in part]
                distance = sum(length(p, q) for p, q in zip(pts, pts[1:]))
                if g.has_edge(part[0], n) and g[part[0]][n]['weight'] <= distance * cost:
                    continue
                if len(pts) > 2:
                    pts = list(LineString(pts).simplify(0.000027).coords)
                g.add_edge(
                    part[0], n, weight=distance * cost, start=part[0], points=pts, flags=flags
                )
    around = list(g)
    junction = cKDTree([coords[n] for n in around])
    ends = [n for n in around if g.degree(n) == 1]

    def bridge(n, radius, penalty):
        for j in junction.query_ball_point(coords[n], radius / 92):
            m = around[j]
            if n == m or g.has_edge(n, m):
                continue
            dist = length(coords[n], coords[m])
            if dist <= radius:
                g.add_edge(
                    n,
                    m,
                    weight=dist + penalty,
                    start=n,
                    points=[coords[n], coords[m]],
                    flags=0,
                    connector=True,
                )

    # Reconnect close rail endpoints with a penalty. Switching parallel tracks
    # is allowed at platform/crossover distances, not across city blocks.
    for n in ends:
        bridge(n, 0.062, 0.18)
    for n in pins.values():
        if n in g:
            bridge(n, 0.085, 0.085)
    # Retain a spatial index for station-specific platform searches. These
    # candidates must never connect unrelated lines on a through journey.
    g.graph['junction'] = junction, around
    print('Graph', len(g), g.number_of_edges(), flush=True)
    return g


def points_from(edge, node):
    return edge['points'] if edge['start'] == node else edge['points'][::-1]


def sharp_turn(g, a, b, c, src, dst):
    # At a points junction the two diverging arms can be very close.
    # A node-only shortest path can run up one and back down the other.
    # A station-to-platform connector is resolved separately below.
    left, right = g[b][a], g[b][c]
    if left.get('connector') and right.get('connector'):
        return True
    if (a == src and left.get('connector')) or (c == dst and right.get('connector')):
        return False

    def direction(edge):
        pts = edge['points']
        p, q = (pts[0], pts[1]) if edge['start'] == b else (pts[-1], pts[-2])
        return (q[0] - p[0]) * math.cos(math.radians(p[1])), q[1] - p[1]

    x, y = direction(left)
    u, v = direction(right)
    # Two platform projections sometimes coincide before rounding. A
    # zero-length edge cannot certify a change of direction at a join.
    if max(abs(x), abs(y)) < 1e-6 or max(abs(u), abs(v)) < 1e-6:
        return bool(left.get('connector') or right.get('connector'))
    # Vectors point outwards. Require at least 120 degrees between them.
    return x * u + y * v > -0.5 * math.hypot(x, y) * math.hypot(u, v)


def through_path(g, path, heuristic):
    """Prefer a nearby continuous alignment if the shortest route doubles back.

    Track the incoming edge as well as the current node. Try this more
    expensive search only on suspect paths. Avoid a major detour to fix a
    mapping gap, and retain actual switchbacks if no through route exists.
    """
    src, dst = path[0], path[-1]
    if not any(sharp_turn(g, a, b, c, src, dst) for a, b, c in zip(path, path[1:], path[2:])):
        return path
    weight = sum(g[a][b]['weight'] for a, b in zip(path, path[1:]))
    limit = weight + min(5, 1.5 + 0.19 * weight)
    queue = [(0, 0, src, src)]
    costs = {(src, src): 0}
    parent = {}
    while queue:
        _, cost, a, b = heappop(queue)
        if cost > costs[a, b]:
            continue
        if b == dst:
            result = [b]
            while b != src:
                result.append(a)
                a, b = parent[a, b], a
            return result[::-1] if len(set(result)) == len(result) else path
        for c, edge in g[b].items():
            if c == a or c == src:
                continue
            nex = cost + edge['weight']
            if nex >= costs.get((b, c), math.inf):
                continue
            estimate = nex + heuristic(c, dst)
            if estimate > limit or (b != src and sharp_turn(g, a, b, c, src, dst)):
                continue
            costs[b, c] = nex
            parent[b, c] = a
            heappush(queue, (estimate, nex, b, c))
    return path


def approach(parts, pin, limit):
    # A station has one map pin, often between different running lines.
    # Ease the small lateral offset into the chosen railway instead of
    # drawing a right angle across the platforms. Keep the original tags.
    origin = parts[0][0][0]
    # An aligned platform may simply end a little short of the pin.
    # Extend it without shifting the curves beyond the station.
    if length(pin, origin) > 0.02 and len(parts[0][0]) > 1:
        following = parts[0][0][1]
        a, b, c = length(pin, origin), length(origin, following), length(pin, following)
        if b > 0.001 and c * c - a * a - b * b > 2 * 0.98 * a * b:
            parts.insert(0, ([pin, origin], parts[0][1] & 12))
            return
    span = min(limit, max(0.08, 6 * length(pin, origin)))
    if span <= 0:
        return
    x, y = pin[0] - origin[0], pin[1] - origin[1]
    distance = 0
    start = pin
    for i, (points, flags) in enumerate(parts):
        result = [start]
        for p, q in zip(points, points[1:]):
            d = length(p, q)
            end = min(d, max(0, span - distance))
            steps = math.ceil(end / (span / 5))
            for j in range(1, steps + 1):
                at = end * j / steps
                t = (distance + at) / span
                w = (1 - t) ** 2 * (1 + 2 * t)
                result.append(
                    (p[0] + (q[0] - p[0]) * at / d + w * x, p[1] + (q[1] - p[1]) * at / d + w * y)
                )
            if end < d:
                result.append(q)
            distance += d
        parts[i] = result, flags
        start = result[-1]
        if distance >= span:
            break


def aligned_parts(g, path):
    edges = [(g[a][b], a) for a, b in zip(path, path[1:])]
    parts = [(points_from(edge, node), edge['flags']) for edge, node in edges]
    incoming = edges[0][0].get('connector')
    outgoing = edges[-1][0].get('connector')
    if not (incoming or outgoing) or len(parts) <= bool(incoming) + bool(outgoing):
        return parts
    first, last = parts[0][0][0], parts[-1][0][-1]
    if incoming:
        parts.pop(0)
    if outgoing:
        parts.pop()
    total = sum(length(p, q) for pts, _ in parts for p, q in zip(pts, pts[1:]))
    if incoming:
        approach(parts, first, total * 0.45)
    if outgoing:
        parts = [(pts[::-1], f) for pts, f in reversed(parts)]
        approach(parts, last, total * 0.45)
        parts = [(pts[::-1], f) for pts, f in reversed(parts)]
    return parts


def fit_route(g, path, cost, coords):
    # Try a wider set of platforms only at the end whose approach doubles
    # back. Separate platform groups such as Sealdah South can be more than
    # 200 m apart. These edges exist solely during this one endpoint search.
    smooth = through_path(g, path, cost)
    if smooth is not path:
        return aligned_parts(g, smooth), True
    a, b = path[0], path[-1]
    turns = [j for i, j, k in zip(path, path[1:], path[2:]) if sharp_turn(g, i, j, k, a, b)]
    if not turns:
        return aligned_parts(g, path), False
    tree, nodes = g.graph['junction']
    added = []
    try:
        for src in (a, b):
            if min(cost(src, j) for j in turns) > 2:
                continue
            for i in tree.query_ball_point(coords[src], 0.265 / 88):
                node = nodes[i]
                d = cost(src, node)
                if node in (a, b) or not 0.085 < d <= 0.265 or g.has_edge(src, node):
                    continue
                g.add_edge(
                    src,
                    node,
                    weight=0.34 + 3 * d,
                    start=src,
                    points=[coords[src], coords[node]],
                    flags=0,
                    connector=True,
                )
                added.append((src, node))
        result = through_path(g, path, cost)
        return aligned_parts(g, result), result is not path
    finally:
        g.remove_edges_from(added)


def routes(folder):
    ways, refs, coords, _ = pickle.load(open('rail-cache.pickle', 'rb'))
    stations = json.loads((folder / 'stations.json').read_text())
    trains = json.loads((folder / 'schedules.json').read_text())['trains']
    pins = anchor(stations, ways, refs, coords)
    g = network(ways, refs, coords, pins)
    components = {n: i for i, cc in enumerate(nx.connected_components(g)) for n in cc}

    def cost(u, v):
        return length(coords[u], coords[v])

    pairs = Counter()
    for t in trains:
        codes = [s[0] for s in t[4] if s[0] in stations]
        pairs.update(tuple(sorted(pair)) for pair in zip(codes, codes[1:]))
    boxes = {}
    lines, flags, paths, misses, edges, lengths = [], [], {}, {}, {}, {}
    revised = []
    for (a, b), count in pairs.most_common():
        if (a, b) in (('BHUN', 'DERN'), ('ACLN', 'BHUN')):
            continue
        u, v = pins.get(a), pins.get(b)
        key = a + '-' + b
        if u not in g or v not in g or u == v or components[u] != components[v]:
            misses[key] = [count, 'unconnected']
            continue
        path = nx.astar_path(g, u, v, heuristic=cost)
        parts, changed = fit_route(g, path, cost, coords)
        if changed:
            revised.append(key)
        distance = sum(length(p, q) for pts, _ in parts for p, q in zip(pts, pts[1:]))
        # Mountain passes, loops and river bridges can make a genuine rail
        # journey much longer than the straight line between adjacent stops.
        winding = {
            'JAT-SVDK',
            'BBMN-SVDK',
            'SGDN-SMBR',
            'RGDA-TKRI',
            'SPRD-TKRI',
            'BDVR-CMDP',
            'KPG-SNSI',
        }
        if distance > cost(u, v) * 2.05 + 4 and not (
            key in winding and distance < cost(u, v) * 3.5
        ):
            misses[key] = [count, round(distance, 2), round(cost(u, v), 2)]
            continue
        route = []
        for pts, mask in parts:
            forward = pts[0] < pts[-1]
            edge = (tuple(pts if forward else pts[::-1]), mask)
            if edge not in edges:
                lines.append(encode(edge[0]))
                flags.append(mask)
                edges[edge] = len(lines)
            route.append(edges[edge] * (1 if forward else -1))
        xx, yy = zip(*(xy for pts, _ in parts for xy in pts))
        boxes[key] = [
            math.floor(min(xx) * 100),
            math.floor(min(yy) * 100),
            math.ceil(max(xx) * 100),
            math.ceil(max(yy) * 100),
        ]
        paths[key] = route
        lengths[key] = round(distance, 4)
    print('Through alignments', len(revised), revised[:8])
    print(
        'Paths',
        len(paths),
        len(pairs),
        'unmatched segments',
        sum(v[0] for v in misses.values()),
        sum(pairs.values()),
        list(misses.items())[:12],
    )
    for c, n in pins.items():
        stations[c][:2] = [round(v, 5) for v in coords[n]]
    if all(c in stations for c in ('BHUN', 'DERN', 'ACLN')):
        from freight import freight_paths

        for key, pts in freight_paths('references/Dedicated.parquet', stations).items():
            xx, yy = zip(*pts)
            boxes[key] = [
                math.floor(min(xx) * 100),
                math.floor(min(yy) * 100),
                math.ceil(max(xx) * 100),
                math.ceil(max(yy) * 100),
            ]
            lines.append(encode(pts))
            flags.append(16)
            paths[key] = [len(lines)]
            lengths[key] = round(sum(length(p, q) for p, q in zip(pts, pts[1:])), 4)
            print('Western DFC', key, lengths[key])
    # Recently commissioned branches can have a mapped construction line
    # before OSM is re-tagged for normal service. Keep that distinction in
    # the UI and replace the provisional paths on the next confirmed match.
    branches = json.loads(Path(__file__).with_name('branch-links.json').read_text())
    for key, interior in branches['links'].items():
        if key in paths or key not in misses:
            continue
        a, b = key.split('-')
        pts = [stations[a][:2], *interior, stations[b][:2]]
        xx, yy = zip(*pts)
        lines.append(encode(pts))
        flags.append(32)
        paths[key] = [len(lines)]
        boxes[key] = [
            math.floor(min(xx) * 100),
            math.floor(min(yy) * 100),
            math.ceil(max(xx) * 100),
            math.ceil(max(yy) * 100),
        ]
        lengths[key] = round(sum(length(p, q) for p, q in zip(pts, pts[1:])), 4)
    output = dict(
        rails=dict(routes=paths, lines=lines, flags=flags, boxes=boxes),
        distances=lengths,
        gaps=misses,
        matched=stations,
    )
    for name, content in output.items():
        (folder / f'{name}.json').write_text(
            json.dumps(content, separators=(',', ':'), ensure_ascii=False)
        )


if __name__ == '__main__':
    routes(Path(sys.argv[1]))
