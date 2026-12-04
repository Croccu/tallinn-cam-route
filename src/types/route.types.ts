import type { LineString } from "geojson";

export type RouteStep = {
  distance: number;
  maneuver: {
    type: string;
    modifier?: string;
    instruction: string;
  };
};

export type TravelMode = "driving" | "walking" | "cycling";
export type RoadExclusion = "motorway" | "toll" | "ferry" | "unpaved";

export type RouteOptions = {
  mode: TravelMode;
  exclusions: RoadExclusion[];
  departure: string;
  hasAutoRefresh: boolean;
};

export type DepartureEstimate = {
  departureAt: number;
  duration: number;
  distance: number;
};

export type DirectionsRoute = {
  geometry: LineString | string;
  distance: number;
  duration: number;
  legs: Array<{ steps: RouteStep[] }>;
  warnings?: string[];
};

export type RouteGeometry = LineString;
export type DrivingRoute = Omit<DirectionsRoute, "geometry"> & {
  geometry: RouteGeometry;
};

export type RouteState =
  | {
      status: "idle" | "loading";
      route: null;
    }
  | {
      status: "success";
      route: DrivingRoute;
    }
  | {
      status: "error";
      route: null;
      error: string;
    };
