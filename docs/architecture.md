# How FindTrainRealTime works

FindTrainRealTime is a React and TypeScript app built by Vite. A static host serves the browser bundle and data. The browser calculates train positions, responds to map gestures and draws each ride. Most changes can be tested against the included railway snapshot.

## Follow a train through the code

1. [main.tsx](../src/main.tsx) starts [the loader](../src/core/startup.ts). A small network renders first. A train in a shared URL can load its own tracks before the national download finishes. [links.mjs](../scripts/links.mjs) serves those extracts in development and emits static files at build time.
2. [catalog.ts](../src/core/catalog.ts) indexes trains and stations. [geometry.ts](../src/core/geometry.ts) reconstructs curves between scheduled stops. [time.ts](../src/core/time.ts) and [motion.ts](../src/core/motion.ts) select each active run and interpolate along its railway.
3. [App.tsx](../src/App.tsx) connects the map and responsive panel. [controller.ts](../src/ui/controller.ts) owns selection, navigation and follow mode. [useMapClock.ts](../src/ui/useMapClock.ts) handles live time, replay speed and pauses. [preferences.ts](../src/ui/preferences.ts) handles browser storage and appearance. [framing.ts](../src/core/framing.ts) reserves space for the phone panel.
4. [MapStage.tsx](../src/MapStage.tsx) coordinates MapLibre. [mapInk.ts](../src/mapInk.ts) paints markers and handles hit testing. [placement.ts](../src/core/placement.ts) resolves overlaps. [flatMap.ts](../src/flatMap.ts) provides a canvas fallback.
5. [useTrainReports.ts](../src/ui/useTrainReports.ts) requests the selected service and ignores replies after you navigate away. [reports.ts](../src/core/reports.ts) preserves dated observations and projects later stops. [boardReports.ts](../src/core/boardReports.ts) validates each visit to a station. Both use [reportFields.ts](../src/core/reportFields.ts) to parse external fields. [board.ts](../src/core/board.ts) combines the two sources with the timetable. The [accuracy guide](accuracy.md) explains the tests and their limits.
6. Opening a ride loads [the viewer](../src/loadViewer.ts) and the [3D renderer](../src/render/). The [scenery guide](rides/README.md) explains what is mapped, modelled or illustrated.

## Find the right interface file

| Change | Start here |
| --- | --- |
| Explore, Saved and Nearby | [Discover](../src/ui/Discover.tsx), [Nearby](../src/ui/Nearby.tsx) and [Explore India](../src/ui/ExploreIndia.tsx) |
| Train search, questions and comparisons | [Search](../src/ui/Search.tsx), [question parsing](../src/core/questions.ts) and [rankings](../src/ui/Rankings.tsx) |
| Selected service | [Details](../src/ui/Details.tsx), [rolling stock](../src/ui/Equipment.tsx) and [stats](../src/ui/TrainStats.tsx) |
| Station details | [Station panel](../src/ui/StationPanel.tsx) and [nameboard](../src/ui/StationSign.tsx) |
| Railway stories | [Reviewed records](../src/core/stories.json), [route matching and timetable facts](../src/core/stories.ts) and [story card](../src/ui/Story.tsx) |
| Station delays | [Archive builder](../scripts/station_delays.py), [comparison rules](../src/core/delays.ts), [station and map panels](../src/ui/Delays.tsx) and [markers](../src/delayInk.ts) |
| Mystery station | [Photo selection](../src/core/mystery.json), [daily puzzle](../src/core/mystery.ts), [game](../src/ui/Mystery.tsx), [map](../src/mysteryInk.ts) and [result sharing](../src/ui/ShareResult.tsx) |
| Rail Passport | [Journey data and totals](../src/core/passport.ts), [local storage](../src/ui/usePassport.ts), [log and map](../src/ui/Passport.tsx), [editing](../src/ui/JourneyForm.tsx) and [ticket export](../src/ui/RailTicket.tsx) |
| Filters, clock and settings | [Controls](../src/ui/Controls.tsx), [Map options](../src/ui/MapOptions.tsx) and [About](../src/ui/About.tsx) |
| 3D views | [Ride controls](../src/ui/RideControls.tsx), [chapters](../src/ui/Chapters.tsx) and [trackside cues](../src/core/alongside.ts) |
| Visual style | [Design tokens and layout](../src/design.css), feature styles in [ui](../src/ui/) and [map palette](../src/palette.ts) |

