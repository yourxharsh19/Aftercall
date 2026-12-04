"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  startAudioPipeline,
  type AudioPipeline,
  type EndedTrackSource,
} from "@/lib/audio/audio-pipeline";
import { requestMicrophoneStream } from "@/lib/audio/microphone-capture";
import { requestTabAudioStream } from "@/lib/audio/tab-capture";
import { createDeepgramSession } from "@/lib/speech/deepgram-adapter";
import {
  SpeechProviderError,
  type SpeechErrorCode,
  type SpeechSession,
  type SpeechTranscriptEvent,
} from "@/lib/speech/types";
import type {
  RecordingSourceType,
  SpeakerLabel,
  TranscriptSegment,
} from "@/lib/validation/meeting";

export type RecorderStatus =
  | "idle"
  | "requesting_permission"
  | "connecting"
  | "recording"
  | "stopping"
  | "stopped"
  | "error";

export type RecorderErrorState = {
  code: SpeechErrorCode;
  message: string;
};

type SpeakerStateMap<T> = Record<SpeakerLabel, T>;

function createEmptySpeakerMap<T>(initialValue: T): SpeakerStateMap<T> {
  return {
    You: initialValue,
    Others: initialValue,
    Unknown: initialValue,
  };
}

function stopStream(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors.
    }
  });
}

