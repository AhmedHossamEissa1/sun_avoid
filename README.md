# ☀️ Where to Sit? (اقعد فين؟)

**A web app that tells you which seat to take in a bus, microbus, car, train or tram so the sun stays off you.**

You enter where you're starting, where you're going, the departure time and the vehicle. The app computes where the sun will be along your route and colors every seat in the vehicle by how much direct sun it will get.

> Used by **~500 real commuters** in Egypt. Bilingual (Arabic / English), installable as a PWA, works offline for saved routes.

🔗 **Live demo:** https://sun-avoid.ahmedhossameissa97.workers.dev/


<p align="center">
  <img src="screenshots/1.png" width="260" alt="Trip form" />
  <img src="screenshots/2.png" width="260" alt="Seat map colored by sun exposure" />
  <img src="screenshots/3.png" width="260" alt="Sun direction timeline" />
</p>

---

## The problem

Anyone who rides public transport in a hot, sunny country knows the question: *which side do I sit on?* The answer depends on the direction the road runs, the time of day, the season, and the shape of the vehicle. Most people guess, and guess wrong.

## What it does

- **Seat map by sun exposure.** Draws the actual layout of the vehicle (top view) and colors each seat:
  - 🔵 **Blue**: almost no sun, the best seats
  - 🟡 **Yellow**: medium sun
  - 🔴 **Red**: lots of sun
- **One clear answer.** "Sit in row 3, left window", plus a short reason (for example, "the sun will mostly be on the right, so sit on the left").
- **Tap any seat** to see how many minutes of direct sun it gets out of the whole trip.
- **6 vehicle types:** microbus (12 seats), minivan (6), bus (40), car (4), train (40), tram (40).
- **Sun direction timeline.** A strip showing whether the sun is on your right, left, ahead/behind, or overhead/night during the trip.
- **Weather context.** Cloud cover, temperature and UV index at departure time (via Open-Meteo).
- **Sunrise / sunset warnings.** Flags trips that cross sunset or start at sunrise, when the low sun is strongest.
- **Place search inside all 27 Egyptian governorates** with live autocomplete.
- **Saved places, recent trips, and a "use my location" button.**
- **Share a trip** via the Web Share API, WhatsApp, or a copyable link (the whole trip is encoded in the URL).
- **Arabic (RTL) and English (LTR)**, plus light / dark / auto themes.
- **PWA + offline support.** Previously calculated routes are cached and can be recalculated without internet.

## How it works

```
 From / To  ──►  Route geometry (OSRM)  ──►  split into ~60 m chunks
                                                    │
        departure time + trip duration              ▼
                    │                   for each chunk:
                    └──────────────►     • heading (bearing)
                                         • sun azimuth / altitude at that moment
                                         • sun direction relative to the vehicle
                                                    │
                                                    ▼
                                  ray-cast from every seat toward the sun
                                  through the vehicle's 3D model
                                  (windows, roof, pillars, other seats)
                                                    │
                                                    ▼
                                  weighted by sun intensity (DNI model)
                                  and accumulated over the whole trip
                                                    │
                                                    ▼
                                        seat colors + best-seat advice
```

1. **Route.** The driving route comes from OSRM. Trains and trams use a straight line between the two points with an estimated speed, since they don't follow roads.
2. **Duration.** OSRM's free-flow time is multiplied by a congestion factor per vehicle type (car ×1.2, minivan ×1.35, microbus ×1.4, bus ×1.55).
3. **Sun position.** Solar azimuth and altitude are computed from scratch with an astronomical algorithm for each route chunk and moment in time, with no sun-position library.
4. **Sun strength.** Direct normal irradiance is estimated with the Meinel model and the Kasten–Young air-mass formula, so a low morning sun counts differently than a midday sun.
5. **Vehicle model.** Each vehicle is described in meters (length, width, height, window positions, seat pitch, seat layout). Every seat is represented as a box, and its occupant is sampled at three heights (legs, body, head).
6. **Shadow test.** For each seat and each sun angle, a ray is cast toward the sun. If it hits the roof, a wall, or another seat's back first, the seat is shaded. If it exits through a window, the seat is lit. Results are cached by quantized angle for speed.
7. **Ranking.** Exposure is accumulated across the trip. Seats are classified as blue / yellow / red, and the best seat is chosen, breaking ties in favor of the side and row that match the overall sun direction.

## Tech stack

| Area | What I used |
|---|---|
| App | Vanilla **JavaScript (ES6+)**, **HTML5**, **CSS3**, in a single self-contained file, no framework and no build step |
| Maths | Custom solar position, haversine distance, bearing, ray/box intersection, DNI model |
| Routing | [OSRM](https://project-osrm.org/) |
| Geocoding / autocomplete | [Nominatim](https://nominatim.org/) and [Photon](https://photon.komoot.io/) (OpenStreetMap data) |
| Weather | [Open-Meteo](https://open-meteo.com/) |
| Hosting | **Cloudflare Workers**, with a small proxy for the API calls and **Cloudflare Web Analytics** |
| Storage | `localStorage` (saved places, recent trips, route cache, preferences) |
| PWA | Web App Manifest + Service Worker |
| i18n | Custom translation layer (Arabic / English) with RTL/LTR switching |

## Engineering highlights

- **Zero dependencies.** The whole app, including the physics, UI, and 6 vehicle drawings, ships as one HTML file.
- **Fully client-side computation.** All sun and seat calculations run in the browser, so there is no backend to scale and results appear instantly.
- **Resilient networking.** If the Cloudflare proxy isn't available, the app falls back to calling the public APIs directly. Suggestions are debounced and cancellable (`AbortController`), memoized, and rate-limited for Nominatim.
- **Offline-aware.** Routes are cached (latest 10) and reused when the network or routing service fails.
- **Shareable state.** A trip is serialized to a compact Base64URL hash, so a shared link reopens and recalculates the exact same trip.
- **Accessible UI.** Radio-group semantics for the vehicle picker, `aria-label`s on seats, focus styles, and keyboard navigation in the autocomplete.
- **Input validation.** Shared-link payloads are validated before use, and all user-facing strings are HTML-escaped.

## Getting started

No build step needed.

```bash
git clone https://github.com/<your-username>/<repo-name>.git
cd <repo-name>

# serve the folder with any static server (needed for the service worker)
npx serve .
# or
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

The app works with no backend. If a Cloudflare Worker exposing `/api/health`, `/api/geocode`, `/api/suggest`, `/api/route` and `/api/weather` is present, it is used automatically; otherwise the app calls the public APIs directly.

## Limitations

These are intentional trade-offs, and the app says so in its UI:

- It does **not** model shade from buildings and trees, or curtains.
- Clouds are **not** included in the calculation. They are shown as a message, and colors assume a clear sky.
- Vehicle shapes are **approximations** of typical Egyptian vehicles.
- Trains and trams use a straight-line route and an estimated speed, so they are less accurate than road vehicles.
- Congestion factors are estimates, not live traffic data.

## Ideas for next steps

- [ ] Suggest the best departure time within a window
- [ ] Return-trip calculation in one tap
- [ ] Real train / tram line geometry from OpenStreetMap
- [ ] Optional shade from buildings
- [ ] Automated tests for the sun and ray-casting functions

## License

MIT

## Author

**Ahmed Hossam**
[Portfolio](https://ahmedhossameissa1.github.io/my-portfolio/) · [GitHub](https://github.com/AhmedHossamEissa1) · [LinkedIn](https://www.linkedin.com/in/ahmed-hossam-a426aa2b1/)
