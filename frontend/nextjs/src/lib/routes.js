// Loads routes directly in the browser, so no backend is needed:
//   car:              Mapbox Directions API (uses the map token)
//   public transport: VBB journeys via https://v6.vbb.transport.rest (no key)
//
// Both functions return { geometry, legs: [{ steps: [{ distance, duration }] }] }.
// The steps are used to color the route by speed.

const PUBLIC_TRANSPORT = 2;

async function getJson(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`Route service returned ${res.status}`);
  return res.json();
}

async function fetchCarRoute(start, end) {
  const params = new URLSearchParams({
    geometries: "geojson",
    overview: "full",
    steps: "true",
    access_token: process.env.NEXT_PUBLIC_MAPBOX_TOKEN ?? "",
  });
  const data = await getJson(
    `https://api.mapbox.com/directions/v5/mapbox/driving/${start.join(",")};${end.join(",")}?${params}`
  );
  return data.routes?.[0] ?? null;
}

// Next Tuesday at 10:00 UTC, so that the route does not depend on when the page is opened
function typicalDeparture() {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + ((2 - date.getUTCDay() + 7) % 7 || 7));
  date.setUTCHours(10, 0, 0, 0);
  return date.toISOString();
}

function stopCoords(stop) {
  const location = stop?.location ?? stop;
  return [location?.longitude, location?.latitude];
}

function distanceMeters([lon1, lat1], [lon2, lat2]) {
  const rad = Math.PI / 180;
  const x = (lon2 - lon1) * rad * Math.cos(((lat1 + lat2) / 2) * rad);
  const y = (lat2 - lat1) * rad;
  return Math.hypot(x, y) * 6371000;
}

async function fetchTransitRoute(start, end) {
  const params = new URLSearchParams({
    "from.longitude": start[0],
    "from.latitude": start[1],
    "from.address": "Start",
    "to.longitude": end[0],
    "to.latitude": end[1],
    "to.address": "Destination",
    departure: typicalDeparture(),
    results: "1",
    polylines: "true",
    remarks: "false",
  });
  const data = await getJson(`https://v6.vbb.transport.rest/journeys?${params}`);
  const coordinates = [];
  const steps = [];
  for (const leg of data.journeys?.[0]?.legs ?? []) {
    const line = (leg.polyline?.features ?? []).map((point) => point.geometry.coordinates);
    // Walks have no line, so connect their two ends
    const points = (line.length > 1 ? line : [stopCoords(leg.origin), stopCoords(leg.destination)])
      .filter((point) => point.every(Number.isFinite));
    let distance = 0;
    for (let i = 1; i < points.length; i++) distance += distanceMeters(points[i - 1], points[i]);
    coordinates.push(...points);
    steps.push({ distance, duration: (new Date(leg.arrival) - new Date(leg.departure)) / 1000 });
  }
  if (coordinates.length < 2) return null;
  return { geometry: { type: "LineString", coordinates }, legs: [{ steps }] };
}

export function fetchRoute(start, end, vehicleType) {
  return vehicleType === PUBLIC_TRANSPORT ? fetchTransitRoute(start, end) : fetchCarRoute(start, end);
}
