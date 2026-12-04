"use client";

import { useState } from "react";
import { Copy, ExternalLink, RotateCcw } from "lucide-react";
import { MeetingNotesView } from "@/components/notes/MeetingNotesView";
import { formatElapsedTime } from "@/components/recorder/TranscriptView";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useNotesGenerator } from "@/hooks/useNotesGenerator";
import type { MeetingDetails } from "@/lib/db/meetings";

const SOURCE_LABELS = {
  microphone: "Microphone",
  tab: "Meeting Tab",
  microphone_and_tab: "Microphone + Meeting Tab",
  sample: "Sample",
} as const;

function formatTimestamp(timestamp: number): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(timestamp));
}

export function SavedMeetingView({
  meeting,
  publicAppUrl,
}: {
  meeting: MeetingDetails;
  publicAppUrl: string;
}) {
  const [highlightedIndex, setHighlightedIndex] = useState<number | null>(null);
  const [shareCopyMessage, setShareCopyMessage] = useState<string | null>(null);
  const {
    status: generatedStatus,
    notes: generatedNotes,
    meta,
    error,
    generateNotes,
    retry,
  } = useNotesGenerator();

  const notes = generatedNotes ?? meeting.notes;
  const notesStatus = notes
    ? "success"
    : generatedStatus !== "idle"
      ? generatedStatus
      : "idle";

  const jumpToTimestamp = (timestampMs: number) => {
    if (meeting.transcript.length === 0) return;
    let nearestIndex = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;
    meeting.transcript.forEach((segment, index) => {
      const distance = Math.abs(segment.startMs - timestampMs);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = index;
      }
    });
    setHighlightedIndex(nearestIndex);
    document
      .getElementById(`meeting-segment-${nearestIndex}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  const retryGeneration = () => {
    void generateNotes({
      meetingId: meeting.id,
      sourceType: meeting.sourceType,
      durationSeconds: meeting.durationSeconds,
      transcript: meeting.transcript,
    });
  };

  const shareUrl = meeting.shareSlug
    ? `${publicAppUrl.replace(/\/$/, "")}/n/${meeting.shareSlug}`
    : null;

  const copyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setShareCopyMessage("Share link copied.");
    } catch {
      setShareCopyMessage("Could not copy the link. Copy the URL above instead.");
    }
  };

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-neutral-950">
            {meeting.title || "Meeting notes & transcript"}
          </h1>
          <Badge variant={meeting.status === "completed" ? "accent" : "neutral"}>
            {meeting.status === "notes_pending"
              ? "Notes need retry"
              : meeting.status === "finalizing"
                ? "Finalizing"
                : meeting.status === "recording"
                  ? "Recording not finalized"
                  : "Completed"}
          </Badge>
        </div>
        <p className="text-sm text-neutral-600">
          {SOURCE_LABELS[meeting.sourceType]} · {formatTimestamp(Date.parse(meeting.createdAt))}
          {meeting.durationSeconds !== null
            ? ` · ${formatElapsedTime(meeting.durationSeconds)}`
            : ""}
        </p>
      </section>

      {meeting.status === "completed" && shareUrl ? (
        <section
          aria-labelledby="share-notes-title"
          className="space-y-3 rounded-lg border border-neutral-200 bg-white p-4 sm:p-5"
        >
          <div className="space-y-1">
            <h2 id="share-notes-title" className="text-base font-semibold text-neutral-950">
              Share notes
            </h2>
            <p className="text-sm text-neutral-600">
              Anyone with this link can view the meeting metadata and notes.
            </p>
          </div>
          <label htmlFor="share-notes-url" className="sr-only">
            Public notes URL
          </label>
          <input
            id="share-notes-url"
            readOnly
            value={shareUrl}
            onFocus={(event) => event.currentTarget.select()}
            className="h-10 w-full rounded-md border border-neutral-300 bg-neutral-50 px-3 text-sm text-neutral-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" onClick={() => void copyShareUrl()}>
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copy link
            </Button>
            <a
              href={shareUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-md border border-neutral-300 bg-white px-3 text-sm font-medium text-neutral-800 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              Open public page
            </a>
          </div>
          {shareCopyMessage ? (
            <p className="text-sm text-neutral-600" role="status" aria-live="polite">
              {shareCopyMessage}
            </p>
          ) : null}
        </section>
      ) : null}

      <Alert variant="warning">
        <p className="font-medium text-amber-950">Link access</p>
        <p className="mt-1 text-sm text-amber-900">
          Anyone who has this unguessable meeting URL can view these details and
          the full transcript. This page does not require sign-in.
        </p>
      </Alert>

      {meeting.status === "notes_pending" && notesStatus === "idle" ? (
        <Alert variant="warning">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-medium text-amber-950">Transcript saved</p>
              <p className="mt-1 text-sm text-amber-900">
                Notes generation did not finish. The transcript is preserved and
                you can retry notes generation.
              </p>
            </div>
            <Button type="button" variant="secondary" onClick={retryGeneration}>
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Retry notes
            </Button>
          </div>
        </Alert>
      ) : null}

      {meeting.status === "finalizing" ? (
        <Alert variant="neutral">
          The transcript is saved. Meeting finalization has not completed yet.
        </Alert>
      ) : null}
      {meeting.status === "recording" ? (
        <Alert variant="warning">
          This meeting record was not finalized. Its saved transcript is shown
          below; notes and sharing are not available yet.
        </Alert>
      ) : null}

      {notesStatus !== "idle" || notes ? (
        <MeetingNotesView
          status={notesStatus}
          notes={notes}
          meta={meta}
          error={error}
          onRetry={() => void retry()}
          onJumpToTimestamp={jumpToTimestamp}
        />
      ) : null}

      <section className="space-y-3" aria-labelledby="saved-transcript-title">
        <div className="flex items-baseline justify-between gap-3">
          <h2
            id="saved-transcript-title"
            className="text-base font-semibold text-neutral-950"
          >
            Finalized transcript
          </h2>
          <span className="text-xs text-neutral-500">
            {meeting.transcript.length} {meeting.transcript.length === 1 ? "segment" : "segments"}
          </span>
        </div>
        {meeting.transcript.length === 0 ? (
          <p className="rounded-lg border border-neutral-200 bg-white px-4 py-5 text-sm text-neutral-500">
            No finalized transcript segments were saved.
          </p>
        ) : (
          <ol className="divide-y divide-neutral-100 rounded-lg border border-neutral-200 bg-white">
            {meeting.transcript.map((segment, index) => (
              <li
                id={`meeting-segment-${index}`}
                key={segment.id}
                className={`grid gap-2 px-4 py-3 sm:grid-cols-[4.5rem_5rem_1fr] ${highlightedIndex === index ? "bg-blue-50" : ""}`}
              >
                <span className="font-mono text-xs tabular-nums text-neutral-500">
                  {formatElapsedTime(Math.floor(segment.startMs / 1000))}
                </span>
                <span className="text-xs font-medium text-neutral-700">
                  {segment.speaker}
                </span>
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-neutral-800">
                  {segment.text}
                </p>
              </li>
            ))}
          </ol>
        )}
      </section>
    </main>
  );
}
