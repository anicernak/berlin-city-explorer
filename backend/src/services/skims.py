import csv
import os
from functools import lru_cache
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Tuple

DEFAULT_DATA_DIR = (
    Path(__file__).resolve().parents[3] / "frontend" / "nextjs" / "public" / "skims"
)


def _ensure_file(path: Path) -> Path:
    if not path.exists():
        raise FileNotFoundError(
            f"Skim data file '{path}' was not found. "
            "Set SKIM_DATA_DIR to the folder that contains the CSV exports."
        )
    return path


def _get_data_dir() -> Path:
    dir_from_env = os.getenv("SKIM_DATA_DIR")
    path = Path(dir_from_env) if dir_from_env else DEFAULT_DATA_DIR
    if not path.exists():
        raise FileNotFoundError(
            f"Skim data directory '{path}' is missing. "
            "Provide the CSV exports or override SKIM_DATA_DIR."
        )
    return path


def _load_matrix(file_name: str) -> Dict[int, Dict[int, float]]:
    file_path = _ensure_file(_get_data_dir() / file_name)
    matrix: Dict[int, Dict[int, float]] = {}

    with file_path.open("r", encoding="utf-8") as handle:
        reader = csv.DictReader(handle, delimiter=";")
        for row in reader:
            try:
                origin = int(row["FROM"])
                destination = int(row["TO"])
                value = float(row["VALUE"])
            except (KeyError, ValueError) as exc:
                raise ValueError(
                    f"Invalid row in {file_name}: {row}"
                ) from exc

            if origin not in matrix:
                matrix[origin] = {}
            matrix[origin][destination] = value

    return matrix


def _group_coordinates(file_name: str) -> Dict[int, List[Tuple[int, float, float]]]:
    file_path = _ensure_file(_get_data_dir() / file_name)
    grouped: Dict[int, List[Tuple[int, float, float]]] = {}

    with file_path.open("r", encoding="utf-8") as handle:
        reader = csv.DictReader(handle, delimiter=";")
        for row in reader:
            try:
                zone = int(row["ZONE"])
                point_index = int(row["POINT_INDEX"])
                x_coord = float(row["X"])
                y_coord = float(row["Y"])
            except (KeyError, ValueError) as exc:
                raise ValueError(
                    f"Invalid coordinate row in {file_name}: {row}"
                ) from exc

            grouped.setdefault(zone, []).append((point_index, x_coord, y_coord))

    return grouped


@lru_cache(maxsize=1)
def car_travel_times() -> Dict[int, Dict[int, float]]:
    return _load_matrix("car_travel_times.csv")


@lru_cache(maxsize=1)
def pt_travel_times() -> Dict[int, Dict[int, float]]:
    return _load_matrix("pt_travel_times.csv")


@lru_cache(maxsize=1)
def zone_geojson() -> Dict[int, Dict]:
    grouped = _group_coordinates("zone_coordinates.csv")
    geometries: Dict[int, Dict] = {}

    for zone, points in grouped.items():
        # sort vertices by the provided index to reconstruct polygon rings
        ordered = [
            (x_coord, y_coord)
            for _, x_coord, y_coord in sorted(points, key=lambda record: record[0])
        ]
        if len(ordered) < 3:
            continue

        # close polygon if needed
        if ordered[0] != ordered[-1]:
            ordered.append(ordered[0])

        geometries[zone] = {
            "type": "Feature",
            "properties": {"zoneId": zone},
            "geometry": {
                "type": "Polygon",
                "coordinates": [ordered],
            },
        }

    return geometries


def _zone_exists(zone_id: int) -> bool:
    return zone_id in zone_geojson()


def _destination_ids(zone_id: int) -> Iterable[int]:
    destinations = set()
    destinations.update(car_travel_times().get(zone_id, {}).keys())
    destinations.update(pt_travel_times().get(zone_id, {}).keys())
    return destinations


def get_zone_detail(zone_id: int) -> Dict:
    if not _zone_exists(zone_id):
        raise ValueError(f"Zone {zone_id} not found")

    comparisons = []
    for target in sorted(_destination_ids(zone_id)):
        comparisons.append(
            {
                "target_zone": target,
                "car_travel_time": car_travel_times().get(zone_id, {}).get(target),
                "pt_travel_time": pt_travel_times().get(zone_id, {}).get(target),
            }
        )

    return {
        "zone_id": zone_id,
        "geometry": zone_geojson()[zone_id],
        "comparisons": comparisons,
    }


def _lookup_travel_time(
    matrix: Dict[int, Dict[int, float]], origin: int, destination: int
) -> Optional[float]:
    return matrix.get(origin, {}).get(destination)


def get_pair_travel_times(
    origin_zone: int, destination_zone: int, include_reverse: bool = True
) -> Dict[str, Optional[float]]:
    if not _zone_exists(origin_zone) or not _zone_exists(destination_zone):
        missing = [
            zone for zone in (origin_zone, destination_zone) if not _zone_exists(zone)
        ]
        missing_str = ",".join(str(zone) for zone in missing)
        raise ValueError(f"Zone(s) {missing_str} not found")

    payload = {
        "origin_zone": origin_zone,
        "destination_zone": destination_zone,
        "car_travel_time": _lookup_travel_time(
            car_travel_times(), origin_zone, destination_zone
        ),
        "pt_travel_time": _lookup_travel_time(
            pt_travel_times(), origin_zone, destination_zone
        ),
    }

    if include_reverse:
        payload.update(
            {
                "car_travel_time_reverse": _lookup_travel_time(
                    car_travel_times(), destination_zone, origin_zone
                ),
                "pt_travel_time_reverse": _lookup_travel_time(
                    pt_travel_times(), destination_zone, origin_zone
                ),
            }
        )

    return payload
