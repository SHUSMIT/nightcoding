# Setting up the map

FindTrainRealTime uses a [Survey of India outline](https://surveyofindia.gov.in/pages/outline-maps-of-india) for the national perimeter. Survey of India [lists permitted uses and excludes commercial use](https://www.surveyofindia.gov.in/documents/ibd-vectorformat.pdf). The boundary overlay and its derived previews stay outside Git. Check that your use is covered before downloading or deploying. The original code and this dataset have separate terms.

## One-time setup

After `npm ci`, run `npm run setup:map` from the project root. This is an explicit download. Installing packages alone never downloads the overlay.

1. [setup-map.mjs](../scripts/setup-map.mjs) reads [boundaries.bin](/data/boundaries.bin) and [neighbours.bin](/data/neighbours.bin) from the published map-data origin (about 335 KiB together). Set `FINDTRAINREALTIME_DATA_ORIGIN` to an authorized mirror if the default source is unavailable. No credentials are involved.
2. Both SHA-256 digests must match the pinned release before any file is written. The script expands the geometry using [the map decoder](../src/core/outline.ts) and generates the compact first frame.
3. Setup preserves existing files. Later starts and builds use the local copies. For an offline setup, put the two verified files in one folder and run `npm run setup:map -- --from /path/to/folder`.

If the checksum changes, stop and compare the upstream releases. A maintainer can review and update the two digests together. Avoid mixing a custom outline with a partial bundle from a different release. Use a clean checkout when testing a new release.

## What belongs to which layer?

| File | Role |
| --- | --- |
| `public/data/india.geojson` | The national outline, including the islands |
| `public/data/borders.geojson` and `states.geojson` | Neighbouring boundaries and state lines clipped against that outline |
| `public/data/boundaries.bin` | The detailed runtime geometry, including land |
| `public/data/neighbours.json` and `neighbours.bin` | Country names for nearby labels |
| `src/overview.json` | Lightweight projected shapes for first paint and the 2D fallback |

All files above are ignored. [Natural Earth land](../public/data/land.geojson) and the coarse search index in `regions.bin` are separate. The search index is used only to answer questions about an area.

## Rebuilding at source

For a new map release, keep raw extracts in a scratch folder outside Git. [basemap.py](../scripts/basemap.py) lists the exact Survey of India and Natural Earth inputs. It checks the inclusion of representative places and prevents adjacent borders from redrawing the perimeter.

Use Python 3.11 or 3.12 with `shapely`, `numpy`, `pyproj` and `pyshp`. From the scratch folder, set `ROOT` to the checkout and run the commands below. Generate into a clean candidate directory, inspect the files and copy them into a disposable checkout to test. The commands that write an overview use the checkout's own data folder.

```sh
mkdir -p candidate
python3 "$ROOT/scripts/basemap.py" candidate
node "$ROOT/scripts/outlines.mjs" candidate
```

The optional [Python overview exporter](../scripts/overview.py) merges adjacent lines and clips the preview to the subcontinent. Run it from a checkout containing the complete set of reviewed GeoJSON layers. The Node setup also produces a preview, with the same projection and a different simplification algorithm. Both use the same detailed runtime geometry.

Check country-wide framing on a narrow phone, the islands, state lines and border labels at close zoom. Verify that the national perimeter does not change as the full-resolution layer loads. Do not include the original archives or the generated overlay in a pull request.
