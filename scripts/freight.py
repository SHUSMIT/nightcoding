"""Keep the rapid parcel pair on the dedicated line, separate from passenger routing."""

import duckdb
import networkx as nx
import numpy as np
import shapely
from scipy.spatial import cKDTree


def freight_paths(path, points):
    geom = duckdb.sql(f"select geometry from '{path}' where name like 'West%'").fetchone()[0]
    segments = shapely.get_parts(shapely.force_2d(shapely.from_wkb(geom)))
    coords, ix = shapely.get_coordinates(segments, return_index=True)
    xy, index = np.unique(np.round(coords, 5), axis=0, return_inverse=True)
    g = nx.Graph()
    pairs = np.stack([index[1:], index[:-1]], axis=-1)[ix[1:] == ix[:-1]]
    g.add_edges_from(pairs)
    tree = cKDTree(xy)
    for n in [n for n in g if g.degree[n] == 1]:
        for i in tree.query_ball_point(xy[n], 0.00013):
            if i != n:
                g.add_edge(n, i)
    # These are approximate station centres on the freight tracks.
    pins = {code: tree.query(points[code][:2])[1] for code in ['DERN', 'BHUN', 'ACLN']}
    for c, i in pins.items():
        points[c][:2] = xy[i].tolist()
    for a, b in g.edges:
        g[a][b]['weight'] = float(np.hypot((xy[a][0] - xy[b][0]) * 0.9, xy[a][1] - xy[b][1]))
    routes = {}
    for a, b in [('BHUN', 'DERN'), ('ACLN', 'BHUN')]:
        nodes = nx.shortest_path(g, pins[a], pins[b], weight='weight')
        routes[a + '-' + b] = list(shapely.LineString(xy[nodes]).simplify(0.00003).coords)
    return routes
