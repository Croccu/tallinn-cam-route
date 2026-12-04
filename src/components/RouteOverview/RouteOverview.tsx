import type { useRoutes } from "@/hooks/useRoutes";
import { formatTallinnDateTime } from "@/lib/directions";
import { formatDistance, formatDuration } from "@/lib/routeUtils";
import type { RouteOptions, TravelMode } from "@/types/route.types";
import "./RouteOverview.css";

type RouteOverviewProps = {
  planning: ReturnType<typeof useRoutes>;
  options: RouteOptions;
  cameraCounts: number[];
};

const MODE_LABELS: Record<TravelMode, string> = {
  driving: "Driving",
  walking: "Walking",
  cycling: "Cycling",
};

export function RouteOverview({
  planning,
  options,
  cameraCounts,
}: RouteOverviewProps) {
  const {
    state,
    routes,
    selectedIndex,
    departureAt,
    updatedAt,
    isRefreshing,
    refreshError,
    comparison,
    refresh,
    selectRoute,
    compareDepartures,
  } = planning;

  if (state.status === "idle") {
    return null;
  }

  return (
    <section
      className="route-overview"
      aria-label="Journey summary"
    >
      <div className="route-overview__heading">
        <h2>Your journey</h2>
        <button
          className="route-overview__button"
          type="button"
          disabled={state.status === "loading" || isRefreshing}
          onClick={refresh}
        >
          {isRefreshing ? "Updating…" : "Refresh"}
        </button>
      </div>
      {state.status === "loading" && <p role="status">Finding your route…</p>}
      {state.status === "error" && (
        <p
          className="route-overview__error"
          role="alert"
        >
          {state.error}
        </p>
      )}
      {state.status === "success" && (
        <>
          <div
            className="route-overview__summary"
            aria-live="polite"
          >
            <p className="route-overview__duration">
              {formatDuration(state.route.duration)}
            </p>
            <p>
              {formatDistance(state.route.distance)} ·{" "}
              {MODE_LABELS[options.mode]}
            </p>
            <p className="route-overview__arrival">
              Arrive{" "}
              {formatTallinnDateTime(departureAt + state.route.duration * 1000)}{" "}
              (Tallinn)
            </p>
            <p className="route-overview__note">
              Depart {formatTallinnDateTime(departureAt)} (Tallinn)
            </p>
          </div>
          <p className="route-overview__note">
            {options.departure ? "Forecast" : "Estimate"} updated{" "}
            {formatTallinnDateTime(updatedAt)} (Tallinn).
          </p>
          {refreshError && (
            <p
              className="route-overview__error"
              role="alert"
            >
              Estimate may be out of date. {refreshError} Showing the last
              successful route.
            </p>
          )}
          {state.route.warnings?.map((warning) => (
            <p
              key={warning}
              className="route-overview__error"
              role="alert"
            >
              {warning}
            </p>
          ))}
          <div className="route-overview__routes">
            {routes.map((route, index) => (
              <button
                key={index}
                type="button"
                className="route-overview__route"
                aria-pressed={index === selectedIndex}
                onClick={() => selectRoute(index)}
              >
                <span className="route-overview__route-title">
                  {index === 0 ? "Recommended route" : `Alternative ${index}`}
                </span>
                <span>
                  {formatDuration(route.duration)} ·{" "}
                  {formatDistance(route.distance)}
                </span>
                <span className="route-overview__note">
                  {cameraCounts[index] ?? 0} camera locations along route
                </span>
              </button>
            ))}
          </div>
          <p className="route-overview__note">
            {options.mode === "walking"
              ? "Walking routes do not support alternatives."
              : "Alternative routes are shown when Mapbox finds suitable options."}
          </p>
          {options.mode === "driving" && (
            <div className="route-overview__comparison">
              <button
                className="route-overview__button"
                type="button"
                disabled={comparison?.isLoading}
                onClick={() => void compareDepartures()}
              >
                {comparison?.isLoading
                  ? "Comparing departures…"
                  : "Compare leaving now, in 30 min and in 1 hour"}
              </button>
              <p className="route-overview__note">
                Compares recommended routes using your road preferences. Makes
                three additional Mapbox requests.
              </p>
              {comparison?.isLoading && (
                <p role="status">Loading departure forecasts…</p>
              )}
              {comparison?.error && (
                <p
                  className="route-overview__error"
                  role="alert"
                >
                  {comparison.error}
                </p>
              )}
              {comparison && comparison.estimates.length > 0 && (
                <ul
                  className="route-overview__estimates"
                  aria-label="Departure comparison forecasts"
                >
                  {comparison.estimates.map((estimate) => (
                    <li key={estimate.departureAt}>
                      <strong>
                        Depart {formatTallinnDateTime(estimate.departureAt)}
                      </strong>
                      <span>
                        {formatDuration(estimate.duration)} ·{" "}
                        {formatDistance(estimate.distance)}
                      </span>
                      <span>
                        Arrive{" "}
                        {formatTallinnDateTime(
                          estimate.departureAt + estimate.duration * 1000,
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="route-overview__note">
                All comparison times are in Tallinn time. Future conditions are
                forecasts, not guarantees.
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
