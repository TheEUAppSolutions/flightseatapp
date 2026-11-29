# flightseatapp.com

Static site for SeatGuru: the intro, the legal pages, and the page a shared flight opens.
The working copy lives in the SeatMaps repo at `website/`. `python3 build.py` renders `src/` into this folder. The published copy is TheEUAppSolutions/flightseatapp, which GitHub Pages serves.

## Layout

- `src/pages/` — the pages; `src/partials/` — `{{head}}`, `{{header}}`, `{{footer}}`, `{{icons}}` (any file there becomes a placeholder).
- `assets/css/site.css` — the app's Palette (OKLCH, light and dark) as CSS tokens, and every component.
- `assets/js/globe.js` — the satellite globe: one WebGL shader (no three.js), routes on a 2D canvas over it.
  `home.js` flies BA 117 on it, `flight.js` flies a shared flight, `turbulence.js` is the Turbulence card.
- `assets/js/cabin.js` — the seat-map demo over `assets/cabins/`.
- `assets/data/airports.json` — IATA code → latitude, longitude, from the app's `Airports.json`, so `/flight/`
  can draw the route without the share route sending coordinates.

Nothing loads from another host except the flight server: the privacy page says the pages are static files.

## The seat-map demo

`assets/cabins/` is drawn by the app's own code (`SeatMapPoster`, the painters the seat map uses), so the web
shows exactly what the app shows. To redo it after a catalogue or drawing change:

```sh
cd SeatMapsKit && swift run -c release CabinExport /tmp/cabins ba-35k ba-32n
for f in /tmp/cabins/*.png; do magick "$f" -quality 82 -define webp:method=6 "../website/assets/cabins/$(basename "$f" .png).webp"; done
cp /tmp/cabins/*.json ../website/assets/cabins/
```

Each `<cabin>.json` has every seat's rectangle in the picture's points, its verdict, the app's summary sentence
and its reasons, in English.

## The globe

Textures in `assets/img/globe/` are NASA's Blue Marble (day), Black Marble (night lights) and a water mask:
NASA imagery, public domain. Taken from `three-globe@2.41.12/example/img/` and re-encoded to WebP at 2048 px.
The night side is where the sun really is (the share page uses the time it is opened). With Reduce Motion
nothing turns or flies on its own.

## Publishing

Pages serves `main` of TheEUAppSolutions/flightseatapp, which is a copy of this folder. After the SeatMaps PR is
merged:

```sh
git clone https://github.com/TheEUAppSolutions/flightseatapp.git /tmp/flightseatapp
rsync -a --delete --exclude .git ~/Development/Hazem/SeatMaps/website/ /tmp/flightseatapp/
cd /tmp/flightseatapp && git add -A && git status --short && git commit -m "Publish the site from SeatMaps" && git push
```

Then check `https://flightseatapp.com/`, a shared link, `/.well-known/apple-app-site-association` (JSON, 200) and
`/privacy/` and `/terms/`.

## DNS

The domain is on Squarespace. Point it here and delete the parking addresses
(`198.49.23.144`, `198.49.23.145`, `198.185.159.144`, `198.185.159.145`):

| Host | Type | Value |
|---|---|---|
| `@` | A | `185.199.108.153` |
| `@` | A | `185.199.109.153` |
| `@` | A | `185.199.110.153` |
| `@` | A | `185.199.111.153` |
| `www` | CNAME | `theeuappsolutions.github.io` |

Leave any mail records alone. After Pages has a certificate, enforce HTTPS.

`GET /v1/share/{number}/{date}` on the flight server fills the route on `/flight/`.
That route has to be deployed before a shared link can show times.
