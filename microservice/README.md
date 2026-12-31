# Berlin Districts Microservice API

A versioned REST API microservice that provides Berlin district information with skim data based on coordinates.

## Overview

This microservice accepts geographic coordinates (latitude/longitude) and returns:
- Identification of the Berlin district containing those coordinates
- A GeoJSON FeatureCollection of all Berlin districts
- Skim data (travel times, distances, etc.) from the selected district to all other districts

If the coordinates are not within any Berlin district, an appropriate error response is returned.

### How It Works

```
1. Input: Coordinates (lat, lon)
         ↓
2. Point-in-Polygon Check
         ↓
3. Identify District (e.g., "Mitte", Zone ID: 75)
         ↓
4. Load Skim Data FROM District 75 TO all districts (1-97)
         ↓
5. Return: GeoJSON with all 97 districts + their skim data
```

**Example Flow**:
- You provide: `(52.520008, 13.404954)` (Brandenburger Tor)
- API identifies: **Mitte** district (Zone 75)
- API loads: Travel data FROM Mitte TO all 97 districts
- You receive: Complete Berlin map + "How far is each district from Mitte?"

## API Version

Current version: **v1**

## Endpoints

### POST /v1/districts/by-coordinates

Get all Berlin districts with skim data relative to a district identified by coordinates.

**Request Body:**
```json
{
  "latitude": 52.520008,
  "longitude": 13.404954
}
```

**Response (200 OK):**
```json
{
  "type": "FeatureCollection",
  "selected_district": {
    "zone_id": 97,
    "name": "Blankenfelde",
    "properties": {
      "OBJECTID": 97,
      "schlüssel": "110000030308",
      "name": "Blankenfelde",
      "gdf": 139
    }
  },
  "features": [
    {
      "type": "Feature",
      "geometry": { ... },
      "properties": { ... },
      "skim_data": {
        "beeline_distance": 3081.747,
        "car_distance": 4521.32,
        "car_travel_time": 12.5,
        "pt_access_time": 5.2,
        "pt_adaption_time": 3.1,
        "pt_distance": 5234.12,
        "pt_egress_time": 4.3,
        "pt_frequency": 8.5,
        "pt_train_distance_share": 0.65,
        "pt_train_traveltime_share": 0.58,
        "pt_transfer_count": 1.2,
        "pt_travel_time": 25.7
      }
    },
    ...
  ]
}
```

**Error Response (404 Not Found):**
```json
{
  "detail": {
    "error": "COORDINATES_NOT_IN_DISTRICT",
    "message": "The provided coordinates (52.0, 13.0) are not within any Berlin district.",
    "coordinates": {
      "latitude": 52.0,
      "longitude": 13.0
    }
  }
}
```

### GET /v1/districts/by-coordinates

Alternative GET endpoint with query parameters.

**Query Parameters:**
- `latitude` (float, required): Latitude coordinate (-90 to 90)
- `longitude` (float, required): Longitude coordinate (-180 to 180)

**Example:**
```
GET /v1/districts/by-coordinates?latitude=52.520008&longitude=13.404954
```

Response format is the same as the POST endpoint.

## Response Structure

### Complete GeoJSON Response Format

The API returns a **GeoJSON FeatureCollection** with the following structure:

```json
{
  "type": "FeatureCollection",
  "selected_district": {
    "zone_id": 75,
    "name": "Mitte",
    "properties": {
      "OBJECTID": 75,
      "schlüssel": "110000010101",
      "name": "Mitte",
      "gdf": 104
    }
  },
  "features": [
    {
      "type": "Feature",
      "geometry": {
        "type": "Polygon",
        "coordinates": [
          [
            [13.404954, 52.520008],
            [13.405123, 52.520145],
            ...
          ]
        ]
      },
      "properties": {
        "OBJECTID": 1,
        "schlüssel": "110000090912",
        "name": "Rahnsdorf",
        "gdf": 21442809
      },
      "skim_data": {
        "beeline_distance": 23308.428,
        "car_distance": 46140.55,
        "car_travel_time": 3553.3062,
        "pt_access_time": 352.01315,
        "pt_adaption_time": 206.53757,
        "pt_distance": 58735.164,
        "pt_egress_time": 227.04385,
        "pt_frequency": 0.053333335,
        "pt_train_distance_share": 0.6789012,
        "pt_train_traveltime_share": 0.71234566,
        "pt_transfer_count": 2.1,
        "pt_travel_time": 4338.263
      }
    },
    ... (96 more districts)
  ]
}
```

