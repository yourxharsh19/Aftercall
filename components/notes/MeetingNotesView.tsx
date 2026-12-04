"use client";

import { useState } from "react";
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { formatElapsedTime } from "@/components/recorder/TranscriptView";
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
import type { NotesMeta, NotesStatus } from "@/hooks/useNotesGenerator";
import type { MeetingNotes } from "@/lib/validation/meeting";

function formatMs(ms: number): string {
  return formatElapsedTime(Math.floor(ms / 1000));
}

export function formatMeetingNotesAsMarkdown(notes: MeetingNotes): string {
  const lines: string[] = [];

  lines.push("# Meeting Notes", "");
  lines.push("## Summary", "", notes.summary, "");

  lines.push("## Key Points", "");
  if (notes.keyPoints.length === 0) {
    lines.push("- None noted.");
  } else {
    notes.keyPoints.forEach((point) => lines.push(`- ${point}`));
  }
  lines.push("");

  lines.push("## Decisions", "");
  if (notes.decisions.length === 0) {
    lines.push("- No decisions recorded.");
  } else {
    notes.decisions.forEach((decision) => lines.push(`- ${decision}`));
  }
  lines.push("");

  lines.push("## Action Items", "");
  if (notes.actionItems.length === 0) {
    lines.push("- No action items identified.");
  } else {
    notes.actionItems.forEach((item) => {
      const owner = item.owner ?? "Unassigned";
      const due = item.dueDate ?? "No due date specified";
      const ts =
        item.sourceTimestamp !== null ? ` [${formatMs(item.sourceTimestamp)}]` : "";
      lines.push(`- [ ] ${item.task} (Owner: ${owner} | Due: ${due})${ts}`);
    });
  }
  lines.push("");

  lines.push("## Key Moments", "");
  if (notes.keyMoments.length === 0) {
    lines.push("- No key moments highlighted.");
  } else {
    notes.keyMoments.forEach((moment) => {
      const ts =
        moment.timestamp !== null ? `[${formatMs(moment.timestamp)}] ` : "";
      const speaker = moment.speaker ? `(${moment.speaker}) ` : "";
      lines.push(`- ${ts}${speaker}${moment.label}`);
    });
  }
  lines.push("");

  lines.push("## Open Questions", "");
  if (notes.openQuestions.length === 0) {
    lines.push("- No open questions identified.");
  } else {
    notes.openQuestions.forEach((question) => lines.push(`- ${question}`));
  }

  return lines.join("\n");
}

interface MeetingNotesViewProps {
  status: NotesStatus;
  notes: MeetingNotes | null;
  meta: NotesMeta | null;
  error: string | null;
  onRetry?: () => void;
  onJumpToTimestamp?: (timestampMs: number) => void;
}

