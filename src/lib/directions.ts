import type { Coordinates } from "@/types/address.types";
import type {
  DepartureEstimate,
  DrivingRoute,
  RoadExclusion,
  RouteOptions,
  RouteStep,
} from "@/types/route.types";

export const DEFAULT_ROUTE_OPTIONS: RouteOptions = {
  mode: "driving",
  exclusions: [],
  departure: "",
  hasAutoRefresh: true,
};

export const ROUTE_REFRESH_INTERVAL_MS = 60_000;
export const TALLINN_TIME_ZONE = "Europe/Tallinn";

export function getDepartureAt(
  options: RouteOptions,
  now = Date.now(),
): number {
  if (options.mode !== "driving" || !options.departure) {
    return now;
  }

  // No offset means the API interprets this wall-clock time at the origin.
  // Tallinn inputs are converted explicitly, independently of browser timezone.
  const departureAt = parseTallinnDeparture(options.departure);
  if (!Number.isFinite(departureAt) || departureAt <= now) {
    throw new Error("Choose a future departure time in Tallinn.");
  }

  return departureAt;
}

export function formatTallinnDateTime(timestamp: number): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: TALLINN_TIME_ZONE,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp);
}

export function toTallinnInputValue(timestamp: number): string {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: TALLINN_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(timestamp);

  return parts.replace(" ", "T");
}

export function parseTallinnDeparture(value: string): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    return NaN;
  }

  const wallTime = Date.parse(`${value}Z`);
  if (!Number.isFinite(wallTime)) {
    return NaN;
  }

  // Try Estonia's winter and summer offsets. Reject nonexistent DST times.
  for (const offsetHours of [2, 3]) {
    const candidate = wallTime - offsetHours * 3_600_000;
    if (toTallinnInputValue(candidate) === value) {
      return candidate;
    }
  }

  return NaN;
}

export function getSupportedExclusions(options: RouteOptions): RoadExclusion[] {
  return options.exclusions.filter(
    (exclusion) => options.mode === "driving" || exclusion === "ferry",
  );
}

