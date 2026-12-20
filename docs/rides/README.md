# Where the 3D scenery comes from

FindTrainRealTime reconstructs the landscape as you travel. A bend in the railway, a river crossing or the outline of a neighbourhood can come from the map. A building’s windows, the trees on its street and the light inside the coaches are artwork.

## What is outside the window?

Open the [left window to Delhi](/?train=22440&view=3d&camera=window&light=day&sight=ghanta-ghar) and then the [right window to Katra](/?train=22439&view=3d&camera=window&light=day&sight=ghanta-ghar). Both look towards Ludhiana’s clock tower. Tap the photograph to compare it with the [real building](/photos/credits#view-ghanta-ghar), or the aerial control to see where it stands in relation to the tracks.

[![Left and right windows on Ludhiana](views/window.png)](views/ludhiana.png)

The window sits in the first coach. Choose **Left** or **Right** to face the other side. You can drag to look around or pinch to zoom. **Along the way** opens a [list of places](views/along-the-way.png). On train 22440 the current snapshot yields 7 timetable stops and 83 other station points close to the route. The extra places are marked as passes. A nearby line may belong to another service. Pick a sight to jump to its approach. Opening the photo pauses a replay. A live map trip keeps following the clock.

[![The aerial view of Ludhiana with the train on the platform approach and the tower beyond it](views/ludhiana.png)](views/ludhiana.png)

## Compare the two ends of a ride

Open the [Katra–New Delhi Vande Bharat](/?train=22440&view=3d&camera=aerial&light=day). Choose **Aerial**, pause, then use **Along the way** or drag the timeline. Open **About this view** at the bottom right to see the sources for the current stretch. The panel updates as new scenery loads.

| Leaving Katra | Approaching New Delhi |
| --- | --- |
| [![Vande Bharat leaving Katra towards a bridge](views/katra.png)](views/katra.png) | [![Vande Bharat among streets and railway lines near New Delhi](views/new-delhi.png)](views/new-delhi.png) |
| The viewer used 5 mapped building outlines around the train. | It used 936 mapped outlines in this part of Delhi. |

The screenshots above record the earlier base terrain on train 22440 at 0.2% and 99.7% of its simulated journey time, using the 14 December 2026 railway snapshot. The number counts outlines used to build the surrounding scene, including buildings behind the camera. It depends on map coverage, device capacity and where you pause. A blank area can mean missing data.

The 16 December release adds optical imagery, station layouts and individually loaded landmark models. Compare the **About this view** panel [at Katra](views/katra-sources.png) and [near New Delhi](views/delhi-sources.png). Both used the local 2025 imagery. Open [geographic sources and limits](sources.md) for coverage and rebuild instructions.

## Read the scene

| In the viewer | What it tells you |
| --- | --- |
| **Mapped track** | The route follows the rail network between stops. FindTrainRealTime infers which lines connect them. Station approaches blend into a shared station pin. An exact track, platform assignment or train position requires additional evidence. |
| **Approximate path** | The route builder could not establish a continuous present-day railway for this part of the journey. |
| **Elevation data** | Terrain tiles supply the shape of the land. The renderer smooths the slope around the railway, levels platforms and treats bridges and tunnels separately. The rails have no surveyed vertical profile. |
| **Satellite** | The active optical layer can be a 2025 or 2016 Sentinel-2 composite. Its year is separate from the train’s journey date. The fallback is illustrated ground. |
| **Stations** | The panel counts local platforms and footbridges drawn from map data and flags illustrated platforms separately. A 3D view cannot confirm the track or platform assigned to a service. |
| **Modelled nearby** | Nearby landmark and station meshes available to the scene. Buildings, bridges or terrain can block your view. |
| **OpenStreetMap** | The viewer received local data. Streets, water, land use, building footprints and nearby railway lines may be available independently. Where available the renderer uses building height attributes. Some heights come from defaults. |
| **Illustrated** | The viewer is filling in for an unavailable layer. When local map tiles are absent, it can add generic buildings around a station. The panel reports these separately. When local tiles are present, the viewer leaves gaps in missing building coverage. |
| **Hand-built scene** | Featured crossings such as [Chenab](/?ride=chenab&light=sunset) combine a mapped route and sampled terrain with a model of the bridge, banks and skyline. |

| With local maps near Katra | With the map and elevation servers blocked in a test |
| --- | --- |
| <img src="views/mobile.png" width="280" alt="Mobile panel showing mapped track, elevation and OpenStreetMap data"> | <img src="views/fallback.png" width="280" alt="Mobile panel identifying illustrated terrain and generic buildings"> |

The train and station models are illustrations. Scheduled times and station reports inform position and speed between stops. A pause or a jump along the route holds the version of the schedule you were viewing. Return to the map to see an update received during playback.

## Other views

* Compare the [front of train 22478](/?train=22478&view=3d&camera=front&light=day) with [an aerial view of a Mumbai local](/?train=95340&view=3d&camera=aerial&light=day).
* Inspect the [New Delhi data panel](views/coverage.png), [Mumbai screenshot](views/mumbai.png) or [Blender fleet](fleet.png).
* The [map and rail credits](../../public/data/README.txt) and [terrain credits](../../public/terrain-credits.txt) cover the source data. Local maps come from [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) via [OpenFreeMap](https://openfreemap.org/). Ground heights come from [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/).
