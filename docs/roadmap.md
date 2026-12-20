# Five reasons to come back to FindTrainRealTime

Railway stories, station delays and the daily photo puzzle are available in this checkout. Overnight destinations and passing trains are proposals. The examples use the [14 December 2026 snapshot](../public/data/snapshot.json). All times are IST.

**Start with a story you can follow on the map.** On a single journey from Bengaluru to Delhi, how many Bengaluru-bound Rajdhanis could you pass? The timetable suggests **three**. They all have the same train number.

| # | What the visitor asks | First home in the app | Main dependency |
| --- | --- | --- | --- |
| 1 | What’s special about this train or station? | A single story on the existing detail sheet | Reviewed facts and links |
| 2 | Where could I wake up tomorrow? | Trains from here | The timetable we already have |
| 3 | What train just passed mine? | Follow and Along the way | Matching the same stretch of railway across two journeys |
| 4 | Is this station unusually delayed? | Station board, then an optional map layer | Fresh reports with enough coverage |
| 5 | Can I recognise today’s station? | A small daily photo in Explore | A set of fair, credited photo clues |

The [local preview](../README.md#run-locally) includes a dated arrival archive. Checking recent performance is an optional action on one station board.

## 1. Railway stories

Open a station board or the Stops tab of a train. Tap the story for the source, a photograph or a way to explore further. For example, try these three in a local preview.

| Where | What to look for |
| --- | --- |
| [Mumbai CSMT](http://localhost:5173/?station=CSMT) | See the façade and follow the [UNESCO account](https://whc.unesco.org/en/list/945/) of how long construction took. |
| [Howrah Rajdhani](http://localhost:5173/?train=12301) | Explore the route and the [Ministry of Railways chronology](https://www.pib.gov.in/newsite/erelcontent.aspx?lang=2&reg=48&relid=46428). |
| [Bengaluru Rajdhani](http://localhost:5173/?train=22691&date=2026-12-18) | Open the three departures of 22692 that overlap this trip. The possible meeting points in proposal 3 still need work. |
| [Kerala Express](http://localhost:5173/?train=12625&date=2026-12-18) | Find the next stop at each midnight on the way to Delhi. |
| [Western fast local](http://localhost:5173/?train=90020&date=2026-12-18) | Compare its stopping pattern and journey time with a slower local between the same two stations. |

[Story records](../src/core/stories.json) link to their sources. [Matching rules](../src/core/stories.ts) check the stop sequence and compute facts from the current timetable for other trains and stations. Where neither yields a useful fact, the board skips the card.

**Next contribution.** Add a sourced story about a regional service or a smaller station. Check its photo and both directions of the service against the current timetable.


## 2. Where could I wake up tomorrow?

Today’s route search needs a destination. Let the visitor choose only an origin and a time window. As they slide the arrival time, light up stations reachable on a direct train. Pick a dot to see the train, exact boarding station, departure, arrival and a photo of the place.

**A real example.** From KSR Bengaluru on Friday 18 December 2026, the snapshot gives **15 trains and 91 distinct stops** for boarding from 20:00 to before midnight and arriving from 05:00 to before 09:00 on Saturday. Four choices from that one station are below.

| Train | Leave KSR Bengaluru | Wake up in | Scheduled arrival |
| --- | --- | --- | --- |
| [16022](/?train=16022) | 23:50 | Chennai Central | 06:45 |
| [16592](/?train=16592) | 21:50 | Hosapete | 07:00 |
| [16511](/?train=16511) | 21:35 | Mangaluru Central | 07:10 |
| [16236](/?train=16236) | 21:15 | Madurai | 07:25 |

Count each destination code once, even when several trains call there. Apply each service’s weekday mask on its origin date, including trains that reach the boarding station a day later. The example excludes suburban, parcel, special and tourist services. It makes no claim about seat availability.

**First release.** Add “By breakfast” to [Trains from here](../src/ui/Search.tsx). Use [stationTrains](../src/core/catalog.ts), the map clock and scheduled calls. No transfers or booking flow. Show a short list below the map for keyboard and screen-reader users. The first test is whether someone can find and share an unexpected trip without typing a destination.

## 3. What train just passed mine?

Nearby already answers this question at a fixed pin. Move the pin with the selected train. Show a likely match from the past few minutes or a time window for the next encounter. **Follow the other train** swaps perspectives. Back returns to the original trip at the same moment.

For a Friday 18 December departure of **22691** at 20:00, the reverse service **22692** leaves Hazrat Nizamuddin at 19:50 every day in this snapshot. Three departures overlap the northbound trip on the reversed route.

| 22692 leaves Delhi | Possible encounter on 22691 | Approximate part of the trip |
| --- | --- | --- |
| Thursday 17 Dec | Before Guntakal | After midnight on Saturday |
| Friday 18 Dec | Balharshah | Around noon on Saturday |
| Saturday 19 Dec | Jhansi | After midnight on Sunday |

These are modelled encounters. The [timetable](../src/core/catalog.ts) and [movement model](../src/core/motion.ts) give the same three overlaps. The first encounter moves by roughly 45 minutes between the schedule and typical running times. Show a stretch and a time range, even in a beautiful replay. Never promise a specific track or window side.

**First release.** Try this pair and the two Mumbai Rajdhanis. Match rail segments with opposite directions, distinguish journeys by train number **and origin date**, and recompute after a fresh report. Reject unmapped sections, unrelated parallel lines and grade-separated crossings. Start in 2D. Render a second train in 3D only where the track geometry supports it. Test the case where a delay shifts a meeting to the next station.

## 4. Station disruption index

[Station delays](http://localhost:5173/?delays=1) asks whether the share of late arrivals is unusual for the same trains at that station. The [airport disruption map](https://www.flightradar24.com/data/airport-disruption?period=today) inspired the question. A station with a higher raw delay rate can still be having a better day than usual.

- The map covers seven recorded days. Tap a marker or search the list, compare the bars and open a train from the examples. The included archive covers 8–14 December 2026 and uses 12 November to 7 December as its reference.
- **Check reports** on a station board enables a separate two-hour view in live mode. Only confirmed arrivals on reports refreshed within the last 15 minutes count. Predictions and missing outcomes cannot establish punctuality. Cancellations are counted separately.
- An arrival is late if it is more than 15 minutes behind schedule. For each comparable call, use the share of late arrivals from at least three previous observations of that service at the same stop. Average those shares over the services in the comparison.
- A rating requires at least ten comparable arrivals covering at least 70% of scheduled, non-cancelled calls. A difference of at least 15 percentage points between the displayed percentages changes the rating. Sparse boards show coverage and stay off the map.
- The window follows scheduled arrival times in IST. Trains starting at the station, suburban and EMU services, and parcel trains are excluded. [The builder](../scripts/station_delays.py) accounts for overnight runs and repeat calls.

**Next contribution.** Test thresholds at different station sizes. A [weather bulletin](https://mausam.imd.gov.in/Forecast/satellite_bulletin_view.php) could add context in winter. Attribute a delay to fog only when a railway advisory confirms the cause.

## 5. Mystery station

[Play locally](http://localhost:5173/?mystery=today) from Explore. One of [32 selected station photographs](../src/core/mystery.json) appears each day at midnight IST. Inspect the photo, read a description or ask for a hint. The first hint gives a railway zone. The second narrows the choices to four stations. The map and station search accept a tentative pick before the single confirmed guess.

The reveal shows the station sign, straight-line distance, a story and the next scheduled call when available. Progress stays in the browser. Share a 1080 × 1080 ticket or copy the result. Its QR code links to that day’s puzzle on the public domain. Links are valid for 32 days including the puzzle date. There is no station name or answer in the export.

**Next contribution.** Try the game with someone new to Indian railways. Suggest a distinctive local photograph with a reusable licence, an accessible description and a crop that hides the answer. Keep the [photographer and source](../src/core/photographs.json) accessible behind a spoiler warning. Preserve the date mapping of any puzzle that still has a valid share link.