export function MeetingNotesView({
  status,
  notes,
  meta,
  error,
  onRetry,
  onJumpToTimestamp,
}: MeetingNotesViewProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  if (status === "idle") {
    return null;
  }

  const handleCopyMarkdown = async () => {
    if (!notes) return;
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(formatMeetingNotesAsMarkdown(notes));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopyError("Clipboard access was blocked by the browser.");
    }
  };

  if (status === "generating") {
    return (
      <Card aria-live="polite">
        <CardHeader>
          <div className="flex items-center gap-2.5">
            <Loader2
              className="h-4 w-4 text-blue-700 motion-safe:animate-spin"
              aria-hidden="true"
            />
            <CardTitle>Generating meeting notes</CardTitle>
          </div>
          <CardDescription>
            Analyzing finalized transcript segments with Gemini while preserving
            your transcript above.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (status === "empty") {
    return (
      <Alert variant="neutral">
        <p className="font-medium text-neutral-900">No notes generated</p>
        <p className="mt-1 text-neutral-600">
          No finalized speech was captured during this recording, so AI notes
          were not generated.
        </p>
      </Alert>
    );
  }

  if (status === "error") {
    return (
      <Alert variant="warning" role="alert">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-amber-800"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="font-medium text-amber-950">
                Could not generate meeting notes
              </p>
              <p className="text-sm text-amber-900">
                {error ??
                  "Notes generation failed. Your transcript is preserved above."}
              </p>
            </div>
          </div>

          {onRetry ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onRetry}
              className="shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry notes
            </Button>
          ) : null}
        </div>
      </Alert>
    );
  }

  if (!notes) {
    return null;
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 border-b border-neutral-100 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Sparkles className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <CardTitle>Meeting notes</CardTitle>
            {meta?.chunked ? (
              <Badge variant="neutral">
                Synthesized from {meta.chunkCount} chunks
              </Badge>
            ) : null}
          </div>
          <CardDescription>
            {meta
              ? `Grounded in ${meta.segmentCount} finalized transcript ${meta.segmentCount === 1 ? "segment" : "segments"}.`
              : "Structured notes generated from this meeting."}
          </CardDescription>
        </div>

        <div className="flex flex-col items-start gap-1 sm:items-end">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => void handleCopyMarkdown()}
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                Copied Markdown
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Copy as Markdown
              </>
            )}
          </Button>
          {copyError ? (
            <span className="text-xs text-amber-800">{copyError}</span>
          ) : null}
        </div>
      </CardHeader>

      <CardContent className="space-y-6 pt-5">
        <section aria-labelledby="notes-summary-heading" className="space-y-2">
          <h3
            id="notes-summary-heading"
            className="text-sm font-semibold text-neutral-900"
          >
            Summary
          </h3>
          <p className="text-sm leading-relaxed text-neutral-800">
            {notes.summary}
          </p>
        </section>

        <section
          aria-labelledby="notes-keypoints-heading"
          className="space-y-2 border-t border-neutral-100 pt-5"
        >
          <h3
            id="notes-keypoints-heading"
            className="text-sm font-semibold text-neutral-900"
          >
            Key points
          </h3>
          {notes.keyPoints.length === 0 ? (
            <p className="text-sm text-neutral-500">No key points extracted.</p>
          ) : (
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-neutral-800">
              {notes.keyPoints.map((point, index) => (
                <li key={`${index}-${point.slice(0, 24)}`}>{point}</li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="notes-decisions-heading"
          className="space-y-2 border-t border-neutral-100 pt-5"
        >
          <h3
            id="notes-decisions-heading"
            className="text-sm font-semibold text-neutral-900"
          >
            Decisions
          </h3>
          {notes.decisions.length === 0 ? (
            <p className="text-sm text-neutral-500">No decisions recorded.</p>
          ) : (
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-neutral-800">
              {notes.decisions.map((decision, index) => (
                <li key={`${index}-${decision.slice(0, 24)}`}>{decision}</li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="notes-actions-heading"
          className="space-y-2.5 border-t border-neutral-100 pt-5"
        >
          <h3
            id="notes-actions-heading"
            className="text-sm font-semibold text-neutral-900"
          >
            Action items
          </h3>
          {notes.actionItems.length === 0 ? (
            <p className="text-sm text-neutral-500">
              No action items identified.
            </p>
          ) : (
            <ul className="space-y-2.5">
              {notes.actionItems.map((item, index) => (
                <li
                  key={`${index}-${item.task.slice(0, 24)}`}
                  className="rounded-lg border border-neutral-200 bg-neutral-50/50 px-3.5 py-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <p className="text-sm font-medium text-neutral-900">
                      {item.task}
                    </p>
                    {item.sourceTimestamp !== null ? (
                      onJumpToTimestamp ? (
                        <button
                          type="button"
                          onClick={() =>
                            onJumpToTimestamp(item.sourceTimestamp as number)
                          }
                          className="rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs tabular-nums text-blue-800 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          title="Jump to matching transcript segment"
                        >
                          {formatMs(item.sourceTimestamp)}
                        </button>
                      ) : (
                        <span className="rounded border border-neutral-200 bg-neutral-100 px-2 py-0.5 font-mono text-xs tabular-nums text-neutral-600">
                          {formatMs(item.sourceTimestamp)}
                        </span>
                      )
                    ) : null}
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-600">
                    <span>
                      Owner:{" "}
                      <span className="font-medium text-neutral-800">
                        {item.owner ?? "Unassigned"}
                      </span>
                    </span>
                    <span>
                      Due:{" "}
                      <span className="font-medium text-neutral-800">
                        {item.dueDate ?? "No due date specified"}
                      </span>
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="notes-moments-heading"
          className="space-y-2.5 border-t border-neutral-100 pt-5"
        >
          <h3
            id="notes-moments-heading"
            className="text-sm font-semibold text-neutral-900"
          >
            Key moments
          </h3>
          {notes.keyMoments.length === 0 ? (
            <p className="text-sm text-neutral-500">
              No key moments extracted.
            </p>
          ) : (
            <ul className="space-y-2">
              {notes.keyMoments.map((moment, index) => (
                <li
                  key={`${index}-${moment.label.slice(0, 24)}`}
                  className="flex flex-wrap items-center gap-2.5 text-sm text-neutral-800"
                >
                  {moment.timestamp !== null ? (
                    onJumpToTimestamp ? (
                      <button
                        type="button"
                        onClick={() =>
                          onJumpToTimestamp(moment.timestamp as number)
                        }
                        className="shrink-0 rounded border border-blue-200 bg-blue-50 px-2 py-0.5 font-mono text-xs tabular-nums text-blue-800 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        title="Jump to transcript segment"
                      >
                        {formatMs(moment.timestamp)}
                      </button>
                    ) : (
                      <span className="shrink-0 rounded border border-neutral-200 bg-neutral-100 px-2 py-0.5 font-mono text-xs tabular-nums text-neutral-600">
                        {formatMs(moment.timestamp)}
                      </span>
                    )
                  ) : (
                    <span className="shrink-0 rounded border border-neutral-200 bg-neutral-100 px-2 py-0.5 font-mono text-xs text-neutral-500">
                      --:--
                    </span>
                  )}
                  {moment.speaker ? (
                    <Badge
                      variant={
                        moment.speaker === "You"
                          ? "accent"
                          : moment.speaker === "Others"
                            ? "neutral"
                            : "warning"
                      }
                      className="shrink-0"
                    >
                      {moment.speaker}
                    </Badge>
                  ) : null}
                  <span>{moment.label}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="notes-questions-heading"
          className="space-y-2 border-t border-neutral-100 pt-5"
        >
          <h3
            id="notes-questions-heading"
            className="text-sm font-semibold text-neutral-900"
          >
            Open questions
          </h3>
          {notes.openQuestions.length === 0 ? (
            <p className="text-sm text-neutral-500">
              No open questions identified.
            </p>
          ) : (
            <ul className="list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-neutral-800">
              {notes.openQuestions.map((question, index) => (
                <li key={`${index}-${question.slice(0, 24)}`}>{question}</li>
              ))}
            </ul>
          )}
        </section>
      </CardContent>
    </Card>
  );
}
