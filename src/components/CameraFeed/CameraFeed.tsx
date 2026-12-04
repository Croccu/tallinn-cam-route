"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight, Video, VideoOff, X } from "lucide-react";
import { useCameraStatus } from "@/hooks/useCameraStatus";
import {
  CAMERA_REFRESH_INTERVAL_MS,
  getCameraImageUrl,
} from "@/lib/cameraUtils";
import type { CameraLocation, TrafficCamera } from "@/types/camera.types";
import "./CameraFeed.css";

type CameraFeedProps = {
  location: CameraLocation;
  routeLocations: CameraLocation[];
  openedAt: number;
  onSelect: (locationId: string) => void;
  onClose: () => void;
};

type RouteNavigationProps = {
  locations: CameraLocation[];
  currentIndex: number;
  onSelect: (locationId: string) => void;
};

type LiveCameraImageProps = {
  camera: TrafficCamera;
  openedAt: number;
};

type CameraViewProps = LiveCameraImageProps;

const CAMERA_IMAGE_WIDTH = 1280;
const CAMERA_IMAGE_HEIGHT = 720;

/**
 * The cameras publish still JPEGs. Each frame is requested only after the
 * previous one settles, so slow connections never abort frames mid-load.
 */
function LiveCameraImage({ camera, openedAt }: LiveCameraImageProps) {
  const [frame, setFrame] = useState(0);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const scheduleNextFrame = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = window.setTimeout(() => {
      setFrame((current) => current + 1);
    }, CAMERA_REFRESH_INTERVAL_MS);
  };

  return (
    <Image
      className="camera-feed__image"
      src={getCameraImageUrl(camera.id, `${openedAt}-${frame}`)}
      alt={`Live view: ${camera.name}`}
      width={CAMERA_IMAGE_WIDTH}
      height={CAMERA_IMAGE_HEIGHT}
      unoptimized
      onLoad={scheduleNextFrame}
      onError={scheduleNextFrame}
    />
  );
}

function CameraView({ camera, openedAt }: CameraViewProps) {
  const connection = useCameraStatus(camera.id);

  if (connection === "checking") {
    return (
      <div
        className="camera-feed__placeholder"
        aria-busy
      />
    );
  }

  // Replaces the camera server's own offline placeholder image.
  if (connection === "offline") {
    return (
      <div className="camera-feed__placeholder camera-feed__placeholder--offline">
        <VideoOff
          className="camera-feed__offline-icon"
          aria-hidden
        />
        <p className="camera-feed__offline-message">
          Ühendus kaameraga puudub.
        </p>
      </div>
    );
  }

  return (
    <LiveCameraImage
      camera={camera}
      openedAt={openedAt}
    />
  );
}

// Text fields and the map already use the arrow keys themselves.
function hasOwnArrowKeys(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLInputElement || target instanceof HTMLCanvasElement
  );
}

function RouteNavigation({
  locations,
  currentIndex,
  onSelect,
}: RouteNavigationProps) {
  const previousId = locations[currentIndex - 1]?.id;
  const nextId = locations[currentIndex + 1]?.id;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const hasModifier =
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;

      if (event.repeat || hasModifier || hasOwnArrowKeys(event.target)) {
        return;
      }

      if (event.key === "ArrowLeft" && previousId) {
        event.preventDefault();
        onSelect(previousId);
      }

      if (event.key === "ArrowRight" && nextId) {
        event.preventDefault();
        onSelect(nextId);
      }
    };

    window.addEventListener("keydown", handleKeyDown);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [previousId, nextId, onSelect]);

  return (
    <nav
      className="camera-feed__navigation"
      aria-label="Cameras along the route"
    >
      <button
        type="button"
        className="camera-feed__step"
        disabled={!previousId}
        onClick={() => previousId && onSelect(previousId)}
      >
        <ChevronLeft
          className="camera-feed__step-icon"
          aria-hidden
        />
        Previous
      </button>
      <p
        className="camera-feed__position"
        aria-live="polite"
      >
        {currentIndex + 1} of {locations.length}
      </p>
      <button
        type="button"
        className="camera-feed__step camera-feed__step--next"
        disabled={!nextId}
        onClick={() => nextId && onSelect(nextId)}
      >
        Next
        <ChevronRight
          className="camera-feed__step-icon"
          aria-hidden
        />
      </button>
    </nav>
  );
}

export function CameraFeed({
  location,
  routeLocations,
  openedAt,
  onSelect,
  onClose,
}: CameraFeedProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const routeIndex = routeLocations.findIndex(
    (routeLocation) => routeLocation.id === location.id,
  );

  // Clicking a map icon focuses the map, where arrow keys pan instead.
  useEffect(() => {
    if (document.activeElement instanceof HTMLCanvasElement) {
      sectionRef.current?.focus({ preventScroll: true });
    }
  }, [openedAt]);

  return (
    <section
      ref={sectionRef}
      className="camera-feed"
      tabIndex={-1}
      aria-label={`Live cameras at ${location.name}`}
    >
      <header className="camera-feed__header">
        <Video
          className="camera-feed__icon"
          aria-hidden
        />
        <h2 className="camera-feed__title">{location.name}</h2>
        <button
          type="button"
          className="camera-feed__close"
          aria-label="Close camera feed"
          onClick={onClose}
        >
          <X
            className="camera-feed__close-icon"
            aria-hidden
          />
        </button>
      </header>
      {/* A new key per opening restarts the feeds and the scroll position. */}
      <ul
        key={openedAt}
        className="camera-feed__list"
      >
        {location.cameras.map((camera) => (
          <li key={camera.id}>
            <figure className="camera-feed__figure">
              <CameraView
                camera={camera}
                openedAt={openedAt}
              />
              <figcaption className="camera-feed__caption">
                {camera.name}
              </figcaption>
            </figure>
          </li>
        ))}
      </ul>
      {routeIndex !== -1 && (
        <RouteNavigation
          locations={routeLocations}
          currentIndex={routeIndex}
          onSelect={onSelect}
        />
      )}
    </section>
  );
}
