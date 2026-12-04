"use client";

import { z } from "zod";
import {
  SpeechProviderError,
  type SpeechErrorCode,
  type SpeechSession,
  type SpeechSessionCallbacks,
} from "@/lib/speech/types";
import type {
  RecordingSourceType,
  SpeakerLabel,
} from "@/lib/validation/meeting";

const tokenSuccessSchema = z.object({
  token: z.string().min(1),
  expiresIn: z.number().positive(),
});

const tokenErrorSchema = z.object({
  error: z.string().min(1),
  code: z.string().optional(),
});

const deepgramResultsSchema = z.object({
  type: z.literal("Results"),
  is_final: z.boolean(),
  speech_final: z.boolean().optional().default(false),
  channel_index: z.array(z.number().int().nonnegative()).optional(),
  start: z.number().nonnegative(),
  duration: z.number().nonnegative().optional().default(0),
  channel: z.object({
    alternatives: z
      .array(
        z.object({
          transcript: z.string(),
        }),
      )
      .min(1),
  }),
});

const deepgramErrorSchema = z.object({
  type: z.literal("Error"),
  message: z.string().optional(),
  description: z.string().optional(),
});

const CONNECT_TIMEOUT_MS = 10_000;
const KEEPALIVE_INTERVAL_MS = 8_000;
const CLOSE_FLUSH_WAIT_MS = 1_500;

export function resolveSpeakerFromDeepgram(
  source: RecordingSourceType,
  expectedChannels: 1 | 2,
  channelIndex?: number[],
): SpeakerLabel {
  if (expectedChannels === 2) {
    if (
      !Array.isArray(channelIndex) ||
      channelIndex.length < 2 ||
      channelIndex[1] !== 2
    ) {
      return "Unknown";
    }
    if (channelIndex[0] === 0) return "You";
    if (channelIndex[0] === 1) return "Others";
    return "Unknown";
  }

  if (channelIndex !== undefined) {
    if (
      !Array.isArray(channelIndex) ||
      channelIndex.length < 2 ||
      channelIndex[0] !== 0 ||
      channelIndex[1] !== 1
    ) {
      return "Unknown";
    }
  }

  if (source === "microphone") return "You";
  if (source === "tab") return "Others";
  return "Unknown";
}

function mapTokenErrorCode(status: number, code?: string): SpeechErrorCode {
  if (code === "auth_failed" || status === 401 || status === 403) {
    return "auth_failed";
  }
  if (code === "quota_exhausted" || status === 402) {
    return "quota_exhausted";
  }
  if (code === "rate_limited" || status === 429) {
    return "rate_limited";
  }
  return "token_failed";
}

async function fetchTemporaryToken(): Promise<{
  token: string;
  expiresIn: number;
}> {
  let response: Response;
  try {
    response = await fetch("/api/token", {
      method: "POST",
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
      },
    });
  } catch {
    throw new SpeechProviderError(
      "network_disconnected",
      "Could not reach the server to start transcription. Check your connection and retry.",
    );
  }

  let body: unknown;
  try {
    body = await response.json();
  } catch {
    throw new SpeechProviderError(
      "token_failed",
      "Received an invalid response from the token endpoint.",
    );
  }

  if (!response.ok) {
    const parsedErr = tokenErrorSchema.safeParse(body);
    const code = mapTokenErrorCode(
      response.status,
      parsedErr.success ? parsedErr.data.code : undefined,
    );
    const message = parsedErr.success
      ? parsedErr.data.error
      : "Failed to obtain a temporary speech session token.";
    throw new SpeechProviderError(code, message);
  }

  const parsed = tokenSuccessSchema.safeParse(body);
  if (!parsed.success) {
    throw new SpeechProviderError(
      "token_failed",
      "Token endpoint did not return a valid session credential.",
    );
  }

  return parsed.data;
}

function buildDeepgramListenUrl(channels: 1 | 2): string {
  const params = new URLSearchParams({
    model: "nova-3",
    language: "en-US",
    encoding: "linear16",
    sample_rate: "16000",
    channels: String(channels),
    interim_results: "true",
    punctuate: "true",
    smart_format: "true",
    endpointing: "300",
  });
  if (channels === 2) {
    params.set("multichannel", "true");
  }
  return `wss://api.deepgram.com/v1/listen?${params.toString()}`;
}

