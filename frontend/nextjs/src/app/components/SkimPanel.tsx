"use client";

import { useState } from "react";

import {
  DistrictDetail,
  SkimComparison,
  TravelTimes,
  fetchDistrictDetail,
  fetchTravelTimes,
} from "@/lib/api";

type AsyncState = {
  loading: boolean;
  error: string | null;
};

const initialState: AsyncState = { loading: false, error: null };

export default function SkimPanel() {
  const [zoneIdInput, setZoneIdInput] = useState("");
  const [district, setDistrict] = useState<DistrictDetail | null>(null);
  const [districtState, setDistrictState] = useState<AsyncState>(initialState);

  const [originInput, setOriginInput] = useState("");
  const [destinationInput, setDestinationInput] = useState("");
  const [travelTimes, setTravelTimes] = useState<TravelTimes | null>(null);
  const [travelState, setTravelState] = useState<AsyncState>(initialState);

  const parseZoneId = (value: string): number | null => {
    const numeric = Number(value);
    return Number.isInteger(numeric) ? numeric : null;
  };

  const handleLoadDistrict = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const zoneId = parseZoneId(zoneIdInput);
    if (zoneId === null) {
      setDistrictState({ loading: false, error: "Enter a numeric zone id." });
      return;
    }

    setDistrictState({ loading: true, error: null });
    setDistrict(null);
    try {
      const result = await fetchDistrictDetail(zoneId);
      setDistrict(result);
      setDistrictState({ loading: false, error: null });
    } catch (error) {
      setDistrictState({
        loading: false,
        error: error instanceof Error ? error.message : "Unable to load district data.",
      });
    }
  };

  const handleLoadTravelTimes = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const origin = parseZoneId(originInput);
    const destination = parseZoneId(destinationInput);

    if (origin === null || destination === null) {
      setTravelState({
        loading: false,
        error: "Origin and destination must be numeric zone ids.",
      });
      return;
    }

    setTravelState({ loading: true, error: null });
    setTravelTimes(null);
    try {
      const result = await fetchTravelTimes(origin, destination);
      setTravelTimes(result);
      setTravelState({ loading: false, error: null });
    } catch (error) {
      setTravelState({
        loading: false,
        error: error instanceof Error ? error.message : "Unable to load travel times.",
      });
    }
  };

  const renderComparisonRow = (comparison: SkimComparison) => (
    <tr key={comparison.targetZone}>
      <td>{comparison.targetZone}</td>
      <td>{comparison.carTravelTime?.toFixed(2) ?? "n/a"}</td>
      <td>{comparison.ptTravelTime?.toFixed(2) ?? "n/a"}</td>
    </tr>
  );

  return (
    <section className="skim-panel">
      <h2>Skim API Explorer</h2>
      <p className="hint">
        Use this panel to query the FastAPI backend for zone comparisons and pairwise travel times.
      </p>

      <div className="panel-block">
        <h3>District Comparison</h3>
        <form onSubmit={handleLoadDistrict} className="form-grid">
          <label>
            Zone id
            <input
              type="number"
              value={zoneIdInput}
              onChange={(event) => setZoneIdInput(event.target.value)}
              placeholder="e.g. 88"
              min={0}
            />
          </label>
          <button type="submit" disabled={districtState.loading}>
            {districtState.loading ? "Loading…" : "Load district"}
          </button>
        </form>
        {districtState.error && <p className="error">{districtState.error}</p>}
        {district && (
          <div className="results">
            <p>
              Zone <strong>{district.zoneId}</strong> has{" "}
              <strong>{district.comparisons.length}</strong> comparison targets.
            </p>
            <p className="hint">
              The table lists the first five entries. Use the API helper for the complete data set,
              e.g. for rendering a heatmap.
            </p>
            <table>
              <thead>
                <tr>
                  <th>Target</th>
                  <th>Car time (s)</th>
                  <th>PT time (s)</th>
                </tr>
              </thead>
              <tbody>{district.comparisons.slice(0, 5).map(renderComparisonRow)}</tbody>
            </table>
          </div>
        )}
      </div>

      <div className="panel-block">
        <h3>Travel Times Between Two Districts</h3>
        <form onSubmit={handleLoadTravelTimes} className="form-grid two-column">
          <label>
            Origin zone
            <input
              type="number"
              value={originInput}
              onChange={(event) => setOriginInput(event.target.value)}
              placeholder="e.g. 88"
              min={0}
            />
          </label>
          <label>
            Destination zone
            <input
              type="number"
              value={destinationInput}
              onChange={(event) => setDestinationInput(event.target.value)}
              placeholder="e.g. 89"
              min={0}
            />
          </label>
          <button type="submit" disabled={travelState.loading}>
            {travelState.loading ? "Loading…" : "Compute travel times"}
          </button>
        </form>
        {travelState.error && <p className="error">{travelState.error}</p>}

        {travelTimes && (
          <div className="results">
            <p>
              Travel from <strong>{travelTimes.originZone}</strong> to{" "}
              <strong>{travelTimes.destinationZone}</strong>:
            </p>
            <ul>
              <li>Car: {travelTimes.carTravelTime?.toFixed(2) ?? "n/a"} seconds</li>
              <li>Public transport: {travelTimes.ptTravelTime?.toFixed(2) ?? "n/a"} seconds</li>
            </ul>
            {travelTimes.carTravelTimeReverse !== undefined && (
              <>
                <p>Reverse direction:</p>
                <ul>
                  <li>Car: {travelTimes.carTravelTimeReverse?.toFixed(2) ?? "n/a"} seconds</li>
                  <li>
                    Public transport: {travelTimes.ptTravelTimeReverse?.toFixed(2) ?? "n/a"} seconds
                  </li>
                </ul>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
