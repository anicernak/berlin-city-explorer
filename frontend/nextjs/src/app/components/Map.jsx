"use client";
import * as turf from "@turf/turf";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import mapboxgl from "mapbox-gl";

mapboxgl.accessToken = process.env.NEXT_PUBLIC_MAPBOX_TOKEN;
//NEXT_PUBLIC_BACKEND_URL='http://127.0.0.1:8000'

const genderLabels = {
  "1": "Male",
  "2": "Female",
  "3": "Diverse",
};

const ROUTE_METRICS = [
  { key: "carTravelTime", file: "/skims/car_travel_times.csv", label: "Car travel time", format: formatSeconds },
  { key: "carDistance", file: "/skims/car_distances.csv", label: "Car distance", format: formatDistance },
  { key: "ptTravelTime", file: "/skims/pt_travel_times.csv", label: "PT travel time", format: formatSeconds },
  { key: "ptDistance", file: "/skims/pt_distances.csv", label: "PT distance", format: formatDistance },
  { key: "beelineDistance", file: "/skims/beeline_distances.csv", label: "Beeline distance", format: formatDistance },
  { key: "ptTransfers", file: "/skims/pt_transfer_counts.csv", label: "Transfers", format: formatNumber(2) },
  { key: "ptAccessTime", file: "/skims/pt_access_times.csv", label: "PT access time", format: formatSeconds },
  { key: "ptEgressTime", file: "/skims/pt_egress_times.csv", label: "PT egress time", format: formatSeconds },
  { key: "ptFrequency", file: "/skims/pt_frequencies.csv", label: "Service frequency", format: formatNumber(2) },
  { key: "ptAdaptionTime", file: "/skims/pt_adaptiontimes.csv", label: "Adaptation time", format: formatSeconds },
  { key: "ptTrainDistanceShare", file: "/skims/pt_train_distance_shares.csv", label: "Train distance share", format: formatShare },
  { key: "ptTrainTravelTimeShare", file: "/skims/pt_train_traveltime_shares.csv", label: "Train travel time share", format: formatShare },
];

const ROUTE_MODE_OPTIONS = [
  { key: "car", label: "Car", vehicleType: 1, emoji: "🚘" },
  { key: "pt", label: "Public Transport", vehicleType: 2, emoji: "🚆" },
  { key: "beeline", label: "Beeline", vehicleType: null, emoji: "🐝" },
];

const ROUTE_LINE_COLORS = {
  car: "#ef4444",
  pt: "#2563eb",
  beeline: "#0f172a",
};
const ROUTE_LINE_WIDTH = 6;
const ROUTE_COMPARISON_WIDTH = {
  car: ROUTE_LINE_WIDTH,
  pt: ROUTE_LINE_WIDTH,
};
const ROUTE_BEELINE_WIDTH = ROUTE_LINE_WIDTH;

const ROUTE_MODE_METRIC_KEYS = {
  car: ["carTravelTime", "carDistance"],
  pt: [
    "ptTravelTime",
    "ptDistance",
    "ptTransfers",
    "ptAccessTime",
    "ptEgressTime",
    "ptFrequency",
    "ptAdaptionTime",
  ],
  beeline: ["beelineDistance"],
};

const HEATMAP_CONFIG = {
  car: {
    matrixKey: "carTravelTime",
    label: "Travel time (car)",
    unit: "min",
    color: "#dc2626",
    transform: (value) => (Number.isFinite(value) ? value / 60 : null),
  },
  pt: {
    matrixKey: "ptTravelTime",
    label: "Travel time (public transport)",
    unit: "min",
    color: "#dc2626",
    transform: (value) => (Number.isFinite(value) ? value / 60 : null),
  },
  beeline: {
    matrixKey: "beelineDistance",
    label: "Distance (beeline)",
    unit: "km",
    color: "#facc15",
    transform: (value) => (Number.isFinite(value) ? value / 1000 : null),
  },
};

const ACCESSIBILITY_COLOR_STOPS = [
  { stop: 0, color: "#dc2626" }, // red (poor)
  { stop: 40, color: "#f97316" }, // orange
  { stop: 60, color: "#facc15" }, // yellow
  { stop: 80, color: "#22c55e" }, // green
  { stop: 100, color: "#15803d" }, // dark green (best)
];

const ACCESSIBILITY_GRADIENT_CSS =
  "linear-gradient(90deg, #dc2626 0%, #f97316 25%, #facc15 50%, #22c55e 75%, #15803d 100%)";

// For travel-time heatmaps, green = fastest (best), red = slowest (worst).
const TRAVEL_TIME_COLOR_STOPS = [
  { stop: 0, color: "#22c55e" }, // green (best)
  { stop: 25, color: "#84cc16" },
  { stop: 50, color: "#facc15" },
  { stop: 75, color: "#f97316" },
  { stop: 100, color: "#b91c1c" }, // strong red (worst)
];
const TRAVEL_TIME_GRADIENT_CSS =
  "linear-gradient(90deg, #22c55e 0%, #84cc16 25%, #facc15 50%, #f97316 75%, #b91c1c 100%)";

const TRAVEL_TIME_COLOR_STOPS_PT = [
  { stop: 0, color: "#0ea5e9" }, // light blue (fastest)
  { stop: 25, color: "#2563eb" }, // blue
  { stop: 50, color: "#4c1d95" }, // indigo
  { stop: 75, color: "#7c3aed" }, // purple
  { stop: 100, color: "#a855f7" }, // lavender (slowest)
];

const ADVANTAGE_COLOR_STOPS = [
  { stop: -100, color: "#dc2626" },
  { stop: -40, color: "#f97316" },
  { stop: -10, color: "#facc15" },
  { stop: 0, color: "#cbd5e1" },
  { stop: 10, color: "#22c55e" },
  { stop: 40, color: "#16a34a" },
  { stop: 100, color: "#15803d" },
];

const ADVANTAGE_GRADIENT_CSS =
  "linear-gradient(90deg, #dc2626 0%, #f97316 20%, #facc15 35%, #cbd5e1 50%, #22c55e 65%, #16a34a 80%, #15803d 100%)";

const ADV_RATIO_MIN_ANCHOR = 1.488; // best observed avg PT/Car ratio (closer to 1 is better)
const ADV_RATIO_MAX_ANCHOR = 2.303; // worst observed avg PT/Car ratio

// helper functions to parse raw numeric values to readable text

function formatSeconds(value) {
  if (!Number.isFinite(value)) return "n/a";
  if (value < 60) return `${value.toFixed(0)} s`;
  return `${(value / 60).toFixed(1)} min`;
}

function formatDistance(value) {
  if (!Number.isFinite(value)) return "n/a";
  return value >= 1000 ? `${(value / 1000).toFixed(2)} km` : `${value.toFixed(0)} m`;
}

function formatNumber(precision = 2) {
  return (value) => (!Number.isFinite(value) ? "n/a" : value.toFixed(precision));
}

function formatShare(value) {
  if (!Number.isFinite(value)) return "n/a";
  return `${(value * 100).toFixed(1)}%`;
}

function formatLegendValue(value) {
  if (!Number.isFinite(value)) return "n/a";
  return value >= 10 ? Math.round(value) : value.toFixed(1);
}

function hexToRgba(hex, alpha) {
  if (typeof hex !== "string" || !hex.startsWith("#")) return hex;
  const normalized = hex.slice(1);
  if (normalized.length !== 6) {
    return hex;
  }
  const bigint = parseInt(normalized, 16);
  const r = (bigint >> 16) & 255;
  const g = (bigint >> 8) & 255;
  const b = bigint & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function interpolateColor(stops, value) {
  if (!Number.isFinite(value)) return stops?.[0]?.color || "#999";
  const clamped = Math.max(stops[0].stop, Math.min(stops[stops.length - 1].stop, value));
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (clamped >= a.stop && clamped <= b.stop) {
      const t = (clamped - a.stop) / (b.stop - a.stop || 1);
      const parse = (hex) => ({
        r: parseInt(hex.slice(1, 3), 16),
        g: parseInt(hex.slice(3, 5), 16),
        b: parseInt(hex.slice(5, 7), 16),
      });
      const ca = parse(a.color);
      const cb = parse(b.color);
      const mix = (x, y) => Math.round(x + (y - x) * t);
      return `#${[mix(ca.r, cb.r), mix(ca.g, cb.g), mix(ca.b, cb.b)]
        .map((v) => v.toString(16).padStart(2, "0"))
        .join("")}`;
    }
  }
  return stops[stops.length - 1].color;
}

function normalizeGradientStops(stops, fallbackColor) {
  const defaultColor =
    typeof fallbackColor === "string" && fallbackColor.length > 0 ? fallbackColor : "#ef4444";
  const entries = Array.isArray(stops)
    ? stops
        .map((stop) => {
          const progress = Number(stop?.progress);
          const safeProgress = Number.isFinite(progress) ? Math.max(0, Math.min(1, progress)) : null;
          const color =
            typeof stop?.color === "string" && stop.color.length > 0 ? stop.color : defaultColor;
          return safeProgress === null ? null : { progress: safeProgress, color };
        })
        .filter(Boolean)
        .sort((a, b) => a.progress - b.progress)
    : [];
  if (entries.length === 0) {
    return [
      { progress: 0, color: defaultColor },
      { progress: 1, color: defaultColor },
    ];
  }
  const normalized = [...entries];
  if (normalized[0].progress > 0) {
    normalized.unshift({ progress: 0, color: normalized[0].color || defaultColor });
  }
  const last = normalized[normalized.length - 1];
  if (last.progress < 1) {
    normalized.push({ progress: 1, color: last.color || defaultColor });
  }
  return normalized;
}

function buildLineGradient(stops, fallbackColor) {
  const normalized = normalizeGradientStops(stops, fallbackColor);
  const expression = ["interpolate", ["linear"], ["line-progress"]];
  normalized.forEach((stop) => {
    expression.push(stop.progress);
    expression.push(stop.color);
  });
  return {
    expression,
    baseColor: normalized[0]?.color || fallbackColor || "#ef4444",
    stops: normalized,
  };
}

function computeRouteGradient(route, fallbackColor, colorStops = TRAVEL_TIME_COLOR_STOPS) {
  if (!route) return null;
  const legs = Array.isArray(route.legs) ? route.legs : [];
  const steps = legs.flatMap((leg) => (Array.isArray(leg.steps) ? leg.steps : []));
  const segments = steps.length > 0 ? steps : legs.filter(Boolean);
  if (segments.length === 0) return null;

  const parseNumeric = (value) => {
    if (value === null || value === undefined) return null;
    if (typeof value === "number" && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === "string") {
      const trimmed = value.trim();
      if (!trimmed) return null;
      const direct = Number(trimmed);
      if (Number.isFinite(direct)) {
        return direct;
      }
      const sanitized = Number(trimmed.replace(/[^0-9.+-]+/g, ""));
      return Number.isFinite(sanitized) ? sanitized : null;
    }
    if (typeof value === "object") {
      const nestedKeys = ["value", "seconds", "duration", "amount"];
      for (const key of nestedKeys) {
        if (value[key] !== undefined) {
          const nested = parseNumeric(value[key]);
          if (nested !== null) return nested;
        }
      }
    }
    return null;
  };

  const getMetricValue = (candidates) => {
    for (const candidate of candidates) {
      const parsed = parseNumeric(candidate);
      if (parsed !== null) {
        return parsed;
      }
    }
    return null;
  };

  const enriched = segments
    .map((segment) => {
      const distance = getMetricValue([
        segment?.distance,
        segment?.distance_m,
        segment?.distanceMeters,
        segment?.distance_meters,
        segment?.distance?.value,
      ]);
      const duration = getMetricValue([
        segment?.duration,
        segment?.duration_s,
        segment?.durationSeconds,
        segment?.duration_seconds,
        segment?.staticDuration,
        segment?.duration?.value,
        segment?.duration?.seconds,
      ]);
      return {
        distance: Number.isFinite(distance) && distance > 0 ? distance : 0,
        duration: Number.isFinite(duration) && duration > 0 ? duration : 0,
      };
    })
    .filter((entry) => entry.distance > 0 && entry.duration > 0);
  if (enriched.length === 0) return null;
  const totalDistance = enriched.reduce((sum, entry) => sum + entry.distance, 0);
  if (!Number.isFinite(totalDistance) || totalDistance <= 0) return null;
  const scores = enriched.map((entry) => entry.duration / entry.distance);
  const minScore = Math.min(...scores);
  const maxScore = Math.max(...scores);
  let traveled = 0;
  const stops = [];
  enriched.forEach((entry, index) => {
    const startProgress = traveled / totalDistance;
    traveled += entry.distance;
    const endProgress = traveled / totalDistance;
    const rawScore = entry.duration / entry.distance;
    const normalizedScore =
      maxScore > minScore ? (rawScore - minScore) / (maxScore - minScore || 1) : 0.5;
    const color = interpolateColor(colorStops, Math.max(0, Math.min(1, normalizedScore)) * 100);
    if (index === 0) {
      stops.push({ progress: startProgress, color });
    }
    stops.push({ progress: endProgress, color });
  });
  return buildLineGradient(stops, fallbackColor);
}