export function useRecorderSession() {
  const [status, setStatus] = useState<RecorderStatus>("idle");
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [finalSegments, setFinalSegments] = useState<TranscriptSegment[]>([]);
  const [interimBySpeaker, setInterimBySpeaker] = useState<
    Partial<Record<SpeakerLabel, TranscriptSegment>>
  >({});
  const [utteranceBreakAfterIds, setUtteranceBreakAfterIds] = useState<
    string[]
  >([]);
  const [error, setError] = useState<RecorderErrorState | null>(null);

  const statusRef = useRef<RecorderStatus>("idle");
  const pipelineRef = useRef<AudioPipeline | null>(null);
  const sessionRef = useRef<SpeechSession | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const tabStreamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const offlineListenerRef = useRef<(() => void) | null>(null);
  const startTimeRef = useRef<number>(0);
  const lastFinalIdBySpeakerRef = useRef<SpeakerStateMap<string | null>>(
    createEmptySpeakerMap(null),
  );
  const lastFinalKeyBySpeakerRef = useRef<SpeakerStateMap<string | null>>(
    createEmptySpeakerMap(null),
  );
  const isStoppingRef = useRef(false);

  const setRecorderStatus = useCallback((next: RecorderStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const clearRuntimeTimersAndListeners = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (offlineListenerRef.current) {
      window.removeEventListener("offline", offlineListenerRef.current);
      offlineListenerRef.current = null;
    }
  }, []);

  const abortAllResources = useCallback(() => {
    clearRuntimeTimersAndListeners();

    if (pipelineRef.current) {
      pipelineRef.current.abort();
      pipelineRef.current = null;
    }

    stopStream(micStreamRef.current);
    micStreamRef.current = null;

    stopStream(tabStreamRef.current);
    tabStreamRef.current = null;

    if (sessionRef.current) {
      sessionRef.current.abort();
      sessionRef.current = null;
    }

    setInterimBySpeaker({});
  }, [clearRuntimeTimersAndListeners]);

  const handleTranscriptEvent = useCallback(
    (event: SpeechTranscriptEvent) => {
      const trimmed = event.text.trim();
      const speaker = event.speaker;

      if (!event.isFinal) {
        if (trimmed.length > 0) {
          setInterimBySpeaker((prev) => ({
            ...prev,
            [speaker]: {
              id: `interim-${speaker}`,
              startMs: event.startMs,
              endMs: event.endMs,
              speaker,
              text: trimmed,
              isFinal: false,
            },
          }));
        }
        return;
      }

      // Clear only this speaker's interim hypothesis so overlapping channels remain independent.
      setInterimBySpeaker((prev) => {
        if (!(speaker in prev)) return prev;
        const next = { ...prev };
        delete next[speaker];
        return next;
      });

      if (trimmed.length > 0) {
        const dedupeKey = `${event.startMs}:${speaker}:${trimmed}`;
        if (lastFinalKeyBySpeakerRef.current[speaker] !== dedupeKey) {
          lastFinalKeyBySpeakerRef.current[speaker] = dedupeKey;
          const id =
            typeof crypto !== "undefined" &&
            typeof crypto.randomUUID === "function"
              ? crypto.randomUUID()
              : `seg-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

          const segment: TranscriptSegment = {
            id,
            startMs: event.startMs,
            endMs: event.endMs,
            speaker,
            text: trimmed,
            isFinal: true,
          };

          lastFinalIdBySpeakerRef.current[speaker] = id;
          setFinalSegments((prev) => [...prev, segment]);
        }
      }

      if (event.speechFinal && lastFinalIdBySpeakerRef.current[speaker]) {
        const boundaryId = lastFinalIdBySpeakerRef.current[speaker];
        if (boundaryId) {
          setUtteranceBreakAfterIds((prev) =>
            prev.includes(boundaryId) ? prev : [...prev, boundaryId],
          );
        }
      }
    },
    [],
  );

  const failAndPreserveTranscript = useCallback(
    (code: SpeechErrorCode, message: string) => {
      abortAllResources();
      setError({ code, message });
      setRecorderStatus("error");
    },
    [abortAllResources, setRecorderStatus],
  );

  const stopGracefully = useCallback(
    async (outcome: {
      finalStatus: "stopped" | "error";
      error?: RecorderErrorState;
    }) => {
      if (isStoppingRef.current) return;
      isStoppingRef.current = true;
      setRecorderStatus("stopping");
      clearRuntimeTimersAndListeners();

      const pipeline = pipelineRef.current;
      pipelineRef.current = null;
      if (pipeline) {
        await pipeline.stop();
      }

      stopStream(micStreamRef.current);
      micStreamRef.current = null;

      stopStream(tabStreamRef.current);
      tabStreamRef.current = null;

      const session = sessionRef.current;
      sessionRef.current = null;
      if (session) {
        await session.stop();
      }

      setInterimBySpeaker({});
      if (outcome.error) {
        setError(outcome.error);
      }
      setRecorderStatus(outcome.finalStatus);
      isStoppingRef.current = false;
    },
    [clearRuntimeTimersAndListeners, setRecorderStatus],
  );

  const handleUnexpectedTrackEnd = useCallback(
    (endedSource: EndedTrackSource) => {
      if (isStoppingRef.current) return;
      const message =
        endedSource === "tab"
          ? "Tab audio sharing stopped. Your captured transcript was preserved."
          : "Microphone input stopped unexpectedly. Your captured transcript was preserved.";
      const code: SpeechErrorCode =
        endedSource === "tab" ? "missing_tab_audio" : "device_in_use";
      void stopGracefully({
        finalStatus: "error",
        error: { code, message },
      });
    },
    [stopGracefully],
  );

  const startRecording = useCallback(
    async (source: RecordingSourceType) => {
      if (
        statusRef.current !== "idle" &&
        statusRef.current !== "stopped" &&
        statusRef.current !== "error"
      ) {
        return;
      }

      isStoppingRef.current = false;
      setError(null);
      setFinalSegments([]);
      setInterimBySpeaker({});
      setUtteranceBreakAfterIds([]);
      setElapsedSeconds(0);
      lastFinalIdBySpeakerRef.current = createEmptySpeakerMap(null);
      lastFinalKeyBySpeakerRef.current = createEmptySpeakerMap(null);

      try {
        setRecorderStatus("requesting_permission");

        if (source === "microphone" || source === "microphone_and_tab") {
          micStreamRef.current = await requestMicrophoneStream();
        }

        if (source === "tab" || source === "microphone_and_tab") {
          tabStreamRef.current = await requestTabAudioStream();
        }

        if (typeof navigator !== "undefined" && navigator.onLine === false) {
          throw new SpeechProviderError(
            "network_disconnected",
            "You appear to be offline. Reconnect to the network and retry.",
          );
        }

        setRecorderStatus("connecting");
        const session = await createDeepgramSession(source, {
          onTranscript: handleTranscriptEvent,
          onError: (providerErr) => {
            if (!isStoppingRef.current) {
              failAndPreserveTranscript(providerErr.code, providerErr.message);
            }
          },
          onClose: ({ unexpected }) => {
            if (unexpected && !isStoppingRef.current) {
              failAndPreserveTranscript(
                "network_disconnected",
                "The live transcription connection closed unexpectedly. Your captured transcript was preserved.",
              );
            }
          },
        });
        sessionRef.current = session;

        const pipeline = await startAudioPipeline({
          micStream: micStreamRef.current,
          tabStream: tabStreamRef.current,
          onAudioChunk: (pcm16Buffer) => {
            sessionRef.current?.sendAudio(pcm16Buffer);
          },
          onTrackEnded: handleUnexpectedTrackEnd,
          onError: (pipelineErr) => {
            if (!isStoppingRef.current) {
              failAndPreserveTranscript(pipelineErr.code, pipelineErr.message);
            }
          },
        });
        pipelineRef.current = pipeline;

        startTimeRef.current = performance.now();
        timerRef.current = setInterval(() => {
          const seconds = Math.floor(
            (performance.now() - startTimeRef.current) / 1000,
          );
          setElapsedSeconds(Math.max(0, seconds));
        }, 250);

        const onOffline = () => {
          if (!isStoppingRef.current) {
            failAndPreserveTranscript(
              "network_disconnected",
              "Network connection lost during recording. Your captured transcript was preserved.",
            );
          }
        };
        offlineListenerRef.current = onOffline;
        window.addEventListener("offline", onOffline);

        setRecorderStatus("recording");
      } catch (caught) {
        // Stops any already-acquired microphone stream if tab selection is cancelled or missing audio.
        abortAllResources();
        if (caught instanceof SpeechProviderError) {
          setError({ code: caught.code, message: caught.message });
        } else {
          setError({
            code: "audio_pipeline_error",
            message:
              "Unable to start recording. Check permissions and try again.",
          });
        }
        setRecorderStatus("error");
      }
    },
    [
      abortAllResources,
      failAndPreserveTranscript,
      handleTranscriptEvent,
      handleUnexpectedTrackEnd,
      setRecorderStatus,
    ],
  );

  const stopRecording = useCallback(async () => {
    if (
      isStoppingRef.current ||
      (statusRef.current !== "recording" && statusRef.current !== "connecting")
    ) {
      return;
    }

    await stopGracefully({ finalStatus: "stopped" });
  }, [stopGracefully]);

  useEffect(() => {
    return () => {
      isStoppingRef.current = true;
      abortAllResources();
    };
  }, [abortAllResources]);

  return {
    status,
    elapsedSeconds,
    finalSegments,
    interimBySpeaker,
    utteranceBreakAfterIds,
    error,
    startRecording,
    stopRecording,
  };
}
