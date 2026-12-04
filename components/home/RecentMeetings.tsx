"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, CalendarDays, Clock3, FileClock } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  forgetMeetings,
  getRecentMeetingIds,
  RECENT_MEETINGS_CHANGED_EVENT,
} from "@/lib/recent-meetings";
import type { MeetingStatus, SourceType } from "@/lib/validation/meeting";

type RecentMeeting = {
  id: string;
  title: string | null;
  sourceType: SourceType;
  status: MeetingStatus;
  durationSeconds: number | null;
  createdAt: string;
};

type MeetingResponse = Omit<RecentMeeting, "id">;

type LoadResult =
  | { kind: "meeting"; meeting: RecentMeeting }
  | { kind: "missing"; id: string }
  | { kind: "unavailable" };

const STATUS_LABELS: Record<MeetingStatus, string> = {
  recording: "In progress",
  finalizing: "Finalizing",
  completed: "Completed",
  notes_pending: "Notes need retry",
};

const SOURCE_LABELS: Record<SourceType, string> = {
  microphone: "Microphone",
  tab: "Meeting tab",
  microphone_and_tab: "Mic + tab",
  sample: "Sample",
};

function isMeetingResponse(value: unknown): value is MeetingResponse {
  if (!value || typeof value !== "object") return false;
  const data = value as Record<string, unknown>;
  return (
    (typeof data.title === "string" || data.title === null) &&
    typeof data.sourceType === "string" &&
    Object.hasOwn(SOURCE_LABELS, data.sourceType) &&
    typeof data.status === "string" &&
    Object.hasOwn(STATUS_LABELS, data.status) &&
    (typeof data.durationSeconds === "number" || data.durationSeconds === null) &&
    typeof data.createdAt === "string" &&
    Number.isFinite(Date.parse(data.createdAt))
  );
}

function formatDate(date: string) {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

function formatDuration(seconds: number | null) {
  if (seconds === null) return "Duration unavailable";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes}:${String(remainingSeconds).padStart(2, "0")}`;
}

export function RecentMeetings() {
  const [meetings, setMeetings] = useState<RecentMeeting[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [unavailableCount, setUnavailableCount] = useState(0);

  const loadMeetings = useCallback(async () => {
    setIsLoading(true);
    const ids = getRecentMeetingIds();
    if (ids.length === 0) {
      setMeetings([]);
      setUnavailableCount(0);
      setIsLoading(false);
      return;
    }

    const results = await Promise.all(
      ids.map(async (id): Promise<LoadResult> => {
        try {
          const response = await fetch(`/api/meetings/${id}`, {
            cache: "no-store",
          });
          if (response.status === 404) return { kind: "missing", id };
          if (!response.ok) return { kind: "unavailable" };

          const body: unknown = await response.json();
          if (!isMeetingResponse(body)) return { kind: "unavailable" };
          return {
            kind: "meeting",
            meeting: {
              id,
              title: body.title,
              sourceType: body.sourceType as SourceType,
              status: body.status as MeetingStatus,
              durationSeconds: body.durationSeconds,
              createdAt: body.createdAt,
            },
          };
        } catch {
          return { kind: "unavailable" };
        }
      }),
    );

    const missingIds = results.flatMap((result) =>
      result.kind === "missing" ? [result.id] : [],
    );
    forgetMeetings(missingIds);

    const loadedMeetings = results.flatMap((result) =>
      result.kind === "meeting" ? [result.meeting] : [],
    );
    loadedMeetings.sort(
      (left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt),
    );
    setMeetings(loadedMeetings);
    setUnavailableCount(
      results.filter((result) => result.kind === "unavailable").length,
    );
    setIsLoading(false);
  }, []);

  useEffect(() => {
    let isMounted = true;
    void Promise.resolve().then(() => {
      if (isMounted) void loadMeetings();
    });
    const handleStorageChange = (event: StorageEvent) => {
      if (event.key === null || event.key === "aftercall.recent-meeting-ids.v1") {
        void loadMeetings();
      }
    };
    window.addEventListener(RECENT_MEETINGS_CHANGED_EVENT, loadMeetings);
    window.addEventListener("storage", handleStorageChange);
    return () => {
      isMounted = false;
      window.removeEventListener(RECENT_MEETINGS_CHANGED_EVENT, loadMeetings);
      window.removeEventListener("storage", handleStorageChange);
    };
  }, [loadMeetings]);

  return (
    <section id="recent-meetings" aria-labelledby="recent-meetings-title" className="scroll-mt-24">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-blue-700">
            Your workspace
          </p>
          <h2 id="recent-meetings-title" className="mt-1 text-xl font-semibold tracking-tight text-slate-950">
            Recent meetings
          </h2>
        </div>
        <span className="text-xs text-slate-500">Stored in this browser</span>
      </div>

      {isLoading ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-7 text-sm text-slate-500" role="status">
          Loading recent meetings…
        </div>
      ) : meetings.length === 0 && unavailableCount === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 sm:px-7">
          <div className="flex items-start gap-4">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
              <FileClock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-semibold text-slate-900">No recent meetings yet</h3>
              <p className="mt-1 max-w-xl text-sm leading-relaxed text-slate-600">
                Meetings you record or open on this browser will show up here. This list stays on this device and does not sync across browsers.
              </p>
              <Link href="/record" className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 hover:text-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600">
                Start a recording <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      ) : (
        <>
          {unavailableCount > 0 ? (
            <Alert variant="warning" className="mb-3">
              {unavailableCount === 1
                ? "One recent meeting could not be loaded. It will stay in this browser so you can retry later."
                : `${unavailableCount} recent meetings could not be loaded. They will stay in this browser so you can retry later.`}
            </Alert>
          ) : null}
          <ul className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white">
            {meetings.map((meeting) => (
              <li key={meeting.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate font-semibold text-slate-900">
                      {meeting.title?.trim() || "Meeting notes & transcript"}
                    </h3>
                    <Badge variant={meeting.status === "completed" ? "accent" : meeting.status === "notes_pending" ? "warning" : "neutral"}>
                      {STATUS_LABELS[meeting.status]}
                    </Badge>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />{formatDate(meeting.createdAt)}</span>
                    <span className="inline-flex items-center gap-1.5"><Clock3 className="h-3.5 w-3.5" aria-hidden="true" />{formatDuration(meeting.durationSeconds)}</span>
                    <span>{SOURCE_LABELS[meeting.sourceType]}</span>
                  </div>
                </div>
                <Link href={`/meeting/${meeting.id}`} className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2">
                  Open meeting <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
