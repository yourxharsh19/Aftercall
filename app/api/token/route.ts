import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDeepgramEnv, getPublicAppUrl } from "@/lib/env";

const deepgramGrantResponseSchema = z.object({
  access_token: z.string().min(1),
  expires_in: z.number().positive(),
});

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX_REQUESTS = 20;
const requestLogByIp = new Map<string, number[]>();

function getClientKey(request: NextRequest): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "local";
}

function checkRateLimit(clientKey: string): {
  allowed: boolean;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  const windowStart = now - RATE_LIMIT_WINDOW_MS;

  // Periodically prune stale entries so map memory remains bounded.
  if (requestLogByIp.size > 500) {
    for (const [key, timestamps] of requestLogByIp.entries()) {
      const recent = timestamps.filter((t) => t > windowStart);
      if (recent.length === 0) {
        requestLogByIp.delete(key);
      } else {
        requestLogByIp.set(key, recent);
      }
    }
  }

  const existing = requestLogByIp.get(clientKey) ?? [];
  const recent = existing.filter((t) => t > windowStart);

  if (recent.length >= RATE_LIMIT_MAX_REQUESTS) {
    const oldest = recent[0] ?? now;
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((oldest + RATE_LIMIT_WINDOW_MS - now) / 1000),
    );
    requestLogByIp.set(clientKey, recent);
    return { allowed: false, retryAfterSeconds };
  }

  recent.push(now);
  requestLogByIp.set(clientKey, recent);
  return { allowed: true, retryAfterSeconds: 0 };
}

function isAllowedOrigin(request: NextRequest): boolean {
  const fetchSite = request.headers.get("sec-fetch-site");
  if (fetchSite === "cross-site") {
    return false;
  }

  const origin = request.headers.get("origin");
  if (!origin) {
    return true;
  }

  try {
    const originHost = new URL(origin).host;
    const requestHost = request.nextUrl.host;
    const configuredHost = new URL(getPublicAppUrl()).host;
    return originHost === requestHost || originHost === configuredHost;
  } catch {
    return false;
  }
}

function noStoreJson(
  body: Record<string, unknown>,
  status: number,
  extraHeaders?: Record<string, string>,
) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate, private",
      Pragma: "no-cache",
      ...extraHeaders,
    },
  });
}

export async function POST(request: NextRequest) {
  if (!isAllowedOrigin(request)) {
    return noStoreJson(
      {
        error: "Cross-origin token requests are not allowed.",
        code: "forbidden_origin",
      },
      403,
    );
  }

  const clientKey = getClientKey(request);
  const rateLimit = checkRateLimit(clientKey);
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
      signal: AbortSignal.timeout(8000),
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
