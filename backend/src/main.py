import os
import requests
import polyline

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from routes.dummy import router as dummy_router
from routes.skims import router as skims_router

GOOGLE_KEY = os.getenv("NEXT_PUBLIC_GOOGLE_API_KEY", "")

# Websites that may call this API, as a comma-separated list
origins = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000").split(",")

app = FastAPI(
    title="FWE'25 Backend API",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in origins if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(dummy_router)
app.include_router(skims_router)


@app.get("/health")
async def health():
    return {"status": "ok"}


def safe_request(method: str, url: str, timeout_s: int = 20, **kwargs):
    try:
        resp = requests.request(method, url, timeout=timeout_s, **kwargs)
    except requests.RequestException as e:
        raise HTTPException(
            status_code=502,
            detail={
                "message": "Upstream request failed",
                "url": url,
                "error": str(e),
            },
        )

    if not resp.ok:
        raise HTTPException(
            status_code=502,
            detail={
                "message": "Upstream returned non 200",
                "url": url,
                "status_code": resp.status_code,
                "content_type": resp.headers.get("content-type"),
                "body_preview": resp.text[:300],
            },
        )

    try:
        return resp.json()
    except ValueError:
        raise HTTPException(
            status_code=502,
            detail={
                "message": "Upstream did not return JSON",
                "url": url,
                "content_type": resp.headers.get("content-type"),
                "body_preview": resp.text[:300],
            },
        )


def seconds_from_duration(value):
    if value is None:
        return None
    if isinstance(value, str) and value.endswith("s"):
        num = value[:-1]
        return int(num) if num.isdigit() else None
    if isinstance(value, dict):
        v = value.get("value")
        return int(v) if isinstance(v, (int, float)) else None
    if isinstance(value, (int, float)):
        return int(value)
    return None


def decode_google_polyline(encoded: str):
    if not encoded or not isinstance(encoded, str):
        return []
    coords = polyline.decode(encoded)
    return [[lon, lat] for lat, lon in coords]


def google_car_route(start_lon, start_lat, end_lon, end_lat):
    if not GOOGLE_KEY:
        raise HTTPException(status_code=500, detail="Missing GOOGLE_MAPS_API_KEY")

    url = "https://routes.googleapis.com/directions/v2:computeRoutes"

    headers = {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": GOOGLE_KEY,
        "X-Goog-FieldMask": (
            "routes.distanceMeters,"
            "routes.duration,"
            "routes.polyline.encodedPolyline,"
            "routes.legs.steps.distanceMeters,"
            "routes.legs.steps.staticDuration,"
            "routes.legs.steps.polyline.encodedPolyline"
        ),
    }

    payload = {
        "origin": {"location": {"latLng": {"latitude": start_lat, "longitude": start_lon}}},
        "destination": {"location": {"latLng": {"latitude": end_lat, "longitude": end_lon}}},
        "travelMode": "DRIVE",
        "polylineQuality": "OVERVIEW",
    }

    data = safe_request("POST", url, headers=headers, json=payload)
    routes = data.get("routes") or []

    if not routes:
        raise HTTPException(status_code=404, detail="No car route found")

    return routes[0]


def google_pt_route(start_lon, start_lat, end_lon, end_lat):
    if not GOOGLE_KEY:
        raise HTTPException(status_code=500, detail="Missing GOOGLE_MAPS_API_KEY")

    url = "https://maps.googleapis.com/maps/api/directions/json"
    params = {
        "origin": f"{start_lat},{start_lon}",
        "destination": f"{end_lat},{end_lon}",
        "mode": "transit",
        "key": GOOGLE_KEY,
    }

    data = safe_request("GET", url, params=params)

    if data.get("status") != "OK":
        raise HTTPException(
            status_code=502,
            detail={
                "message": "Google transit routing not OK",
                "google_status": data.get("status"),
                "error_message": data.get("error_message"),
            },
        )

    return data


def normalize_car_to_osrm_like(route: dict):
    route_poly = ((route.get("polyline") or {}).get("encodedPolyline")) or ""
    coords = decode_google_polyline(route_poly)

    legs_out = []

    legs = route.get("legs") or []
    if legs:
        steps = legs[0].get("steps") or []
        for i, step in enumerate(steps):
            step_poly = ((step.get("polyline") or {}).get("encodedPolyline")) or ""
            step_coords = decode_google_polyline(step_poly)

            legs_out.append(
                {
                    "leg_index": i,
                    "mode": "car",
                    "distance_m": step.get("distanceMeters"),
                    "duration_s": seconds_from_duration(step.get("staticDuration")),
                    "geometry": {"type": "LineString", "coordinates": step_coords},
                }
            )

    return {
        "routes": [
            {
                "distance_m": route.get("distanceMeters"),
                "duration_s": seconds_from_duration(route.get("duration")),
                "geometry": {"type": "LineString", "coordinates": coords},
                "legs": legs_out,
            }
        ]
    }


def normalize_pt_to_osrm_like(data: dict):
    routes = data.get("routes") or []
    if not routes:
        return {"routes": []}

    leg0 = (routes[0].get("legs") or [None])[0]
    if not leg0:
        return {"routes": []}

    all_coords = []
    legs_out = []

    steps = leg0.get("steps") or []
    for i, step in enumerate(steps):
        poly = (step.get("polyline") or {}).get("points") or ""
        coords = decode_google_polyline(poly)

        if coords:
            all_coords.extend(coords)

        legs_out.append(
            {
                "leg_index": i,
                "mode": "pt",
                "step_mode": step.get("travel_mode"),
                "distance_m": (step.get("distance") or {}).get("value"),
                "duration_s": seconds_from_duration(step.get("duration")),
                "geometry": {"type": "LineString", "coordinates": coords},
            }
        )

    return {
        "routes": [
            {
                "geometry": {"type": "LineString", "coordinates": all_coords},
                "legs": legs_out,
                "duration_s": seconds_from_duration(leg0.get("duration")),
                "distance_m": (leg0.get("distance") or {}).get("value"),
            }
        ]
    }


@app.get("/api/routes")
async def calc_route(
    start_lon: float,
    start_lat: float,
    end_lon: float,
    end_lat: float,
    vehicle_type: int,
):
    types = {1: "car", 2: "pt"}
    vehicle = types.get(vehicle_type)

    if vehicle is None:
        raise HTTPException(status_code=400, detail="Invalid vehicle_type")

    if vehicle == "car":
        route = google_car_route(start_lon, start_lat, end_lon, end_lat)
        return normalize_car_to_osrm_like(route)

    if vehicle == "pt":
        pt = google_pt_route(start_lon, start_lat, end_lon, end_lat)
        return normalize_pt_to_osrm_like(pt)
