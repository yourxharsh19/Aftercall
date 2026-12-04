"use client";

import { SpeechProviderError } from "@/lib/speech/types";

export type AudioPipeline = {
  stop: () => Promise<void>;
  abort: () => void;
};

export type EndedTrackSource = "microphone" | "tab";

type WorkletMessage =
  | {
      type: "audio";
      buffer: ArrayBuffer;
      sampleRate: number;
      channels: number;
      sampleCount: number;
    }
  | { type: "flushed" }
  | { type: "error"; message?: string };

const TARGET_SAMPLE_RATE = 16000;
const CHUNK_SAMPLES = 1600;
const WORKLET_FLUSH_TIMEOUT_MS = 300;

function stopAllStreamTracks(streams: Array<MediaStream | null | undefined>) {
  streams.forEach((stream) => {
    stream?.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // Ignore track stop errors.
      }
    });
  });
}

function isValidPcm16Message(
  data: unknown,
  expectedChannels: 1 | 2,
): data is Extract<WorkletMessage, { type: "audio" }> {
  if (typeof data !== "object" || data === null) return false;
  const msg = data as Record<string, unknown>;
  if (msg.type !== "audio") return false;
  if (msg.sampleRate !== TARGET_SAMPLE_RATE) return false;
  if (msg.channels !== expectedChannels) return false;
  if (!(msg.buffer instanceof ArrayBuffer)) return false;
  const expectedBytes = Number(msg.sampleCount) * expectedChannels * 2;
  if (msg.buffer.byteLength === 0 || msg.buffer.byteLength !== expectedBytes) {
    return false;
  }
  return msg.buffer.byteLength % (2 * expectedChannels) === 0;
}

