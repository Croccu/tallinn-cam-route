"use client";

import { useEffect, useRef } from "react";
import mapboxgl from "mapbox-gl";
import { getRouteCoordinates } from "@/lib/routeUtils";
import type { Suggestion } from "@/types/address.types";
import type { DrivingRoute } from "@/types/route.types";

const SOURCE_ID = "planned-route";
const CASING_ID = "planned-route-casing";
const LINE_ID = "planned-route-line";

export function useRouteLayer(
  map: mapboxgl.Map | null,
  start: Suggestion | null,
  end: Suggestion | null,
  route: DrivingRoute | null,
  fitKey: string,
) {
  const lastFitKey = useRef("");

  useEffect(() => {
    if (!map) {
      return;
    }

    const beforeId = map
      .getStyle()
      .layers?.find((layer) => layer.type === "symbol")?.id;
    map.addSource(SOURCE_ID, {
      type: "geojson",
      data: {
        type: "FeatureCollection",
        features: [],
      },
    });
    map.addLayer(
      {
        id: CASING_ID,
        type: "line",
        source: SOURCE_ID,
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#ffffff",
          "line-width": 9,
        },
      },
      beforeId,
    );
    map.addLayer(
      {
        id: LINE_ID,
        type: "line",
        source: SOURCE_ID,
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": "#2563eb",
          "line-width": 5,
        },
      },
      beforeId,
    );

    return () => {
      lastFitKey.current = "";
      // The map owner may already have removed the map on unmount.
      if (!map.getStyle()) {
        return;
      }
      if (map.getLayer(LINE_ID)) {
        map.removeLayer(LINE_ID);
      }
      if (map.getLayer(CASING_ID)) {
        map.removeLayer(CASING_ID);
      }
      if (map.getSource(SOURCE_ID)) {
        map.removeSource(SOURCE_ID);
      }
    };
  }, [map]);

  useEffect(() => {
    if (!map) {
      return;
    }
    if (!route) {
      lastFitKey.current = "";
    }
    const source = map.getSource<mapboxgl.GeoJSONSource>(SOURCE_ID);
    source?.setData({
      type: "FeatureCollection",
      features: route
        ? [
            {
              type: "Feature",
              properties: {},
              geometry: route.geometry,
            },
          ]
        : [],
    });

    if (route && lastFitKey.current !== fitKey) {
      const bounds = new mapboxgl.LngLatBounds();
      for (const coordinate of getRouteCoordinates(route.geometry)) {
        bounds.extend(coordinate);
      }
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, {
          padding: 50,
          maxZoom: 15,
        });
        lastFitKey.current = fitKey;
      }
    }
  }, [map, route, fitKey]);

  useEffect(() => {
    if (!map) {
      return;
    }
    const markers: mapboxgl.Marker[] = [];
    for (const [suggestion, label, color] of [
      [start, "Start", "#2563eb"],
      [end, "Destination", "#dc2626"],
    ] as const) {
      if (suggestion) {
        const marker = new mapboxgl.Marker({ color })
          .setLngLat(suggestion.coordinates)
          .addTo(map);
        marker.getElement().setAttribute("aria-label", label);
        markers.push(marker);
      }
    }
    return () => {
      for (const marker of markers) {
        marker.remove();
      }
    };
  }, [map, start, end]);
}
