import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi_versioning import version, VersionedFastAPI
from starlette.middleware import Middleware

from routes.dummy import router as dummy_router
from routes.districts import router as districts_router

# CORS Configuration
# Set CORS_ORIGINS environment variable to specify allowed origins
# Use "*" to allow all origins (useful for development/public APIs)
# Example: CORS_ORIGINS="*" or CORS_ORIGINS="https://myapp.com,https://backend.myapp.com"
cors_origins_env = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")

if cors_origins_env == "*":
    # Allow all origins
    allow_origins = ["*"]
    allow_credentials = False  # Cannot use credentials with wildcard origin
else:
    # Parse specific origins
    allow_origins = [o.strip() for o in cors_origins_env.split(",") if o.strip()]
    allow_credentials = True

cors_middleware = Middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=allow_credentials,
    allow_methods=["*"],
    allow_headers=["*"]
)

# API Description with Teaser Image
description = """
# Berlin Districts Microservice API

![Berlin Districts](/teaser_image.png)

## Overview

A versioned REST API microservice that provides comprehensive Berlin district information with transportation skim data based on geographic coordinates.

### What This API Does

This microservice accepts geographic coordinates (latitude/longitude) and returns:
- ✅ **Identification** of the Berlin district containing those coordinates
- 🗺️ **GeoJSON FeatureCollection** of all 97 Berlin districts
- 🚗🚇 **Skim data** (travel times, distances, frequencies) from the selected district to all other districts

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

### Example Use Case

**Input:** `(52.520008, 13.404954)` (Brandenburger Tor)  
**Output:** 
- Identified district: **Mitte** (Zone 75)
- Complete GeoJSON with travel data from Mitte to all 97 districts
- Includes: car times, public transport times, distances, frequencies, and more

### Features

- 🎯 **Point-in-Polygon** detection for precise district identification
- 📊 **13 skim metrics** per district pair (distances, times, frequencies)
- 🔄 **API versioning** for backward compatibility
- 🚀 **Fast performance** with optimized spatial queries
- 📝 **Comprehensive validation** with detailed error messages

### Transportation Skim Metrics

Each district pair includes:
- **Beeline distance** - Direct line distance
- **Car metrics** - Distance and travel time by car
- **Public transport metrics** - Access time, travel time, egress time, distances, frequencies
- **Transfer data** - Number of transfers, train usage shares

## API Versioning

**Current version:** v1  
**Base URL:** https://api.group-p7.webdev-25.ivia.isginf.ch

Access versioned endpoints at:
- `/v1/` - Version 1 endpoints
- `/latest/` - Always points to the latest version
"""

# The call to VersionedFastAPI() must receive the same parameters as FastAPI().
# See: https://github.com/DeanWay/fastapi-versioning#extra-fastapi-constructor-arguments
fastapi_args = {
    "title": "Berlin Districts Microservice API",
    "description": description,
    "version": "1.0.0",
    "contact": {
        "name": "Group P7",
        "url": "https://api.group-p7.webdev-25.ivia.isginf.ch",
    },
    "license_info": {
        "name": "MIT",
    },
}

base_app = FastAPI(**fastapi_args, middleware=[cors_middleware])

base_app.include_router(dummy_router)
base_app.include_router(districts_router)

app = VersionedFastAPI(base_app,
                       version_format='{major}',
                       prefix_format='/v{major}',
                       enable_latest=False,
                       docs_url=None,  # Disable parent docs
                       redoc_url=None,
                       openapi_url=None)

# Mount v1 docs at root level
from fastapi.openapi.docs import get_swagger_ui_html, get_redoc_html
from fastapi import Request

@app.get("/docs", include_in_schema=False)
async def custom_swagger_ui_html():
    return get_swagger_ui_html(
        openapi_url="/v1/openapi.json",
        title=fastapi_args["title"] + " - Swagger UI",
    )

@app.get("/redoc", include_in_schema=False)
async def redoc_html():
    return get_redoc_html(
        openapi_url="/v1/openapi.json",
        title=fastapi_args["title"] + " - ReDoc",
    )

@app.get("/openapi.json", include_in_schema=False)
async def custom_openapi(request: Request):
    # Redirect to v1 openapi
    from fastapi.responses import RedirectResponse
    return RedirectResponse(url="/v1/openapi.json")


##################################################################
# THE FOLLOWING ENDPOINTS SHOULD BE UNVERSIONED, AND, THEREFORE, #
# HAVE TO BE DECLARED AFTER THE CALL TO VersionedFastAPI()       #
##################################################################

@app.get("/health", tags=["Monitoring"])
@version(0)
async def health():
    return {"status": "ok"}

@app.get("/teaser_image.png", include_in_schema=False)
@version(0)
async def teaser_image():
    """Serve the teaser image for API documentation."""
    teaser_path = os.path.join(os.path.dirname(__file__), "teaser_image.png")
    return FileResponse(teaser_path, media_type="image/png")