export function buildDirectionsUrl(
  start: Coordinates,
  end: Coordinates,
  options: RouteOptions,
  accessToken: string,
  departureAt: number,
): URL {
  const profile = options.mode === "driving" ? "driving-traffic" : options.mode;
  const url = new URL(
    `https://api.mapbox.com/directions/v5/mapbox/${profile}/${start.join(",")};${end.join(",")}`,
  );
  url.search = new URLSearchParams({
    access_token: accessToken,
    geometries: "geojson",
    overview: "full",
    steps: "true",
    alternatives: String(options.mode !== "walking"),
    language: "en",
  }).toString();

  const exclusions = getSupportedExclusions(options);
  if (exclusions.length > 0) {
    url.searchParams.set("exclude", exclusions.join(","));
  }
  if (options.mode === "driving") {
    // Mapbox rejects fractional seconds, including the ".000" ISO suffix.
    url.searchParams.set(
      "depart_at",
      new Date(departureAt).toISOString().replace(/\.\d{3}Z$/, "Z"),
    );
  }

  return url;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isNonnegativeNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

function parseStep(value: unknown): RouteStep | null {
  if (
    !isRecord(value) ||
    !isNonnegativeNumber(value.distance) ||
    !isRecord(value.maneuver) ||
    typeof value.maneuver.type !== "string" ||
    typeof value.maneuver.instruction !== "string"
  ) {
    return null;
  }

  return {
    distance: value.distance,
    maneuver: {
      type: value.maneuver.type,
      instruction: value.maneuver.instruction,
      ...(typeof value.maneuver.modifier === "string"
        ? { modifier: value.maneuver.modifier }
        : {}),
    },
  };
}

function parseRoute(value: unknown): DrivingRoute | null {
  if (
    !isRecord(value) ||
    !isNonnegativeNumber(value.duration) ||
    !isNonnegativeNumber(value.distance) ||
    !isRecord(value.geometry) ||
    value.geometry.type !== "LineString" ||
    !Array.isArray(value.geometry.coordinates) ||
    value.geometry.coordinates.length < 2 ||
    !Array.isArray(value.legs) ||
    value.legs.length === 0
  ) {
    return null;
  }

  const coordinates: Coordinates[] = [];
  for (const coordinate of value.geometry.coordinates) {
    if (
      !Array.isArray(coordinate) ||
      typeof coordinate[0] !== "number" ||
      !Number.isFinite(coordinate[0]) ||
      Math.abs(coordinate[0]) > 180 ||
      typeof coordinate[1] !== "number" ||
      !Number.isFinite(coordinate[1]) ||
      Math.abs(coordinate[1]) > 90
    ) {
      return null;
    }
    coordinates.push([coordinate[0], coordinate[1]]);
  }

  const legs: DrivingRoute["legs"] = [];
  const warnings = new Set<string>();
  for (const leg of value.legs) {
    if (!isRecord(leg) || !Array.isArray(leg.steps)) {
      return null;
    }
    const steps = leg.steps.map(parseStep);
    if (steps.some((step) => step === null)) {
      return null;
    }
    legs.push({
      steps: steps.filter((step): step is RouteStep => step !== null),
    });

    if (Array.isArray(leg.notifications)) {
      for (const notification of leg.notifications) {
        if (isRecord(notification) && notification.type === "violation") {
          warnings.add(
            "A requested road restriction could not be honored on this route.",
          );
        }
      }
    }
  }

  return {
    geometry: {
      type: "LineString",
      coordinates,
    },
    distance: value.distance,
    duration: value.duration,
    legs,
    warnings: [...warnings],
  };
}

export function parseDirectionsResponse(data: unknown): DrivingRoute[] {
  if (!isRecord(data)) {
    throw new Error("The routing service returned an invalid response.");
  }
  if (data.code === "NoRoute" || data.code === "NoSegment") {
    throw new Error("No route found. Try other addresses or preferences.");
  }
  if (data.code !== "Ok" || !Array.isArray(data.routes)) {
    throw new Error("Directions are unavailable. Please try again.");
  }

  const routes = data.routes.map(parseRoute);
  if (routes.length === 0 || routes.some((route) => route === null)) {
    throw new Error("The routing service returned an invalid route.");
  }

  return routes.filter((route): route is DrivingRoute => route !== null);
}

export async function fetchRoutes(
  start: Coordinates,
  end: Coordinates,
  options: RouteOptions,
  accessToken: string,
  departureAt: number,
  signal: AbortSignal,
): Promise<DrivingRoute[]> {
  const response = await fetch(
    buildDirectionsUrl(start, end, options, accessToken, departureAt),
    { signal },
  );
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error("Mapbox authorization failed. Check your public token.");
    }
    if (response.status === 429) {
      throw new Error("Too many route requests. Please wait and try again.");
    }
    throw new Error("Could not load directions. Please try again.");
  }
  const data: unknown = await response.json();
  return parseDirectionsResponse(data);
}

export async function fetchDepartureEstimates(
  start: Coordinates,
  end: Coordinates,
  options: RouteOptions,
  accessToken: string,
  signal: AbortSignal,
): Promise<DepartureEstimate[]> {
  const now = Date.now();
  return Promise.all(
    [0, 30, 60].map(async (minutes) => {
      const departureAt = now + minutes * 60_000;
      const routes = await fetchRoutes(
        start,
        end,
        {
          ...options,
          mode: "driving",
          departure: "",
        },
        accessToken,
        departureAt,
        signal,
      );
      const route = routes[0];
      if (!route) {
        throw new Error("A departure estimate is unavailable.");
      }
      return {
        departureAt,
        duration: route.duration,
        distance: route.distance,
      };
    }),
  );
}
