# Rebuilding FindTrainRealTime assets

Run the commands below from the project root. The checked-in snapshot, model packs and artwork already work with `npm run dev`. Rebuild only the inputs that have changed. For a fresh checkout, follow the [quick start](../README.md#run-locally) first. See [map setup](../docs/map-data.md) for the separately installed boundary layer.

## Correct a station name

[station-names.json](station-names.json) holds a small number of reviewed exceptions. Use the station code you see on the board. Keep the keys in each section sorted. Attach a dated public source for the spelling to the issue or pull request.

| Section | Example | When it applies |
| --- | --- | --- |
| `english` | `"NDLS": "New Delhi"` | Replaces the English label. The station matcher also uses it when comparing points. |
| `localFallbacks` | `"HWH": "হাওড়া"` | Supplies a local name if the mapped regional label is missing or unusable. A valid regional label still takes precedence. |

Run the [Python checks](../CONTRIBUTING.md#test-the-change) to catch duplicate keys, invalid codes and unusable local labels. They use small fixtures. The map reads names from the built timetable, so a correction appears after the next snapshot refresh. Leave the compressed files to the maintainer.

## Update the railway snapshot

Use Node 24, npm and Python 3.11 or 3.12 with curl available on the path.

```sh
npm ci
python3 -m venv .cache/tools
.cache/tools/bin/python -m pip install -r scripts/requirements.txt
.cache/tools/bin/python -m unittest discover -s tests -p 'test_*.py'
.cache/tools/bin/python scripts/refresh.py --through 2026-12-14 --evaluate
```

Replace the example date with the last complete archive date, or omit `--through` to end at the latest available day. The builder needs 35 consecutive daily archives. The first run also downloads the Geofabrik India extract and the files listed in [sources.json](sources.json). Allow extra time and disk space for the national rail extraction.

A normal run stages a candidate in `.cache/rail`, records input checksums in `inputs.json`, logs the build, runs the JavaScript tests against the staged data, and prints a comparison with the installed snapshot. With `--evaluate`, it fits on the first 28 days and measures timing errors on the last seven files. A train must start after the training cutoff and run on an enabled weekday. Comparisons use the original scheduled times, even when a later file revises them. Review service counts, missing calls, track matches and the evaluation before installing.

```sh
.cache/tools/bin/python scripts/refresh.py --offline --through 2026-12-14 --install
npm run build
npm test
npm run test:interactions
npm run test:browser
npm run test:features
```

Use the same date and cache for both commands. `--install` updates local `public/data` and prints the location of its backup under `.cache/release-*/previous`. Publishing is a separate step described in the [hosting guide](../docs/architecture.md#hosting). Vite generates the small train-specific downloads during the build. They must use the same snapshot as the national files.

| Flag | Effect |
| --- | --- |
| `--cache PATH` | Use another directory for inputs and staged outputs. |
| `--offline` | Require all inputs locally. |
| `--tracks` | Rebuild the local track index from the India extract. |
| `--references` | Fetch the station and regional references again. |
| `--pdf-python PATH` | Run PDF extraction with a separate Python interpreter containing pdfplumber. |

A new snapshot changes the baseline schedule and historical timing model. The train and station report lookups are separate, on-demand requests. [Data notes and licences](../public/data/README.txt) describe coverage.

When changing the route builder, compare station approaches as well as the match count. A matched railway can still lead a train into a siding. The Python tests cover long through lines, switch direction and platform offsets. The app tests check both Katra departures and several suburban yards. The [3D guide](../docs/rides/README.md) shows how to check an approach in the viewer.

## Check the installed map against later runs

Use the same Python environment and two or more later daily files from the [pjay-in archive](https://huggingface.co/datasets/pjay-in/indian-railways-delays). One file also works for a quick check. For the 14 December 2026 snapshot, run the following from the repository root.

```sh
.cache/tools/bin/python scripts/replay.py .cache/rail/history/2026-12-15.parquet .cache/rail/history/2026-12-16.parquet
```

[replay.py](replay.py) exports reported clocks to a temporary file. [replay.mjs](replay.mjs) runs the map, Nearby and train report code offline. It skips origin dates through the installed snapshot date. Set `FINDTRAINREALTIME_DATA` to test a staged data folder. See the [accuracy guide](../docs/accuracy.md) for selection rules and how to interpret the results.

## Rebuild station delay comparisons

The regular refresh runs [station_delays.py](station_delays.py) after packing the timetable. It reads 35 consecutive daily archives, with 26 earlier days as the reference, seven days on the map and two more archive dates to allow overnight trains to finish. The station dates can end before the timetable date. See the [rating and coverage rules](../docs/roadmap.md#4-station-disruption-index).

To reproduce the included comparison in isolation, use the daily Parquet files from 12 November through 16 December 2026. With these as the latest 35 files in the history folder, run the following commands.

```sh
mkdir -p .cache/comparison
cp public/data/services.bin .cache/comparison/
.cache/tools/bin/python scripts/station_delays.py .cache/rail/history .cache/comparison
cmp public/data/station-delays.bin .cache/comparison/station-delays.bin
```

The output is gzip-compressed JSON. A station has one row per scheduled day. [DelayRow](../src/core/delays.ts) names the fields. A service profile uses the stop order in the matching timetable. Keep these files together on release. Compression bytes can differ across zlib versions, so compare the decompressed JSON if needed.

## Rebuild the 3D models

The Blender scripts create editable scenes and compressed, indexed geometry from the same source. Blender 5.3 was used for this release. Run the command for the family you plan to regenerate. Regeneration replaces the matching files under `art` and `public/models`. Blender saves machine paths in scene files. Keep the editable `.blend` files local and contribute the Python source and matching browser meshes.

```sh
blender --background --factory-startup -noaudio --python-exit-code 1 --python scripts/railway_models.py
blender --background --factory-startup -noaudio --python-exit-code 1 --python scripts/train_models.py
blender --background --factory-startup -noaudio --python-exit-code 1 --python scripts/landmark_models.py
blender --background -noaudio art/FindTrainRealTime-Trains.blend -o /tmp/findtrainrealtime-fleet- -f 1
```

The train exports are `vande.bin`, `electric.bin` and `suburban.bin`. The scenery goes in `railway.bin`. Only the selected family is requested during a ride. In Blender, positive Y is forward, Z is up and units are metres. The web files store millimetres. A negative colour value marks a light. The browser adds car spacing, service colours, lettering, dynamic lighting and camera motion. Update the model URL version in [modelPacks.ts](../src/core/modelPacks.ts) when replacing a published pack.

The landmark generator writes `art/FindTrainRealTime-Landmarks.blend` and separate compressed meshes in `public/models/sights/`. The viewer requests only nearby models. When replacing a published sight, update its URL version in [architecture.ts](../src/render/architecture.ts). See the [imagery and station instructions](../docs/rides/sources.md) for the public datasets, OSM footprint extraction and satellite build.

Ordinary rides fetch map tiles near the train as it moves. Featured crossings use small local elevation fields, regenerated with the following commands.

```sh
mkdir -p .cache/terrain
(cd .cache/terrain && ../tools/bin/python ../../scripts/terrain.py ../../public/data/elevation)
```

Review [terrain attribution](../public/terrain-credits.txt) when refreshing those fields. Terrain, track grades, stations, bridges and building details are reconstructions. The **About this view** panel lists what loaded for the active section.

## Brand, prints and photo credits

Start the development server in another terminal. The brand exporter uses installed Chrome and defaults to [localhost](http://127.0.0.1:5173). Set `FINDTRAINREALTIME_URL` if Vite prints a different port.

```sh
npm run brand
npm run credits
.cache/tools/bin/python -m pip install reportlab 'fonttools[woff]'
.cache/tools/bin/python scripts/print_posters.py
```

These regenerate the web graphics, standalone photo credits and print kit. To update a scenic image, open a ride, choose the time, lighting and camera, then use **Share → My view**. Verify the card and QR link before replacing the exported still.
