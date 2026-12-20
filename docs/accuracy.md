# How to read a train estimate

If you heard a train go by, start with **Nearby** and compare the first few candidates. A recent report on a train can help rule it in or out. A late train can be much farther back than the map suggests, especially if nobody has checked that run. Confirm travel plans with [NTES](https://enquiry.indianrail.gov.in/mntes/).

## Reading the card

| Estimated stop on desktop | Reported departure on a phone |
| --- | --- |
| <img src="screenshots/estimate-panel.png" width="300" alt="An estimated stop at Anekal Road with no fresh report"> | <img src="screenshots/report-panel.png" width="300" alt="Hosur departure at 17:55 is checked, Anekal Road is skipped and Heelalige is next"> |

These [test examples](../tests/features.mjs) use a simulated report. The skipped stop is fictional. The photograph illustrates the type of train. [Image credits](../NOTICE.md#screenshots).

- **Schedule** shows the booked clock. **Expected** shows a projection. A **✓** marks a reported event. A confirmed arrival at a station does not establish a departure time.
- **Last report** describes the delay at the last reported event. A train can gain or lose time before its next stop. Refresh checks for another update.
- **≈** marks a modelled speed. The dial is unavailable if the track, elapsed time or departure evidence cannot support a credible value. A dotted route indicates uncertain track geometry.

## What drives the map

1. The [timetable builder](../scripts/timetable.py) infers operating days and stop sequences from [pjay-in’s NTES archive](https://huggingface.co/datasets/pjay-in/indian-railways-delays). Separate [regional timetables](../NOTICE.md#included-material) supplement that coverage. The [snapshot](../public/data/snapshot.json) is refreshed manually. Changes, diversions and cancellations can be missing.
2. The [timing model](../scripts/pack.py) combines scheduled times, typical delays and [measured section durations](../scripts/run_times.py). It fits these clocks together subject to minimum travel and dwell times. The [motion code](../src/core/motion.ts) moves each dated run along a mapped railway, allowing time for acceleration and braking. The national count can include two different departures of the same service.
3. Selecting an eligible running train on the live map requests Where Is My Train status through [Loko](https://loko.devh.in/docs). The request is for one number and origin date. Imported regional services, parcel trains and external lookups use the timetable. There is no continuous national GPS feed. [Train reports](../src/core/reports.ts) older than 30 minutes are rejected. Previously accepted observations can still anchor a projection as they age.
4. **Check reports** on a station board separately requests that station through Loko. [Board checks](../src/core/boardReports.ts) require a matching visit, origin date and schedule before a report can change a time. An event needs a dated observation before it gets a tick. The browser keeps a checked board for 15 minutes and rechecks the 45-minute limit on individual updates. The [station comparison](roadmap.md#4-station-disruption-index) has stricter rules.

## A dated check

We tested snapshot `562f932751c5` from 14 December 2026 against the 15 and 16 December archive files. Only later starts, completed runs, enabled days and matching endpoints qualified. For each arrival we matched the station in order, allowed a schedule difference of up to ten minutes and excluded reversed clocks and extreme timestamps. Errors below are absolute. P90 means nine in ten errors were at or below that value.

| Prediction | Arrivals | Median error | P90 error | Within 5 min |
| --- | ---: | ---: | ---: | ---: |
| Timetable alone | 137,307 | 14 min | 69 min | 24.7% |
| Map without a report | 137,307 | 5.9 min | 33.3 min | 47.5% |
| Next stop on the replay subset, without a report | 93,253 | 6.7 min | 35.7 min | 42.7% |
| Same subset with an immediate departure report | 93,253 | 1.3 min | 6.6 min | 86.2% |

The replay requires an unchanged stop sequence, a matched section and a confirmed departure. At each departure the model receives observations up to that moment and no future ETA. Nine of 93,262 attempted updates lacked an accepted departure. Real updates can arrive late, supply their own ETA or be unavailable. The last row describes this controlled case only.

At **124,736 intermediate arrivals**, the median distance along the route from the station to the projected train was **3.44 km**. The 90th percentile was **20.17 km**. These are station checks. The archive cannot measure positioning error halfway between stops.

For **2,000** reproducibly sampled intermediate arrivals, we placed a pin at the station at the reported time with a 5 km radius and no fresh reports. The correct dated run ranked first **1,194 times** and in the top three **1,724 times**. Rural trackside sightings, cancelled services and trains absent from the snapshot are outside this test. Some long journeys were still incomplete at the end of the archive window.

[Repeat the test offline](../scripts/README.md#check-the-installed-map-against-later-runs). For a separate seven-day timing test, use the [snapshot evaluation](../scripts/README.md#update-the-railway-snapshot).
