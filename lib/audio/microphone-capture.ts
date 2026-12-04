"use client";

import {
  startAudioPipeline,
  type AudioPipeline,
} from "@/lib/audio/audio-pipeline";
import { SpeechProviderError } from "@/lib/speech/types";

export type MicrophonePipeline = AudioPipeline;

function mapGetUserMediaError(error: unknown): SpeechProviderError {
  if (error instanceof DOMException) {
    if (
      error.name === "NotAllowedError" ||
      error.name === "PermissionDeniedError" ||
      error.name === "SecurityError"
    ) {
      return new SpeechProviderError(
        "permission_denied",
        "Microphone permission was denied. Allow microphone access in your browser site settings and retry.",
      );
    }
    if (
      error.name === "NotFoundError" ||
      error.name === "DevicesNotFoundError"
    ) {
      return new SpeechProviderError(
        "device_not_found",
        "No microphone was found. Connect or enable a microphone and try again.",
      );
    }
    if (
      error.name === "NotReadableError" ||
      error.name === "TrackStartError" ||
      error.name === "AbortError"
    ) {
      return new SpeechProviderError(
        "device_in_use",
        "Could not access the microphone because it is busy or unavailable in another application.",
      );
    }
    if (error.name === "OverconstrainedError") {
      return new SpeechProviderError(
        "audio_pipeline_error",
        "The selected microphone does not meet the required audio constraints.",
      );
    }
  }

  return new SpeechProviderError(
    "audio_pipeline_error",
    "Failed to access the microphone. Check browser permissions and audio devices.",
  );
}

export async function requestMicrophoneStream(): Promise<MediaStream> {
  if (
    typeof window === "undefined" ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getUserMedia !== "function"
  ) {
    throw new SpeechProviderError(
      "browser_unsupported",
      "Microphone capture is not supported in this browser or context. Use desktop Chrome or Edge over HTTPS or localhost.",
    );
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });

    if (stream.getAudioTracks().length === 0) {
      stream.getTracks().forEach((track) => track.stop());
      throw new SpeechProviderError(
        "device_not_found",
        "No active microphone audio track was returned by the browser.",
      );
    }

    return stream;
  } catch (error) {
    if (error instanceof SpeechProviderError) {
      throw error;
    }
    throw mapGetUserMediaError(error);
  }
}

export async function startMicrophoneAudioPipeline(
  stream: MediaStream,
  callbacks: {
    onAudioChunk: (pcm16Buffer: ArrayBuffer) => void;
    onTrackEnded: () => void;
    onError: (error: SpeechProviderError) => void;
  },
): Promise<MicrophonePipeline> {
  return startAudioPipeline({
    micStream: stream,
    onAudioChunk: callbacks.onAudioChunk,
    onTrackEnded: () => callbacks.onTrackEnded(),
    onError: callbacks.onError,
  });
}
