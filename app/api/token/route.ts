import { NextRequest } from "next/server";
import { z } from "zod";
import { getDeepgramEnv } from "@/lib/env";
import {
  createSlidingWindowRateLimiter,
  getClientIpKey,
  isAllowedSameOrigin,
  noStoreJson,
} from "@/lib/http/api-guards";

const deepgramGrantResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
});

const checkTokenRateLimit = createSlidingWindowRateLimiter(60_000, 20);

export async function POST(request: NextRequest) {
  if (!isAllowedSameOrigin(request)) {
    return noStoreJson(
      {
        error: "Cross-origin token requests are not allowed.",
        code: "forbidden_origin",
      },
      403,
    );
  }

  const rateLimit = checkTokenRateLimit(getClientIpKey(request));
  if (!rateLimit.allowed) {
    return noStoreJson(
      {
        error:
          "Too many recording token requests. Wait a moment before retrying.",
        code: "rate_limited",
      },
      429,
      { "Retry-After": String(rateLimit.retryAfterSeconds) },
    );
  }

  let deepgramEnv: ReturnType<typeof getDeepgramEnv>;
  try {
    deepgramEnv = getDeepgramEnv();
  } catch {
    return noStoreJson(
      {
        error:
          "Speech transcription is not configured on the server. Check DEEPGRAM_API_KEY.",
        code: "server_misconfigured",
      },
      500,
    );
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  let upstreamResponse: Response;
  try {
    upstreamResponse = await fetch("https://api.deepgram.com/v1/auth/grant", {
      method: "POST",
      headers: {
        Authorization: `Token ${deepgramEnv.DEEPGRAM_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        ttl_seconds: deepgramEnv.DEEPGRAM_TOKEN_TTL_SECONDS,
      }),
      cache: "no-store",
      signal: controller.signal,
    });
  } catch {
    return noStoreJson(
      {
        error:
          "Could not reach the speech provider to start a session. Check network connectivity and retry.",
        code: "provider_unavailable",
      },
      502,
    );
  } finally {
    clearTimeout(timeoutId);
  }

  if (!upstreamResponse.ok) {
    if (upstreamResponse.status === 401 || upstreamResponse.status === 403) {
      return noStoreJson(
        {
          error:
            "Speech provider rejected the server credential. Verify DEEPGRAM_API_KEY is valid and has Member or higher permissions.",
          code: "auth_failed",
        },
        502,
      );
    }

    if (upstreamResponse.status === 402 || upstreamResponse.status === 429) {
      return noStoreJson(
        {
          error:
            "Speech provider credits or rate limits are exhausted. Check your Deepgram project balance.",
          code: "quota_exhausted",
        },
        429,
      );
    }

    return noStoreJson(
      {
        error:
          "Speech provider returned an unexpected error while issuing a temporary session token.",
        code: "provider_unavailable",
      },
      502,
    );
  }

  let rawJson: unknown;
  try {
    rawJson = await upstreamResponse.json();
  } catch {
    return noStoreJson(
      {
        error: "Received an invalid response from the speech provider.",
        code: "invalid_upstream_response",
      },
      502,
    );
  }

  const parsed = deepgramGrantResponseSchema.safeParse(rawJson);
  if (!parsed.success) {
    return noStoreJson(
      {
        error: "Speech provider response did not include a valid session token.",
        code: "invalid_upstream_response",
      },
      502,
    );
  }

  return noStoreJson(
    {
      token: parsed.data.access_token,
      expiresIn: parsed.data.expires_in,
    },
    200,
  );
}
