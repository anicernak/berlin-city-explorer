"""Districts API endpoints"""

from fastapi import APIRouter, HTTPException, Query
from fastapi_versioning import version

from models.schemas import CoordinateInput, DistrictResponse, ErrorResponse
from services.districts import district_service

router = APIRouter(prefix="/districts", tags=["Districts"])


@router.post(
    "/by-coordinates", 
    response_model=DistrictResponse,
    summary="Get districts by coordinates",
    description="""
    **Identify a Berlin district by coordinates and get transportation skim data**
    
    This endpoint performs a point-in-polygon check to identify which Berlin district 
    contains the provided coordinates, then returns all 97 districts with transportation
    skim data relative to the identified district.
    
    **Example:** Input coordinates `(52.520008, 13.404954)` (Brandenburger Tor) will:
    1. Identify the district as **Mitte** (Zone 75)
    2. Return all 97 districts with travel data FROM Mitte TO each district
    
    **Use cases:**
    - Interactive map applications showing travel times from a selected location
    - Accessibility analysis from specific points of interest
    - Transportation planning and route optimization
    """,
    responses={
        200: {
            "description": "Successfully identified district and retrieved skim data",
            "content": {
                "application/json": {
                    "example": {
                        "type": "FeatureCollection",
                        "selected_district": {
                            "zone_id": 75,
                            "name": "Mitte",
                            "properties": {
                                "OBJECTID": 75,
                                "schlüssel": "110000010101",
                                "name": "Mitte"
                            }
                        },
                        "features": [
                            {
                                "type": "Feature",
                                "geometry": {"type": "Polygon", "coordinates": []},
                                "properties": {"name": "Charlottenburg"},
                                "skim_data": {
                                    "beeline_distance": 3081.747,
                                    "car_distance": 4521.32,
                                    "car_travel_time": 12.5,
                                    "pt_travel_time": 25.7
                                }
                            }
                        ]
                    }
                }
            }
        },
        404: {
            "description": "Coordinates not within any Berlin district",
            "content": {
                "application/json": {
                    "example": {
                        "error": "COORDINATES_NOT_IN_DISTRICT",
                        "message": "The provided coordinates (51.5074, -0.1278) are not within any Berlin district.",
                        "coordinates": {
                            "latitude": 51.5074,
                            "longitude": -0.1278
                        }
                    }
                }
            }
        },
        422: {
            "description": "Validation error - invalid coordinate values"
        }
    }
)
@version(1)
async def get_districts_by_coordinates(coordinates: CoordinateInput):
    """
    Get all Berlin districts with their skim data relative to the district
    containing the provided coordinates.
    
    Args:
        coordinates: Latitude and longitude coordinates
        
    Returns:
        GeoJSON FeatureCollection with all districts and their skim data
        
    Raises:
        HTTPException: If coordinates are not within any Berlin district
    """
    # Find the district containing the coordinates
    result = district_service.find_district_by_coordinates(
        coordinates.latitude,
        coordinates.longitude
    )
    
    if result is None:
        raise HTTPException(
            status_code=404,
            detail={
                "error": "COORDINATES_NOT_IN_DISTRICT",
                "message": f"The provided coordinates ({coordinates.latitude}, {coordinates.longitude}) are not within any Berlin district.",
                "coordinates": {
                    "latitude": coordinates.latitude,
                    "longitude": coordinates.longitude
                }
            }
        )
    
    selected_district, zone_id = result
    
    # Get all districts with skim data relative to the selected district
    enriched_features = district_service.get_all_districts_with_skim_data(zone_id)
    
    # Build response
    response = {
        "type": "FeatureCollection",
        "selected_district": {
            "zone_id": zone_id,
            "name": selected_district['properties'].get('name'),
            "properties": selected_district['properties']
        },
        "features": enriched_features
    }
    
    return response


@router.get("/by-coordinates", response_model=DistrictResponse)
@version(1)
async def get_districts_by_coordinates_query(
    latitude: float = Query(..., description="Latitude coordinate", ge=-90, le=90),
    longitude: float = Query(..., description="Longitude coordinate", ge=-180, le=180)
):
    """
    Get all Berlin districts with their skim data relative to the district
    containing the provided coordinates (GET endpoint).
    
    Args:
        latitude: Latitude coordinate
        longitude: Longitude coordinate
        
    Returns:
        GeoJSON FeatureCollection with all districts and their skim data
        
    Raises:
        HTTPException: If coordinates are not within any Berlin district
    """
    coordinates = CoordinateInput(latitude=latitude, longitude=longitude)
    return await get_districts_by_coordinates(coordinates)