### Field Descriptions

#### Root Level
- **`type`** (string): Always "FeatureCollection" - indicates this is a GeoJSON collection
- **`selected_district`** (object): Information about the district containing the input coordinates
- **`features`** (array): Array of 97 district features with geometry and skim data

#### Selected District Object
- **`zone_id`** (integer): Unique zone identifier (1-97)
- **`name`** (string): Official district name in German
- **`properties`** (object): Complete district metadata

#### Feature Object
Each feature in the `features` array contains:

- **`type`** (string): Always "Feature"
- **`geometry`** (object): GeoJSON polygon geometry
  - **`type`** (string): "Polygon" or "MultiPolygon"
  - **`coordinates`** (array): Polygon coordinates as [longitude, latitude] pairs
- **`properties`** (object): District metadata
  - **`OBJECTID`** (integer): Unique identifier matching zone_id
  - **`schlüssel`** (string): Official Berlin district key (12 digits)
  - **`name`** (string): District name
  - **`gdf`** (integer): Geographic data field identifier
- **`skim_data`** (object): Travel metrics from selected district to this district

### Geometry Coordinates

⚠️ **Important**: GeoJSON uses **[longitude, latitude]** order (opposite of common usage):

```json
{
  "type": "Polygon",
  "coordinates": [
    [
      [13.404954, 52.520008],  // [longitude, latitude]
      [13.405123, 52.520145],
      ...
    ]
  ]
}
```

## Skim Data Fields

The `skim_data` object contains the following fields (all relative to the selected district):

| Field | Description | Unit |
|-------|-------------|------|
| `beeline_distance` | Straight-line distance | meters |
| `car_distance` | Driving distance | meters |
| `car_travel_time` | Driving time | minutes |
| `pt_access_time` | Public transport access time | minutes |
| `pt_adaption_time` | Public transport adaptation time | minutes |
| `pt_distance` | Public transport distance | meters |
| `pt_egress_time` | Public transport egress time | minutes |
| `pt_frequency` | Public transport frequency | - |
| `pt_train_distance_share` | Train distance share | ratio (0-1) |
| `pt_train_traveltime_share` | Train travel time share | ratio (0-1) |
| `pt_transfer_count` | Number of transfers | count |
| `pt_travel_time` | Total public transport time | minutes |

### Understanding the Response

**Total Districts**: The API always returns all **97 Berlin districts** in the `features` array.

**Skim Data Interpretation**:
- Each district's `skim_data` shows travel metrics **FROM** the selected district **TO** that district
- If you selected "Mitte" and see district "Charlottenburg", the skim data shows how to travel from Mitte to Charlottenburg
- `null` values indicate data is not available for that specific route

**Coordinate System**:
- Input: Latitude/Longitude (WGS84)
- GeoJSON geometry: [Longitude, Latitude] pairs
- Skim distances: Meters
- Skim times: Minutes (some may be in seconds, check field descriptions)

## Real-World Example

**Request**: Find district for Brandenburger Tor coordinates
```bash
curl -X POST "http://localhost:8000/v1/districts/by-coordinates" \
  -H "Content-Type: application/json" \
  -d '{"latitude": 52.516275, "longitude": 13.377704}'
```

**Response Summary**:
- Selected district: **Tiergarten** (Zone ID: 67)
- Returns: 97 districts with complete geometry
- Each district includes travel data from Tiergarten

**Sample District from Response**:
```json
{
  "type": "Feature",
  "properties": {
    "OBJECTID": 79,
    "name": "Charlottenburg"
  },
  "skim_data": {
    "beeline_distance": 4521.32,      // ~4.5 km straight line
    "car_distance": 6234.55,          // ~6.2 km by car
    "car_travel_time": 12.5,          // ~12.5 minutes driving
    "pt_travel_time": 25.7,           // ~26 minutes by public transport
    "pt_transfer_count": 1.2          // ~1 transfer needed
  }
}
```

This tells you: From Tiergarten to Charlottenburg is 4.5km straight line, 6.2km by car (12.5 min), or 26 min by public transport with about 1 transfer.

## Installation & Running

### Using Docker

```bash
cd microservice
docker build -t berlin-districts-api .
docker run -p 8000:8080 berlin-districts-api
```

**Note**: The container runs on port 8080 internally, mapped to port 8000 on your host.

#### With Custom CORS Configuration

**Allow all origins (public API):**
```bash
docker run -p 8000:8080 -e CORS_ORIGINS="*" berlin-districts-api
```

