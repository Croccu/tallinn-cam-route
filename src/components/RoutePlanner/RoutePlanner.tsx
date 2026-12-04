"use client";

import { useCallback, useMemo, useState } from "react";
import { CameraFeed } from "@/components/CameraFeed/CameraFeed";
import { DirectionsList } from "@/components/DirectionsList/DirectionsList";
import { MapView } from "@/components/MapView/MapView";
import { RouteCameras } from "@/components/RouteCameras/RouteCameras";
import { RouteForm } from "@/components/RouteForm/RouteForm";
import { RouteOverview } from "@/components/RouteOverview/RouteOverview";
import { RouteSettings } from "@/components/RouteSettings/RouteSettings";
import { useRoutes } from "@/hooks/useRoutes";
import { CAMERA_LOCATIONS } from "@/lib/cameraLocations";
import { findCameraLocationsOnRoute } from "@/lib/cameraUtils";
import { DEFAULT_ROUTE_OPTIONS } from "@/lib/directions";
import type {
  RoutePoint,
  RoutePointKey,
  RoutePoints,
  Suggestion,
} from "@/types/address.types";
import type { CameraSelection } from "@/types/camera.types";
import type { RouteOptions } from "@/types/route.types";
import "./RoutePlanner.css";

const EMPTY_POINT: RoutePoint = {
  value: "",
  suggestion: null,
};

export function RoutePlanner() {
  const [points, setPoints] = useState<RoutePoints>({
    start: EMPTY_POINT,
    end: EMPTY_POINT,
  });
  const [options, setOptions] = useState<RouteOptions>(DEFAULT_ROUTE_OPTIONS);
  const planning = useRoutes(
    points.start.suggestion,
    points.end.suggestion,
    options,
  );
  const routeState = planning.state;
  const [cameraSelection, setCameraSelection] =
    useState<CameraSelection | null>(null);

  const cameraCounts = useMemo(
    () =>
      planning.routes.map(
        (route) =>
          findCameraLocationsOnRoute(CAMERA_LOCATIONS, route.geometry).length,
      ),
    [planning.routes],
  );

  const routeCameraLocations = useMemo(
    () =>
      routeState.status === "success"
        ? findCameraLocationsOnRoute(
            CAMERA_LOCATIONS,
            routeState.route.geometry,
          )
        : [],
    [routeState],
  );
  const routeCameraLocationIds = useMemo(
    () => new Set(routeCameraLocations.map((location) => location.id)),
    [routeCameraLocations],
  );
  const selectedCameraLocation = cameraSelection
    ? CAMERA_LOCATIONS.find(
        (location) => location.id === cameraSelection.locationId,
      )
    : undefined;

  const selectCameraLocation = useCallback((locationId: string) => {
    setCameraSelection({
      locationId,
      openedAt: Date.now(),
    });
  }, []);

  function updatePoints(next: RoutePoints) {
    setPoints(next);
  }

  function selectPoint(key: RoutePointKey, suggestion: Suggestion) {
    updatePoints({
      ...points,
      [key]: {
        value: suggestion.fullAddress,
        suggestion,
      },
    });
  }

  return (
    <div className="route-planner">
      <aside className="route-planner__sidebar">
        <RouteForm
          start={points.start}
          end={points.end}
          onChange={(key, value) =>
            updatePoints({
              ...points,
              [key]: {
                value,
                suggestion: null,
              },
            })
          }
          onSelect={selectPoint}
          onSwap={() =>
            updatePoints({
              start: points.end,
              end: points.start,
            })
          }
        />
        <RouteSettings
          options={options}
          onChange={setOptions}
        />
        <RouteOverview
          planning={planning}
          options={options}
          cameraCounts={cameraCounts}
        />
        {routeState.status === "success" && (
          <RouteCameras
            locations={routeCameraLocations}
            selectedLocationId={cameraSelection?.locationId ?? null}
            onSelect={selectCameraLocation}
          />
        )}
        {(routeState.status === "idle" || routeState.status === "success") && (
          <DirectionsList state={routeState} />
        )}
      </aside>
      <main className="route-planner__map">
        <MapView
          start={points.start.suggestion}
          end={points.end.suggestion}
          cameraLocations={CAMERA_LOCATIONS}
          routeCameraLocationIds={routeCameraLocationIds}
          route={routeState.route}
          routeFitKey={JSON.stringify([
            points.start.suggestion?.coordinates,
            points.end.suggestion?.coordinates,
            options.mode,
            options.exclusions,
            options.departure,
            planning.selectedIndex,
          ])}
          onCameraSelect={selectCameraLocation}
        />
        {cameraSelection && selectedCameraLocation && (
          <CameraFeed
            location={selectedCameraLocation}
            routeLocations={routeCameraLocations}
            openedAt={cameraSelection.openedAt}
            onSelect={selectCameraLocation}
            onClose={() => setCameraSelection(null)}
          />
        )}
      </main>
    </div>
  );
}
