import { NextRequest, NextResponse } from "next/server";
import { getPublicAppUrl } from "@/lib/env";

export function createSlidingWindowRateLimiter(
  windowMs: number,
  maxRequests: number,
) {
  const requestLogByIp = new Map<string, number[]>();

  return function checkRateLimit(clientKey: string): {
    allowed: boolean;
    retryAfterSeconds: number;
  } {
    const now = Date.now();
    const windowStart = now - windowMs;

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

    if (recent.length >= maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((oldest + windowMs - now) / 1000),
      );
      requestLogByIp.set(clientKey, recent);
      return { allowed: false, retryAfterSeconds };
    }

    recent.push(now);
    requestLogByIp.set(clientKey, recent);
    return { allowed: true, retryAfterSeconds: 0 };
  };
}

export function getClientIpKey(request: NextRequest): string {
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstIp = forwardedFor.split(",")[0]?.trim();
    if (firstIp) return firstIp;
  }
  const realIp = request.headers.get("x-real-ip")?.trim();
  return realIp || "local";
}

export function isAllowedSameOrigin(request: NextRequest): boolean {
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

export function noStoreJson(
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
