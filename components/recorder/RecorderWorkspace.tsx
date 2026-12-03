"use client";

import { useState } from "react";
import {
  Headphones,
  Info,
  Mic,
  Radio,
  ShieldCheck,
} from "lucide-react";
import { SourceSelector } from "@/components/recorder/SourceSelector";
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
import type { RecordingSourceType } from "@/lib/validation/meeting";

const SOURCE_GUIDANCE: Record<
  RecordingSourceType,
  {
    label: string;
    permissionNote: string;
    channelSummary: string;
    requiresTabAudio: boolean;
  }
> = {
  microphone: {
    label: "Microphone",
    permissionNote:
      "Your browser will request microphone permission before recording starts.",
    channelSummary: 'Transcript segments will be labeled "You".',
    requiresTabAudio: false,
  },
  tab: {
    label: "Meeting Tab",
    permissionNote:
      'When the browser picker opens, choose your meeting tab and check "Share tab audio" (or "Also share tab audio").',
    channelSummary: 'Transcript segments will be labeled "Others".',
    requiresTabAudio: true,
  },
  microphone_and_tab: {
    label: "Microphone + Meeting Tab",
    permissionNote:
      'Grant microphone access, then select your meeting tab and check "Share tab audio" in the browser picker.',
    channelSummary:
      'Microphone audio is labeled "You" and tab audio is labeled "Others" on separate channels.',
    requiresTabAudio: true,
  },
};

export function RecorderWorkspace() {
  const [selectedSource, setSelectedSource] =
    useState<RecordingSourceType>("microphone_and_tab");

  const guidance = SOURCE_GUIDANCE[selectedSource];

  return (
    <div className="space-y-6">
      <section aria-labelledby="source-heading" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h1
              id="source-heading"
              className="text-xl font-semibold tracking-tight text-neutral-950"
            >
              New meeting recording
            </h1>
            <p className="mt-1 text-sm text-neutral-600">
              Choose an audio source, confirm participant consent, and capture a
              live transcript.
            </p>
          </div>
          <Badge variant="neutral">
            <Radio className="h-3.5 w-3.5 text-neutral-500" aria-hidden="true" />
            Mode: Deepgram streaming (pending Milestone 2)
          </Badge>
        </div>

        <SourceSelector value={selectedSource} onChange={setSelectedSource} />
      </section>

      <section aria-label="Permissions and privacy notice" className="space-y-3">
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

        <div className="flex items-start gap-2.5 rounded-lg border border-neutral-200 bg-white px-4 py-3 text-xs leading-relaxed text-neutral-600">
          <ShieldCheck
            className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500"
            aria-hidden="true"
          />
          <p>
            <span className="font-medium text-neutral-800">
              Consent &amp; privacy:
            </span>{" "}
            Inform meeting participants and obtain their consent before
            recording. Audio is streamed to the configured speech-to-text
            provider for live transcription; raw audio is not stored.
          </p>
        </div>
      </section>

      <Card>
        <CardHeader className="flex flex-col gap-4 border-b border-neutral-100 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <CardTitle>Recording session</CardTitle>
              <Badge variant="neutral">Idle</Badge>
            </div>
            <CardDescription>
              Selected source: <span className="font-medium text-neutral-800">{guidance.label}</span>
            </CardDescription>
          </div>

          <div className="flex items-center gap-4">
            <div className="text-right">
              <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
                Elapsed
              </p>
              <p
                aria-label="Elapsed recording time"
                className="font-mono text-lg font-semibold tabular-nums text-neutral-900"
              >
                00:00
              </p>
            </div>
            <Button
              type="button"
              size="lg"
              disabled
              aria-describedby="milestone-1-capture-note"
            >
              <Mic className="h-4 w-4" aria-hidden="true" />
              Start recording
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 pt-5">
          <p
            id="milestone-1-capture-note"
            className="rounded-md border border-neutral-200 bg-neutral-50 px-3 py-2 text-xs text-neutral-600"
          >
            Milestone 1 foundation only: audio capture, live transcription, and
            notes generation are intentionally inactive until Milestones 2–4.
          </p>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-medium text-neutral-900">
                Live transcript
              </h3>
              <span className="text-xs text-neutral-500">
                Timestamps &amp; channel labels
              </span>
            </div>

            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-lg border border-dashed border-neutral-200 bg-neutral-50/60 px-6 py-10 text-center">
              <p className="text-sm font-medium text-neutral-700">
                No transcript segments yet
              </p>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-neutral-500">
                Live timestamped segments will appear here once audio capture and
                streaming transcription are connected in Milestones 2 and 3.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