function clamp01(value) {
  if (!Number.isFinite(value)) return 0;
  if (value < 0) return 0;
  if (value > 1) return 1;
  return value;
}

function getGradientColorAtProgress(stops, progress) {
  if (!Array.isArray(stops) || stops.length === 0) return null;
  const colorStops = stops.map((stop) => ({
    stop: clamp01(stop.progress) * 100,
    color: stop.color,
  }));
  return interpolateColor(colorStops, clamp01(progress) * 100);
}

function buildMaskedGradientExpression(gradient, progress) {
  if (
    !gradient ||
    !gradient.expression ||
    !Array.isArray(gradient.stops) ||
    gradient.stops.length === 0
  ) {
    return gradient?.expression || null;
  }
  const clamped = clamp01(progress);
  if (clamped <= 0) {
    const transparent = hexToRgba(gradient.baseColor || "#000000", 0);
    return buildLineGradient(
      [
        { progress: 0, color: transparent },
        { progress: 1, color: transparent },
      ],
      transparent
    ).expression;
  }
  if (clamped >= 1) {
    return gradient.expression;
  }
  const visibleStops = [];
  for (const stop of gradient.stops) {
    if (stop.progress < clamped) {
      visibleStops.push({ progress: stop.progress, color: stop.color });
    } else {
      break;
    }
  }
  const colorAt = getGradientColorAtProgress(gradient.stops, clamped) || gradient.baseColor;
  const lastStop = visibleStops[visibleStops.length - 1];
  if (!lastStop || lastStop.progress < clamped) {
    visibleStops.push({ progress: clamped, color: colorAt });
  } else {
    visibleStops[visibleStops.length - 1] = { progress: clamped, color: colorAt };
  }
  const transparent = hexToRgba(colorAt || gradient.baseColor || "#000000", 0);
  const epsilon = 0.00001;
  const afterProgress = Math.min(1, clamped + epsilon);
  visibleStops.push({ progress: afterProgress, color: transparent });
  visibleStops.push({ progress: 1, color: transparent });
  const maskedGradient = buildLineGradient(visibleStops, transparent);
  return maskedGradient.expression;
}

function buildUniformGradient(color) {
  const safeColor = typeof color === "string" && color.length > 0 ? color : "#ef4444";
  return buildLineGradient(
    [
      { progress: 0, color: safeColor },
      { progress: 1, color: safeColor },
    ],
    safeColor
  );
}

// parse the matsim outputs to get route information 
function parseMatrixCSV(text) {
  const matrix = {};
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  for (let i = 1; i < lines.length; i++) {
    const [fromStr, toStr, valueStr] = lines[i].split(";");
    if (!fromStr || !toStr) continue;
    const from = Number(fromStr);
    const to = Number(toStr);
    if (!Number.isFinite(from) || !Number.isFinite(to)) continue;
    const value = Number(valueStr);
    matrix[from] ??= {};
    matrix[from][to] = Number.isFinite(value) ? value : null;
  }
  return matrix;
}

// compute balanced accessibility (outbound + inbound) for all districts
function computeAccessibilityScores(matrix, features, thresholdSeconds) {
  if (!matrix || !Array.isArray(features) || features.length === 0) {
    return null;
  }
  const entries = features
    .map((feature) => {
      const zoneId =
        Number(feature.properties?.OBJECTID) || Number(feature.properties?.OBJECTID_1);
      const name = feature.properties?.name;
      return Number.isFinite(zoneId) && name ? { zoneId, name } : null;
    })
    .filter(Boolean);
  if (entries.length === 0) return null;
  const zoneIds = entries.map((e) => e.zoneId);

  const perDistrict = {};
  entries.forEach(({ zoneId, name }) => {
    const others = zoneIds.filter((z) => z !== zoneId);
    if (others.length === 0) {
      perDistrict[name] = { balanced: null, out: null, in: null };
      return;
    }
    const outValues = others
      .map((z) => matrix?.[zoneId]?.[z])
      .filter((v) => Number.isFinite(v));
    const inValues = others
      .map((z) => matrix?.[z]?.[zoneId])
      .filter((v) => Number.isFinite(v));
    const outGood = outValues.filter((v) => v <= thresholdSeconds).length;
    const inGood = inValues.filter((v) => v <= thresholdSeconds).length;
    const outPct = outValues.length > 0 ? (outGood / others.length) * 100 : null;
    const inPct = inValues.length > 0 ? (inGood / others.length) * 100 : null;
    const balanced =
      Number.isFinite(outPct) && Number.isFinite(inPct)
        ? (outPct + inPct) / 2
        : Number.isFinite(outPct)
        ? outPct
        : Number.isFinite(inPct)
        ? inPct
        : null;
    perDistrict[name] = {
      balanced: Number.isFinite(balanced) ? Math.round(balanced * 10) / 10 : null,
      out: Number.isFinite(outPct) ? Math.round(outPct * 10) / 10 : null,
      in: Number.isFinite(inPct) ? Math.round(inPct * 10) / 10 : null,
    };
  });
  const balancedValues = Object.values(perDistrict)
    .map((v) => v.balanced)
    .filter((v) => Number.isFinite(v));
  const average =
    balancedValues.length > 0
      ? Math.round(
          (balancedValues.reduce((sum, v) => sum + v, 0) / balancedValues.length) * 10
        ) / 10
      : null;
  return { perDistrict, average };
}

function computeMaxTravelSeconds(matrix, features) {
  if (!matrix || !Array.isArray(features) || features.length === 0) {
    return null;
  }
  let max = 0;
  for (const feature of features) {
    const zoneId =
      Number(feature?.properties?.OBJECTID) || Number(feature?.properties?.OBJECTID_1);
    if (!Number.isFinite(zoneId)) continue;
    const row = matrix[zoneId];
    if (!row) continue;
    Object.values(row).forEach((value) => {
      if (Number.isFinite(value) && value > max) {
        max = value;
      }
    });
  }
  return max > 0 ? max : null;
}

function computeAverageRatios(carMatrix, ptMatrix, features) {
  if (!carMatrix || !ptMatrix || !Array.isArray(features) || features.length === 0) {
    return null;
  }
  const entries = features
    .map((feature) => {
      const zoneId =
        Number(feature.properties?.OBJECTID) || Number(feature.properties?.OBJECTID_1);
      const name = feature.properties?.name;
      return Number.isFinite(zoneId) && name ? { zoneId, name } : null;
    })
    .filter(Boolean);
  const perDistrict = {};
  entries.forEach(({ zoneId, name }) => {
    const others = entries.filter((e) => e.zoneId !== zoneId).map((e) => e.zoneId);
    const ratios = others
      .map((otherId) => {
        const car = carMatrix?.[zoneId]?.[otherId];
        const pt = ptMatrix?.[zoneId]?.[otherId];
        if (!Number.isFinite(car) || car <= 0 || !Number.isFinite(pt) || pt <= 0) return null;
        return pt / car;
      })
      .filter((v) => Number.isFinite(v));
    if (ratios.length === 0) {
      perDistrict[name] = { avgRatio: null, score: null };
      return;
    }
    const avgRatio = ratios.reduce((sum, v) => sum + v, 0) / ratios.length;
    const rawScore =
      Number.isFinite(avgRatio) && avgRatio > 0
        ? Math.max(0, Math.min(1, (ADV_RATIO_MAX_ANCHOR - avgRatio) / (ADV_RATIO_MAX_ANCHOR - ADV_RATIO_MIN_ANCHOR)))
        : null;
    perDistrict[name] = { avgRatio, score: rawScore };
  });
  return perDistrict;
}