## Data conventions

- Coordinates are ordered longitude, latitude. Route distances in the map are kilometres. The 3D renderer uses local metres. A gap with no matched geometry is drawn as a dotted line.
- Stop times count minutes from midnight on the **origin day**, so they can exceed 1,440. Times are in IST. A train number plus the origin day identifies a particular journey.
- A schedule, a historically typical time, a forecast and a confirmed arrival have different meanings. Keep the source and age of a report visible. No report means the timetable remains available.
- [The snapshot](../public/data/snapshot.json) identifies matching versions of the timetable and route packs. [The rebuild guide](../scripts/README.md) describes staged refreshes. The [boundary overlay](map-data.md) has its own distribution terms.
- Saved trains, searches, preferences and puzzle progress stay in the browser. Nearby matches are computed on the device. External map and terrain requests reveal the area being viewed. On-demand running checks include the requested train or station and relevant date. Preview analytics are off unless explicitly configured.
- Opening a station or the delay map loads the dated comparison archive on demand. The map reads historical counts. A manual board check can supply recent confirmed arrivals for the selected station. See the [coverage rules](roadmap.md#4-station-disruption-index).
- A [Rail Passport](rail-passport.md) stores the boarding date, train number, ordered stop codes and mapped distance in local storage. This date records when the passenger boarded, even on day two of a train’s run. The public link and ticket QR use only `?passport=1`. Keep log entries out of URLs, network requests, reports and analytics.
- Puzzle days follow the IST clock independently of the map clock. Shared links and the QR on the export use the public FindTrainRealTime origin, even when generated from a local preview. They contain only the puzzle date.

## Hosting

The app expects a root path. Vercel can build and serve `dist/` with the included [Vercel configuration](../vercel.json). From the project root, run `npx vercel` to link and preview the project, then `npx vercel --prod` to publish it. Authenticate in your own terminal or Vercel dashboard; never paste credentials into chat. The build installs the separately licensed India outline data before running the production build. Set the project’s Node.js version to 24 or newer. The Survey of India outline is marked for non-commercial use; confirm your use is permitted before deployment. Keep the configured cache and content security headers. The 3D viewer loads lazily, so [the release helper](../scripts/keep-assets.mjs) preserves older hashed files for previously opened tabs.

The [Cloudflare example config](../wrangler.example.jsonc) remains available for anyone who prefers that host. Review the licence, permitted map-data use, domain and external providers before hosting.

## AI assistant

The search panel offers an explicit Groq-backed AI answer for questions the on-device parser does not handle. For direct station-pair queries, the browser resolves station names/codes against the loaded station catalog, finds matching scheduled services in the local timetable, and sends up to eight route-specific records (including the upcoming departure, arrival, duration, and route stops) to the same-origin `/api/ask` function. Other questions send up to eight locally matched train records. It does not send saved data or device location. Answers are constrained to supplied schedule records and are rendered as formatted Markdown; they are not verified live train status. The panel discloses that the question and matching records are sent to Groq.

The Between Stations panel also offers AI-ranked direct alternatives for upcoming or tomorrow's service. It sends up to eight scheduled options plus route-specific historical arrival-delay summaries and typical versus scheduled segment times. The model ranks only the supplied train numbers; the API rejects rankings for other trains. This is a historical reliability estimate, not a live delay feed, forecast guarantee, seat prediction or deterministic fallback. Confidence labels are qualitative assessments of evidence coverage, not calibrated probabilities. If the route history or AI service is unavailable, the UI shows an error while leaving the timetable options available.

Set `GROQ_API_KEY` as a server-side Vercel environment variable for Production (and Preview if needed), then redeploy. Never use a `VITE_` prefix or commit the key. `GROQ_MODEL` optionally overrides the general assistant's default `openai/gpt-oss-20b`; route-alternative rankings use that model to guarantee strict structured-output support. Use `vercel dev` to run the API function locally.

## Review checks

The [GitHub workflow](../.github/workflows/checks.yml) runs the application checks and the small Python fixtures on pull requests and pushes to the main branch. It has read-only repository permissions and no publishing step. Browser tests are local. The [sharing code](../src/core/rideLinks.ts) builds a new link from public train, station and camera fields. The [filters hook](../src/ui/useServiceFilters.ts) keeps map filters independent of the active selection.
