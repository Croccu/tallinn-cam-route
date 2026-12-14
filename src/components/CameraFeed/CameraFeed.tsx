"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Video, VideoOff, X } from "lucide-react";
import { useCameraStatus } from "@/hooks/useCameraStatus";
import {
  CAMERA_REFRESH_INTERVAL_MS,
  CAMERA_RETRY_INTERVAL_MS,
  getCameraImageUrl,
} from "@/lib/cameraUtils";
import type { CameraLocation, TrafficCamera } from "@/types/camera.types";
import "./CameraFeed.css";

type CameraFeedProps = {
  location: CameraLocation;
  openedAt: number;
  onClose: () => void;
};

type LiveCameraImageProps = {
  camera: TrafficCamera;
  openedAt: number;
};

type CameraViewProps = LiveCameraImageProps;

const CAMERA_IMAGE_WIDTH = 1280;
const CAMERA_IMAGE_HEIGHT = 720;

function CameraOfflinePlaceholder() {
  return (
    <div className="camera-feed__placeholder camera-feed__placeholder--offline">
      <VideoOff
        className="camera-feed__offline-icon"
        aria-hidden
      />
      <p className="camera-feed__offline-message">Ühendus kaameraga puudub.</p>
    </div>
  );
}

/**
 * The cameras publish still JPEGs. Each frame is requested only after the
 * previous one settles, so slow connections never abort frames mid-load.
 * Failed loads show the offline state and retry less often until a frame
 * succeeds again (e.g. while ristmikud.tallinn.ee is down).
 */
function LiveCameraImage({ camera, openedAt }: LiveCameraImageProps) {
  const [frame, setFrame] = useState(0);
  const [isUnavailable, setIsUnavailable] = useState(false);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const scheduleNextFrame = (delayMs: number) => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
    }

    timeoutRef.current = window.setTimeout(() => {
      setFrame((current) => current + 1);
    }, delayMs);
  };

  if (isUnavailable) {
    return (
      <div className="camera-feed__unavailable">
        <CameraOfflinePlaceholder />
        {/* Keep requesting frames while unavailable so recovery is automatic. */}
        <Image
          className="camera-feed__image camera-feed__image--probe"
          src={getCameraImageUrl(camera.id, `${openedAt}-${frame}`)}
          alt=""
          width={CAMERA_IMAGE_WIDTH}
          height={CAMERA_IMAGE_HEIGHT}
          unoptimized
          onLoad={() => {
            setIsUnavailable(false);
            scheduleNextFrame(CAMERA_REFRESH_INTERVAL_MS);
          }}
          onError={() => {
            scheduleNextFrame(CAMERA_RETRY_INTERVAL_MS);
          }}
        />
      </div>
    );
  }

  return (
    <Image
      className="camera-feed__image"
      src={getCameraImageUrl(camera.id, `${openedAt}-${frame}`)}
      alt={`Live view: ${camera.name}`}
      width={CAMERA_IMAGE_WIDTH}
      height={CAMERA_IMAGE_HEIGHT}
      unoptimized
      onLoad={() => {
        scheduleNextFrame(CAMERA_REFRESH_INTERVAL_MS);
      }}
      onError={() => {
        setIsUnavailable(true);
        scheduleNextFrame(CAMERA_RETRY_INTERVAL_MS);
      }}
    />
  );
}

function CameraView({ camera, openedAt }: CameraViewProps) {
  const connection = useCameraStatus(camera.id);

  if (connection === "checking") {
    return (
      <div
        className="camera-feed__placeholder camera-feed__placeholder--checking"
        aria-busy
      >
        <p className="camera-feed__checking-message">Checking camera…</p>
      </div>
    );
  }

  // Replaces the camera server's own offline placeholder image.
  if (connection === "offline") {
    return <CameraOfflinePlaceholder />;
  }

  return (
    <LiveCameraImage
      camera={camera}
      openedAt={openedAt}
    />
  );
}

export function CameraFeed({ location, openedAt, onClose }: CameraFeedProps) {
  return (
    <section
      className="camera-feed"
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
      <ul className="camera-feed__list">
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
    </section>
  );
}