**Allow specific origins (your backend):**
```bash
docker run -p 8000:8080 \
  -e CORS_ORIGINS="https://your-backend.com,https://your-frontend.com" \
  berlin-districts-api
```

### Local Development

```bash
cd microservice
pip install -r requirements.txt
cd src
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

## CORS Configuration

The API uses CORS (Cross-Origin Resource Sharing) to control access from web applications.

### Environment Variable: `CORS_ORIGINS`

**Allow all origins (public API):**
```bash
export CORS_ORIGINS="*"
# or
docker run -e CORS_ORIGINS="*" ...
```

**Allow specific domains:**
```bash
export CORS_ORIGINS="https://myapp.com,https://api.myapp.com,http://localhost:3000"
# or
docker run -e CORS_ORIGINS="https://myapp.com,https://api.myapp.com" ...
```

**Default** (if not set):
```
http://localhost:3000,http://127.0.0.1:3000
```

### Examples

**Public API (anyone can access):**
```bash
docker run -d -p 8000:8080 \
  --name berlin-api \
  -e CORS_ORIGINS="*" \
  berlin-districts-api
```

**Production deployment with specific backend:**
```bash
docker run -d -p 8000:8080 \
  --name berlin-api \
  -e CORS_ORIGINS="https://backend.example.com,https://frontend.example.com" \
  berlin-districts-api
```

**Development with multiple local ports:**
```bash
docker run -d -p 8000:8080 \
  --name berlin-api \
  -e CORS_ORIGINS="http://localhost:3000,http://localhost:3001,http://localhost:5173" \
  berlin-districts-api
```

## Deployment

### Docker Compose

Create a `docker-compose.yml`:
```yaml
version: '3.8'

services:
  berlin-districts-api:
    build: ./microservice
    ports:
      - "8000:8080"
    environment:
      - CORS_ORIGINS=*  # or specify your domains
    restart: unless-stopped
```

Run with:
```bash
docker-compose up -d
```

### Kubernetes

See the `helm/` directory for Kubernetes deployment configurations.

### Cloud Platforms

The API can be deployed to:
- **AWS**: ECS, EKS, Lambda (with Mangum adapter)
- **Google Cloud**: Cloud Run, GKE
- **Azure**: Container Instances, AKS
- **Heroku**: Container deployment

Example for Cloud Run:
```bash
gcloud run deploy berlin-districts-api \
  --source . \
  --platform managed \
  --region europe-west1 \
  --allow-unauthenticated \
  --set-env-vars CORS_ORIGINS="*"
```

## API Documentation

Once the service is running, interactive API documentation is available at:
- Swagger UI: `http://localhost:8000/docs`
- ReDoc: `http://localhost:8000/redoc`

## Data Sources

- **GeoJSON**: `public/BerlinRBS_Ortsteile_2017.geojson` - Berlin district boundaries
- **Skim Data**: `public/skims/*.csv` - Transportation metrics between districts

## Technology Stack

- **Framework**: FastAPI 0.118.0
- **Versioning**: fastapi-versioning 0.10.0
- **Geospatial**: Shapely 2.0.0
- **Data Processing**: Pandas 2.2.0
- **Server**: Uvicorn 0.37.0

## Example Usage

### cURL

```bash
# POST request
curl -X POST "http://localhost:8000/v1/districts/by-coordinates" \
  -H "Content-Type: application/json" \
  -d '{"latitude": 52.520008, "longitude": 13.404954}'

# GET request
curl "http://localhost:8000/v1/districts/by-coordinates?latitude=52.520008&longitude=13.404954"
```

### Python

```python
import requests

# POST request
response = requests.post(
    "http://localhost:8000/v1/districts/by-coordinates",
    json={"latitude": 52.520008, "longitude": 13.404954}
)
data = response.json()

# GET request
response = requests.get(
    "http://localhost:8000/v1/districts/by-coordinates",
    params={"latitude": 52.520008, "longitude": 13.404954}
)
data = response.json()
```

### JavaScript

```javascript
// POST request
const response = await fetch('http://localhost:8000/v1/districts/by-coordinates', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ latitude: 52.520008, longitude: 13.404954 })
});
const data = await response.json();

// GET request
const response = await fetch(
  'http://localhost:8000/v1/districts/by-coordinates?latitude=52.520008&longitude=13.404954'
);
const data = await response.json();
```

## Health Check

A health check endpoint is available at:

```
GET /health
```

Returns:
```json
{"status": "ok"}
```
