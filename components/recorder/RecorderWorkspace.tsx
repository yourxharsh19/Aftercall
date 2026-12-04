"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Headphones,
  Info,
  Mic,
  ShieldCheck,
  Sparkles,
  Square,
} from "lucide-react";
import { MeetingNotesView } from "@/components/notes/MeetingNotesView";
import { SourceSelector } from "@/components/recorder/SourceSelector";
import {
  formatElapsedTime,
  TranscriptView,
} from "@/components/recorder/TranscriptView";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useNotesGenerator } from "@/hooks/useNotesGenerator";
import {
  useRecorderSession,
  type RecorderStatus,
} from "@/hooks/useRecorderSession";
import type { RecordingSourceType } from "@/lib/validation/meeting";

const SOURCE_GUIDANCE: Record<
  RecordingSourceType,
  {
    label: string;
    modeBadge: string;
    permissionNote: string;
    channelSummary: string;
    requiresTabAudio: boolean;
  }
> = {
  microphone: {
    label: "Microphone",
    modeBadge: "Deepgram streaming (16 kHz mono)",
    permissionNote:
      "Your browser will request microphone permission before recording starts.",
    channelSummary: 'Transcript segments will be labeled "You".',
    requiresTabAudio: false,
  },
  tab: {
    label: "Meeting Tab",
    modeBadge: "Deepgram streaming (16 kHz tab audio)",
    permissionNote:
      'In the Chrome or Edge share dialog, switch to the "Chrome Tab" / "Edge Tab" view, select your meeting tab, and enable "Share tab audio" (or "Also share tab audio").',
    channelSummary: 'Transcript segments will be labeled "Others".',
    requiresTabAudio: true,
  },
  microphone_and_tab: {
    label: "Microphone + Meeting Tab",
    modeBadge: "Deepgram streaming (16 kHz 2-channel)",
    permissionNote:
      'First grant microphone permission, then pick your meeting tab in the browser dialog with "Share tab audio" (or "Also share tab audio") enabled.',
    channelSummary:
      'Channel 0 (microphone) is labeled "You" and Channel 1 (meeting tab) is labeled "Others".',
    requiresTabAudio: true,
  },
};

function getStatusBadge(status: RecorderStatus): {
  label: string;
  variant: "neutral" | "accent" | "warning" | "danger";
} {
  switch (status) {
    case "requesting_permission":
      return { label: "Requesting permission", variant: "warning" };
    case "connecting":
      return { label: "Connecting", variant: "accent" };
    case "recording":
      return { label: "Recording", variant: "danger" };
    case "stopping":
      return { label: "Stopping", variant: "warning" };
    case "stopped":
      return { label: "Stopped", variant: "neutral" };
    case "error":
      return { label: "Attention needed", variant: "danger" };
    default:
      return { label: "Idle", variant: "neutral" };
  }
}

