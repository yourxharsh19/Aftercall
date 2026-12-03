import { z } from "zod";

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("lib/env.ts must only be accessed on the server.");
  }
}

const serverEnvSchema = z.object({
  DEEPGRAM_API_KEY: z.string().trim().min(1, "DEEPGRAM_API_KEY is required"),
  DEEPGRAM_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .min(10)
    .max(3600)
    .default(60),
  GEMINI_API_KEY: z.string().trim().min(1, "GEMINI_API_KEY is required"),
  GEMINI_MODEL: z.string().trim().min(1, "GEMINI_MODEL is required"),
  DATABASE_URL: z.string().trim().min(1, "DATABASE_URL is required"),
  NEXT_PUBLIC_APP_URL: z
    .string()
    .trim()
    .url("NEXT_PUBLIC_APP_URL must be a valid URL")
    .default("http://localhost:3000"),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

function formatValidationError(
  error: z.ZodError,
  scope: string,
): Error {
  const keys = error.issues
    .map((issue) => issue.path.join(".") || "environment")
    .filter((value, index, array) => array.indexOf(value) === index);

  return new Error(
    `Invalid ${scope} environment configuration for: ${keys.join(", ")}.`,
  );
}

export function getServerEnv(): ServerEnv {
  assertServerOnly();
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw formatValidationError(parsed.error, "server");
  }
  return parsed.data;
}

const deepgramEnvSchema = serverEnvSchema.pick({
  DEEPGRAM_API_KEY: true,
  DEEPGRAM_TOKEN_TTL_SECONDS: true,
});

export function getDeepgramEnv() {
  assertServerOnly();
  const parsed = deepgramEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw formatValidationError(parsed.error, "Deepgram");
  }
  return parsed.data;
}

const geminiEnvSchema = serverEnvSchema.pick({
  GEMINI_API_KEY: true,
  GEMINI_MODEL: true,
});

export function getGeminiEnv() {
  assertServerOnly();
  const parsed = geminiEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw formatValidationError(parsed.error, "Gemini");
  }
  return parsed.data;
}

const databaseEnvSchema = serverEnvSchema.pick({
  DATABASE_URL: true,
});

export function getDatabaseEnv() {
  assertServerOnly();
  const parsed = databaseEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw formatValidationError(parsed.error, "database");
  }
  return parsed.data;
}

export function getPublicAppUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) {
    return "http://localhost:3000";
  }
  const parsed = z.string().url().safeParse(raw);
  return parsed.success ? parsed.data : "http://localhost:3000";
}
