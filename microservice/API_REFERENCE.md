# API Quick Reference Card

## Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `GET` | `/health` | Health check |
| `POST` | `/v1/districts/by-coordinates` | Get districts by coordinates (JSON body) |
| `GET` | `/v1/districts/by-coordinates` | Get districts by coordinates (query params) |
| `GET` | `/docs` | Interactive API documentation |

## Request Format

### POST Request
```json
{
  "latitude": 52.520008,
  "longitude": 13.404954
}
```

### GET Request
```
?latitude=52.520008&longitude=13.404954
```

## Response Structure

```
Response Root
├── type: "FeatureCollection"
├── selected_district
│   ├── zone_id: 75
│   ├── name: "Mitte"
│   └── properties: {...}
└── features [97 districts]
    └── [0..96]
        ├── type: "Feature"
        ├── geometry
        │   ├── type: "Polygon"
        │   └── coordinates: [[lon, lat], ...]
        ├── properties
        │   ├── OBJECTID: 1
        │   ├── name: "Rahnsdorf"
        │   ├── schlüssel: "110000090912"
        │   └── gdf: 21442809
        └── skim_data
            ├── beeline_distance: 23308.428 (meters)
            ├── car_distance: 46140.55 (meters)
            ├── car_travel_time: 3553.3062 (minutes)
            ├── pt_access_time: 352.01315 (minutes)
            ├── pt_adaption_time: 206.53757 (minutes)
            ├── pt_distance: 58735.164 (meters)
            ├── pt_egress_time: 227.04385 (minutes)
            ├── pt_frequency: 0.053333335
            ├── pt_train_distance_share: 0.6789012 (ratio)
            ├── pt_train_traveltime_share: 0.71234566 (ratio)
            ├── pt_transfer_count: 2.1 (count)
            └── pt_travel_time: 4338.263 (minutes)
```

## Key Facts

- **Total Districts**: 97 (always returned)
- **Skim Data Direction**: FROM selected district TO each district
- **Coordinate Format**: 
  - Input: `[latitude, longitude]`
  - GeoJSON: `[longitude, latitude]`
- **Units**: 
  - Distances: meters
  - Times: minutes
  - Shares: ratio (0-1)

## Common Use Cases

### 1. Find District by Location
```bash
curl "http://localhost:8000/v1/districts/by-coordinates?latitude=52.52&longitude=13.40"
```

### 2. Get Travel Times from District
Response includes `skim_data.pt_travel_time` for each district showing public transport time.

### 3. Calculate Distances
Response includes:
- `beeline_distance` - straight line
- `car_distance` - by road
- `pt_distance` - by public transport

### 4. Analyze Accessibility
Use `pt_transfer_count` and `pt_frequency` to determine how well-connected districts are.

## Error Handling

**404 - Coordinates Not in Berlin**
```json
{
  "detail": {
    "error": "COORDINATES_NOT_IN_DISTRICT",
    "message": "The provided coordinates (...) are not within any Berlin district.",
    "coordinates": {"latitude": ..., "longitude": ...}
  }
}
```

## Sample Coordinates

| Location | Latitude | Longitude |
|----------|----------|-----------|
| Brandenburger Tor | 52.516275 | 13.377704 |
| Alexanderplatz | 52.521918 | 13.413215 |
| Reichstag | 52.518623 | 13.376198 |
| TV Tower | 52.520815 | 13.409419 |
| Tempelhofer Feld | 52.473580 | 13.404210 |

## Quick Commands

```bash
# Health Check
curl http://localhost:8000/health

# Get Districts (POST)
curl -X POST http://localhost:8000/v1/districts/by-coordinates \
  -H "Content-Type: application/json" \
  -d '{"latitude": 52.52, "longitude": 13.40}'

# Get Districts (GET)
curl "http://localhost:8000/v1/districts/by-coordinates?latitude=52.52&longitude=13.40"

# Open API Docs
open http://localhost:8000/docs
```
