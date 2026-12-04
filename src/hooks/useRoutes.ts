"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchDepartureEstimates,
  fetchRoutes,
  getDepartureAt,
  ROUTE_REFRESH_INTERVAL_MS,
} from "@/lib/directions";
import { ENV, MAPBOX_CONFIGURATION_MESSAGE } from "@/lib/env";
import type { Suggestion } from "@/types/address.types";
import type {
  DepartureEstimate,
  DrivingRoute,
  RouteOptions,
  RouteState,
} from "@/types/route.types";

type RouteResult = {
  key: string;
  routes: DrivingRoute[];
  selectedIndex: number;
  updatedAt: number;
  departureAt: number;
  isRefreshing: boolean;
  error: string | null;
};

type ComparisonResult = {
  key: string;
  estimates: DepartureEstimate[];
  isLoading: boolean;
  error: string | null;
};

function getErrorMessage(error: unknown): string {
  if (error instanceof TypeError || error instanceof SyntaxError) {
    return "Could not load directions. Check your connection and try again.";
  }
  return error instanceof Error
    ? error.message
    : "Directions are unavailable. Please try again.";
}

export function useRoutes(
  start: Suggestion | null,
  end: Suggestion | null,
  options: RouteOptions,
) {
  const [result, setResult] = useState<RouteResult | null>(null);
  const [comparison, setComparison] = useState<ComparisonResult | null>(null);
  const refreshRef = useRef<(() => void) | null>(null);
  const comparisonController = useRef<AbortController | null>(null);
  const requestKey = JSON.stringify([
    start?.coordinates,
    end?.coordinates,
    options.mode,
    options.exclusions,
    options.mode === "driving" ? options.departure : "",
  ]);

  useEffect(() => {
    let isDisposed = false;
    comparisonController.current?.abort();
    queueMicrotask(() => {
      if (!isDisposed) {
        setComparison(null);
      }
    });
    return () => {
      isDisposed = true;
      comparisonController.current?.abort();
    };
  }, [requestKey]);

  useEffect(() => {
    if (!start || !end || !ENV.mapboxToken) {
      return;
    }

    const controller = new AbortController();
    const token = ENV.mapboxToken;
    let isPending = false;

    async function loadRoutes() {
      if (isPending || controller.signal.aborted) {
        return;
      }
      isPending = true;
      setResult((current) => ({
        key: requestKey,
        routes: current?.key === requestKey ? current.routes : [],
        selectedIndex: current?.key === requestKey ? current.selectedIndex : 0,
        updatedAt: current?.key === requestKey ? current.updatedAt : 0,
        departureAt: current?.key === requestKey ? current.departureAt : 0,
        isRefreshing: true,
        error: null,
      }));

      try {
        const departureAt = getDepartureAt(options);
        const routes = await fetchRoutes(
          startCoordinates,
          endCoordinates,
          options,
          token,
          departureAt,
          controller.signal,
        );
        if (!controller.signal.aborted) {
          setResult((current) => ({
            key: requestKey,
            routes,
            selectedIndex: Math.min(
              current?.key === requestKey ? current.selectedIndex : 0,
              routes.length - 1,
            ),
            updatedAt: Date.now(),
            departureAt,
            isRefreshing: false,
            error: null,
          }));
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setResult((current) => ({
            key: requestKey,
            routes: current?.key === requestKey ? current.routes : [],
            selectedIndex:
              current?.key === requestKey ? current.selectedIndex : 0,
            updatedAt: current?.key === requestKey ? current.updatedAt : 0,
            departureAt: current?.key === requestKey ? current.departureAt : 0,
            isRefreshing: false,
            error: getErrorMessage(error),
          }));
        }
      } finally {
        isPending = false;
      }
    }

    const startCoordinates = start.coordinates;
    const endCoordinates = end.coordinates;
    refreshRef.current = () => void loadRoutes();
    void loadRoutes();

    const interval = window.setInterval(() => {
      if (
        options.mode === "driving" &&
        !options.departure &&
        options.hasAutoRefresh &&
        document.visibilityState === "visible"
      ) {
        void loadRoutes();
      }
    }, ROUTE_REFRESH_INTERVAL_MS);

    return () => {
      controller.abort();
      window.clearInterval(interval);
      refreshRef.current = null;
    };
  }, [start, end, options, requestKey]);

  const refresh = useCallback(() => refreshRef.current?.(), []);

  function selectRoute(selectedIndex: number) {
    setResult((current) =>
      current?.key === requestKey && current.routes[selectedIndex]
        ? { ...current, selectedIndex }
        : current,
    );
  }

  async function compareDepartures() {
    if (!start || !end || !ENV.mapboxToken || options.mode !== "driving") {
      return;
    }
    comparisonController.current?.abort();
    const controller = new AbortController();
    comparisonController.current = controller;
    setComparison({
      key: requestKey,
      estimates: [],
      isLoading: true,
      error: null,
    });
    try {
      const estimates = await fetchDepartureEstimates(
        start.coordinates,
        end.coordinates,
        options,
        ENV.mapboxToken,
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setComparison({
          key: requestKey,
          estimates,
          isLoading: false,
          error: null,
        });
      }
    } catch (error) {
      if (!controller.signal.aborted) {
        controller.abort();
        setComparison({
          key: requestKey,
          estimates: [],
          isLoading: false,
          error: getErrorMessage(error),
        });
      }
    }
  }

  const current = result?.key === requestKey ? result : null;
  const selectedRoute = current?.routes[current.selectedIndex];
  let state: RouteState = { status: "idle", route: null };
  if (start && end) {
    if (!ENV.mapboxToken) {
      state = {
        status: "error",
        route: null,
        error: MAPBOX_CONFIGURATION_MESSAGE,
      };
    } else if (selectedRoute) {
      state = { status: "success", route: selectedRoute };
    } else if (current?.error) {
      state = { status: "error", route: null, error: current.error };
    } else {
      state = { status: "loading", route: null };
    }
  }

  return {
    state,
    routes: current?.routes ?? [],
    selectedIndex: current?.selectedIndex ?? 0,
    updatedAt: current?.updatedAt ?? 0,
    departureAt: current?.departureAt ?? 0,
    isRefreshing: current?.isRefreshing ?? false,
    refreshError: selectedRoute ? (current?.error ?? null) : null,
    comparison: comparison?.key === requestKey ? comparison : null,
    refresh,
    selectRoute,
    compareDepartures,
  };
}
