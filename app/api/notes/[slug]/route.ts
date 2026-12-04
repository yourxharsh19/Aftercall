import { NextRequest } from "next/server";
import { getPublicSharedNotes } from "@/lib/db/meetings";
import {
  createSlidingWindowRateLimiter,
  getClientIpKey,
  noStoreJson,
} from "@/lib/http/api-guards";

const checkPublicReadLimit = createSlidingWindowRateLimiter(60_000, 120);

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const rateLimit = checkPublicReadLimit(getClientIpKey(request));
  if (!rateLimit.allowed) {
    return noStoreJson(
      { error: "Too many share requests. Wait a moment and retry.", code: "rate_limited" },
      429,
      { "Retry-After": String(rateLimit.retryAfterSeconds) },
    );
  }

  const { slug } = await context.params;
  if (!/^[A-Za-z0-9_-]{32}$/.test(slug)) {
    return noStoreJson({ error: "Shared notes were not found.", code: "not_found" }, 404);
  }

  try {
    const shared = await getPublicSharedNotes(slug);
    if (!shared) {
      return noStoreJson(
        { error: "Shared notes were not found.", code: "not_found" },
        404,
      );
    }
    return noStoreJson(shared, 200);
  } catch {
    return noStoreJson(
      { error: "Shared notes are temporarily unavailable. Try again shortly.", code: "database_unavailable" },
      503,
    );
  }
}
