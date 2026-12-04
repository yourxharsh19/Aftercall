"use client";

import { useCallback } from "react";
import {
  useRecorderSession,
  type RecorderErrorState,
  type RecorderStatus,
} from "@/hooks/useRecorderSession";

export type { RecorderErrorState, RecorderStatus };

export function useMicrophoneRecorder() {
  const session = useRecorderSession();
  const startRecording = useCallback(
    () => session.startRecording("microphone"),
    [session],
  );
  return {
    ...session,
    startRecording,
  };
}
