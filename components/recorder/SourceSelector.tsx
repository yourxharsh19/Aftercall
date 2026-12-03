"use client";

import { AppWindow, AudioLines, Mic } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import type { RecordingSourceType } from "@/lib/validation/meeting";

type SourceOption = {
  id: RecordingSourceType;
  title: string;
  subtitle: string;
  detail: string;
  channels: string;
};

const SOURCE_OPTIONS: SourceOption[] = [
  {
    id: "microphone",
    title: "Microphone",
    subtitle: "Record your voice",
    detail: "Uses your local microphone. Requires browser microphone permission.",
    channels: 'Channel label: "You"',
  },
  {
    id: "tab",
    title: "Meeting Tab",
    subtitle: "Capture audio from a browser tab",
    detail:
      'Requires selecting a tab and checking "Share tab audio" in the browser picker.',
    channels: 'Channel label: "Others"',
  },
  {
    id: "microphone_and_tab",
    title: "Microphone + Meeting Tab",
    subtitle: "Record your voice and a browser tab together",
    detail:
      "Captures mic and tab audio on separate channels. Use headphones to avoid echo.",
    channels: 'Channels: "You" + "Others"',
  },
];

function SourceIcon({
  source,
  selected,
}: {
  source: RecordingSourceType;
  selected: boolean;
}) {
  const iconClass = cn(
    "h-4 w-4 shrink-0",
    selected ? "text-blue-700" : "text-neutral-600",
  );

  if (source === "microphone") {
    return <Mic className={iconClass} aria-hidden="true" />;
  }
  if (source === "tab") {
    return <AppWindow className={iconClass} aria-hidden="true" />;
  }
  return <AudioLines className={iconClass} aria-hidden="true" />;
}

interface SourceSelectorProps {
  value: RecordingSourceType;
  onChange: (source: RecordingSourceType) => void;
  disabled?: boolean;
}

export function SourceSelector({
  value,
  onChange,
  disabled = false,
}: SourceSelectorProps) {
  return (
    <div
      role="radiogroup"
      aria-label="Audio source"
      className="grid gap-3 sm:grid-cols-3"
    >
      {SOURCE_OPTIONS.map((option) => {
        const selected = value === option.id;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={() => onChange(option.id)}
            className={cn(
              "flex flex-col justify-between rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60",
              selected
                ? "border-blue-700 bg-blue-50/40 shadow-xs"
                : "border-neutral-200 bg-white hover:border-neutral-300 hover:bg-neutral-50/70",
            )}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-neutral-900">
                  <SourceIcon source={option.id} selected={selected} />
                  {option.title}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-4 w-4 shrink-0 rounded-full border",
                    selected
                      ? "border-[5px] border-blue-700 bg-white"
                      : "border-neutral-300 bg-white",
                  )}
                />
              </div>
              <p className="mt-1.5 text-sm font-medium text-neutral-700">
                {option.subtitle}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-neutral-600">
                {option.detail}
              </p>
            </div>
            <p className="mt-3 border-t border-neutral-100 pt-2 text-[11px] font-medium text-neutral-500">
              {option.channels}
            </p>
          </button>
        );
      })}
    </div>
  );
}
