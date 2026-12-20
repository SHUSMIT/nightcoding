# Window views and geographic sources

**Release of 16 December 2026.** The 3D view is a reconstruction from several layers. Its value is in finding the right stretch of track and knowing which way to look. A real window can face a wall, another train or a platform roof. Vegetation, visibility, construction and the exact track allocated to the service can change.

[Try a window seat at Ludhiana](/?train=22440&view=3d&camera=window&light=day&sight=ghanta-ghar) or open [the opposite direction](/?train=22439&view=3d&camera=window&light=day&sight=ghanta-ghar). Select **About this view** for the data actually in use. The photo on the landmark card opens an archive image with its own caption, date where known, author and licence.

## What each layer contributes

| Layer | Use | Limits |
| --- | --- | --- |
| Timetable, running reports and rail geometry | A position along the route, direction, scheduled calls and places the train passes | A recent report can correct the timetable. Between reports the position and speed are modelled. A matched route is still an inference. |
| [Copernicus Sentinel-2 imagery](https://source.coop/tge-labs/sentinel-2-quarterly-cloudless-mosaics) | Land colours, fields, water and urban patterns on top of an elevation mesh | A 2025 mosaic. Visible bands have about 10 m ground resolution. Seasons vary. The data cannot resolve the view through an individual window. |
| [EOxCloudless](https://cloudless.eox.at/documentation/faq) | A second optical source outside local coverage, loaded in small patches as the journey advances | 2016 imagery. The service is optional and can be unavailable. A failed request leaves an illustrated base and does not prevent playback. |
| [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) | Relative elevations of hills, plains and valleys | A smoothed rail grade and levelled platforms. Bridges, cuttings and tunnel interiors are models. See [terrain credits](../../public/terrain-credits.txt). |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) via [OpenFreeMap](https://openfreemap.org/) and [Geofabrik](https://download.geofabrik.de/asia/india.html) | Railways, roads, rivers, land use, station layouts, buildings and landmark locations | Coverage varies by place. Heights can be inferred. A platform outline does not indicate which platform a particular train used. |
| [Blender models](../../scripts/landmark_models.py) and the [photo archive](/photos/credits) | Recognisable buildings, rolling stock, travellers and a reference photograph where available | The models are original illustrations. The photos come from different dates. Lights, people, foliage and weather are artistic choices. |

## Coverage in this build

The app requests nearby assets on demand. Opening the map does not download the entire imagery pack. The 293 local WebP tiles cover the five featured crossings, the 34 model sites, selected major stations and these four pilot lines. An automated check samples the local catalogue at kilometre intervals along each pilot.

| Example train | Route |
| --- | --- |
| [22440](/?train=22440&view=3d&camera=window&light=day) | Shri Mata Vaishno Devi Katra to New Delhi |
| [26401](/?train=26401&view=3d&camera=window&light=day) | Jammu Tawi to Srinagar |
| [66586](/?train=66586&view=3d&camera=window&light=day) | Hosur to Yesvantpur |
| [90007](/?train=90007&view=3d&camera=window&light=day) | Borivali to Virar |

The 14 December timetable snapshot associates 3,450 station codes with some local layout geometry. Of these, 3,099 have platform lines or polygons, 1,297 have footway geometry and 221 have roof geometry. These counts overlap. The renderer checks the geometry against the local railway before drawing it. The crossing index has 1,631 associations to named waterways.

The ten station buildings and 24 landmark models load individually. Along a matched line, the viewer projects a landmark onto the route, checks its range and suppresses cues inside tunnels. The local direction of travel determines left or right. This is a geographic bearing, not a guarantee of an unobstructed sightline. Starting a chapter at a sprawling complex or distant site can open an aerial view. Select **Look** to return to the corresponding window.

The [Red Fort ride](/?train=12003&view=3d&camera=aerial&light=day&sight=fort) uses the fort wall geometry to leave space for the Delhi–Shahdara line between Red Fort and Salimgarh. See the [Ministry of Culture account of the railway between the forts](https://www.pib.gov.in/newsite/erelcontent.aspx?lang=2&reg=48&relid=33154). Visual references include the [Taj garden](https://www.tajmahal.gov.in/taj-garden.aspx), [Lotus Temple architecture](https://bahaihouseofworship.in/architecture/) and [Howrah Bridge from the station](https://commons.wikimedia.org/wiki/File:Howrah_Bridge_as_seen_from_Howrah_station.jpg).

## Rebuild the station and landmark data

Start from the repository root with Node 24, the project dependencies, Python 3.11 and Blender 5.3. Use the same Geofabrik India PBF as the railway build. Set `INDIA_PBF` to its local path. Refresh the railway snapshot first if its train numbers or station codes changed. The intermediate OSM scan can be reused.

```sh
python3 -m venv .cache/wayside-tools
PY=.cache/wayside-tools/bin/python
"$PY" -m pip install -r scripts/imagery-requirements.txt
mkdir -p .cache/wayside
"$PY" scripts/trackside.py "${INDIA_PBF:?Set INDIA_PBF to the India extract}" .cache/wayside/scan.jsonl.gz
"$PY" scripts/wayside.py .cache/wayside/scan.jsonl.gz
"$PY" scripts/grounds.py .cache/wayside/scan.jsonl.gz "$INDIA_PBF"
blender --background --factory-startup -noaudio --python-exit-code 1 --python scripts/landmark_models.py
blender --background --factory-startup -noaudio --python-exit-code 1 --python scripts/railway_models.py
npm run credits
```

The platform and water names come from the public map extract. The heritage script uses explicit OSM identifiers so a changed footprint can be reviewed against the new extract. If a way was split or replaced, inspect the current map and update the source identifiers before rebuilding. Model changes need a new cache version in the corresponding viewer loader.

The [data readme](../../public/data/wayside.txt) covers the [station geometry](/data/platforms.bin), [place and river index](/data/wayside.json) and [heritage geometry](/data/grounds.json). These databases are © OpenStreetMap contributors, distributed under [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/).

## Refresh satellite tiles

The current release contains modified Copernicus Sentinel data (2025). The visible bands B04, B03 and B02 come from the Copernicus Data Space quarterly cloudless mosaics via [Taylor Geospatial on Source Cooperative](https://source.coop/tge-labs/sentinel-2-quarterly-cloudless-mosaics). The selector reads parts of cloud-optimised GeoTIFFs, reprojects the data, applies a colour curve and exports north-up WebP tiles. It prefers Q4 and fills missing cells from Q1 and Q2 of the same year. Nearest valid samples fill very small residual holes. The exporter rejects larger holes. The tile directory name identifies the primary season.

```sh
PY=.cache/wayside-tools/bin/python
mkdir -p .cache/optical
curl --fail --location --retry 3 'https://data.source.coop/tge-labs/sentinel-2-quarterly-cloudless-mosaics/manifest/manifest_2025_Q4.parquet' -o .cache/optical/manifest.parquet
node scripts/imagery-plan.mjs .cache/optical/points.json
"$PY" scripts/satellite.py .cache/optical .cache/optical/points.json --dry-run
"$PY" scripts/satellite.py .cache/optical .cache/optical/points.json --threads 3
npm test
npm run build
```

The local manifest used for this build had SHA-256 `5826ce3c8cbe62f454c1765a423fbc33b38754c3328719324b89fa1781f9835a`. The provider may refresh the index. Review coverage, source dates and credits when switching seasons. Reuse the local samples with `--develop-only` for colour adjustments. Check the output catalogue for stale tiles before retiring an area.

Outside this selection the renderer can request EOxCloudless by [EOX IT Services GmbH](https://eox.at/), containing modified Copernicus Sentinel data (2016), under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). This code uses the public 2016 layer. It staggers requests and keeps a small in-memory cache. It does not bulk download EOX imagery. For increased traffic, extend local coverage or arrange an appropriate hosted tile service.

## Release checks

Run the [browser and data checks](../../README.md) against the built site. Confirm both directions at Ludhiana, the two fort approaches, station and tunnel transitions, the old imagery fallback, and a ride with all optical providers blocked. Inspect the moving window after changes to camera clearance. Verify source labels and the thumbnail credits after changing the photograph list.