export async function startAudioPipeline(params: {
  micStream?: MediaStream | null;
  tabStream?: MediaStream | null;
  onAudioChunk: (pcm16Buffer: ArrayBuffer) => void;
  onTrackEnded: (endedSource: EndedTrackSource) => void;
  onError: (error: SpeechProviderError) => void;
}): Promise<AudioPipeline> {
  const { micStream, tabStream, onAudioChunk, onTrackEnded, onError } = params;

  const hasMic = Boolean(micStream);
  const hasTab = Boolean(tabStream);
  if (!hasMic && !hasTab) {
    throw new SpeechProviderError(
      "audio_pipeline_error",
      "No audio stream was provided to start the pipeline.",
    );
  }

  const targetChannels: 1 | 2 = hasMic && hasTab ? 2 : 1;

  if (typeof AudioContext === "undefined") {
    stopAllStreamTracks([micStream, tabStream]);
    throw new SpeechProviderError(
      "browser_unsupported",
      "Web Audio API is not supported in this browser.",
    );
  }

  const micAudioTrack = micStream?.getAudioTracks()[0] ?? null;
  if (hasMic && (!micAudioTrack || micAudioTrack.readyState !== "live")) {
    stopAllStreamTracks([micStream, tabStream]);
    throw new SpeechProviderError(
      "device_not_found",
      "Microphone audio track is not active.",
    );
  }

  const tabAudioTrack = tabStream?.getAudioTracks()[0] ?? null;
  const tabVideoTrack = tabStream?.getVideoTracks()[0] ?? null;
  if (hasTab && (!tabAudioTrack || tabAudioTrack.readyState !== "live")) {
    stopAllStreamTracks([micStream, tabStream]);
    throw new SpeechProviderError(
      "missing_tab_audio",
      "Shared tab audio track is not active.",
    );
  }

  let audioContext: AudioContext;
  try {
    audioContext = new AudioContext({ sampleRate: TARGET_SAMPLE_RATE });
  } catch {
    audioContext = new AudioContext();
  }

  const sourceNodes: MediaStreamAudioSourceNode[] = [];
  let workletNode: AudioWorkletNode | null = null;
  let muteGainNode: GainNode | null = null;
  let cleanedUp = false;
  let trackEndHandled = false;
  let flushResolve: (() => void) | null = null;

  const watchedTracks: Array<{
    track: MediaStreamTrack;
    source: EndedTrackSource;
  }> = [];
  if (micAudioTrack) {
    watchedTracks.push({ track: micAudioTrack, source: "microphone" });
  }
  if (tabAudioTrack) {
    watchedTracks.push({ track: tabAudioTrack, source: "tab" });
  }
  if (tabVideoTrack) {
    watchedTracks.push({ track: tabVideoTrack, source: "tab" });
  }

  const teardownSync = () => {
    if (cleanedUp) return;
    cleanedUp = true;

    watchedTracks.forEach(({ track }) => {
      track.onended = null;
    });

    if (workletNode) {
      workletNode.port.onmessage = null;
      try {
        workletNode.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      workletNode = null;
    }

    sourceNodes.forEach((node) => {
      try {
        node.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
    });
    sourceNodes.length = 0;

    if (muteGainNode) {
      try {
        muteGainNode.disconnect();
      } catch {
        // Ignore disconnect errors.
      }
      muteGainNode = null;
    }

    stopAllStreamTracks([micStream, tabStream]);

    if (audioContext.state !== "closed") {
      void audioContext.close().catch(() => {});
    }
  };

  try {
    if (audioContext.state === "suspended") {
      await audioContext.resume();
    }

    if (!audioContext.audioWorklet) {
      throw new SpeechProviderError(
        "browser_unsupported",
        "AudioWorklet is unavailable in this browser context.",
      );
    }

    await audioContext.audioWorklet.addModule("/audio/pcm16-processor.js");

    workletNode = new AudioWorkletNode(audioContext, "pcm16-processor", {
      numberOfInputs: targetChannels,
      numberOfOutputs: 1,
      processorOptions: {
        targetSampleRate: TARGET_SAMPLE_RATE,
        targetChannels,
        chunkSamples: CHUNK_SAMPLES,
      },
    });

    muteGainNode = audioContext.createGain();
    muteGainNode.gain.value = 0;

    workletNode.port.onmessage = (event: MessageEvent<unknown>) => {
      const data = event.data as WorkletMessage | undefined;
      if (!data || typeof data !== "object") return;

      if (data.type === "flushed") {
        if (flushResolve) {
          const fn = flushResolve;
          flushResolve = null;
          fn();
        }
        return;
      }

      if (data.type === "error") {
        onError(
          new SpeechProviderError(
            "audio_pipeline_error",
            data.message || "AudioWorklet reported a processing error.",
          ),
        );
        return;
      }

      if (isValidPcm16Message(data, targetChannels)) {
        onAudioChunk(data.buffer);
      } else {
        onError(
          new SpeechProviderError(
            "audio_pipeline_error",
            "AudioWorklet produced an invalid PCM16 audio frame.",
          ),
        );
      }
    };

    watchedTracks.forEach(({ track, source }) => {
      track.onended = () => {
        if (!cleanedUp && !trackEndHandled) {
          trackEndHandled = true;
          onTrackEnded(source);
        }
      };
    });

    if (targetChannels === 2 && micStream && tabStream) {
      const micSource = audioContext.createMediaStreamSource(micStream);
      const tabSource = audioContext.createMediaStreamSource(tabStream);
      sourceNodes.push(micSource, tabSource);
      // Channel 0 = Microphone (You), Channel 1 = Meeting Tab (Others).
      micSource.connect(workletNode, 0, 0);
      tabSource.connect(workletNode, 0, 1);
    } else {
      const singleStream = micStream ?? tabStream;
      if (!singleStream) {
        throw new SpeechProviderError(
          "audio_pipeline_error",
          "No active stream available.",
        );
      }
      const singleSource = audioContext.createMediaStreamSource(singleStream);
      sourceNodes.push(singleSource);
      singleSource.connect(workletNode, 0, 0);
    }

    workletNode.connect(muteGainNode);
    muteGainNode.connect(audioContext.destination);
  } catch (error) {
    teardownSync();
    if (error instanceof SpeechProviderError) {
      throw error;
    }
    throw new SpeechProviderError(
      "audio_pipeline_error",
      "Could not initialize the audio processing pipeline.",
    );
  }

  return {
    async stop() {
      if (cleanedUp) return;

      if (workletNode) {
        await new Promise<void>((resolve) => {
          flushResolve = resolve;
          try {
            workletNode?.port.postMessage({ type: "flush" });
          } catch {
            flushResolve = null;
            resolve();
            return;
          }
          setTimeout(() => {
            if (flushResolve) {
              flushResolve = null;
              resolve();
            }
          }, WORKLET_FLUSH_TIMEOUT_MS);
        });
      }

      teardownSync();
    },

    abort() {
      teardownSync();
    },
  };
}
