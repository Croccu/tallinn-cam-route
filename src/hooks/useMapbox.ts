"use client";

import { useEffect, useRef, useState } from "react";
import mapboxgl from "mapbox-gl";
import { ENV } from "@/lib/env";
import { DEFAULT_TALLINN_CENTER, MAPBOX_STYLE } from "@/lib/mapConfig";

export function useMapbox() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<mapboxgl.Map | null>(null);
  const [mapError, setMapError] = useState<string | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    const accessToken = ENV.mapboxToken;

    if (!container || !accessToken) {
      return;
    }

    let isDisposed = false;
    let map: mapboxgl.Map;

    try {
      map = new mapboxgl.Map({
        container,
        accessToken,
        style: MAPBOX_STYLE,
        center: DEFAULT_TALLINN_CENTER,
        zoom: 12,
      });
    } catch {
      // Defer the state update so setup failures are handled like map events.
      queueMicrotask(() => {
        if (!isDisposed) {
          setMapError(
            "The map could not initialize. Check browser WebGL support.",
          );
        }
      });

      return () => {
        isDisposed = true;
      };
    }

    const navigation = new mapboxgl.NavigationControl();

    const handleMapError = () => {
      if (!isDisposed) {
        setMapError(
          "The map could not load. Check your Mapbox token and network connection.",
        );
      }
    };

    const handleLoad = () => {
      if (isDisposed) {
        return;
      }
      setMapError(null);
      setMap(map);
    };

    map.addControl(navigation, "top-right");
    map.on("error", handleMapError);
    map.once("load", handleLoad);

    const resizeObserver = new ResizeObserver(() => {
      if (!isDisposed) {
        map.resize();
      }
    });
    resizeObserver.observe(container);

    return () => {
      isDisposed = true;
      setMap(null);

      map.off("load", handleLoad);
      map.off("error", handleMapError);
      resizeObserver.disconnect();

      if (map.hasControl(navigation)) {
        map.removeControl(navigation);
      }

      map.remove();
    };
  }, []);

  return {
    containerRef,
    map,
    mapError,
    hasMapboxToken: Boolean(ENV.mapboxToken),
  };
}
