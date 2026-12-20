# Rail Passport

[Open your passport](/?passport=1) or choose **Saved → Rail Passport** on the map. The examples below use fictional trips on real services.

## Add a journey

1. Pick **Log ride** on a train, or open **Add journey** in your passport and search by train number, name or route.
2. Select where you boarded and got off. For example, on [22691](/?train=22691) choose KSR Bengaluru to Secunderabad. Only that stretch of the journey will appear on your map.
3. Enter the date you boarded in India. If the train left its first station yesterday, still use the date you got on. A journey starting on 31 December belongs to that year even if it finishes in January.

![A Rail Passport with journeys in southern India](screenshots/passport-desktop.png)

Choose **All time** or a year on the cover. Tap a journey to trace it on its own, then **Show all** to return. The pencil edits a journey and lets you remove it after confirming.

## How the numbers work

- **Kilometres** add up the mapped length of every ride. Taking the same route home adds to your total even when the lines overlap. We round after adding the distances.
- **Stations visited** counts the distinct station codes where you boarded or got off. Intermediate stops do not count.
- **Longest ride** measures the longest single stretch you logged for the selected period.

New entries use the available timetable and mapped tracks. A historic route or a diversion can differ. The log preserves your original stops and distance when the timetable changes. The drawing follows the available track between those stops. Dotted lines show uncertain sections.

## Share a year

<img src="screenshots/passport-phone.png" alt="Preview of the annual Rail Passport ticket on a phone" width="320">

Tap **Share ticket**, choose a year and review the preview. Your ticket shows the year and totals. **Show longest route** adds just the two station codes. The QR opens Rail Passport for the viewer. It contains no journey data.

Use **Save PNG** to download a 1080 × 1080 image. Depending on the browser, you can also share it directly or copy the image.

The journey log stays in this browser on this site. Clearing site data or closing a private session can erase it. A saved PNG preserves only the visible summary.

[Map and artwork credits](../NOTICE.md) · [Implementation notes](architecture.md)
