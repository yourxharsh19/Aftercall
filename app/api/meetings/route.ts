import { NextRequest } from "next/server";
import { createMeetingRecord } from "@/lib/db/meetings";
import {
  createSlidingWindowRateLimiter,
  getClientIpKey,
  isAllowedSameOrigin,
  noStoreJson,
} from "@/lib/http/api-guards";
import { createMeetingSchema } from "@/lib/validation/meeting";

const checkCreateRateLimit = createSlidingWindowRateLimiter(60_000, 20);

export async function POST(request: NextRequest) {
  if (!isAllowedSameOrigin(request)) {
    return noStoreJson(
      { error: "Cross-origin meeting requests are not allowed.", code: "forbidden_origin" },
      403,
    );
  }

  const rateLimit = checkCreateRateLimit(getClientIpKey(request));
  if (!rateLimit.allowed) {
    return noStoreJson(
      { error: "Too many meeting requests. Wait a moment and retry.", code: "rate_limited" },
      429,
      { "Retry-After": String(rateLimit.retryAfterSeconds) },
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

  const parsed = createMeetingSchema.safeParse(body);
  if (!parsed.success) {
    return noStoreJson(
      { error: "Provide a supported recording source.", code: "invalid_request" },
      400,
    );
  }

  try {
    const meeting = await createMeetingRecord(parsed.data);
    return noStoreJson(meeting, 201);
  } catch {
    return noStoreJson(
      { error: "Could not save this meeting. Check the database connection and retry.", code: "database_unavailable" },
      503,
    );
  }
}
