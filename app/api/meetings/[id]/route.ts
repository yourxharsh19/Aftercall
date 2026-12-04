import { NextRequest } from "next/server";
import {
  getMeetingDetails,
  markMeetingFinalizing,
  meetingExists,
  upsertTranscriptBatch,
} from "@/lib/db/meetings";
import {
  createSlidingWindowRateLimiter,
  getClientIpKey,
  isAllowedSameOrigin,
  noStoreJson,
} from "@/lib/http/api-guards";
import { patchMeetingSchema } from "@/lib/validation/meeting";

const checkTranscriptRateLimit = createSlidingWindowRateLimiter(60_000, 180);
const checkMeetingReadLimit = createSlidingWindowRateLimiter(60_000, 60);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  const rateLimit = checkMeetingReadLimit(getClientIpKey(request));
  if (!rateLimit.allowed) {
    return noStoreJson(
      { error: "Too many meeting reads. Wait a moment and retry.", code: "rate_limited" },
      429,
      { "Retry-After": String(rateLimit.retryAfterSeconds) },
    );
  }

  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return noStoreJson({ error: "Meeting was not found.", code: "not_found" }, 404);
  }

  try {
    const meeting = await getMeetingDetails(id);
    if (!meeting) {
      return noStoreJson({ error: "Meeting was not found.", code: "not_found" }, 404);
    }
    return noStoreJson(
      {
        title: meeting.title,
        sourceType: meeting.sourceType,
        status: meeting.status,
        durationSeconds: meeting.durationSeconds,
        createdAt: meeting.createdAt,
        endedAt: meeting.endedAt,
        notes: meeting.notes,
        transcript: meeting.transcript,
      },
      200,
    );
  } catch {
    return noStoreJson(
      { error: "Meeting data is temporarily unavailable. Retry in a moment.", code: "database_unavailable" },
      503,
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  if (!isAllowedSameOrigin(request)) {
    return noStoreJson(
      { error: "Cross-origin meeting requests are not allowed.", code: "forbidden_origin" },
      403,
    );
  }

  const rateLimit = checkTranscriptRateLimit(getClientIpKey(request));
  if (!rateLimit.allowed) {
    return noStoreJson(
      { error: "Too many transcript saves. Wait a moment and retry.", code: "rate_limited" },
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson(
      { error: "Request body must be valid JSON.", code: "invalid_request" },
      400,
    );
  }

  const parsed = patchMeetingSchema.safeParse(body);
  if (!parsed.success) {
    return noStoreJson(
      {
        error: "Provide a batch of 1 to 100 finalized transcript segments.",
        code: "invalid_request",
      },
      400,
    );
  }

  try {
    if (!(await meetingExists(id))) {
      return noStoreJson(
        { error: "Meeting was not found.", code: "not_found" },
        404,
      );
    }
    if ("segments" in parsed.data) {
      const savedCount = await upsertTranscriptBatch(id, parsed.data.segments);
      return noStoreJson({ savedCount }, 200);
    }

    const updated = await markMeetingFinalizing(
      id,
      parsed.data.durationSeconds,
    );
    if (!updated) {
      return noStoreJson(
        { error: "Meeting could not be finalized.", code: "invalid_state" },
        409,
      );
    }
    return noStoreJson({ status: "finalizing" }, 200);
  } catch {
    return noStoreJson(
      { error: "Could not save this transcript batch. Retry with the same segment IDs.", code: "database_unavailable" },
      503,
    );
  }
}
