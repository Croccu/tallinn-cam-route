"use client";

import { useEffect, useState } from "react";
import { fetchCameraStatus } from "@/lib/cameraStatus";

const CAMERA_STATUS_INTERVAL_MS = 30_000;

export type CameraConnection = "checking" | "online" | "offline";

/**
 * Tracks whether a camera is sending images. A missing/invalid status body
 * counts as online so a flaky check never hides a working feed; explicit
 * isOnline: false (including host unreachable) shows the offline state.
 */
export function useCameraStatus(cameraId: string): CameraConnection {
  const [connection, setConnection] = useState<CameraConnection>("checking");

  useEffect(() => {
    const controller = new AbortController();

    const checkStatus = async () => {
      const status = await fetchCameraStatus(cameraId, controller.signal);

      if (controller.signal.aborted) {
        return;
      }

      if (status?.isOnline === false) {
        setConnection("offline");
      } else {
        setConnection("online");
      }
    };

    void checkStatus();
    const intervalId = window.setInterval(() => {
      void checkStatus();
    }, CAMERA_STATUS_INTERVAL_MS);

    return () => {
      controller.abort();
      window.clearInterval(intervalId);
    };
  }, [cameraId]);

  return connection;
}
