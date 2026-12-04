import { NextRequest } from "next/server";
import { getPublicAppUrl } from "@/lib/env";
import {
  getMeetingForFinalization,
  markMeetingNotesPending,
  saveMeetingNotesAndComplete,
} from "@/lib/db/meetings";
import {
  createSlidingWindowRateLimiter,
  getClientIpKey,
  isAllowedSameOrigin,
  noStoreJson,
} from "@/lib/http/api-guards";
import {
  generateMeetingNotes,
  NotesGenerationError,
} from "@/lib/llm/notes-generator";
import {
  meetingNotesSchema,
  transcriptSegmentSchema,
} from "@/lib/validation/meeting";

const checkFinalizeRateLimit = createSlidingWindowRateLimiter(60_000, 10);

function mapNotesErrorStatus(error: NotesGenerationError): number {
  switch (error.code) {
    case "empty_transcript":
      return 400;
    case "server_misconfigured":
      return 500;
    case "quota_exhausted":
      return 429;
    case "timeout":
      return 504;
    case "auth_failed":
    case "provider_unavailable":
    case "invalid_output":
      return 502;
  }
}

function shareUrl(slug: string): string {
  return `${getPublicAppUrl().replace(/\/$/, "")}/n/${slug}`;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!isAllowedSameOrigin(request)) {
    return noStoreJson(
      { error: "Cross-origin meeting requests are not allowed.", code: "forbidden_origin" },
      403,
    );
  }

  const rateLimit = checkFinalizeRateLimit(getClientIpKey(request));
  if (!rateLimit.allowed) {
    return noStoreJson(
      { error: "Too many notes requests. Wait a moment and retry.", code: "rate_limited" },
      429,
      { "Retry-After": String(rateLimit.retryAfterSeconds) },
    );
  }

  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return noStoreJson(
      { error: "Meeting was not found.", code: "not_found" },
      404,
    );
  }

  let savedMeeting;
  try {
    savedMeeting = await getMeetingForFinalization(id);
  } catch {
    return noStoreJson(
      { error: "Meeting data is temporarily unavailable. Retry in a moment.", code: "database_unavailable" },
      503,
    );
  }

  if (!savedMeeting) {
    return noStoreJson({ error: "Meeting was not found.", code: "not_found" }, 404);
  }

  if (savedMeeting.meeting.status === "completed") {
    const existingNotes = meetingNotesSchema.safeParse(savedMeeting.meeting.notes);
    if (!existingNotes.success || !savedMeeting.meeting.share_slug) {
      return noStoreJson(
        { error: "Saved meeting notes are unavailable.", code: "invalid_saved_data" },
        500,
      );
    }
    return noStoreJson(
      {
        notes: existingNotes.data,
        shareSlug: savedMeeting.meeting.share_slug,
        shareUrl: shareUrl(savedMeeting.meeting.share_slug),
      },
      200,
    );
  }

  if (
    savedMeeting.meeting.status !== "finalizing" &&
    savedMeeting.meeting.status !== "notes_pending"
  ) {
    return noStoreJson(
      { error: "Stop and save the transcript before generating notes.", code: "invalid_state" },
      409,
    );
  }

  const parsedSegments = transcriptSegmentSchema.array().safeParse(
    savedMeeting.segments.map((segment) => ({
      id: segment.segment_id,
      startMs: Number(segment.start_ms),
      endMs:
        segment.end_ms === null ? undefined : Number(segment.end_ms),
      speaker: segment.speaker,
      text: segment.text,
      isFinal: true,
    })),
  );
  if (!parsedSegments.success || parsedSegments.data.length === 0) {
    return noStoreJson(
      { error: "A saved transcript is required before generating notes.", code: "empty_transcript" },
      400,
    );
  }

  let result;
  try {
    result = await generateMeetingNotes({
      sourceType: savedMeeting.meeting.source_type,
      durationSeconds: savedMeeting.meeting.duration_seconds,
      transcript: parsedSegments.data,
    });
  } catch (error) {
    if (error instanceof NotesGenerationError) {
      try {
        await markMeetingNotesPending(id);
      } catch {
        return noStoreJson(
          { error: "The transcript is saved, but notes status could not be updated. Retry finalization.", code: "database_unavailable" },
          503,
        );
      }
      return noStoreJson(
        { error: error.message, code: error.code },
        mapNotesErrorStatus(error),
      );
    }
    try {
      await markMeetingNotesPending(id);
    } catch {
      return noStoreJson(
        { error: "The transcript is saved, but notes status could not be updated. Retry finalization.", code: "database_unavailable" },
        503,
      );
    }
    return noStoreJson(
      { error: "Could not generate meeting notes. The saved transcript is preserved; retry notes generation.", code: "provider_unavailable" },
      502,
    );
  }

  const notes = meetingNotesSchema.safeParse(result.notes);
  if (!notes.success) {
    try {
      await markMeetingNotesPending(id);
    } catch {
      return noStoreJson(
        { error: "The transcript is saved, but notes status could not be updated. Retry finalization.", code: "database_unavailable" },
        503,
      );
    }
    return noStoreJson(
      { error: "Generated notes did not pass validation. The transcript is preserved; retry notes generation.", code: "invalid_output" },
      502,
    );
  }

  try {
    const slug = await saveMeetingNotesAndComplete(id, notes.data);
    return noStoreJson(
      {
        notes: notes.data,
        meta: result.meta,
        shareSlug: slug,
        shareUrl: shareUrl(slug),
      },
      200,
    );
  } catch {
    return noStoreJson(
      { error: "Notes could not be saved. The transcript remains available; retry finalization.", code: "database_unavailable" },
      503,
    );
  }
}
