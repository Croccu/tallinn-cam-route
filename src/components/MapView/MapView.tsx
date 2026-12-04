"use client";

import { useCameraLayer } from "@/hooks/useCameraLayer";
import { useMapbox } from "@/hooks/useMapbox";
import { useRouteLayer } from "@/hooks/useRouteLayer";
import { MAPBOX_CONFIGURATION_MESSAGE } from "@/lib/env";
import type { Suggestion } from "@/types/address.types";
import type { CameraLocation } from "@/types/camera.types";
import type { DrivingRoute } from "@/types/route.types";
import "./MapView.css";

type MapViewProps = {
  start: Suggestion | null;
  end: Suggestion | null;
  cameraLocations: CameraLocation[];
  routeCameraLocationIds: ReadonlySet<string>;
  route: DrivingRoute | null;
  routeFitKey: string;
  onCameraSelect: (locationId: string) => void;
};

export function MapView({
  start,
  end,
  cameraLocations,
  routeCameraLocationIds,
  route,
  routeFitKey,
  onCameraSelect,
}: MapViewProps) {
  const { containerRef, map, mapError, hasMapboxToken } = useMapbox();
  useRouteLayer(map, start, end, route, routeFitKey);
  const { cameraLayerError, isCameraHovered } = useCameraLayer(
    map,
    cameraLocations,
    routeCameraLocationIds,
    onCameraSelect,
  );
  const error = mapError ?? cameraLayerError;
  const containerClassName = isCameraHovered
    ? "map-view__container map-view__container--camera-hover"
    : "map-view__container";

  return (
    <div className="map-view">
      <div
        ref={containerRef}
        className={containerClassName}
        role="region"
        aria-label="Map of Tallinn"
      />
      {!hasMapboxToken && (
        <p className="map-view__configuration">
          {MAPBOX_CONFIGURATION_MESSAGE}
        </p>
      )}
      {hasMapboxToken && error && (
        <p
          role="alert"
          className="map-view__error"
        >
          {error}
        </p>
      )}
    </div>
  );
}
