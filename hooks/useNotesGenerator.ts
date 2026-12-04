"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import {
  meetingNotesSchema,
  type MeetingNotes,
  type SourceType,
  type TranscriptSegment,
} from "@/lib/validation/meeting";

export type NotesStatus =
  | "idle"
  | "generating"
  | "success"
  | "empty"
  | "error";

export type NotesMeta = {
  segmentCount: number;
  chunked: boolean;
  chunkCount: number;
};

type GenerateNotesParams = {
  meetingId?: string | null;
  sourceType: SourceType;
  durationSeconds: number | null;
  transcript: TranscriptSegment[];
};

const generateNotesResponseSchema = z.object({
  notes: meetingNotesSchema,
  meta: z
    .object({
      segmentCount: z.number().int().nonnegative(),
      chunked: z.boolean(),
      chunkCount: z.number().int().positive(),
    })
    .optional(),
  shareSlug: z.string().min(1).optional(),
  shareUrl: z.string().url().optional(),
});

const errorResponseSchema = z.object({
  error: z.string().min(1),
  code: z.string().optional(),
});

export function useNotesGenerator() {
  const [status, setStatus] = useState<NotesStatus>("idle");
  const [notes, setNotes] = useState<MeetingNotes | null>(null);
  const [meta, setMeta] = useState<NotesMeta | null>(null);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);
  const lastParamsRef = useRef<GenerateNotesParams | null>(null);

  const cancelInFlight = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
  }, []);

  const runGeneration = useCallback(
    async (params: GenerateNotesParams) => {
      cancelInFlight();

      const finalized = params.transcript.filter(
        (seg) => seg.isFinal && seg.text.trim().length > 0,
      );
      lastParamsRef.current = params;

      if (finalized.length === 0) {
        setNotes(null);
        setMeta(null);
        setShareUrl(null);
        setError(null);
        setStatus("empty");
        return;
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      setStatus("generating");
      setError(null);
      setShareUrl(null);

      let response: Response;
      try {
        response = await fetch(
          params.meetingId
            ? `/api/meetings/${params.meetingId}/finalize`
            : "/api/notes/generate",
          {
            method: "POST",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            ...(params.meetingId
              ? {}
              : {
                  body: JSON.stringify({
                    sourceType: params.sourceType,
                    durationSeconds: params.durationSeconds,
                    transcript: finalized,
                  }),
                }),
            signal: controller.signal,
          },
        );
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError") {
          return;
        }
        setError(
          "Could not reach the server to generate notes. Your transcript is preserved—please retry.",
        );
        setStatus("error");
        return;
      }

      if (controller.signal.aborted) {
        return;
      }

      let rawJson: unknown;
      try {
        rawJson = await response.json();
      } catch {
        setError(
          "Received an invalid response while generating notes. Your transcript is preserved—please retry.",
        );
        setStatus("error");
        return;
      }

      if (!response.ok) {
        const parsedErr = errorResponseSchema.safeParse(rawJson);
        setError(
          parsedErr.success
            ? parsedErr.data.error
            : "Failed to generate meeting notes. Your transcript is preserved—please retry.",
        );
        setStatus("error");
        return;
      }

      const parsed = generateNotesResponseSchema.safeParse(rawJson);
      if (!parsed.success) {
        setError(
          "Generated notes did not pass client validation. Please retry.",
        );
        setStatus("error");
        return;
      }

      setNotes(parsed.data.notes);
      setMeta(parsed.data.meta ?? null);
      setShareUrl(parsed.data.shareUrl ?? null);
      setError(null);
      setStatus("success");
    },
    [cancelInFlight],
  );

  const retry = useCallback(async () => {
    if (!lastParamsRef.current) return;
    await runGeneration(lastParamsRef.current);
  }, [runGeneration]);

  const reset = useCallback(() => {
    cancelInFlight();
    lastParamsRef.current = null;
    setNotes(null);
    setMeta(null);
    setShareUrl(null);
    setError(null);
    setStatus("idle");
  }, [cancelInFlight]);

  useEffect(() => {
    return () => {
      cancelInFlight();
    };
  }, [cancelInFlight]);

  return {
    status,
    notes,
    meta,
    shareUrl,
    error,
    generateNotes: runGeneration,
    retry,
    reset,
  };
}
