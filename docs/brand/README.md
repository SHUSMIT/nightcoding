# FindTrainRealTime

**Explore India’s railways, one train at a time.**

The symbol brings a white and blue train across a saffron sunrise. Write the name exactly as **FindTrainRealTime**.

## Using the artwork

* Use `findtrainrealtime-light` on white or pale surfaces and `findtrainrealtime-dark` on navy or dark surfaces. Both have transparent backgrounds. Use SVG on the web and PNG in apps that need a bitmap.
* Use `symbol` in square spaces or when there is less than 112 px for the whole name. Use `avatar.png` in a circle. Its dark background extends beyond the crop.
* Allow at least the width of one carriage window around the mark. Keep the train facing right and use the exact capitalization shown above.
* The two 1500 × 500 social banners leave room for an avatar on the left. Use `cover-day.jpg` or `cover-night.jpg`. `identity.png` shows both versions of the mark side by side.
* After deployment, set `FINDTRAINREALTIME_PUBLIC_URL` and `VITE_PUBLIC_ORIGIN`, restart the development server and run `npm run brand` to generate QR share cards for the deployed origin.
* After deployment, set `FINDTRAINREALTIME_URL` to the public site URL and run `python scripts/print_posters.py` to generate the A4 print file. Each QR opens the deployed map.
* Use `link-preview.png` as a complete 1200 × 630 share image. The background is an illustrated panorama of seven Indian landmarks.

| Colour | Hex | Where it appears |
| --- | --- | --- |
| Midnight | `#0C2442` | Lettering for light backgrounds |
| Mist | `#F4F8FF` | Lettering for dark backgrounds |
| Saffron | `#FF671D` | Dot over the i and sunset accents |
| Rail blue | `#0F81FF` | Train stripe |
| Deep blue | `#0043CA` | Lower edge of the train |

The lettering is original vector artwork. The app uses Manrope for headings and Inter for timetables and interface text.
