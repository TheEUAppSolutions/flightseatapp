# flightseatapp.com

Static site for SeatGuru: the intro, the legal pages, and the page a shared flight opens.
The working copy lives in the SeatMaps repo at `website/`. `python3 build.py` renders `src/` into this folder. The published copy is TheEUAppSolutions/flightseatapp, which GitHub Pages serves.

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
