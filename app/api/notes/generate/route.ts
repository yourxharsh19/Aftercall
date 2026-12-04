import { NextRequest } from "next/server";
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
import { generateNotesRequestSchema } from "@/lib/validation/meeting";

const checkNotesRateLimit = createSlidingWindowRateLimiter(60_000, 15);

function mapErrorStatus(error: NotesGenerationError): number {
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

export async function POST(request: NextRequest) {
  if (!isAllowedSameOrigin(request)) {
    return noStoreJson(
      {
        error: "Cross-origin notes requests are not allowed.",
        code: "forbidden_origin",
      },
      403,
    );
  }

  const rateLimit = checkNotesRateLimit(getClientIpKey(request));
  if (!rateLimit.allowed) {
    return noStoreJson(
      {
        error:
          "Too many notes generation requests. Wait a moment before retrying.",
        code: "rate_limited",
      },
      429,
      { "Retry-After": String(rateLimit.retryAfterSeconds) },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return noStoreJson(
      {
        error: "Request body must be valid JSON.",
        code: "invalid_request",
      },
      400,
    );
  }

  const parsed = generateNotesRequestSchema.safeParse(body);
  if (!parsed.success) {
    return noStoreJson(
      {
        error:
          "Invalid meeting transcript payload. Provide at least one transcript segment.",
        code: "invalid_request",
      },
      400,
    );
  }

  try {
    const result = await generateMeetingNotes({
      sourceType: parsed.data.sourceType,
      durationSeconds: parsed.data.durationSeconds ?? null,
      transcript: parsed.data.transcript,
    });

    return noStoreJson(result, 200);
  } catch (error) {
    if (error instanceof NotesGenerationError) {
      return noStoreJson(
        {
          error: error.message,
          code: error.code,
        },
        mapErrorStatus(error),
      );
    }

    return noStoreJson(
      {
        error:
          "An unexpected error occurred while generating meeting notes. Please retry.",
        code: "provider_unavailable",
      },
      502,
    );
  }
}
