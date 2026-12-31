from fastapi import APIRouter, HTTPException, Query

from models.schemas import DistrictDetail, TravelTimeResponse
from services.skims import get_pair_travel_times, get_zone_detail

router = APIRouter(prefix="/skims", tags=["Skims"])


@router.get("/districts/{zone_id}", response_model=DistrictDetail)
async def district_detail(zone_id: int):
    try:
        return get_zone_detail(zone_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("/travel-times", response_model=TravelTimeResponse)
async def travel_times(
    origin: int = Query(..., description="Origin zone id"),
    destination: int = Query(..., description="Destination zone id"),
    include_reverse: bool = Query(
        True, description="Include travel times for the reverse direction"
    ),
):
    if origin == destination:
        raise HTTPException(
            status_code=400, detail="Origin and destination must be different zones"
        )

    try:
        return get_pair_travel_times(origin, destination, include_reverse)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
