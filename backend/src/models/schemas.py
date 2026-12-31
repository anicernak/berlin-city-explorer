from typing import Dict, List, Optional

from pydantic import BaseModel


class TestData(BaseModel):
    some_text: Optional[str] = None
    random_number: Optional[str] = None


class SkimComparison(BaseModel):
    target_zone: int
    car_travel_time: Optional[float] = None
    pt_travel_time: Optional[float] = None


class DistrictDetail(BaseModel):
    zone_id: int
    geometry: Dict
    comparisons: List[SkimComparison]


class TravelTimeResponse(BaseModel):
    origin_zone: int
    destination_zone: int
    car_travel_time: Optional[float] = None
    pt_travel_time: Optional[float] = None
    car_travel_time_reverse: Optional[float] = None
    pt_travel_time_reverse: Optional[float] = None
