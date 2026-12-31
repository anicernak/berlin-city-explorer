# Berlin City Explorer

Interactive map showing how well Berlin's 97 districts are connected by car and public transport.

**[Open the live website](https://nextjs-psi-three-20.vercel.app)**

![Reachability map of Berlin](docs/reachability.jpg)

Team project for the Web Engineering course at ETH Zurich (November to December 2025).

## Features

- **Reachability:** how much of the city can be reached from each district within a chosen time
- **Public transport vs. car:** where taking the car is faster, and by how much
- **District details:** population, area, density and travel times from the selected district
- **Routes:** travel time and distance between two districts, drawn on the map
- **Search** with autocomplete

![Travel times from the Mitte district](docs/district.jpg)

![Car and public transport routes from Mitte to Kladow](docs/routes.jpg)

## Team

| | Main contributions |
|---|---|
| **Annamaria Cernakova** | Travel-time API, district statistics and info box, color gradient along car and public transport routes |
| **Boris Kantor** | Search, heatmaps, transport modes, route animation |
| **Rahul Rahman** | Base map, routing API, deployment |

## Tech stack

- **Frontend:** Next.js, React, Mapbox GL
- **Routes:** Mapbox Directions (car), [VBB transport.rest](https://v6.vbb.transport.rest) (public transport)
- **Backend:** Python, FastAPI
- **Deployment:** Docker, Kubernetes (Helm)

The website runs without a backend. Originally, routes came from the Google Maps APIs through the `backend` service, which is still included. After the course, they were switched to services that need no paid key.

The `microservice` folder contains a separate API that returns the district and its travel times for given coordinates.

## Run it

Copy `.env.example` to `.env`, add a free [Mapbox](https://account.mapbox.com) token, then run:

```bash
docker compose up --build
```

Open http://localhost:3000. No other key is needed.

## Data

District statistics: [daten.berlin.de](https://daten.berlin.de). The travel-time data was provided for the course. The travel times shown come from this data, so they can differ from the route drawn on the map.
