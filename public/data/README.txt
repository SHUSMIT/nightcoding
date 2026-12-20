FindTrainRealTime railway data
=======================

The station and rail geometry databases used by this map can be downloaded at
/data/services.bin and
/data/alignments.bin .
Both are gzip-compressed JSON. The dates and coverage of this release are in
/data/snapshot.json .

In these railway database files, the station coordinates and track alignments
use OpenStreetMap data © OpenStreetMap contributors, via Geofabrik. The
railway databases are available under the Open Database License (ODbL) v1.0.
https://www.openstreetmap.org/copyright
https://opendatacommons.org/licenses/odbl/1-0/
https://download.geofabrik.de/asia/india.html

The services file has a stations dictionary indexed by station code. Fields in
the value array are longitude, latitude, English name, zone, division, state,
local name, optional station type (J for junction, T for terminal, H for halt),
and optional station grade. The trains array has one row per service number, including its
name, category, active day mask (Sunday is bit zero), stop list, typical time
offsets in tenths of a minute and optional regional information. Stop times are
minutes in IST counted from midnight on the origin day. In the alignments file
a route key joins two alphabetically ordered station codes with a hyphen.
Signed 1-based line indices select the encoded polylines in order. A negative
index indicates reversed geometry. Flags identify bridges, tunnels, traction,
narrow track and dedicated freight lines. Flag 32 marks provisional geometry
on newly commissioned branches. The Taroki to Rowghat route uses the mapped
alignment and published running length of the new extension. Its provisional
terminus is positioned by distance along that alignment.
https://www.pib.gov.in/PressReleasePage.aspx?PRID=2314060

Mapped paths are inferred from the railway network between scheduled stops.
The routing search considers whole track segments and travel direction at
junctions. A station pin can represent several platforms. The final approach
blends the mapped railway into that shared pin. A match does not establish
the actual platform, points setting or path taken by a particular service.

Timetables and performance
* pjay-in, Indian Railways Delays, National Train Enquiry System archive.
  https://huggingface.co/datasets/pjay-in/indian-railways-delays
  CC BY 4.0 https://creativecommons.org/licenses/by/4.0/
  The archive was processed to infer recurring service patterns and calculate
  arrival distributions and paired running times. This is an independent project.
  Published arrival dates that run across midnight are corrected only when
  the preceding departure and following arrival agree with the correction.
  A snapshot stays fixed until a new release. Selected services and station
  boards can request current reports through Loko. These reports are separate
  from the historical archive and may be late or unavailable.
  https://loko.devh.in/docs
  The station-delays.bin file is gzip-compressed JSON derived from the same
  pjay-in archive. It compares seven days of confirmed arrivals with earlier
  reports for each service at the same stop. Arrivals over 15 minutes
  behind schedule count as late.
  Dates are scheduled call dates in IST. Cancellations count separately.
  Its timetable field identifies the matching services.bin snapshot.
* Regional rail via https://github.com/reclaimchennai/India_GTFS
  Feed preparation and mapped shapes © reclaim.city under the feed terms.
  Mumbai data © 2026 Amogh Lele. See /mumbai-licence.txt.
  Chennai suburban rail and MRTS, under ODbL.
* Western Railway, Mumbai suburban timetables.
* DataMeet Railways and India Geodata station references (listed as CC0).
  https://github.com/datameet/railways
  https://github.com/yashveeeeeeer/india-geodata
  https://yashveeeeeeer.github.io/india-geodata/
  Railway sources include Indian Railways GeoPortal and PM GatiShakti.

These terms describe the railway databases only. Map backgrounds and
political boundaries are separate products with independent terms.
The outline of India is © Survey of India and is used on this non-commercial
website. https://surveyofindia.gov.in/pages/outline-maps-of-india
Other boundaries and land areas from Natural Earth. The regions.bin file
uses a separate simplified Natural Earth state index for location searches.
It does not define or render international boundaries. See
https://www.naturalearthdata.com/
See also /terrain-credits.txt and /third-party-licences.txt.
