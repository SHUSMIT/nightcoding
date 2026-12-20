"""Extract passenger platforms and named public sights from a Geofabrik India PBF.
The intermediate file is local only. OSM data © OpenStreetMap contributors, ODbL 1.0.
"""

import argparse
from collections import Counter
import gzip
import json
from pathlib import Path
import osmium as osm

POIS = [
    ('tourism', 'attraction'),
    ('tourism', 'museum'),
    ('tourism', 'zoo'),
    ('tourism', 'theme_park'),
    ('leisure', 'stadium'),
    ('waterway', 'waterfall'),
    ('natural', 'peak'),
    ('man_made', 'lighthouse'),
    ('man_made', 'tower'),
    ('man_made', 'bridge'),
    ('man_made', 'water_tower'),
    ('building', 'cathedral'),
    ('building', 'temple'),
    ('building', 'mosque'),
    ('building', 'church'),
    ('natural', 'water'),
    ('waterway', 'river'),
    ('historic', 'monument'),
    ('historic', 'memorial'),
    ('historic', 'castle'),
    ('historic', 'ruins'),
    ('historic', 'fort'),
    ('historic', 'palace'),
    ('historic', 'archaeological_site'),
    ('historic', 'tomb'),
    ('historic', 'building'),
    ('amenity', 'place_of_worship'),
    ('man_made', 'watermill'),
    ('building', 'train_station'),
    ('waterway', 'dam'),
    ('building', 'stadium'),
    ('bridge', 'yes'),
]
INFRA = [
    ('railway', 'platform'),
    ('public_transport', 'platform'),
    ('building', 'train_station'),
    ('building', 'transportation'),
    ('railway', 'station'),
    ('building', 'roof'),
]
KEEP = {
    'name',
    'name:en',
    'wikidata',
    'wikipedia',
    'ele',
    'height',
    'building:levels',
    'bridge:name',
    'ref',
    'bridge:structure',
    'width',
    'area',
    'highway',
    'train',
    'station',
    'tower:type',
    'religion',
    'covered',
    *(k for k, _ in POIS),
    *(k for k, _ in INFRA),
}


def kind(tags):
    if (
        tags.get('access') in ('private', 'no')
        or tags.get('military')
        or tags.get('disused') == 'yes'
    ):
        return
    if tags.get('railway') == 'platform' or tags.get('public_transport') == 'platform':
        if (
            any(tags.get(k) == 'yes' for k in ('subway', 'bus', 'tram', 'light_rail'))
            or tags.get('highway') == 'bus_stop'
        ):
            return
        return 'platform'
    if tags.get('building') == 'roof':
        return 'canopy'
    if (
        tags.get('building') in ('train_station', 'transportation')
        or tags.get('railway') == 'station'
    ):
        return 'hall'
    if tags.get('bridge') == 'yes' and tags.get('highway') in ('footway', 'pedestrian'):
        return 'footway'
    if not any(k in tags for k in ('name:en', 'name', 'bridge:name')):
        return
    for k, v in POIS:
        if tags.get(k) == v:
            return v if k != 'bridge' else 'bridge'


def scan(source, scratch):
    wanted = set()
    ways = []
    summary = Counter()
    for w in osm.FileProcessor(str(source), osm.osm.WAY).with_filter(
        osm.filter.TagFilter(*POIS, *INFRA)
    ):
        family = kind(w.tags)
        if not family:
            continue
        nodes = tuple(n.ref for n in w.nodes)
        if len(nodes) < 2:
            continue
        # Retain the outline of platforms, roofs and major public buildings.
        # For regional names only the index and a geometry sample are needed.
        if len(nodes) > 240 and family != 'platform':
            nodes = nodes[:: max(1, len(nodes) // 120)]
        wanted.update(nodes)
        ways.append((family, w.id, {k: v for k, v in w.tags if k in KEEP}, nodes))
        summary[family] += 1
    print('ways', summary, 'locations', len(wanted), flush=True)
    xy = {
        n.id: (n.location.lon, n.location.lat)
        for n in osm.FileProcessor(str(source), osm.osm.NODE).with_filter(
            osm.filter.IdFilter(wanted)
        )
    }
    with gzip.open(scratch, 'wt', compresslevel=2) as dest:

        def write(row):
            dest.write(json.dumps(row, ensure_ascii=False, separators=(',', ':')) + '\n')

        for family, ref, tags, nodes in ways:
            if all(n in xy for n in nodes):
                write([family, ref, tags, [xy[n] for n in nodes]])
        for n in osm.FileProcessor(str(source), osm.osm.NODE).with_filter(
            osm.filter.TagFilter(*POIS)
        ):
            family = kind(n.tags)
            if family:
                write(
                    [
                        family,
                        -n.id,
                        {k: v for k, v in n.tags if k in KEEP},
                        [[n.location.lon, n.location.lat]],
                    ]
                )
                summary[family] += 1
    print('all', summary)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('scratch', type=Path)
    options = parser.parse_args()
    scan(options.source, options.scratch)