export default function BerlinMap() {
  const wrapperRef = useRef(null);
  const mapContainer = useRef(null);
  const mapRef = useRef(null);
  const selectionHandlerRef = useRef(null);
  const districtFeaturesRef = useRef([]);
  const selectedDistrictsRef = useRef([]);
  const searchInputRef = useRef(null);
  const statsStoreRef = useRef({});
  const skimStoreRef = useRef({ data: null, loading: true, error: null });
  const [districtNames, setDistrictNames] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const [searchHover, setSearchHover] = useState(null);
  const [hoverLabel, setHoverLabel] = useState(null);
  const [hoverPosition, setHoverPosition] = useState(null);
  const [selectedInfo, setSelectedInfo] = useState(null);
  const [routeInfo, setRouteInfo] = useState(null);
  const [routeLoading, setRouteLoading] = useState({});
  const [isMounted, setIsMounted] = useState(false);
  const [routeMode, setRouteMode] = useState(ROUTE_MODE_OPTIONS[0].key);
  const [heatLegend, setHeatLegend] = useState(null);
  const [skimVersion, setSkimVersion] = useState(0);
  const [mapReady, setMapReady] = useState(false);
  const [accessibilityThresholds, setAccessibilityThresholds] = useState({
    car: 45,
    pt: 45,
  });
  const [accessibilityMaxMinutes, setAccessibilityMaxMinutes] = useState({
    car: 151,
    pt: 151,
  });
  const [accessibilityScores, setAccessibilityScores] = useState({
    car: null,
    pt: null,
  });
  const [advantageScores, setAdvantageScores] = useState(null);
  const [advantageRedThreshold, setAdvantageRedThreshold] = useState(2);
  const [selectionVersion, setSelectionVersion] = useState(0);
  const [heatmapView, setHeatmapView] = useState("accessibility"); // accessibility | advantage
  const routeModeRef = useRef(routeMode);
  const routeHelpersRef = useRef({ clearRoute: null, drawRoute: null });
  const accessibilityScoresRef = useRef({ car: null, pt: null });
  const advantageScoresRef = useRef(null);
  const heatmapViewRef = useRef(heatmapView);
  const routeCacheRef = useRef({});
  const routeAnimationRef = useRef({});
  const routeRequestIdRef = useRef({});
  const emptyHeatmapData = useMemo(
    () => ({
      type: "FeatureCollection",
      features: [],
    }),
    []
  );

  const buildRouteCacheKey = (startCoords, endCoords, vehicleType, idKey) => {
    const fmt = (n) => (typeof n === "number" ? n.toFixed(5) : String(n));
    return `${idKey}:${vehicleType}:${fmt(startCoords?.[0])},${fmt(startCoords?.[1])}->${fmt(
      endCoords?.[0]
    )},${fmt(endCoords?.[1])}`;
  };

  const fetchRouteGeometry = async (start, end, vehicle_type, idKey, travelSeconds) => {
    const idKeySafe = idKey || "route";
    const cacheKey = buildRouteCacheKey(start, end, vehicle_type, idKeySafe);
    const durationMs =
      Number.isFinite(travelSeconds) && travelSeconds > 0 ? (travelSeconds / 60 / 20) * 1000 : null;
    const cachedEntry = routeCacheRef.current[cacheKey];
    if (cachedEntry) {
      return {
        geometry: cachedEntry.geometry,
        gradient: cachedEntry.gradient || null,
        durationMs,
      };
    }

    routeRequestIdRef.current[idKeySafe] = (routeRequestIdRef.current[idKeySafe] || 0) + 1;
    const requestId = routeRequestIdRef.current[idKeySafe];
    const start_lon = start[0];
    const start_lat = start[1];
    const end_lon = end[0];
    const end_lat = end[1];
    const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
    const url = `${backendUrl}/api/routes?start_lon=${start_lon}&start_lat=${start_lat}&end_lon=${end_lon}&end_lat=${end_lat}&vehicle_type=${vehicle_type}`;
    let route;
    let gradient = null;
    let routeResponse = null;
    try {
      const res = await fetch(url);
      const data = await res.json();
      routeResponse = data.routes?.[0] || null;
      route = routeResponse?.geometry;
      if ((vehicle_type === 1 || vehicle_type === 2) && routeResponse) {
        const fallbackColor = vehicle_type === 2 ? ROUTE_LINE_COLORS.pt : ROUTE_LINE_COLORS.car;
        const colorStops =
          vehicle_type === 2 ? TRAVEL_TIME_COLOR_STOPS_PT : TRAVEL_TIME_COLOR_STOPS;
        gradient = computeRouteGradient(routeResponse, fallbackColor, colorStops);
      }
    } catch (error) {
      console.error("Unable to fetch route", error);
      return null;
    }
    if (!route || requestId !== routeRequestIdRef.current[idKeySafe]) {
      return null;
    }
    routeCacheRef.current[cacheKey] = { geometry: route, gradient };
    return { geometry: route, gradient, durationMs, requestId };
  };

  const getTravelSeconds = (vehicleType, originId, destId) => {
    const matrices = skimStoreRef.current?.data;
    if (!matrices || !Number.isFinite(originId) || !Number.isFinite(destId)) return null;
    const key = vehicleType === 2 ? "ptTravelTime" : "carTravelTime";
    return matrices?.[key]?.[originId]?.[destId] ?? null;
  };

  // Safe global wrapper so any stray calls won't throw a ReferenceError while we animate routes.
  const animateRouteGeometry = (...args) => {
    const fn = routeHelpersRef.current?.animateRouteGeometry;
    if (typeof fn === "function") {
      return fn(...args);
    }
    return null;
  };

  const updateRouteDetails = (origin, destination, { resetRoute = true } = {}) => {
    if (!origin || !destination) {
      setRouteInfo(null);
      return;
    }
    const skimSnapshot = skimStoreRef.current;
    const metrics =
      skimSnapshot.data && origin.zoneId && destination.zoneId
        ? ROUTE_METRICS.map((metric) => {
            const matrix = skimSnapshot.data?.[metric.key];
            const rawValue = matrix?.[origin.zoneId]?.[destination.zoneId];
            return {
              key: metric.key,
              label: metric.label,
              value: Number.isFinite(rawValue) ? metric.format(rawValue) : "n/a",
            };
          })
        : [];
    setRouteInfo({
      origin,
      destination,
      metrics,
      loading: skimSnapshot.loading,
      error: skimSnapshot.error,
    });
    const helpers = routeHelpersRef.current;
    if (!helpers) {
      return;
    }
    const originId = origin.zoneId;
    const destId = destination.zoneId;
    const travelSecondsFor = (vehicleType) => {
      const matrices = skimStoreRef.current?.data;
      if (!matrices || !Number.isFinite(originId) || !Number.isFinite(destId)) return null;
      const key = vehicleType === 2 ? "ptTravelTime" : "carTravelTime";
      return matrices?.[key]?.[originId]?.[destId] ?? null;
    };
    if (resetRoute) {
      helpers.clearRoute?.();
    }
    const selectedMode =
      ROUTE_MODE_OPTIONS.find((option) => option.key === routeModeRef.current) ||
      ROUTE_MODE_OPTIONS[0];
    if (heatmapViewRef.current === "advantage") {
      const animate = helpers.animateRouteGeometry;
      if (!animate) {
        setRouteLoading((prev) => ({ ...prev, "route-car": false, "route-pt": false }));
        return;
      }
      setRouteLoading((prev) => ({ ...prev, "route-car": true, "route-pt": true }));
      const carVehicle = ROUTE_MODE_OPTIONS.find((opt) => opt.key === "car")?.vehicleType || 1;
      const ptVehicle = ROUTE_MODE_OPTIONS.find((opt) => opt.key === "pt")?.vehicleType || 2;
      const carSeconds = travelSecondsFor(carVehicle);
      const ptSeconds = travelSecondsFor(ptVehicle);

      (async () => {
        const [carRes, ptRes] = await Promise.all([
          fetchRouteGeometry(origin.coords, destination.coords, carVehicle, "route-car", carSeconds),
          fetchRouteGeometry(origin.coords, destination.coords, ptVehicle, "route-pt", ptSeconds),
        ]);
        if (!carRes || !ptRes || !carRes.geometry || !ptRes.geometry) {
          setRouteLoading((prev) => ({ ...prev, "route-car": false, "route-pt": false }));
          return;
        }
        const sharedStart = performance.now ? performance.now() : Date.now();
        const carColor = carRes.gradient?.expression ? carRes.gradient : ROUTE_LINE_COLORS.car;
        const ptColor = ptRes.gradient?.expression ? ptRes.gradient : ROUTE_LINE_COLORS.pt;
        animate(
          carRes.geometry,
          carColor,
          "route-car",
          ROUTE_COMPARISON_WIDTH.car,
          carRes.requestId,
          carRes.durationMs,
          sharedStart
        );
        animate(
          ptRes.geometry,
          ptColor,
          "route-pt",
          ROUTE_COMPARISON_WIDTH.pt,
          ptRes.requestId,
          ptRes.durationMs,
          sharedStart
        );
        const maxDur = Math.max(carRes.durationMs || 0, ptRes.durationMs || 0);
        setTimeout(
          () => setRouteLoading((prev) => ({ ...prev, "route-car": false, "route-pt": false })),
          Math.max(1000, maxDur || 0) + 120
        );
      })();
    } else if (selectedMode.key === "beeline") {
      const lineColor = ROUTE_LINE_COLORS[selectedMode.key] || ROUTE_LINE_COLORS.car;
      helpers.drawBeeline?.(origin.coords, destination.coords, lineColor);
    } else {
      const lineColor = ROUTE_LINE_COLORS[selectedMode.key] || ROUTE_LINE_COLORS.car;
      const travelSeconds = travelSecondsFor(selectedMode.vehicleType);
      helpers.drawRoute?.(
        origin.coords,
        destination.coords,
        selectedMode.vehicleType,
        lineColor,
        "route",
        ROUTE_LINE_WIDTH,
        travelSeconds
      );
    }
  };

  const flipSelectedDistricts = () => {
    const map = mapRef.current;
    const current = selectedDistrictsRef.current;
    if (!map || !current || current.length !== 2) {
      return;
    }
    const reversed = [current[1], current[0]];
    selectedDistrictsRef.current = reversed;
    const selectedNames = reversed.map((d) => d.name);
    if (map.getLayer("district-selected")) {
      map.setFilter("district-selected", [
        "in",
        ["get", "name"],
        ["literal", selectedNames],
      ]);
    }
    updateRouteDetails(reversed[0], reversed[1], { resetRoute: true });
  };

  const hideTravelTimeHeatmap = () => {
    const map = mapRef.current;
    if (!map) return;
    const heatSource = map.getSource("district-heat");
    if (heatSource) {
      heatSource.setData(emptyHeatmapData);
    }
    if (map.getLayer("district-heat-fill")) {
      map.setLayoutProperty("district-heat-fill", "visibility", "none");
    }
    setHeatLegend(null);
  };

  const showAccessibilityHeatmap = (mode = routeModeRef.current) => {
    const map = mapRef.current;
    if (!map) return;
    const normalizedMode = mode === "pt" ? "pt" : "car";
    if (mode === "beeline" || normalizedMode === null) {
      hideTravelTimeHeatmap();
      return;
    }
    const modeConfig =
      normalizedMode === "car"
        ? { color: "#22c55e", key: "car", label: "Reachability (car)" }
        : normalizedMode === "pt"
        ? { color: "#0ea5e9", key: "pt", label: "Reachability (public transport)" }
        : null;
    if (!modeConfig) {
      hideTravelTimeHeatmap();
      return;
    }
    const heatSource = map.getSource("district-heat");
    if (!heatSource) {
      hideTravelTimeHeatmap();
      return;
    }
    const thresholdMinutes =
      accessibilityThresholds[modeConfig.key] ??
      (modeConfig.key === "car" ? 45 : modeConfig.key === "pt" ? 60 : 0);
    const accessibleData = accessibilityScores[modeConfig.key];
    if (!accessibleData || !accessibleData.perDistrict) {
      hideTravelTimeHeatmap();
      return;
    }
    const features = (districtFeaturesRef.current || []).map((feature) => {
      const name = feature?.properties?.name ?? "";
      const entry = accessibleData?.perDistrict?.[name];
      const score = entry ? entry.balanced : null;
      const ratio =
        Number.isFinite(score) && score >= 0 ? Math.max(0, Math.min(1, score / 100)) : null;
      const opacity = Number.isFinite(ratio) ? 0.6 : null; // fixed visibility for accessibility view
      const color = Number.isFinite(score)
        ? interpolateColor(ACCESSIBILITY_COLOR_STOPS, score)
        : modeConfig.color;
      return {
        type: "Feature",
        geometry: feature.geometry,
        properties: {
          name,
          value: score,
          opacity,
          color,
        },
      };
    });
    heatSource.setData({
      type: "FeatureCollection",
      features,
    });
    if (map.getLayer("district-heat-fill")) {
      map.setLayoutProperty("district-heat-fill", "visibility", "visible");
    }
    setHeatLegend({
      maxValue: 100,
      label: `${modeConfig.label} ≤${thresholdMinutes} min`,
      unit: "%",
      color: modeConfig.color,
      gradient: ACCESSIBILITY_GRADIENT_CSS,
    });
  };

  const showAdvantageHeatmap = () => {
    const map = mapRef.current;
    if (!map) return;
    if (routeModeRef.current === "beeline") {
      hideTravelTimeHeatmap();
      return;
    }
    const perDistrict = advantageScoresRef.current;
    if (!perDistrict) {
      hideTravelTimeHeatmap();
      return;
    }
    const heatSource = map.getSource("district-heat");
    if (!heatSource) {
      hideTravelTimeHeatmap();
      return;
    }
    const rawValues = (districtFeaturesRef.current || []).map((feature) => {
      const name = feature?.properties?.name ?? "";
      const entry = perDistrict[name];
      const avgRatio = entry?.avgRatio;
      return { feature, name, avgRatio };
    });
    const validRatios = rawValues.map((e) => e.avgRatio).filter((v) => Number.isFinite(v));
    if (validRatios.length === 0) {
      hideTravelTimeHeatmap();
      return;
    }
    const minRatio = Math.min(...validRatios);
    const sliderAnchor = Number.isFinite(advantageRedThreshold)
      ? advantageRedThreshold
      : Math.max(...validRatios);
    const lowerBound = Math.min(minRatio, sliderAnchor);
    const upperBound = Math.max(sliderAnchor, lowerBound + 0.01);
    const span = Math.max(1e-6, upperBound - lowerBound);
    const features = rawValues.map(({ feature, name, avgRatio }) => {
      const normalized = Number.isFinite(avgRatio)
        ? Math.max(0, Math.min(1, (avgRatio - lowerBound) / span))
        : null;
      const opacity = Number.isFinite(normalized) ? 0.6 : null; // fixed visibility
      const color = Number.isFinite(normalized)
        ? interpolateColor(TRAVEL_TIME_COLOR_STOPS, normalized * 100)
        : TRAVEL_TIME_COLOR_STOPS[TRAVEL_TIME_COLOR_STOPS.length - 1].color;
      return {
        type: "Feature",
        geometry: feature.geometry,
        properties: {
          name,
          value: avgRatio,
          opacity,
          color,
        },
      };
    });
    heatSource.setData({
      type: "FeatureCollection",
      features,
    });
    if (map.getLayer("district-heat-fill")) {
      map.setLayoutProperty("district-heat-fill", "visibility", "visible");
    }
    setHeatLegend({
      maxValue: upperBound,
      minValue: lowerBound,
      label: "Public transport / car avg travel time ratio",
      unit: "x",
      color: TRAVEL_TIME_COLOR_STOPS[0].color,
      gradient: TRAVEL_TIME_GRADIENT_CSS,
    });
  };

  const showDefaultHeatmap = () => {
    if (routeModeRef.current === "beeline") {
      hideTravelTimeHeatmap();
      return;
    }
    if (heatmapView === "advantage") {
      showAdvantageHeatmap();
    } else {
      showAccessibilityHeatmap(routeModeRef.current);
    }
  };

  const showTravelTimeHeatmap = (originEntry, mode = routeModeRef.current) => {
    const map = mapRef.current;
    const config = HEATMAP_CONFIG[mode];
    if (!map || !originEntry || !originEntry.zoneId || !config) {
      hideTravelTimeHeatmap();
      return;
    }
    const heatSource = map.getSource("district-heat");
    const matrix = skimStoreRef.current?.data?.[config.matrixKey];
    if (!heatSource || !matrix || !matrix[originEntry.zoneId]) {
      hideTravelTimeHeatmap();
      return;
    }
    const minutesList = [];
    const rawEntries = districtFeaturesRef.current.map((feature) => {
      const zoneId =
        Number(feature.properties?.OBJECTID) || Number(feature.properties?.OBJECTID_1);
      const rawValue =
        zoneId && matrix[originEntry.zoneId]
          ? matrix[originEntry.zoneId][zoneId]
          : null;
      const converted = config.transform ? config.transform(rawValue) : rawValue;
      if (Number.isFinite(converted)) {
        minutesList.push(converted);
      }
      return { feature, value: converted };
    });
    const maxMinutes =
      minutesList.length > 0 ? Math.max(...minutesList.filter((n) => n !== null)) : null;
    const safeMax = Number.isFinite(maxMinutes) && maxMinutes > 0 ? maxMinutes : 1;
    const thresholdMinutes =
      mode === "car" || mode === "pt" ? accessibilityThresholds[mode] ?? null : null;
    const features = rawEntries.map(({ feature, value }) => {
      let opacity = null;
      let color = config.color;
      if (Number.isFinite(value)) {
        let ratio;
        if (Number.isFinite(thresholdMinutes) && thresholdMinutes > 0) {
          if (value <= thresholdMinutes) {
            ratio = 0;
          } else {
            const span = Math.max(1e-6, safeMax - thresholdMinutes);
            ratio = Math.min(1, (value - thresholdMinutes) / span);
          }
        } else {
          ratio = Math.max(0, Math.min(1, value / safeMax));
        }
        const withinThreshold = Number.isFinite(thresholdMinutes) && value <= thresholdMinutes;
        opacity = Number.isFinite(ratio) ? 0.6 : null; // fixed visibility
        color = withinThreshold
          ? TRAVEL_TIME_COLOR_STOPS[0].color
          : interpolateColor(TRAVEL_TIME_COLOR_STOPS, ratio * 100);
      }
      return {
        type: "Feature",
        geometry: feature.geometry,
        properties: {
          name: feature.properties?.name ?? "",
          value,
          opacity,
          color,
        },
      };
    });
    heatSource.setData({
      type: "FeatureCollection",
      features,
    });
    if (map.getLayer("district-heat-fill")) {
      map.setLayoutProperty("district-heat-fill", "visibility", "visible");
    }
    setHeatLegend({
      maxValue: safeMax,
      label: config.label,
      unit: config.unit,
      color: config.color,
      gradient: TRAVEL_TIME_GRADIENT_CSS,
      thresholdMinutes: Number.isFinite(thresholdMinutes) ? thresholdMinutes : null,
    });
  };

  const showOriginRatioHeatmap = (originEntry, mode = routeModeRef.current) => {
    const map = mapRef.current;
    if (!map || !originEntry || !originEntry.zoneId) {
      hideTravelTimeHeatmap();
      return;
    }
    if (mode === "beeline") {
      hideTravelTimeHeatmap();
      return;
    }
    const carMatrix = skimStoreRef.current?.data?.carTravelTime;
    const ptMatrix = skimStoreRef.current?.data?.ptTravelTime;
    const heatSource = map.getSource("district-heat");
    if (!heatSource || !carMatrix || !ptMatrix || !carMatrix[originEntry.zoneId]) {
      hideTravelTimeHeatmap();
      return;
    }
    const ratios = [];
    const features = (districtFeaturesRef.current || []).map((feature) => {
      const zoneId =
        Number(feature.properties?.OBJECTID) || Number(feature.properties?.OBJECTID_1);
      const car = zoneId ? carMatrix[originEntry.zoneId]?.[zoneId] : null;
      const pt = zoneId ? ptMatrix[originEntry.zoneId]?.[zoneId] : null;
      const ratio =
        Number.isFinite(car) && car > 0 && Number.isFinite(pt) && pt > 0 ? pt / car : null;
      if (Number.isFinite(ratio)) ratios.push(ratio);
      return {
        feature,
        ratio,
      };
    });
    if (ratios.length === 0) {
      hideTravelTimeHeatmap();
      return;
    }
    const minRatio = Math.min(...ratios);
    const sliderAnchor = Number.isFinite(advantageRedThreshold)
      ? advantageRedThreshold
      : Math.max(...ratios);
    const lowerBound = Math.min(minRatio, sliderAnchor);
    const upperBound = Math.max(sliderAnchor, lowerBound + 0.01);
    const span = Math.max(1e-6, upperBound - lowerBound);
    const renderedFeatures = features.map(({ feature, ratio }) => {
      const normalized = Number.isFinite(ratio)
        ? Math.max(0, Math.min(1, (ratio - lowerBound) / span))
        : null;
      const opacity = Number.isFinite(normalized) ? 0.6 : null;
      const color = Number.isFinite(normalized)
        ? interpolateColor(TRAVEL_TIME_COLOR_STOPS, normalized * 100)
        : TRAVEL_TIME_COLOR_STOPS[TRAVEL_TIME_COLOR_STOPS.length - 1].color;
      return {
        type: "Feature",
        geometry: feature.geometry,
        properties: {
          name: feature?.properties?.name ?? "",
          value: ratio,
          opacity,
          color,
        },
      };
    });
    heatSource.setData({
      type: "FeatureCollection",
      features: renderedFeatures,
    });
    if (map.getLayer("district-heat-fill")) {
      map.setLayoutProperty("district-heat-fill", "visibility", "visible");
    }
    setHeatLegend({
      maxValue: upperBound,
      minValue: lowerBound,
      label: `Public transport / car ratio from ${originEntry.name || "origin"}`,
      unit: "x",
      color: TRAVEL_TIME_COLOR_STOPS[0].color,
      gradient: TRAVEL_TIME_GRADIENT_CSS,
      thresholdMinutes: null,
    });
  };

  const searchMatches = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    if (!normalized) return [];
    return districtNames
      .filter((name) => name.toLowerCase().includes(normalized))
      .slice(0, 10);
  }, [districtNames, searchQuery]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  useEffect(() => {
    heatmapViewRef.current = heatmapView;
  }, [heatmapView]);

  useEffect(() => {
    heatmapViewRef.current = heatmapView;
  }, [heatmapView]);

  // parses lines, aggregates rows by name of district and calculates the needed data like population, density etc. 
  // then it saves the aggregated object to districtStats states 
  useEffect(() => {
    async function loadStats() {
      try {
        const res = await fetch("/data/berlin_stats.csv");
        if (!res.ok) {
          throw new Error("Failed to fetch berlin stats CSV");
        }
        const text = await res.text();
        const lines = text
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean);
        const headerLineIndex = lines.findIndex((line) => line.includes("Bez-Name"));
        if (headerLineIndex === -1) {
          return;
        }
        const header = lines[headerLineIndex].split(",");
        const getIndex = (label) => header.findIndex((col) => col.trim() === label);
        const bezNameIdx = getIndex("Bez-Name");
        const ortsteilIdx = getIndex("Ortst-Name");
        const genderIdx = getIndex("Geschl");
        const frequencyIdx = getIndex("Häufigkeit");
        if (bezNameIdx === -1 || ortsteilIdx === -1 || frequencyIdx === -1) {
          return;
        }
        // aggregate all rows by ortsteil name: sum total population and population by gender, keep borough name 
        const aggregated = {};
        for (let i = headerLineIndex + 1; i < lines.length; i++) {
          const row = lines[i].replace(/\r/g, "");
          if (!row) continue;
          const values = row.split(",");
          if (values.length < header.length) continue;

          const ortsteilName = values[ortsteilIdx];
          if (!ortsteilName) continue;
          const boroughName = values[bezNameIdx];
          const gender = genderIdx !== -1 ? values[genderIdx] : undefined;
          const freq = Number(values[frequencyIdx]);
          if (!Number.isFinite(freq)) continue;

          if (!aggregated[ortsteilName]) {
            aggregated[ortsteilName] = {
              borough: boroughName,
              totalPopulation: 0,
              populationByGender: {},
            };
          }

          aggregated[ortsteilName].borough = boroughName || aggregated[ortsteilName].borough;
          aggregated[ortsteilName].totalPopulation += freq;
          if (gender) {
            aggregated[ortsteilName].populationByGender[gender] =
              (aggregated[ortsteilName].populationByGender[gender] || 0) + freq;
          }
        }
      // store stats in ref so the click handler can use it 
      statsStoreRef.current = aggregated;
      } catch (error) {
        console.error("Unable to load berlin stats", error);
      }
    }

    loadStats();
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadDistrictFeatures() {
      try {
        const res = await fetch("/BerlinRBS_Ortsteile_2017.geojson");
        if (!res.ok) {
          throw new Error("Failed to load districts");
        }
        const data = await res.json();
        const features = Array.isArray(data.features) ? data.features : [];
        if (cancelled) return;
        districtFeaturesRef.current = features;
        const names = features
          .map((feature) => feature?.properties?.name)
          .filter(Boolean)
          .sort((a, b) => a.localeCompare(b, "de"));
        setDistrictNames(names);
      } catch (error) {
        if (!cancelled) {
          console.error("Unable to load district list", error);
        }
      }
    }
    loadDistrictFeatures();
    return () => {
      cancelled = true;
    };
  }, []);

  // load all matsim skim matrices nce for route metrics 
  useEffect(() => {
    let cancelled = false;
    async function loadRouteSkims() {
      try {
        const entries = await Promise.all(
          ROUTE_METRICS.map(async (metric) => {
            const res = await fetch(metric.file);
            if (!res.ok) {
              throw new Error(`Failed to load ${metric.file}`);
            }
            const text = await res.text();
            return [metric.key, parseMatrixCSV(text)];
          })
        );
        if (cancelled) return;
        const data = entries.reduce((acc, [key, matrix]) => {
          acc[key] = matrix;
          return acc;
        }, {});
        skimStoreRef.current = { data, loading: false, error: null };
        setSkimVersion((version) => version + 1);
      } catch (error) {
        if (!cancelled) {
          console.error("Unable to load MATSim route data", error);
          skimStoreRef.current = {
            data: null,
            loading: false,
            error: "Unable to load route data.",
          };
          setSkimVersion((version) => version + 1);
        }
      }
    }
    loadRouteSkims();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const features = districtFeaturesRef.current;
    const matrices = skimStoreRef.current?.data;
    if (!features || !matrices) {
      setAccessibilityMaxMinutes({ car: 151, pt: 151 });
      return;
    }
    const carMax = computeMaxTravelSeconds(matrices.carTravelTime, features);
    const ptMax = computeMaxTravelSeconds(matrices.ptTravelTime, features);
    const carMaxMinutes = Math.min(151, carMax ? Math.ceil(carMax / 60) : 151);
    const ptMaxMinutes = Math.min(151, ptMax ? Math.ceil(ptMax / 60) : 151);
    setAccessibilityMaxMinutes({
      car: carMaxMinutes,
      pt: ptMaxMinutes,
    });
    setAccessibilityThresholds((prev) => ({
      car: Math.min(prev.car ?? 45, carMaxMinutes),
      pt: Math.min(prev.pt ?? 45, ptMaxMinutes),
    }));
  }, [skimVersion, districtNames]);

  useEffect(() => {
    const features = districtFeaturesRef.current;
    const matrices = skimStoreRef.current?.data;
    if (!features || !matrices) {
      setAccessibilityScores({ car: null, pt: null });
      setAdvantageScores(null);
      return;
    }
    const carData = computeAccessibilityScores(
      matrices.carTravelTime,
      features,
      (accessibilityThresholds.car || 0) * 60
    );
    const ptData = computeAccessibilityScores(
      matrices.ptTravelTime,
      features,
      (accessibilityThresholds.pt || 0) * 60
    );
    const nextScores = { car: carData, pt: ptData };
    accessibilityScoresRef.current = nextScores;
    setAccessibilityScores(nextScores);
    const advantage = computeAverageRatios(matrices.carTravelTime, matrices.ptTravelTime, features);
    advantageScoresRef.current = advantage;
    setAdvantageScores(advantage);
    const map = mapRef.current;
    if (
      map &&
      map.getSource("district-heat") &&
      (selectedDistrictsRef.current?.length || 0) === 0 &&
      routeModeRef.current !== "beeline"
    ) {
      showDefaultHeatmap();
    }
  }, [skimVersion, accessibilityThresholds, districtNames]);

  useEffect(() => {
    const currentSelection = selectedDistrictsRef.current || [];
    if (currentSelection.length === 0) {
      showDefaultHeatmap();
    }
  }, [accessibilityScores, routeMode, accessibilityThresholds]);

  const initialViewBounds = useMemo(
    () => [
      [13.0884, 52.3383],
      [13.7611, 52.6755],
    ],
    []
  );

  useEffect(() => {
    const clampBounds = [
      [12.8, 52.2],
      [13.95, 52.8],
    ];

    const map = new mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/light-v11",
      center: [13.405, 52.52],
      zoom: 10.5,
      maxZoom: 16,
      maxBounds: clampBounds,
    });
    mapRef.current = map;
    selectedDistrictsRef.current = [];

    map.fitBounds(initialViewBounds, { padding: 20 });

    const cancelRouteAnimation = (id) => {
      const anim = routeAnimationRef.current?.[id];
      if (anim?.frame) {
        cancelAnimationFrame(anim.frame);
      }
      if (routeAnimationRef.current) {
        delete routeAnimationRef.current[id];
      }
    };

    const clearRoute = () => {
      const routeSources = ["route", "route-car", "route-pt", "route-beeline"];
      routeSources.forEach((sourceId) => {
        cancelRouteAnimation(sourceId);
        const source = map.getSource(sourceId);
        if (source) {
          const layerId = `${sourceId}-line`;
          if (map.getLayer(layerId)) {
            map.removeLayer(layerId);
          }
          map.removeSource(sourceId);
        }
        if (routeRequestIdRef.current) {
          routeRequestIdRef.current[sourceId] = 0;
        }
      });
    };

    const applyRouteGeometry = (geometry, color, id = "route", width = ROUTE_LINE_WIDTH, useGradient = null) => {
      if (!geometry) return;
      const feature = {
        type: "Feature",
        geometry,
      };
      const existingRouteSource = map.getSource(id);
      if (existingRouteSource) {
        existingRouteSource.setData(feature);
      } else {
        map.addSource(id, {
          type: "geojson",
          data: feature,
          lineMetrics: true,
        });
      }

      const layerId = `${id}-line`;
      const baseColor = useGradient?.baseColor || color;
      const gradientExpression = useGradient?.expression;
      if (!map.getLayer(layerId)) {
        const paint = {
          "line-width": width,
          "line-color": baseColor,
        };
        if (gradientExpression) {
          paint["line-gradient"] = gradientExpression;
        }
        map.addLayer({
          id: layerId,
          type: "line",
          source: id,
          paint,
        });
      } else {
        map.setPaintProperty(layerId, "line-width", width);
        map.setPaintProperty(layerId, "line-color", baseColor);
        if (gradientExpression) {
          map.setPaintProperty(layerId, "line-gradient", gradientExpression);
        } else {
          map.setPaintProperty(layerId, "line-gradient", null);
        }
      }
    };

    const mapAnimateRouteGeometry = (
      geometry,
      color,
      id = "route",
      width = ROUTE_LINE_WIDTH,
      requestIdCheck = null,
      durationMs = null,
      startTimeOverride = null
    ) => {
      const coords = geometry?.coordinates;
      const providedGradient = color && typeof color === "object" && color.expression ? color : null;
      if (!Array.isArray(coords) || coords.length < 2) {
        applyRouteGeometry(
          geometry,
          providedGradient ? providedGradient.baseColor : color,
          id,
          width,
          providedGradient
        );
        return;
      }

      const safeColor =
        providedGradient?.baseColor ||
        (typeof color === "string" && color.length > 0 ? color : ROUTE_LINE_COLORS.car);
      const gradientForAnimation = providedGradient || buildUniformGradient(safeColor);
      const baseColor = gradientForAnimation.baseColor || safeColor;
      const feature = {
        type: "Feature",
        geometry: { type: "LineString", coordinates: coords },
      };
      let routeSource = map.getSource(id);
      if (routeSource) {
        routeSource.setData(feature);
      } else {
        map.addSource(id, {
          type: "geojson",
          data: feature,
          lineMetrics: true,
        });
        routeSource = map.getSource(id);
      }

      const layerId = `${id}-line`;
      const gradientExpression = gradientForAnimation.expression || null;
      if (!map.getLayer(layerId)) {
        const paint = {
          "line-width": width,
          "line-color": baseColor,
        };
        if (gradientExpression) {
          paint["line-gradient"] = gradientExpression;
        }
        map.addLayer({
          id: layerId,
          type: "line",
          source: id,
          paint,
        });
      } else {
        map.setPaintProperty(layerId, "line-width", width);
        map.setPaintProperty(layerId, "line-color", baseColor);
        if (gradientExpression) {
          map.setPaintProperty(layerId, "line-gradient", gradientExpression);
        } else {
          map.setPaintProperty(layerId, "line-gradient", null);
        }
      }

      const duration = Number.isFinite(durationMs) ? Math.max(500, durationMs) : 1200;
      const idKey = id || "route";
      const expectedId = requestIdCheck;
      const start = startTimeOverride ?? (performance.now ? performance.now() : Date.now());

      const step = (now) => {
        const liveSource = map.getSource(id);
        if (!liveSource) {
          cancelRouteAnimation(idKey);
          return;
        }
        if (expectedId && expectedId !== routeRequestIdRef.current?.[idKey]) {
          cancelRouteAnimation(idKey);
          return;
        }
        const t = Math.min(1, (now - start) / duration);
        if (gradientExpression) {
          const maskedExpression =
            t < 1 ? buildMaskedGradientExpression(gradientForAnimation, t) : gradientExpression;
          map.setPaintProperty(layerId, "line-gradient", maskedExpression);
        } else {
          const count = Math.min(coords.length, Math.max(2, Math.floor(t * (coords.length - 1)) + 1));
          const partial = coords.slice(0, count);
          liveSource.setData({
            type: "Feature",
            geometry: { type: "LineString", coordinates: partial },
          });
        }
        if (t < 1) {
          const frame = requestAnimationFrame(step);
          routeAnimationRef.current[idKey] = { frame };
        } else {
          if (!gradientExpression && routeSource) {
            routeSource.setData(feature);
          } else if (gradientExpression) {
            map.setPaintProperty(layerId, "line-gradient", gradientExpression);
          }
          cancelRouteAnimation(idKey);
        }
      };
      cancelRouteAnimation(idKey);
      const frame = requestAnimationFrame(step);
      routeAnimationRef.current[idKey] = { frame };
    };

    async function drawRoute(
      start,
      end,
      vehicle_type,
      color,
      id = "route",
      width = ROUTE_LINE_WIDTH,
      travelSeconds = null
    ) {
      let resolvedColor = color;
      if (!resolvedColor) {
        resolvedColor = vehicle_type === 2 ? ROUTE_LINE_COLORS.pt : ROUTE_LINE_COLORS.car;
      }

      const idKey = id || "route";
      const cacheKey = buildRouteCacheKey(start, end, vehicle_type, idKey);
      const cachedEntry = routeCacheRef.current[cacheKey];
      const durationMs =
        Number.isFinite(travelSeconds) && travelSeconds > 0
          ? (travelSeconds / 60 / 20) * 1000
          : null;
      if (cachedEntry) {
        mapAnimateRouteGeometry(
          cachedEntry.geometry,
          cachedEntry.gradient?.expression ? cachedEntry.gradient : resolvedColor,
          id,
          width,
          undefined,
          durationMs
        );
        setRouteLoading((prev) => ({ ...prev, [idKey]: false }));
        return;
      }

      routeRequestIdRef.current[idKey] = (routeRequestIdRef.current[idKey] || 0) + 1;
      const requestId = routeRequestIdRef.current[idKey];
      setRouteLoading((prev) => ({ ...prev, [idKey]: true }));
      const start_lon = start[0];
      const start_lat = start[1];
      const end_lon = end[0];
      const end_lat = end[1];
      const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL;
      const url = `${backendUrl}/api/routes?start_lon=${start_lon}&start_lat=${start_lat}&end_lon=${end_lon}&end_lat=${end_lat}&vehicle_type=${vehicle_type}`;
      let route;
      let routeResponse = null;
      try {
        const res = await fetch(url);
        const data = await res.json();
        routeResponse = data.routes?.[0] || null;
        route = routeResponse?.geometry;
      } catch (error) {
        console.error("Unable to draw route", error);
        setRouteLoading((prev) => ({ ...prev, [idKey]: false }));
        return;
      }

      if (!route || requestId !== routeRequestIdRef.current[idKey]) {
        setRouteLoading((prev) => ({ ...prev, [idKey]: false }));
        return;
      }
      let gradient = null;
      if ((vehicle_type === 1 || vehicle_type === 2) && routeResponse) {
        const colorStops =
          vehicle_type === 2 ? TRAVEL_TIME_COLOR_STOPS_PT : TRAVEL_TIME_COLOR_STOPS;
        gradient = computeRouteGradient(routeResponse, resolvedColor, colorStops);
      }
      routeCacheRef.current[cacheKey] = { geometry: route, gradient };
      const linePaint = gradient?.expression ? gradient : resolvedColor;
      mapAnimateRouteGeometry(route, linePaint, id, width, requestId, durationMs);
      setRouteLoading((prev) => ({ ...prev, [idKey]: false }));
    }

    function drawBeeline(
      start,
      end,
      color = ROUTE_LINE_COLORS.beeline,
      id = "route-beeline",
      width = ROUTE_BEELINE_WIDTH
    ) {
      const idKey = id || "route-beeline";
      routeRequestIdRef.current[idKey] = (routeRequestIdRef.current[idKey] || 0) + 1;
      const requestId = routeRequestIdRef.current[idKey];
      const steps = 60;
      const coords = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const lon = start[0] + (end[0] - start[0]) * t;
        const lat = start[1] + (end[1] - start[1]) * t;
        coords.push([lon, lat]);
      }
      const lineGeometry = {
        type: "LineString",
        coordinates: coords,
      };
      if (requestId !== routeRequestIdRef.current[idKey]) {
        return;
      }
      const distanceKm = turf.distance(turf.point(start), turf.point(end), { units: "kilometers" });
      const durationMs = Number.isFinite(distanceKm)
        ? Math.max(500, Math.min(1200, (distanceKm / 40) * 1000))
        : 600;
      mapAnimateRouteGeometry(lineGeometry, color, id, width, requestId, durationMs);
    }
    routeHelpersRef.current = { clearRoute, drawRoute, drawBeeline, animateRouteGeometry: mapAnimateRouteGeometry };

    const handleDistrictSelection = (feature) => {
      if (!feature?.properties?.name) {
        return;
      }
      let selectedDistricts = [...(selectedDistrictsRef.current || [])];
      const clickedDistrict = feature.properties.name;
      const coords = turf.centroid(feature).geometry.coordinates;
      const areaSqM = turf.area(feature);
      const areaKm2 = Number.isFinite(areaSqM) && areaSqM > 0 ? areaSqM / 1_000_000 : null;
      const stats = statsStoreRef.current[clickedDistrict];
      const population =
        typeof stats?.totalPopulation === "number" ? stats.totalPopulation : null;
      const hasPopulation = typeof population === "number" && population > 0;
      const hasArea = typeof areaKm2 === "number" && areaKm2 > 0;
      const density =
        hasPopulation && hasArea ? Math.round((population / areaKm2) * 100) / 100 : null;
      const zoneId =
        Number(feature.properties?.OBJECTID) || Number(feature.properties?.OBJECTID_1);
      const existingIndex = selectedDistricts.findIndex((d) => d.name === clickedDistrict);
      const newEntry = {
        name: clickedDistrict,
        coords,
        zoneId: Number.isFinite(zoneId) ? zoneId : null,
      };

      if (existingIndex >= 0) {
        selectedDistricts = selectedDistricts.filter((d) => d.name !== clickedDistrict);
      } else if (selectedDistricts.length === 0) {
        selectedDistricts = [newEntry];
      } else if (selectedDistricts.length === 1) {
        selectedDistricts = [...selectedDistricts, newEntry];
      } else {
        selectedDistricts = [selectedDistricts[0], newEntry];
      }
      const hadTwoBefore =
        selectedDistricts.length === 2 &&
        existingIndex === -1 &&
        selectedDistrictsRef.current.length === 2;
      const selectedNames = selectedDistricts.map((d) => d.name);
      if (map.getLayer("district-selected")) {
        map.setFilter("district-selected", [
          "in",
          ["get", "name"],
          ["literal", selectedNames],
        ]);
      }
      selectedDistrictsRef.current = selectedDistricts;
      setSelectionVersion((v) => v + 1);
      if (selectedDistricts.length === 1) {
        // Show info for the single selected district
        const [selected] = selectedDistricts;
        setSelectedInfo({
          name: selected.name,
          borough: stats?.borough ?? null,
          population,
          areaKm2,
          density,
          genderBreakdown: stats?.populationByGender ?? null,
        });
        if (heatmapViewRef.current === "advantage") {
          showOriginRatioHeatmap(selected, routeModeRef.current);
        } else {
          showTravelTimeHeatmap(selected, routeModeRef.current);
        }
      } else {
        setSelectedInfo(null);
        if (selectedDistricts.length === 0) {
          showDefaultHeatmap();
        } else {
          hideTravelTimeHeatmap();
        }
      }

      if (selectedDistricts.length === 2) {
        const [origin, destination] = selectedDistricts;
        updateRouteDetails(origin, destination, { resetRoute: hadTwoBefore });
      } else {
        setRouteInfo(null);
        clearRoute();
      }

      setSearchQuery("");
      setSearchFocused(false);
      searchInputRef.current?.blur?.();
    };

    map.on("load", () => {
      map.addSource("berlin_districts", {
        type: "geojson",
        data: "/BerlinRBS_Ortsteile_2017.geojson",
      });

      map.addLayer({
        id: "district-fills",
        type: "fill",
        source: "berlin_districts",
        paint: {
          "fill-color": "#3273dc",
          "fill-opacity": 0.2,
        },
      });

      map.addSource("district-heat", {
        type: "geojson",
        data: emptyHeatmapData,
      });

      map.addLayer({
        id: "district-heat-fill",
        type: "fill",
        source: "district-heat",
        layout: {
          visibility: "none",
        },
        paint: {
          "fill-color": [
            "case",
            ["!", ["has", "color"]],
            "#dc2626",
            ["get", "color"],
          ],
          "fill-opacity": [
            "case",
            ["!", ["has", "opacity"]],
            0,
            ["get", "opacity"],
          ],
        },
      });

      map.addLayer({
        id: "district-borders",
        type: "line",
        source: "berlin_districts",
        paint: {
          "line-color": "#000",
          "line-width": 1,
        },
      });

      map.addLayer({
        id: "district-search-highlight",
        type: "fill",
        source: "berlin_districts",
        paint: {
          "fill-color": "#22c55e",
          "fill-opacity": 0.35,
        },
        filter: ["in", ["get", "name"], ["literal", []]],
      });

      map.addLayer({
        id: "district-hover",
        type: "fill",
        source: "berlin_districts",
        paint: {
          "fill-color": "#ffae00",
          "fill-opacity": 0.3,
        },
        filter: ["==", ["get", "name"], ""],
      });

      map.addLayer({
        id: "district-selected",
        type: "fill",
        source: "berlin_districts",
        paint: {
          "fill-color": "#3b82f6",
          "fill-opacity": 0.45,
        },
        filter: ["in", ["get", "name"], ["literal", []]],
      });

      selectionHandlerRef.current = (districtName, options = {}) => {
        if (!districtName) return;
        const feature = districtFeaturesRef.current.find(
          (entry) => entry?.properties?.name === districtName
        );
        if (!feature) return;
        handleDistrictSelection(feature);
        if (options?.flyTo) {
          try {
            const bounds = turf.bbox(feature);
            map.fitBounds(
              [
                [bounds[0], bounds[1]],
                [bounds[2], bounds[3]],
              ],
              { padding: 60, maxZoom: 13 }
            );
          } catch (error) {
            console.warn("Unable to fit bounds for selection", error);
          }
        }
      };
      showDefaultHeatmap();
      setMapReady(true);
    });

    map.on("mousemove", "district-fills", (e) => {
      const hovered = e.features?.[0]?.properties?.name ?? "";
      map.setFilter("district-hover", ["==", ["get", "name"], hovered]);
      map.getCanvas().style.cursor = hovered ? "pointer" : "";

      if (hovered) {
        const point = map.project(e.lngLat);
        const viewportPoint = convertMapPointToViewport(point);
        const labelText = buildHoverLabelForName(hovered) || hovered;
        setHoverLabel(labelText);
        if (viewportPoint) {
          setHoverPosition({
            x: viewportPoint.x + 6,
            y: viewportPoint.y,
          });
        }
      } else {
        setHoverLabel(null);
        setHoverPosition(null);
      }
    });

    map.on("mouseleave", "district-fills", () => {
      map.setFilter("district-hover", ["==", ["get", "name"], ""]);
      map.getCanvas().style.cursor = "";
      setHoverLabel(null);
      setHoverPosition(null);
    });

    map.on("click", "district-fills", (e) => {
      if (!e.features || e.features.length === 0) {
        return;
      }
      handleDistrictSelection(e.features[0]);
    });

    return () => {
      selectionHandlerRef.current = null;
      mapRef.current = null;
      map.remove();
    };
  }, []);

  useEffect(() => {
    routeModeRef.current = routeMode;
    const helpers = routeHelpersRef.current;
    const currentSelection = selectedDistrictsRef.current;
    if (!helpers?.drawRoute || !helpers?.clearRoute) {
      return;
    }
    if (currentSelection.length !== 2) {
      if (currentSelection.length === 1) {
        if (heatmapView === "advantage") {
          showOriginRatioHeatmap(currentSelection[0], routeMode);
        } else if (HEATMAP_CONFIG[routeMode]) {
          showTravelTimeHeatmap(currentSelection[0], routeMode);
        } else {
          hideTravelTimeHeatmap();
        }
      } else {
        showDefaultHeatmap();
      }
      return;
    }
    const selectedMode =
      ROUTE_MODE_OPTIONS.find((option) => option.key === routeMode) || ROUTE_MODE_OPTIONS[0];
    helpers.clearRoute();
    const originId = currentSelection[0]?.zoneId;
    const destId = currentSelection[1]?.zoneId;
    if (heatmapViewRef.current === "advantage") {
      setRouteLoading((prev) => ({ ...prev, "route-car": true, "route-pt": true }));
      const carSeconds = getTravelSeconds(
        ROUTE_MODE_OPTIONS.find((opt) => opt.key === "car")?.vehicleType || 1,
        originId,
        destId
      );
      const ptSeconds = getTravelSeconds(
        ROUTE_MODE_OPTIONS.find((opt) => opt.key === "pt")?.vehicleType || 2,
        originId,
        destId
      );
      helpers.drawRoute?.(
        currentSelection[0].coords,
        currentSelection[1].coords,
        ROUTE_MODE_OPTIONS.find((opt) => opt.key === "car")?.vehicleType || 1,
        ROUTE_LINE_COLORS.car,
        "route-car",
        ROUTE_COMPARISON_WIDTH.car,
        carSeconds
      );
      helpers.drawRoute?.(
        currentSelection[0].coords,
        currentSelection[1].coords,
        ROUTE_MODE_OPTIONS.find((opt) => opt.key === "pt")?.vehicleType || 2,
        ROUTE_LINE_COLORS.pt,
        "route-pt",
        ROUTE_COMPARISON_WIDTH.pt,
        ptSeconds
      );
    } else if (selectedMode.key === "beeline") {
      const lineColor = ROUTE_LINE_COLORS[selectedMode.key] || ROUTE_LINE_COLORS.car;
      helpers.drawBeeline?.(currentSelection[0].coords, currentSelection[1].coords, lineColor);
    } else {
      const lineColor = ROUTE_LINE_COLORS[selectedMode.key] || ROUTE_LINE_COLORS.car;
      const travelSeconds = getTravelSeconds(selectedMode.vehicleType, originId, destId);
      helpers.drawRoute(
        currentSelection[0].coords,
        currentSelection[1].coords,
        selectedMode.vehicleType,
        lineColor,
        "route",
        ROUTE_LINE_WIDTH,
        travelSeconds
      );
    }
  }, [routeMode]);

  useEffect(() => {
    if (skimVersion === 0) return;
    if (selectedDistrictsRef.current?.length === 1) {
      if (heatmapViewRef.current === "advantage") {
        showOriginRatioHeatmap(selectedDistrictsRef.current[0], routeModeRef.current);
      } else {
        showTravelTimeHeatmap(selectedDistrictsRef.current[0], routeModeRef.current);
      }
    }
  }, [skimVersion]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !map.getLayer("district-search-highlight")) {
      return;
    }
    const names = searchHover ? [searchHover] : searchQuery.trim() ? searchMatches : [];
    const hasQuery = searchQuery.trim().length > 0 && names.length > 0;
    map.setFilter("district-search-highlight", [
      "in",
      ["get", "name"],
      ["literal", names],
    ]);
    if (map.getLayer("district-fills")) {
      map.setPaintProperty("district-fills", "fill-opacity", 0.2);
    }
    if (map.getLayer("district-heat-fill")) {
      if (hasQuery) {
        map.setPaintProperty("district-heat-fill", "fill-opacity", [
          "case",
          ["in", ["get", "name"], ["literal", names]],
          ["coalesce", ["get", "opacity"], 0.6],
          0.08,
        ]);
      } else {
        map.setPaintProperty("district-heat-fill", "fill-opacity", [
          "case",
          ["!", ["has", "opacity"]],
          0,
          ["get", "opacity"],
        ]);
      }
    }
  }, [searchMatches, searchQuery, searchHover]);

  useEffect(() => {
    if (
      !mapReady ||
      routeModeRef.current === "beeline" ||
      (selectedDistrictsRef.current?.length || 0) > 0
    ) {
      return;
    }
    const modeKey = routeModeRef.current === "pt" ? "pt" : "car";
    if (accessibilityScoresRef.current?.[modeKey]?.perDistrict) {
      showDefaultHeatmap();
    }
  }, [mapReady, accessibilityScores, selectionVersion]);

  useEffect(() => {
    const selection = selectedDistrictsRef.current || [];
    if (selection.length === 1 && routeModeRef.current !== "beeline") {
      if (heatmapViewRef.current === "advantage") {
        showOriginRatioHeatmap(selection[0], routeModeRef.current);
      } else {
        showTravelTimeHeatmap(selection[0], routeModeRef.current);
      }
    }
  }, [accessibilityThresholds, selectionVersion]);

  useEffect(() => {
    if (heatmapViewRef.current !== "advantage") return;
    if (routeModeRef.current === "beeline") return;
    const selection = selectedDistrictsRef.current || [];
    if (selection.length === 0) {
      showAdvantageHeatmap();
    } else if (selection.length === 1) {
      showOriginRatioHeatmap(selection[0], routeModeRef.current);
    }
  }, [advantageRedThreshold]);


  // decides what the infobox should show - route or district info
  const panelOffset = 60;
  const accessibilityMode = routeMode === "pt" ? "pt" : "car";
  const accessibilityModeLabel = "Reachability threshold";
  const currentThresholdMinutes =
    accessibilityThresholds[accessibilityMode] ??
    (accessibilityMode === "car" ? 60 : 60);
  const currentAccessibilityData = accessibilityScores[accessibilityMode];
  const getAdvantageBounds = () => {
    const selection = selectedDistrictsRef.current || [];
    const carMatrix = skimStoreRef.current?.data?.carTravelTime;
    const ptMatrix = skimStoreRef.current?.data?.ptTravelTime;
    if (!carMatrix || !ptMatrix) return { min: 1, max: 4 };
    if (selection.length === 1) {
      const originId = selection[0]?.zoneId;
      if (!Number.isFinite(originId)) return { min: 1, max: 4 };
      const ratios = (districtFeaturesRef.current || [])
        .map((feature) => {
          const zoneId =
            Number(feature.properties?.OBJECTID) || Number(feature.properties?.OBJECTID_1);
          const car = zoneId ? carMatrix[originId]?.[zoneId] : null;
          const pt = zoneId ? ptMatrix[originId]?.[zoneId] : null;
          return Number.isFinite(car) && car > 0 && Number.isFinite(pt) && pt > 0
            ? pt / car
            : null;
        })
        .filter((v) => Number.isFinite(v));
      if (ratios.length === 0) return { min: 1, max: 4 };
      return { min: Math.min(...ratios), max: Math.max(...ratios) };
    }
    const per = advantageScoresRef.current;
    if (!per) return { min: 1, max: 4 };
    const ratios = Object.values(per)
      .map((entry) => (Number.isFinite(entry?.avgRatio) ? entry.avgRatio : null))
      .filter((v) => Number.isFinite(v));
    if (ratios.length === 0) return { min: 1, max: 4 };
    return { min: Math.min(...ratios), max: Math.max(...ratios) };
  };
  const advantageBounds = getAdvantageBounds();
  const effectiveRedAnchor = Number.isFinite(advantageRedThreshold)
    ? Math.max(1.4, advantageRedThreshold)
    : Math.max(1.4, advantageBounds.max ?? 2);
  const selectionCount = selectedDistrictsRef.current?.length || 0;
  const firstSelectedName = selectedDistrictsRef.current?.[0]?.name ?? null;
  const renderThresholdSlider = () => {
    if (heatmapView !== "accessibility") return null;
    return (
      <div style={{ margin: "10px 0 12px 0" }}>
        <label style={{ fontSize: "0.9rem", color: "#111827", fontWeight: 600 }}>
          {accessibilityModeLabel}
        </label>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "4px" }}>
          <input
            type="range"
            min={0}
            max={151}
            step={1}
            value={currentThresholdMinutes}
            onChange={(event) =>
              handleAccessibilityThresholdChange(accessibilityMode, Number(event.target.value))
            }
            style={{ flex: 1, height: "6px" }}
          />
          <span
            style={{
              fontSize: "0.9rem",
              minWidth: "80px",
              textAlign: "right",
              color: "#111827",
              fontWeight: 600,
              whiteSpace: "nowrap",
            }}
          >
            {currentThresholdMinutes} min
          </span>
        </div>
      </div>
    );
  };
  const renderAdvantageSlider = () => {
    if (heatmapView !== "advantage") return null;
    const minSlider = 1.4;
    const maxSlider = Math.max(advantageBounds.max ?? 4, 4);
    return (
      <div style={{ margin: "4px 0 10px 0" }}>
        <label style={{ fontSize: "0.85rem", color: "#111827", fontWeight: 600 }}>
          Red threshold (ratio)
        </label>
        <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "4px" }}>
          <input
            type="range"
            min={minSlider}
            max={maxSlider}
            step={0.1}
            value={advantageRedThreshold}
            onChange={(event) => setAdvantageRedThreshold(Number(event.target.value))}
            style={{ flex: 1, height: "6px" }}
          />
          <span
            style={{
              fontSize: "0.9rem",
              width: "56px",
              textAlign: "right",
              color: "#111827",
              fontWeight: 600,
            }}
          >
            {effectiveRedAnchor.toFixed(1)}x
          </span>
        </div>
      </div>
    );
  };
  const hasRouteInfo = Boolean(routeInfo && routeInfo.origin && routeInfo.destination);
  const showSearchResults =
    searchFocused && searchQuery.trim().length > 0 && searchMatches.length > 0;

  const handleSearchSelect = (name) => {
    if (!name) return;
    const handler = selectionHandlerRef.current;
    handler?.(name, { flyTo: false });
    const map = mapRef.current;
    if (map) {
      map.fitBounds(initialViewBounds, { padding: 20 });
    }
    setSearchQuery("");
    setSearchFocused(false);
    setSearchHover(null);
    searchInputRef.current?.blur();
  };

      const getZoneIdForName = (name) => {
        if (!name) return null;
        const feature = districtFeaturesRef.current.find(
          (entry) => entry?.properties?.name === name
        );
        if (!feature) return null;
        const zoneId =
          Number(feature.properties?.OBJECTID) || Number(feature.properties?.OBJECTID_1);
        return Number.isFinite(zoneId) ? zoneId : null;
      };

      const buildHoverLabelForName = (districtName) => {
        if (!districtName) return null;
        const selected = selectedDistrictsRef.current || [];
        let labelText = districtName;
        if (selected.some((entry) => entry.name === districtName)) {
          labelText = `Deselect ${districtName}`;
        } else if (selected.length > 0) {
          const origin = selected[0];
          if (origin?.name) {
            labelText = `${origin.name} → ${districtName}`;
            const modeKey = routeModeRef.current;
            const originId = origin.zoneId ?? getZoneIdForName(origin.name);
            const destId = getZoneIdForName(districtName);
            if (modeKey === "car" || modeKey === "pt") {
              const carMatrix = skimStoreRef.current?.data?.carTravelTime;
              const ptMatrix = skimStoreRef.current?.data?.ptTravelTime;
              const carSec = originId && destId ? carMatrix?.[originId]?.[destId] : null;
              const ptSec = originId && destId ? ptMatrix?.[originId]?.[destId] : null;
              if (heatmapViewRef.current === "advantage") {
                if (Number.isFinite(carSec) && carSec > 0 && Number.isFinite(ptSec) && ptSec > 0) {
                  const ratio = ptSec / carSec;
                  if (ratio > 1) {
                    labelText = `${origin.name} → ${districtName} (Public transport ${ratio.toFixed(1)}x slower)`;
                  } else {
                    const factor = (1 / Math.max(ratio, 1e-6)).toFixed(1);
                    labelText = `${origin.name} → ${districtName} (Public transport ${factor}x faster)`;
                  }
                }
              } else {
                const matrixKey = modeKey === "car" ? "carTravelTime" : "ptTravelTime";
                const matrix = skimStoreRef.current?.data?.[matrixKey];
                const seconds = originId && destId ? matrix?.[originId]?.[destId] : null;
                if (Number.isFinite(seconds)) {
                  const minutes = seconds / 60;
                  const formatted = minutes < 100 ? minutes.toFixed(1) : Math.round(minutes);
                  labelText = `${origin.name} → ${districtName} (${formatted} min)`;
                }
              }
            }
          }
        } else if (heatmapViewRef.current === "advantage") {
          const entry = advantageScoresRef.current?.[districtName];
          const ratio = entry?.avgRatio;
          if (Number.isFinite(ratio)) {
            if (ratio > 1) {
              const factor = ratio.toFixed(1);
              labelText = `${districtName} (Public transport is ${factor}x slower)`;
            } else {
              const factor = (1 / Math.max(ratio, 1e-6)).toFixed(1);
              labelText = `${districtName} (Public transport is ${factor}x faster)`;
            }
          }
        } else {
          const modeKey = routeModeRef.current === "pt" ? "pt" : routeModeRef.current === "car" ? "car" : null;
          if (modeKey) {
            const score =
              accessibilityScoresRef.current?.[modeKey]?.perDistrict?.[districtName]?.balanced;
            if (Number.isFinite(score)) {
              const modeLabel = modeKey === "pt" ? "public transport" : "car";
              labelText = `${districtName} (reaches ${score.toFixed(0)}% of districts by ${modeLabel} in ${currentThresholdMinutes} min)`;
            }
          }
        }
        return labelText;
      };

  const convertMapPointToViewport = (point) => {
    const wrapper = wrapperRef.current;
    if (!wrapper || !point) return null;
    const rect = wrapper.getBoundingClientRect();
    return {
      x: rect.left + point.x,
      y: rect.top + point.y,
    };
  };

  const previewHoverForDistrict = (districtName, customPosition, requireSelection = false) => {
    if (!districtName) {
      setHoverLabel(null);
      setHoverPosition(null);
      return;
    }
    if (requireSelection && !(selectedDistrictsRef.current?.length > 0)) {
      setHoverLabel(null);
      setHoverPosition(null);
      return;
    }
    const map = mapRef.current;
    if (!map && !customPosition) {
      return;
    }
    const labelText = buildHoverLabelForName(districtName);
    if (customPosition) {
      setHoverLabel(labelText);
      setHoverPosition(customPosition);
      return;
    }
    const feature = districtFeaturesRef.current.find(
      (entry) => entry?.properties?.name === districtName
    );
    if (!feature) {
      setHoverLabel(labelText);
      return;
    }
    try {
      const center = turf.centroid(feature).geometry.coordinates;
      const point = map.project(center);
      const viewportPoint = convertMapPointToViewport(point);
      setHoverLabel(labelText);
      setHoverPosition(
        viewportPoint
          ? { x: viewportPoint.x + 6, y: viewportPoint.y }
          : customPosition || null
      );
    } catch (error) {
      setHoverLabel(labelText);
    }
  };

  const getViewportPositionFromEvent = (event) => ({
    x: event.clientX + 10,
    y: event.clientY,
  });

  const panelContent = (() => {
    if (hasRouteInfo && routeInfo) { // route info has priority 
      const isLoading = routeInfo.loading;
      const hasError = routeInfo.error;
      return (
        <>
          <h3 style={{ margin: "0 0 8px 0", fontSize: "1.1rem", color: "#111827" }}>
            {routeInfo.origin.name} → {routeInfo.destination.name}
          </h3>
          <div style={{ display: "flex", justifyContent: "flex-start", alignItems: "center", gap: "10px", marginBottom: "8px" }}>
            <button
              type="button"
              onClick={flipSelectedDistricts}
              style={{
                padding: "4px 10px",
                borderRadius: "8px",
                border: "1px solid #cbd5f5",
                backgroundColor: "#eef2ff",
                color: "#1e1b4b",
                fontSize: "0.85rem",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Flip direction
            </button>
            {(routeLoading["route-car"] || routeLoading["route-pt"] || routeLoading["route"]) && (
              <span style={{ fontSize: "0.85rem", color: "#475569" }}>Loading routes…</span>
            )}
          </div>
          <div style={{ fontSize: "0.9rem", color: "#475569" }}>
            {isLoading && <p style={{ margin: 0 }}>Loading route statistics…</p>}
            {!isLoading && hasError && (
              <p style={{ margin: 0, color: "#dc2626" }}>{routeInfo.error}</p>
            )}
            {!isLoading && !hasError && routeInfo.metrics.length > 0 && (() => {
              const renderModeMetrics = (modeKey, title, color) => {
                const formatLabel = (text) =>
                  typeof text === "string" && text.length > 0
                    ? text.charAt(0).toUpperCase() + text.slice(1)
                    : text;
                const keys = ROUTE_MODE_METRIC_KEYS[modeKey] || [];
                const metricsToRender = keys
                  .map((key) => routeInfo.metrics.find((metric) => metric.key === key))
                  .filter(Boolean);
                if (metricsToRender.length === 0) return null;
                return (
                  <div style={{ marginBottom: "8px" }}>
                    {title ? (
                      <p style={{ margin: "0 0 4px 0", color, fontWeight: 700 }}>{title}</p>
                    ) : null}
                    <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                      {metricsToRender.map((metric) => (
                        <li
                          key={metric.key}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginBottom: "4px",
                          }}
                        >
                          <span>
                            {formatLabel(
                              heatmapView === "advantage"
                                ? metric.label.replace(/^(Car|PT)\s+/i, "")
                                : metric.label
                            )}
                          </span>
                          <strong>{metric.value}</strong>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              };

              if (heatmapView === "advantage") {
                return (
                  <>
                    {renderModeMetrics("car", "Car", ROUTE_LINE_COLORS.car)}
                    {renderModeMetrics("pt", "Public transport", ROUTE_LINE_COLORS.pt)}
                  </>
                );
              }

              const visibleKeys = ROUTE_MODE_METRIC_KEYS[routeMode];
              const formatLabel = (text) =>
                typeof text === "string" && text.length > 0
                  ? text.charAt(0).toUpperCase() + text.slice(1)
                  : text;
              const metricsToRender = visibleKeys
                ? visibleKeys
                    .map((key) => routeInfo.metrics.find((metric) => metric.key === key))
                    .filter(Boolean)
                : routeInfo.metrics;
              if (metricsToRender.length === 0) {
                return <p style={{ margin: 0 }}>No metrics for this mode.</p>;
              }
              return (
                <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
                  {metricsToRender.map((metric) => (
                    <li
                      key={metric.key}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        marginBottom: "6px",
                      }}
                    >
                      <span>{formatLabel(metric.label.replace(/^(Car|PT)\s+/i, ""))}</span>
                      <strong>{metric.value}</strong>
                    </li>
                  ))}
                </ul>
              );
            })()}
            {!isLoading && !hasError && routeInfo.metrics.length === 0 && (
              <p style={{ margin: 0 }}>No MATSim data for this pair.</p>
            )}
          </div>
        </>
      );
    }

    if (selectedInfo) {
      const selectedDistrictScore =
        heatmapView === "accessibility"
          ? accessibilityScoresRef.current?.[accessibilityMode]?.perDistrict?.[selectedInfo.name]
              ?.balanced
          : null;
      return (
        <>
          <h3 style={{ margin: "0 0 8px 0", fontSize: "1.1rem", color: "#111827" }}>
            {selectedInfo.name || "Ortsteil"}
          </h3>
          <div style={{ fontSize: "0.9rem", color: "#475569" }}>
            {selectedInfo.population !== null && selectedInfo.population !== undefined ? (
              <p style={{ margin: "0 0 6px 0" }}>
                Population: {selectedInfo.population.toLocaleString("de-DE")}
              </p>
            ) : (
              <p style={{ margin: "0 0 6px 0" }}>No demographic data available.</p>
            )}
            {selectedInfo.areaKm2 !== null && selectedInfo.areaKm2 !== undefined ? (
              <p style={{ margin: "0 0 6px 0" }}>
                Area: {selectedInfo.areaKm2.toFixed(2)} km²
              </p>
            ) : null}
            {selectedInfo.density !== null && selectedInfo.density !== undefined ? (
              <p style={{ margin: "0 0 6px 0" }}>
                Density: {selectedInfo.density.toLocaleString("de-DE")} per km²
              </p>
            ) : null}
            {routeMode !== "beeline" && (
              <>
                {heatmapView === "advantage" ? (
                  <p style={{ margin: "0 0 8px 0" }}>
                    <strong>Public transport vs car:</strong> shows how public transport times compare to car. Green when times are close; red when public transport is much slower. Use the slider to choose what counts as slow.
                  </p>
                ) : (
                  <p style={{ margin: "0 0 8px 0" }}>
                    <strong>Reachability:</strong> districts you can reach from {selectedInfo.name} within {currentThresholdMinutes} min are shown in green.
                  </p>
                )}
                {heatmapView === "accessibility" && Number.isFinite(selectedDistrictScore) ? (
                  <p style={{ margin: "0 0 10px 0", fontWeight: 600, color: "#0f172a" }}>
                    Districtwide average: {selectedDistrictScore.toFixed(1)}%
                  </p>
                ) : null}
              </>
            )}
            {routeMode !== "beeline" && (
              <>
                {heatmapView === "advantage" ? renderAdvantageSlider() : renderThresholdSlider()}
              </>
            )}
          </div>
        </>
      );
    }
    if (routeMode === "beeline") {
      return (
        <>
          <h3 style={{ margin: "0 0 8px 0", fontSize: "1.1rem", color: "#111827" }}>
            Beeline mode
          </h3>
          <p style={{ margin: "0 0 8px 0", fontSize: "0.9rem", color: "#475569" }}>
            Shows straight-line distance between districts. Select two districts to draw the bee line and see the distance.
          </p>
        </>
      );
    }
    return (
      <>
      <h3 style={{ margin: "0 0 8px 0", fontSize: "1.1rem", color: "#111827" }}>
        {heatmapView === "advantage" ? "Public transport vs car" : "Reachability score"}
      </h3>
      <p style={{ margin: "0 0 8px 0", fontSize: "0.9rem", color: "#475569" }}>
        {heatmapView === "advantage"
          ? "Shows how public transport times compare to car. Green when times are close; red when public transport is much slower. Use the slider to set what you consider slow."
          : `Reachability score from each district: percentage of Berlin districts reachable within ${currentThresholdMinutes} minutes by ${accessibilityMode === "car" ? "car" : "public transport"} from that district.`}
      </p>
        {heatmapView !== "advantage" && (
          <p style={{ margin: "0 0 8px 0", fontSize: "0.9rem", color: "#0f172a", fontWeight: 600 }}>
            Citywide average:{" "}
            {Number.isFinite(currentAccessibilityData?.average)
              ? `${currentAccessibilityData.average.toFixed(1)}%`
              : "n/a"}
          </p>
        )}
        {heatmapView === "advantage" ? renderAdvantageSlider() : renderThresholdSlider()}
      </>
    );
  })();

  const hoverPortal =
    isMounted && hoverLabel && hoverPosition
      ? createPortal(
          <div
            className="map-hover-label"
            style={{ left: hoverPosition.x, top: hoverPosition.y }}
          >
            {hoverLabel}
          </div>,
          document.body
        )
      : null;

  const infoPanelStyle = {
    width: "320px",
    backgroundColor: "rgba(255, 255, 255, 0.95)",
    borderRadius: "12px",
    padding: "16px",
    boxShadow: "0 10px 30px rgba(15, 23, 42, 0.2)",
  };

  const handleRouteModeChange = (mode) => {
    routeModeRef.current = mode;
    setRouteMode(mode);
    const currentSelection = selectedDistrictsRef.current || [];
    if (currentSelection.length === 1) {
      if (HEATMAP_CONFIG[mode]) {
        showTravelTimeHeatmap(currentSelection[0], mode);
      } else {
        hideTravelTimeHeatmap();
      }
    }
  };

  const handleHeatmapViewChange = (view) => {
    setHeatmapView(view);
    heatmapViewRef.current = view;
    if (routeModeRef.current === "beeline") {
      handleRouteModeChange("car"); // switch off beeline so advantage/accessibility heatmaps work
    }
    const currentSelection = selectedDistrictsRef.current || [];
    if (currentSelection.length === 2 && routeModeRef.current !== "beeline") {
      updateRouteDetails(currentSelection[0], currentSelection[1], { resetRoute: true });
    } else if (currentSelection.length === 1 && routeModeRef.current !== "beeline") {
      if (view === "advantage") {
        showOriginRatioHeatmap(currentSelection[0], routeModeRef.current);
      } else {
        showTravelTimeHeatmap(currentSelection[0], routeModeRef.current);
      }
    } else if ((selectedDistrictsRef.current?.length || 0) === 0) {
      if (view === "advantage") {
        showAdvantageHeatmap();
      } else {
        showAccessibilityHeatmap(routeModeRef.current);
      }
    } else {
      hideTravelTimeHeatmap();
    }
  };

  const handleAccessibilityThresholdChange = (mode, minutes) => {
    const maxMinutes = 151;
    const clamped = Math.max(0, Math.min(maxMinutes, minutes));
    setAccessibilityThresholds({
      car: clamped,
      pt: clamped,
    });
  };

  return (
    <div ref={wrapperRef} style={{ position: "relative", height: "100vh" }}>
      <div className="map-search-panel">
        <label className="map-search-label">
          <span>Search district</span>
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(event) => {
              const { value } = event.target;
              setSearchQuery(value);
              setSearchHover(null);
              previewHoverForDistrict(null);
              const map = mapRef.current;
              if (map && value.trim().length > 0) {
                map.fitBounds(initialViewBounds, { padding: 20 });
              }
            }}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
            placeholder="Start typing…"
          />
        </label>
        {showSearchResults && (
          <ul className="map-search-results">
            {searchMatches.map((name) => (
              <li key={name}>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onMouseEnter={(event) => {
                    setSearchHover(name);
                    previewHoverForDistrict(
                      name,
                      getViewportPositionFromEvent(event),
                      true
                    );
                  }}
                  onMouseMove={(event) => {
                    if (searchHover !== name) {
                      setSearchHover(name);
                    }
                    previewHoverForDistrict(
                      name,
                      getViewportPositionFromEvent(event),
                      true
                    );
                  }}
                  onMouseLeave={() => {
                    setSearchHover(null);
                    previewHoverForDistrict(null);
                  }}
                  onClick={() => handleSearchSelect(name)}
                >
                  {name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div ref={mapContainer} style={{ height: "100%", width: "100%" }} />
      <div className="map-info-panel">
        <div style={{ ...infoPanelStyle, padding: "12px 16px", marginBottom: "12px" }}>
          <div style={{ display: "flex", gap: "8px" }}>
            <button
              type="button"
              onClick={() => handleHeatmapViewChange("accessibility")}
              aria-pressed={heatmapView === "accessibility"}
              style={{
                flex: 1,
                padding: "10px",
                borderRadius: "12px",
                border: heatmapView === "accessibility" ? "2px solid #2563eb" : "1px solid #cbd5f5",
                backgroundColor: heatmapView === "accessibility" ? "#dbeafe" : "#ffffff",
                color: "#0f172a",
                fontWeight: 700,
                fontSize: "0.95rem",
                cursor: "pointer",
              }}
            >
              Reachability
            </button>
            <button
              type="button"
              onClick={() => handleHeatmapViewChange("advantage")}
              aria-pressed={heatmapView === "advantage"}
              style={{
                flex: 1,
                padding: "10px",
                borderRadius: "12px",
              border: heatmapView === "advantage" ? "2px solid #15803d" : "1px solid #cbd5f5",
              backgroundColor: heatmapView === "advantage" ? "#ecfdf3" : "#ffffff",
              color: "#0f172a",
              fontWeight: 700,
              fontSize: "0.95rem",
              cursor: "pointer",
            }}
          >
            <span style={{ fontSize: "1.5rem", lineHeight: 1 }}>🚆</span>
            <span style={{ fontSize: "0.95rem", margin: "0 6px" }}>vs</span>
            <span style={{ fontSize: "1.5rem", lineHeight: 1 }}>🚘</span>
          </button>
        </div>
      </div>
        {heatmapView !== "advantage" && (
          <div style={{ ...infoPanelStyle, padding: "12px 16px" }}>
            <div style={{ display: "flex", gap: "8px" }}>
              {ROUTE_MODE_OPTIONS.map((option) => {
                const isActive = option.key === routeMode;
                return (
                  <button
                    key={option.key}
                    type="button"
                    onClick={() => handleRouteModeChange(option.key)}
                    aria-pressed={isActive}
                    aria-label={option.label}
                    style={{
                      flex: 1,
                      padding: "10px",
                      borderRadius: "10px",
                      border: isActive ? "2px solid #2563eb" : "1px solid #cbd5f5",
                      backgroundColor: isActive ? "#dbeafe" : "#ffffff",
                      fontSize: "1.4rem",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      transition: "all 0.2s ease",
                    }}
                  >
                    {option.emoji}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {panelContent && <div style={{ ...infoPanelStyle }}>{panelContent}</div>}
      </div>
      {heatLegend && (
        <div
          style={{
            position: "absolute",
            right: 24,
            bottom: 24,
            width: 220,
            backgroundColor: "rgba(255, 255, 255, 0.95)",
            borderRadius: "12px",
            padding: "12px 14px",
            boxShadow: "0 10px 30px rgba(15, 23, 42, 0.18)",
            fontSize: "0.85rem",
            color: "#1f2937",
            zIndex: 2,
          }}
        >
          <p style={{ margin: "0 0 6px 0", fontWeight: 600 }}>
            {heatLegend.label ?? "Travel time"}
          </p>
          <div
            style={{
              height: "10px",
              borderRadius: "999px",
              background:
                heatLegend.gradient ||
                (heatLegend.color
                  ? `linear-gradient(90deg, ${hexToRgba(heatLegend.color, 0.7)} 0%, ${hexToRgba(
                      heatLegend.color,
                      0.2
                    )} 100%)`
                  : "linear-gradient(90deg, rgba(220,38,38,0.7) 0%, rgba(220,38,38,0.2) 100%)"),
              marginBottom: "6px",
            }}
          />
          {(() => {
            const unitLabel = heatLegend.unit ? ` ${heatLegend.unit}` : "";
            const hasMin = Number.isFinite(heatLegend.minValue);
            const leftLabel = hasMin
              ? `${formatLegendValue(heatLegend.minValue)}${unitLabel}`
              : Number.isFinite(heatLegend.thresholdMinutes)
              ? `≤ ${formatLegendValue(heatLegend.thresholdMinutes)}${unitLabel}`
              : `0${unitLabel}`;
            const rightLabel = `≈ ${formatLegendValue(heatLegend.maxValue)}${unitLabel}`;
            return (
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  fontSize: "0.8rem",
                  color: "#475569",
                }}
              >
                <span>{leftLabel}</span>
                <span>{rightLabel}</span>
              </div>
            );
          })()}
        </div>
      )}
      {hoverPortal}
    </div>
  );
}
