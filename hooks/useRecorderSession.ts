"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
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
import { rememberMeeting } from "@/lib/recent-meetings";

const createdMeetingResponseSchema = z.object({
  id: z.string().uuid(),
  status: z.literal("recording"),
});

const MAX_BATCH_SIZE = 10;
const BATCH_INTERVAL_MS = 3_000;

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
  const [persistenceError, setPersistenceError] = useState<string | null>(null);
  const [meetingId, setMeetingId] = useState<string | null>(null);
  const [pendingTranscriptCount, setPendingTranscriptCount] = useState(0);

  const statusRef = useRef<RecorderStatus>("idle");
  const pipelineRef = useRef<AudioPipeline | null>(null);
  const sessionRef = useRef<SpeechSession | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const tabStreamRef = useRef<MediaStream | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const transcriptFlushTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingTranscriptRef = useRef<TranscriptSegment[]>([]);
  const batchInFlightRef = useRef<Promise<void> | null>(null);
  const meetingIdRef = useRef<string | null>(null);
  const offlineListenerRef = useRef<(() => void) | null>(null);
  const startTimeRef = useRef<number>(0);
  const lastFinalIdBySpeakerRef = useRef<SpeakerStateMap<string | null>>(
    createEmptySpeakerMap(null),
  );
  const lastFinalKeyBySpeakerRef = useRef<SpeakerStateMap<string | null>>(
    createEmptySpeakerMap(null),
  );
  const isStoppingRef = useRef(false);
  const stopNeedsRetryRef = useRef(false);

  const setRecorderStatus = useCallback((next: RecorderStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  const flushTranscriptQueue = useCallback((): Promise<void> => {
    if (batchInFlightRef.current) return batchInFlightRef.current;
    const currentMeetingId = meetingIdRef.current;
    if (!currentMeetingId || pendingTranscriptRef.current.length === 0) {
      return Promise.resolve();
    }

    const run = async () => {
      let attempt = 0;
      while (pendingTranscriptRef.current.length > 0) {
        const batch = pendingTranscriptRef.current.slice(0, MAX_BATCH_SIZE);
        try {
          const response = await fetch(`/api/meetings/${currentMeetingId}`, {
            method: "PATCH",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ segments: batch }),
          });

          if (!response.ok) {
            throw new Error("The server could not save this transcript batch.");
          }

          pendingTranscriptRef.current.splice(0, batch.length);
          setPendingTranscriptCount(pendingTranscriptRef.current.length);
          attempt = 0;
          if (!stopNeedsRetryRef.current) setPersistenceError(null);
        } catch {
          setPersistenceError(
            "Transcript saving is delayed. Finalized segments remain queued and will be retried.",
          );
          const retryDelay = Math.min(500 * 2 ** attempt, 15_000);
          attempt += 1;
          await new Promise<void>((resolve) => setTimeout(resolve, retryDelay));
        }
      }
    };

    const operation = run();
    batchInFlightRef.current = operation;
    void operation.finally(() => {
      if (batchInFlightRef.current === operation) {
        batchInFlightRef.current = null;
      }
    });
    return operation;
  }, []);

  const scheduleTranscriptFlush = useCallback(
    (immediate = false) => {
      if (transcriptFlushTimerRef.current !== null) {
        clearTimeout(transcriptFlushTimerRef.current);
      }
      transcriptFlushTimerRef.current = setTimeout(() => {
        transcriptFlushTimerRef.current = null;
        void flushTranscriptQueue();
      }, immediate ? 0 : BATCH_INTERVAL_MS);
    },
    [flushTranscriptQueue],
  );

  const clearRuntimeTimersAndListeners = useCallback(() => {
    if (timerRef.current !== null) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (transcriptFlushTimerRef.current !== null) {
      clearTimeout(transcriptFlushTimerRef.current);
      transcriptFlushTimerRef.current = null;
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
          pendingTranscriptRef.current.push(segment);
          setPendingTranscriptCount(pendingTranscriptRef.current.length);
          scheduleTranscriptFlush(
            pendingTranscriptRef.current.length >= MAX_BATCH_SIZE,
          );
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
    [scheduleTranscriptFlush],
  );

  const stopGracefully = useCallback(
    async (outcome: {
      finalStatus: "stopped" | "error";
      error?: RecorderErrorState;
    }) => {
      if (isStoppingRef.current) return;
      isStoppingRef.current = true;
      stopNeedsRetryRef.current = true;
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

      const flushFinished = await Promise.race([
        flushTranscriptQueue().then(() => true),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 10_000)),
      ]);

      if (!flushFinished || pendingTranscriptRef.current.length > 0) {
        const pendingCount = pendingTranscriptRef.current.length;
        const message = `Could not confirm saving ${pendingCount} finalized transcript ${pendingCount === 1 ? "segment" : "segments"}. They remain queued for retry; this meeting is not marked as saved.`;
        setPersistenceError(message);
        setError({ code: "audio_pipeline_error", message });
        setInterimBySpeaker({});
        setRecorderStatus("error");
        isStoppingRef.current = false;
        return;
      }

      const currentMeetingId = meetingIdRef.current;
      if (currentMeetingId) {
        const durationSeconds = Math.max(
          0,
          startTimeRef.current > 0
            ? Math.floor((performance.now() - startTimeRef.current) / 1000)
            : 0,
        );
        try {
          const response = await fetch(`/api/meetings/${currentMeetingId}`, {
            method: "PATCH",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              status: "finalizing",
              durationSeconds,
            }),
          });
          if (!response.ok) throw new Error("Finalize update failed");
        } catch {
          const message =
            "The transcript batches were saved, but the meeting could not be finalized. Retry the save before generating notes.";
          setPersistenceError(message);
          setError({ code: "audio_pipeline_error", message });
          setInterimBySpeaker({});
          setRecorderStatus("error");
          isStoppingRef.current = false;
          return;
        }
      }

      setInterimBySpeaker({});
      stopNeedsRetryRef.current = false;
      setPersistenceError(null);
      if (outcome.error) {
        setError(outcome.error);
      }
      setRecorderStatus(outcome.finalStatus);
      isStoppingRef.current = false;
    },
    [clearRuntimeTimersAndListeners, flushTranscriptQueue, setRecorderStatus],
  );

  const failAndPreserveTranscript = useCallback(
    (code: SpeechErrorCode, message: string) => {
      void stopGracefully({
        finalStatus: "error",
        error: { code, message },
      });
    },
    [stopGracefully],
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
      if (pendingTranscriptRef.current.length > 0 || persistenceError !== null) {
        setError({
          code: "audio_pipeline_error",
          message:
            "Save the previous meeting transcript before starting another recording.",
        });
        return;
      }
      if (
        statusRef.current !== "idle" &&
        statusRef.current !== "stopped" &&
        statusRef.current !== "error"
      ) {
        return;
      }

      isStoppingRef.current = false;
      setError(null);
      setPersistenceError(null);
      setFinalSegments([]);
      setInterimBySpeaker({});
      setUtteranceBreakAfterIds([]);
      setElapsedSeconds(0);
      startTimeRef.current = 0;
      pendingTranscriptRef.current = [];
      setPendingTranscriptCount(0);
      meetingIdRef.current = null;
      setMeetingId(null);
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

        const createResponse = await fetch("/api/meetings", {
          method: "POST",
          cache: "no-store",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sourceType: source }),
        });
        let createBody: unknown;
        try {
          createBody = await createResponse.json();
        } catch {
          throw new Error("The server returned an invalid meeting save response.");
        }
        const createdMeeting = createdMeetingResponseSchema.safeParse(createBody);
        if (!createResponse.ok || !createdMeeting.success) {
          const serverMessage =
            typeof createBody === "object" &&
            createBody !== null &&
            "error" in createBody &&
            typeof createBody.error === "string"
              ? createBody.error
              : "Could not save the meeting before recording started.";
          throw new Error(serverMessage);
        }
        meetingIdRef.current = createdMeeting.data.id;
        setMeetingId(createdMeeting.data.id);
        rememberMeeting(createdMeeting.data.id);
        if (pendingTranscriptRef.current.length > 0) {
          void flushTranscriptQueue();
        }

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
              caught instanceof Error
                ? caught.message
                : "Unable to start recording. Check permissions and try again.",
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
      flushTranscriptQueue,
      persistenceError,
      setRecorderStatus,
    ],
  );

  const stopRecording = useCallback(async () => {
    if (
      isStoppingRef.current ||
      (statusRef.current !== "recording" &&
        statusRef.current !== "connecting" &&
        !(statusRef.current === "error" && persistenceError !== null))
    ) {
      return;
    }

    await stopGracefully({ finalStatus: "stopped" });
  }, [persistenceError, stopGracefully]);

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
      persistenceError,
      meetingId,
    pendingTranscriptCount,
    startRecording,
    stopRecording,
  };
}
