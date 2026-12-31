# Berlin City Explorer

Interactive map showing how well Berlin's 97 districts are connected by car and public transport.

![Reachability map of Berlin](docs/reachability.jpg)

Team project for the Web Engineering course at ETH Zurich (November to December 2025).

## Features

- **Reachability:** how much of the city can be reached from each district within a chosen time
- **Public transport vs. car:** where taking the car is faster, and by how much
- **District details:** population, area, density and travel times from the selected district
- **Routes:** travel time and distance between two districts, drawn on the map
- **Search** with autocomplete

![Travel times from the Mitte district](docs/district.jpg)

## Team

| | Main contributions |
|---|---|
| **Annamaria Cernakova** | Travel-time API, district statistics and info box, color gradient along car and public transport routes |
| **Boris Kantor** | Search, heatmaps, transport modes, route animation |
| **Rahul Rahman** | Base map, routing API, deployment |

## Tech stack

- **Frontend:** Next.js, React, Mapbox GL
- **Backend:** Python, FastAPI, Google Maps APIs
- **Deployment:** Docker, Kubernetes (Helm)

The `microservice` folder contains a separate API that returns the district and its travel times for given coordinates.

## Run it

Copy `.env.example` to `.env`, add a free [Mapbox](https://account.mapbox.com) token, then run:

```bash
docker compose up --build
```

Open [Link](https://nextjs-psi-three-20.vercel.app). Note that a drawn route line for car and public transport routes also requires a Google Maps API key. Everything else works without one.

## Data

District statistics: [daten.berlin.de](https://daten.berlin.de). The travel-time data was provided for the course.