export function RecorderWorkspace() {
  const [selectedSource, setSelectedSource] =
    useState<RecordingSourceType>("microphone");
  const [highlightedTimestampMs, setHighlightedTimestampMs] = useState<
    number | null
  >(null);
  const [jumpRequestKey, setJumpRequestKey] = useState(0);
  const [shareCopyMessage, setShareCopyMessage] = useState<string | null>(null);

  const {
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
  } = useRecorderSession();

  const {
    status: notesStatus,
    notes,
    meta: notesMeta,
    shareUrl,
    error: notesError,
    generateNotes,
    retry: retryNotes,
    reset: resetNotes,
  } = useNotesGenerator();

  const sessionCounterRef = useRef(0);
  const triggeredSessionRef = useRef(0);

  useEffect(() => {
    if (
      status === "stopped" &&
      sessionCounterRef.current > triggeredSessionRef.current
    ) {
      triggeredSessionRef.current = sessionCounterRef.current;
      void generateNotes({
        meetingId,
        sourceType: selectedSource,
        durationSeconds: elapsedSeconds,
        transcript: finalSegments,
      });
    }
  }, [
    status,
    meetingId,
    selectedSource,
    elapsedSeconds,
    finalSegments,
    generateNotes,
  ]);

  const handleStartRecording = () => {
    sessionCounterRef.current += 1;
    setHighlightedTimestampMs(null);
    setShareCopyMessage(null);
    resetNotes();
    void startRecording(selectedSource);
  };

  const handleCopyShareLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopyMessage("Share link copied.");
    } catch {
      setShareCopyMessage("Clipboard access was blocked by the browser.");
    }
  };

  const handleJumpToTimestamp = (timestampMs: number) => {
    setHighlightedTimestampMs(timestampMs);
    setJumpRequestKey((prev) => prev + 1);
  };

  const guidance = SOURCE_GUIDANCE[selectedSource];
  const isBusy =
    status === "requesting_permission" ||
    status === "connecting" ||
    status === "recording" ||
    status === "stopping";
  const isActiveRecording = status === "recording";
  const statusBadge = getStatusBadge(status);

  const canGenerateFromPreservedTranscript =
    status === "error" &&
    persistenceError === null &&
    pendingTranscriptCount === 0 &&
    finalSegments.some((seg) => seg.isFinal && seg.text.trim().length > 0) &&
    notesStatus === "idle";

  return (
    <div className="space-y-7">
      <section aria-labelledby="source-heading" className="space-y-5">
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
              Meeting workspace
            </p>
            <h1
              id="source-heading"
              className="mt-2 text-3xl font-semibold tracking-[-0.035em] text-slate-950 sm:text-[2.15rem]"
            >
              Capture the conversation.
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">
              Choose what to record. Aftercall transcribes the session and turns
              the conversation into structured notes when you stop.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-blue-700 ring-1 ring-slate-200">1</span>
            Select a source
            <span aria-hidden="true" className="mx-1 h-px w-5 bg-slate-300" />
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-white text-blue-700 ring-1 ring-slate-200">2</span>
            Start recording
          </div>
        </div>

        <SourceSelector
          value={selectedSource}
          onChange={setSelectedSource}
          disabled={isBusy}
        />
      </section>

      <section aria-label="Permissions and privacy notice" className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <Alert variant={guidance.requiresTabAudio ? "info" : "neutral"}>
          <div className="flex items-start gap-3">
            <Info
              className="mt-0.5 h-4 w-4 shrink-0 text-blue-700"
              aria-hidden="true"
            />
            <div className="space-y-1.5">
              <p className="font-medium text-neutral-900">
                Before you record ({guidance.label})
              </p>
              <p className="text-neutral-700">{guidance.permissionNote}</p>
              <p className="text-xs text-neutral-600">{guidance.channelSummary}</p>
              {guidance.requiresTabAudio ? (
                <p className="flex items-center gap-1.5 pt-0.5 text-xs font-medium text-blue-900">
                  <Headphones className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  Tip: Use headphones during tab capture so remote audio does not
                  bleed into your microphone.
                </p>
              ) : null}
            </div>
          </div>
        </Alert>

        <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-4 text-xs leading-relaxed text-slate-600">
          <ShieldCheck
              className="mt-0.5 h-4 w-4 shrink-0 text-blue-700"
            aria-hidden="true"
          />
          <p>
            <span className="font-semibold text-slate-800">
              Consent &amp; privacy:
            </span>{" "}
            Inform meeting participants and obtain their consent before
            recording. Audio is streamed to Deepgram for live transcription and
            finalized text is summarized by Gemini; raw audio is not stored.
          </p>
        </div>
      </section>

      {persistenceError ? (
        <Alert variant="warning" role="status">
          <div className="space-y-1">
            <p className="font-medium text-amber-950">
              Transcript save delayed
            </p>
            <p className="text-sm text-amber-900">{persistenceError}</p>
          </div>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="warning" role="alert">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-800"
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="font-medium text-amber-950">Recording error</p>
                <p className="text-sm text-amber-900">{error.message}</p>
              </div>
            </div>
            {canGenerateFromPreservedTranscript ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="shrink-0"
                onClick={() => {
                  triggeredSessionRef.current = sessionCounterRef.current;
                  void generateNotes({
                    meetingId,
                    sourceType: selectedSource,
                    durationSeconds: elapsedSeconds,
                    transcript: finalSegments,
                  });
                }}
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Generate notes
              </Button>
            ) : null}
            {persistenceError && meetingId ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="shrink-0"
                onClick={() => void stopRecording()}
              >
                Retry transcript save
              </Button>
            ) : null}
          </div>
        </Alert>
      ) : null}

      {shareUrl ? (
        <Alert variant="neutral">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="space-y-1">
              <p className="font-medium text-neutral-900">Notes saved and ready to share</p>
              <p className="text-sm text-neutral-700">
                Anyone with this link can view the meeting metadata and notes.
              </p>
              {shareCopyMessage ? (
                <p className="text-xs text-neutral-600" role="status">
                  {shareCopyMessage}
                </p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {meetingId ? (
                <Link
                  href={`/meeting/${meetingId}`}
                  className="inline-flex h-9 items-center rounded-md bg-slate-900 px-3 text-sm font-semibold text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  View saved meeting
                </Link>
              ) : null}
              <a
                href={shareUrl}
                className="inline-flex h-9 items-center rounded-md border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-800 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                Open share page
              </a>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleCopyShareLink()}
              >
                Copy share link
              </Button>
            </div>
          </div>
        </Alert>
      ) : null}

      <Card id="recording-controls" className="overflow-hidden rounded-2xl border-slate-200 shadow-sm shadow-slate-900/[0.03]">
        <CardHeader className="flex flex-col gap-5 border-b border-slate-100 bg-white px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle className="text-lg">Recording controls</CardTitle>
              <Badge variant={statusBadge.variant} aria-live="polite">
                {isActiveRecording ? (
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 rounded-full bg-red-600 motion-safe:animate-pulse"
                  />
                ) : null}
                {statusBadge.label}
              </Badge>
            </div>
            <CardDescription className="text-slate-600">
              Ready to capture with <span className="font-semibold text-slate-800">{guidance.label}</span> · {guidance.modeBadge}
            </CardDescription>
          </div>

          <div className="flex items-center justify-between gap-4 sm:justify-end">
            <div className="min-w-[78px] rounded-lg bg-slate-50 px-3 py-2 text-right ring-1 ring-slate-200/80">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-500">
                Duration
              </p>
              <p
                aria-label="Elapsed recording time"
                className="font-mono text-lg font-semibold tabular-nums text-slate-900"
              >
                {formatElapsedTime(elapsedSeconds)}
              </p>
            </div>

            {isActiveRecording ||
            status === "connecting" ||
            status === "stopping" ? (
              <Button
                type="button"
                variant="destructive"
                size="lg"
                disabled={status === "stopping"}
                onClick={() => void stopRecording()}
              >
                <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                {status === "stopping" ? "Stopping..." : "Stop recording"}
              </Button>
            ) : (
              <Button
                type="button"
                size="lg"
                disabled={
                  status === "requesting_permission" ||
                  persistenceError !== null
                }
                onClick={handleStartRecording}
              >
                <Mic className="h-4 w-4" aria-hidden="true" />
                {status === "requesting_permission"
                  ? "Requesting permission..."
                  : persistenceError
                    ? "Save previous meeting first"
                    : error
                      ? "Retry recording"
                    : "Start recording"}
              </Button>
            )}
          </div>
        </CardHeader>

        <CardContent className="space-y-4 bg-white px-4 pb-5 pt-5 sm:px-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">
                Live transcript
              </h3>
              <span className="text-xs text-slate-500">
                {finalSegments.length > 0
                  ? `${finalSegments.length} finalized ${finalSegments.length === 1 ? "segment" : "segments"}`
                  : "Timestamps & channel labels"}
              </span>
            </div>

            <TranscriptView
              status={status}
              selectedSource={selectedSource}
              finalSegments={finalSegments}
              interimBySpeaker={interimBySpeaker}
              utteranceBreakAfterIds={utteranceBreakAfterIds}
              highlightedTimestampMs={highlightedTimestampMs}
              jumpRequestKey={jumpRequestKey}
            />
          </div>
        </CardContent>
      </Card>

      <MeetingNotesView
        status={notesStatus}
        notes={notes}
        meta={notesMeta}
        error={notesError}
        onRetry={() => void retryNotes()}
        onJumpToTimestamp={handleJumpToTimestamp}
      />
    </div>
  );
}
