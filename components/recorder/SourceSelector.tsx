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
      className="grid gap-3 md:grid-cols-3"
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
              "group flex min-h-[154px] flex-col justify-between rounded-xl border p-4 text-left transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:p-5",
              selected
                ? "border-blue-700 bg-blue-50/60 shadow-sm shadow-blue-950/[0.04] ring-1 ring-blue-700/10"
                : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/80",
            )}
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-2.5 text-sm font-semibold text-slate-950">
                  <SourceIcon source={option.id} selected={selected} />
                  {option.title}
                </span>
                <span
                  aria-hidden="true"
                  className={cn(
                    "h-4 w-4 shrink-0 rounded-full border",
                    selected
                      ? "border-[5px] border-blue-700 bg-white"
                      : "border-slate-300 bg-white group-hover:border-slate-400",
                  )}
                />
              </div>
              <p className="mt-2 text-sm font-medium text-slate-700">
                {option.subtitle}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                {option.detail}
              </p>
            </div>
            <p className="mt-4 border-t border-slate-100 pt-2.5 text-[11px] font-medium text-slate-500">
              {option.channels}
            </p>
          </button>
        );
      })}
    </div>
  );
}
