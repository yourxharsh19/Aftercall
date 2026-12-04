"use client";

import { SpeechProviderError } from "@/lib/speech/types";

interface ChromeDisplayMediaStreamOptions extends DisplayMediaStreamOptions {
  preferCurrentTab?: boolean;
  selfBrowserSurface?: "include" | "exclude";
}

function stopStreamTracks(stream: MediaStream) {
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors.
    }
  });
}

function mapGetDisplayMediaError(error: unknown): SpeechProviderError {
  if (error instanceof DOMException) {
    if (error.name === "NotAllowedError" || error.name === "AbortError") {
      return new SpeechProviderError(
        "tab_selection_cancelled",
        "Tab sharing was cancelled or permission was denied. Select a browser tab and allow sharing to record.",
      );
    }
    if (error.name === "NotFoundError") {
      return new SpeechProviderError(
        "missing_tab_audio",
        "No shareable browser tab or audio source was found.",
      );
    }
    if (error.name === "NotReadableError" || error.name === "InvalidStateError") {
      return new SpeechProviderError(
        "audio_pipeline_error",
        "Could not capture the selected tab. Make sure the tab is active and try again.",
      );
    }
  }

  return new SpeechProviderError(
    "audio_pipeline_error",
    "Failed to start browser tab audio capture.",
  );
}

export async function requestTabAudioStream(): Promise<MediaStream> {
  if (
    typeof window === "undefined" ||
    !navigator.mediaDevices ||
    typeof navigator.mediaDevices.getDisplayMedia !== "function"
  ) {
    throw new SpeechProviderError(
      "browser_unsupported",
      "Browser tab audio capture is not supported in this browser. Use desktop Chrome or Edge.",
    );
  }

  let stream: MediaStream;
  try {
    const options: ChromeDisplayMediaStreamOptions = {
      video: true,
      audio: true,
      preferCurrentTab: false,
      selfBrowserSurface: "exclude",
    };
    stream = await navigator.mediaDevices.getDisplayMedia(options);
  } catch (error) {
    if (error instanceof SpeechProviderError) {
      throw error;
    }
    throw mapGetDisplayMediaError(error);
  }

  const audioTracks = stream.getAudioTracks();
  if (audioTracks.length === 0) {
    stopStreamTracks(stream);
    throw new SpeechProviderError(
      "missing_tab_audio",
      'No audio track was shared. Re-start recording, select a browser tab, and make sure "Share tab audio" is checked.',
    );
  }

  // Keep video tracks alive (disabled, not stopped) so Chrome/Edge do not
  // prematurely terminate tab capture or hide the user's "Stop sharing" control.
  stream.getVideoTracks().forEach((videoTrack) => {
    videoTrack.enabled = false;
  });

  return stream;
}
