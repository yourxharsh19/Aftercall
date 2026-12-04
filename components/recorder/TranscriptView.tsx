"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { RecorderStatus } from "@/hooks/useRecorderSession";
import { cn } from "@/lib/utils/cn";
import type {
  RecordingSourceType,
  SpeakerLabel,
  TranscriptSegment,
} from "@/lib/validation/meeting";

export function formatElapsedTime(totalSeconds: number): string {
  const safeSeconds = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatSegmentMs(ms: number): string {
  return formatElapsedTime(Math.floor(ms / 1000));
}

function getSpeakerBadgeVariant(
  speaker: SpeakerLabel,
): "accent" | "neutral" | "warning" {
  if (speaker === "You") return "accent";
  if (speaker === "Others") return "neutral";
  return "warning";
}

interface TranscriptViewProps {
  status: RecorderStatus;
  selectedSource: RecordingSourceType;
  finalSegments: TranscriptSegment[];
  interimBySpeaker: Partial<Record<SpeakerLabel, TranscriptSegment>>;
  utteranceBreakAfterIds: string[];
  highlightedTimestampMs?: number | null;
  jumpRequestKey?: number;
}

export function TranscriptView({
  status,
  selectedSource,
  finalSegments,
  interimBySpeaker,
  utteranceBreakAfterIds,
  highlightedTimestampMs = null,
  jumpRequestKey = 0,
}: TranscriptViewProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const segmentRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const [autoScrollPaused, setAutoScrollPaused] = useState(false);

  const interimList = Object.values(interimBySpeaker)
    .filter((segment): segment is TranscriptSegment => Boolean(segment))
    .sort((a, b) => a.startMs - b.startMs);

  const hasContent = finalSegments.length > 0 || interimList.length > 0;
  const breakSet = new Set(utteranceBreakAfterIds);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAutoScrollPaused(distanceFromBottom > 48);
  };

  useEffect(() => {
    if (autoScrollPaused) return;
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [finalSegments, interimList.length, autoScrollPaused]);

  useEffect(() => {
    if (highlightedTimestampMs === null || jumpRequestKey === 0) return;
    const targetEl = segmentRefs.current.get(highlightedTimestampMs);
    if (!targetEl) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    targetEl.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "center",
    });
  }, [highlightedTimestampMs, jumpRequestKey]);

  const scrollToLatest = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
    setAutoScrollPaused(false);
  };

  if (!hasContent) {
    let heading = "No transcript segments yet";
    let body =
      selectedSource === "microphone"
        ? "Click Start recording and speak into your microphone. Live words with timestamps will appear here."
        : selectedSource === "tab"
          ? 'Click Start recording, pick your meeting tab with "Share tab audio" checked, and remote speech will appear here.'
          : 'Click Start recording, allow microphone access, and pick your meeting tab with "Share tab audio" checked.';

    if (status === "requesting_permission") {
      heading =
        selectedSource === "microphone"
          ? "Waiting for microphone permission"
          : "Waiting for browser capture selection";
      body =
        selectedSource === "microphone"
          ? "Approve microphone access in your browser prompt to continue."
          : 'Confirm permissions and make sure "Share tab audio" is checked in the browser tab picker.';
    } else if (status === "connecting") {
      heading = "Connecting to Deepgram";
      body =
        "Requesting a short-lived session token and opening the live transcription stream.";
    } else if (status === "recording") {
      heading = "Listening for audio";
      body =
        selectedSource === "microphone_and_tab"
          ? 'Audio capture is active. Microphone speech will be labeled "You" and tab audio "Others".'
          : "Audio capture is active. Speech will appear here with timestamps.";
    } else if (status === "stopping") {
      heading = "Finishing transcript";
      body = "Flushing remaining audio and closing the transcription stream.";
    } else if (status === "stopped") {
      heading = "Recording stopped";
      body = "No speech was transcribed during this recording session.";
    }

    return (
      <div className="flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-6 py-10 text-center">
        <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-full bg-white text-blue-700 ring-1 ring-slate-200">
          <span aria-hidden="true" className={status === "recording" ? "h-2.5 w-2.5 rounded-full bg-red-600 motion-safe:animate-pulse" : "h-2.5 w-2.5 rounded-full bg-slate-300"} />
        </span>
        <p className="text-sm font-semibold text-slate-900">{heading}</p>
        <p className="mt-1.5 max-w-md text-sm leading-relaxed text-slate-500">
          {body}
        </p>
      </div>
    );
  }

  return (
    <div className="relative">
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        aria-live="polite"
        aria-label="Live transcript segments"
        className="max-h-[480px] min-h-[300px] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4"
      >
        <div className="space-y-2.5">
          {finalSegments.map((segment) => {
            const isUtteranceEnd = breakSet.has(segment.id);
            const isHighlighted =
              highlightedTimestampMs !== null &&
              segment.startMs === highlightedTimestampMs;

            return (
              <div
                key={segment.id}
                ref={(node) => {
                  if (node) {
                    if (!segmentRefs.current.has(segment.startMs)) {
                      segmentRefs.current.set(segment.startMs, node);
                    }
                  } else {
                    segmentRefs.current.delete(segment.startMs);
                  }
                }}
                data-start-ms={segment.startMs}
                className={cn(
                  "flex items-start gap-3 rounded-lg bg-white px-3 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] ring-1 transition-colors sm:px-4",
                  isHighlighted
                    ? "bg-blue-50/50 ring-2 ring-blue-600"
                    : "ring-neutral-200/80",
                  isUtteranceEnd && "mb-4 border-b border-neutral-200/80",
                )}
              >
                <span className="mt-0.5 shrink-0 font-mono text-xs tabular-nums text-neutral-500">
                  {formatSegmentMs(segment.startMs)}
                </span>
                <Badge
                  variant={getSpeakerBadgeVariant(segment.speaker)}
                  className="mt-0.5 shrink-0"
                >
                  {segment.speaker}
                </Badge>
                <p className="min-w-0 flex-1 text-sm leading-relaxed text-slate-800">
                  {segment.text}
                </p>
              </div>
            );
          })}

          {interimList.map((interim) => (
            <div
              key={interim.id}
                className="flex items-start gap-3 rounded-lg border border-dashed border-blue-200 bg-blue-50/50 px-3 py-3 sm:px-4"
            >
              <span className="mt-0.5 shrink-0 font-mono text-xs tabular-nums text-neutral-500">
                {formatSegmentMs(interim.startMs)}
              </span>
              <Badge
                variant={getSpeakerBadgeVariant(interim.speaker)}
                className="mt-0.5 shrink-0"
              >
                {interim.speaker}
              </Badge>
              <p className="min-w-0 flex-1 text-sm italic leading-relaxed text-slate-600">
                {interim.text}
              </p>
            </div>
          ))}
        </div>
      </div>

      {autoScrollPaused ? (
        <div className="mt-2 flex justify-end">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={scrollToLatest}
          >
            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
            Jump to latest
          </Button>
        </div>
      ) : null}
    </div>
  );
}