export async function createDeepgramSession(
  source: RecordingSourceType,
  callbacks: SpeechSessionCallbacks,
): Promise<SpeechSession> {
  const expectedChannels: 1 | 2 = source === "microphone_and_tab" ? 2 : 1;
  const { token } = await fetchTemporaryToken();
  const wsUrl = buildDeepgramListenUrl(expectedChannels);

  // Deepgram browser WebSocket auth distinguishes temporary JWTs ("bearer")
  // from raw API keys ("token") via Sec-WebSocket-Protocol.
  const socket = new WebSocket(wsUrl, ["bearer", token]);

  let isClosingGracefully = false;
  let isCleanedUp = false;
  let lastAudioSentAt = Date.now();
  let keepAliveTimer: ReturnType<typeof setInterval> | null = null;
  let closeResolve: (() => void) | null = null;

  const clearTimers = () => {
    if (keepAliveTimer !== null) {
      clearInterval(keepAliveTimer);
      keepAliveTimer = null;
    }
  };

  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const timeoutId = setTimeout(() => {
      if (settled) return;
      settled = true;
      isClosingGracefully = true;
      try {
        socket.close();
      } catch {
        // Ignore close errors after timeout.
      }
      reject(
        new SpeechProviderError(
          "socket_error",
          "Timed out connecting to Deepgram streaming transcription.",
        ),
      );
    }, CONNECT_TIMEOUT_MS);

    socket.onopen = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      keepAliveTimer = setInterval(() => {
        if (
          socket.readyState === WebSocket.OPEN &&
          Date.now() - lastAudioSentAt >= KEEPALIVE_INTERVAL_MS - 500
        ) {
          try {
            socket.send(JSON.stringify({ type: "KeepAlive" }));
          } catch {
            // Let onerror/onclose handle broken sockets.
          }
        }
      }, KEEPALIVE_INTERVAL_MS);
      resolve();
    };

    socket.onerror = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timeoutId);
        reject(
          new SpeechProviderError(
            "auth_failed",
            "Deepgram rejected or failed the WebSocket handshake. Temporary token may be expired or invalid.",
          ),
        );
      }
    };

    socket.onclose = (event) => {
      if (!settled) {
        settled = true;
        clearTimeout(timeoutId);
        reject(
          new SpeechProviderError(
            "auth_failed",
            `Deepgram WebSocket closed during handshake (code ${event.code}).`,
          ),
        );
      }
    };
  });

  socket.onmessage = (messageEvent) => {
    if (typeof messageEvent.data !== "string") {
      return;
    }

    let raw: unknown;
    try {
      raw = JSON.parse(messageEvent.data);
    } catch {
      return;
    }

    const resultParsed = deepgramResultsSchema.safeParse(raw);
    if (resultParsed.success) {
      const alt = resultParsed.data.channel.alternatives[0];
      if (!alt) return;

      const speaker = resolveSpeakerFromDeepgram(
        source,
        expectedChannels,
        resultParsed.data.channel_index,
      );

      const startMs = Math.max(0, Math.round(resultParsed.data.start * 1000));
      const endMs =
        resultParsed.data.duration > 0
          ? Math.max(
              startMs,
              Math.round(
                (resultParsed.data.start + resultParsed.data.duration) * 1000,
              ),
            )
          : undefined;

      callbacks.onTranscript({
        text: alt.transcript,
        startMs,
        endMs,
        speaker,
        isFinal: resultParsed.data.is_final,
        speechFinal: resultParsed.data.speech_final,
      });
      return;
    }

    const errParsed = deepgramErrorSchema.safeParse(raw);
    if (errParsed.success) {
      callbacks.onError(
        new SpeechProviderError(
          "socket_error",
          errParsed.data.description ||
            errParsed.data.message ||
            "Deepgram reported a streaming transcription error.",
        ),
      );
    }
  };

  socket.onerror = () => {
    if (!isClosingGracefully && !isCleanedUp) {
      callbacks.onError(
        new SpeechProviderError(
          "socket_error",
          "Live transcription connection encountered a network error.",
        ),
      );
    }
  };

  socket.onclose = (event) => {
    clearTimers();
    if (closeResolve) {
      const fn = closeResolve;
      closeResolve = null;
      fn();
    }
    const unexpected = !isClosingGracefully && !isCleanedUp;
    isCleanedUp = true;
    callbacks.onClose?.({ unexpected, code: event.code });
  };

  return {
    sendAudio(pcm16Buffer: ArrayBuffer) {
      if (isClosingGracefully || isCleanedUp) {
        return;
      }
      if (
        !(pcm16Buffer instanceof ArrayBuffer) ||
        pcm16Buffer.byteLength === 0 ||
        pcm16Buffer.byteLength % (2 * expectedChannels) !== 0
      ) {
        return;
      }
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(pcm16Buffer);
        lastAudioSentAt = Date.now();
      }
    },

    async stop() {
      if (isCleanedUp) return;
      isClosingGracefully = true;
      clearTimers();

      if (socket.readyState === WebSocket.OPEN) {
        try {
          socket.send(JSON.stringify({ type: "CloseStream" }));
        } catch {
          // Ignore send failures while tearing down.
        }

        await new Promise<void>((resolve) => {
          closeResolve = resolve;
          setTimeout(() => {
            if (closeResolve) {
              closeResolve = null;
              resolve();
            }
          }, CLOSE_FLUSH_WAIT_MS);
        });
      }

      if (
        socket.readyState === WebSocket.OPEN ||
        socket.readyState === WebSocket.CONNECTING
      ) {
        try {
          socket.close(1000, "Recording stopped");
        } catch {
          // Ignore close errors.
        }
      }
      isCleanedUp = true;
    },

    abort() {
      if (isCleanedUp) return;
      isClosingGracefully = true;
      isCleanedUp = true;
      clearTimers();
      if (
        socket.readyState === WebSocket.OPEN ||
        socket.readyState === WebSocket.CONNECTING
      ) {
        try {
          socket.close(1000, "Recording aborted");
        } catch {
          // Ignore close errors.
        }
      }
    },
  };
}

export function createDeepgramMicrophoneSession(
  callbacks: SpeechSessionCallbacks,
): Promise<SpeechSession> {
  return createDeepgramSession("microphone", callbacks);
}
