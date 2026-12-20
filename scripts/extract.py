"""Extract public passenger rail alignments, stations and names from a Geofabrik India PBF.
The working cache is local only. Never load pickle files from third parties.
"""

from collections import Counter
from pathlib import Path
import pickle
import sys
import osmium as osm


def station(obj):
    tags = obj.tags
    if tags.get('station') in ('subway', 'light_rail') or tags.get('subway') == 'yes':
        return None
    if tags.get('train') == 'no':
        return None
    keys = (
        'ref',
        'railway:ref',
        'ref:IR',
        'ref:ir',
        'ref:Indian_Railways',
        'name:en',
        'name',
        'name:hi',
        'name:kn',
        'name:ta',
        'name:mr',
        'name:bn',
        'name:te',
        'name:ml',
        'name:gu',
        'name:pa',
        'name:or',
        'name:as',
        'name:ur',
        'name:ks',
        'name:mni',
        'name:ne',
        'railway',
        'old_name',
        'alt_name',
    )
    return {k: tags[k] for k in keys if k in tags}


def extract(file):
    ways, areas, stations = [], {}, []
    refs = Counter()
    places = [('railway', 'station'), ('railway', 'halt')]
    ways_filter = osm.filter.TagFilter(('railway', 'rail'), ('railway', 'narrow_gauge'), *places)
    for w in osm.FileProcessor(file, osm.osm.WAY).with_filter(ways_filter):
        tags = w.tags
        if tags.get('railway') in ('station', 'halt'):
            if w.nodes and (info := station(w)):
                areas.setdefault(w.nodes[0].ref, []).append(info)
            continue
        if (
            tags.get('usage') in ('industrial', 'military', 'test')
            or tags.get('access') == 'private'
        ):
            continue
        ids = [n.ref for n in w.nodes]
        if len(ids) < 2:
            continue
        service = tags.get('service')
        priority = 1
        if service in ('siding', 'spur', 'yard'):
            priority = 2.8
        elif service == 'crossover':
            priority = 1.4
        if tags.get('passenger_lines') == '0' or tags.get('usage') == 'freight':
            priority = max(priority, 3)
        flags = int(tags.get('bridge', 'no') != 'no')
        flags |= 2 * int(tags.get('tunnel', 'no') != 'no')
        flags |= 4 * int(tags.get('electrified') in ('yes', 'contact_line'))
        flags |= 8 * int(
            tags.get('railway') == 'narrow_gauge' or tags.get('gauge') in ('762', '610', '1000')
        )
        ways.append((ids, priority, flags))
        refs.update(ids)
        refs[ids[0]] += 1
        refs[ids[-1]] += 1
    print('Rail nodes', len(refs), 'ways', len(ways), flush=True)
    coords = {}
    for n in osm.FileProcessor(file, osm.osm.NODE).with_filter(
        osm.filter.IdFilter([*refs, *areas])
    ):
        xy = (n.location.lon, n.location.lat)
        if n.id in refs:
            coords[n.id] = xy
        for info in areas.get(n.id, ()):
            stations.append((xy, info))
    for n in osm.FileProcessor(file, osm.osm.NODE).with_filter(osm.filter.TagFilter(*places)):
        if info := station(n):
            stations.append(((n.location.lon, n.location.lat), info))
    print('Coordinates', len(coords), 'stations', len(stations), flush=True)
    return ways, refs, coords, stations


if __name__ == '__main__':
    with Path('rail-cache.pickle').open('wb') as handle:
        pickle.dump(extract(sys.argv[1]), handle, protocol=5)
