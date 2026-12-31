from typing import Optional, List, Dict, Any

from pydantic import BaseModel, Field


class TestData(BaseModel):
    some_text: Optional[str] = None
    random_number: Optional[str] = None


class CoordinateInput(BaseModel):
    """Input model for coordinate-based district queries"""
    latitude: float = Field(
        ..., 
        description="Latitude coordinate in decimal degrees", 
        ge=-90, 
        le=90,
        examples=[52.520008]
    )
    longitude: float = Field(
        ..., 
        description="Longitude coordinate in decimal degrees", 
        ge=-180, 
        le=180,
        examples=[13.404954]
    )
    
    model_config = {
        "json_schema_extra": {
            "examples": [
                {
                    "latitude": 52.520008,
                    "longitude": 13.404954,
                    "description": "Brandenburger Tor, Mitte"
                },
                {
                    "latitude": 52.5200,
                    "longitude": 13.4050,
                    "description": "Near Brandenburger Tor"
                }
            ]
        }
    }


class SkimData(BaseModel):
    """Transportation skim data between districts"""
    beeline_distance: Optional[float] = Field(None, description="Direct line distance in meters", examples=[3081.747])
    car_distance: Optional[float] = Field(None, description="Road distance by car in meters", examples=[4521.32])
    car_travel_time: Optional[float] = Field(None, description="Travel time by car in minutes", examples=[12.5])
    pt_access_time: Optional[float] = Field(None, description="Time to access public transport in minutes", examples=[5.2])
    pt_adaption_time: Optional[float] = Field(None, description="Public transport adaptation time in minutes", examples=[3.1])
    pt_distance: Optional[float] = Field(None, description="Public transport route distance in meters", examples=[5234.12])
    pt_egress_time: Optional[float] = Field(None, description="Time to egress from public transport in minutes", examples=[4.3])
    pt_frequency: Optional[float] = Field(None, description="Public transport service frequency (departures per hour)", examples=[8.5])
    pt_train_distance_share: Optional[float] = Field(None, description="Share of distance traveled by train (0-1)", examples=[0.65])
    pt_train_traveltime_share: Optional[float] = Field(None, description="Share of travel time on train (0-1)", examples=[0.58])
    pt_transfer_count: Optional[float] = Field(None, description="Average number of transfers required", examples=[1.2])
    pt_travel_time: Optional[float] = Field(None, description="Total public transport travel time in minutes", examples=[25.7])


class DistrictFeature(BaseModel):
    """GeoJSON Feature representing a district with skim data"""
    type: str = "Feature"
    geometry: Dict[str, Any]
    properties: Dict[str, Any]
    skim_data: Optional[SkimData] = Field(None, description="Skim data relative to selected district")


class DistrictResponse(BaseModel):
    """GeoJSON FeatureCollection with all Berlin districts and transportation skim data"""
    type: str = Field(default="FeatureCollection", description="GeoJSON type identifier")
    selected_district: Dict[str, Any] = Field(
        ..., 
        description="Information about the district identified by the input coordinates",
        examples=[{
            "zone_id": 75,
            "name": "Mitte",
            "properties": {
                "OBJECTID": 75,
                "schlüssel": "110000010101",
                "name": "Mitte",
                "gdf": 1
            }
        }]
    )
    features: List[DistrictFeature] = Field(
        ..., 
        description="All 97 Berlin districts with their geometries and skim data relative to the selected district"
    )


class ErrorResponse(BaseModel):
    """Error response when coordinates are not in any district"""
    error: str
    message: str
    coordinates: Dict[str, float]
