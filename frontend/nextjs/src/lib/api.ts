const API_BASE =
  (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "") ||
  "http://localhost:8000";

type ComparisonResponse = {
  target_zone: number;
  car_travel_time: number | null;
  pt_travel_time: number | null;
};

type DistrictResponse = {
  zone_id: number;
  geometry: GeoFeature;
  comparisons: ComparisonResponse[];
};

type TravelTimeResponse = {
  origin_zone: number;
  destination_zone: number;
  car_travel_time: number | null;
  pt_travel_time: number | null;
  car_travel_time_reverse?: number | null;
  pt_travel_time_reverse?: number | null;
};

export type GeoFeature = {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: {
    type: "Polygon";
    coordinates: number[][][];
  };
};

export type SkimComparison = {
  targetZone: number;
  carTravelTime: number | null;
  ptTravelTime: number | null;
};

export type DistrictDetail = {
  zoneId: number;
  geometry: GeoFeature;
  comparisons: SkimComparison[];
};

export type TravelTimes = {
  originZone: number;
  destinationZone: number;
  carTravelTime: number | null;
  ptTravelTime: number | null;
  carTravelTimeReverse?: number | null;
  ptTravelTimeReverse?: number | null;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
  });

  if (!response.ok) {
    const message = await response
      .json()
      .catch(() => ({ detail: response.statusText }));
    throw new Error(message.detail || "Request failed");
  }

  return (await response.json()) as T;
}

export async function fetchDistrictDetail(zoneId: number): Promise<DistrictDetail> {
  const result = await request<DistrictResponse>(`/skims/districts/${zoneId}`);
  return {
    zoneId: result.zone_id,
    geometry: result.geometry,
    comparisons: result.comparisons.map((comparison) => ({
      targetZone: comparison.target_zone,
      carTravelTime: comparison.car_travel_time,
      ptTravelTime: comparison.pt_travel_time,
    })),
  };
}

export async function fetchTravelTimes(
  originZone: number,
  destinationZone: number,
  includeReverse = true
): Promise<TravelTimes> {
  const params = new URLSearchParams({
    origin: originZone.toString(),
    destination: destinationZone.toString(),
    include_reverse: includeReverse ? "true" : "false",
  });

  const result = await request<TravelTimeResponse>(`/skims/travel-times?${params.toString()}`);

  return {
    originZone: result.origin_zone,
    destinationZone: result.destination_zone,
    carTravelTime: result.car_travel_time,
    ptTravelTime: result.pt_travel_time,
    carTravelTimeReverse: result.car_travel_time_reverse,
    ptTravelTimeReverse: result.pt_travel_time_reverse,
  };
}
