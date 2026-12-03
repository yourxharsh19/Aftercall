# Aftercall — Technology Stack and Free-Tier Strategy

**Goal:** Deliver a stable hackathon prototype while avoiding paid subscriptions and unnecessary infrastructure.

> Free-tier availability, quotas, credit offers, pricing, and provider terms can change. Verify the current provider dashboard and terms before relying on a service for the live demo. “Free tier” does not mean unlimited or guaranteed availability.

---

## 1. Recommended stack

| Layer | Recommended choice | Why |
|---|---|---|
| Framework | Next.js App Router | One project for UI and server routes |
| Language | TypeScript, strict mode | Safer contracts across browser and server |
| Styling | Tailwind CSS | Fast, consistent styling |
| UI primitives | shadcn/ui + Radix UI | Accessible components that can be customized |
| Icons | Lucide | Consistent lightweight icon set |
| Speech-to-text | Deepgram streaming API (initial provider) | Designed for low-latency streaming transcription |
| Speech fallback | Browser Web Speech API where supported | No separate API key; microphone-only fallback |
| LLM notes | Google Gemini API (`@google/genai`), free-eligible model | Avoids paid API usage; current official SDK with structured output |
| Database | Neon PostgreSQL (`@neondatabase/serverless`) | Managed Postgres with free plan and parameterized SQL |
| Hosting | Vercel Hobby | Simple Next.js deployment for a personal hackathon project |
| Source control | GitHub | Version control and deployment integration |
| Validation | Zod | Runtime validation for API and model output |
| Database access | `@neondatabase/serverless` with parameterized SQL | Explicit, typed SQL via `neon()` tagged templates without ORM overhead |
| IDs | `crypto.randomUUID()` and cryptographically secure random slug generation | Unpredictable share identifiers |

## 2. Important cost distinction

### Speech-to-text

Deepgram is the recommended initial streaming provider for the low-latency demo path. Any introductory credit or trial allowance is temporary and account-dependent; do not describe it as a permanent free tier.

Verified Deepgram browser auth flow:
- Server route `POST /api/token` calls `POST https://api.deepgram.com/v1/auth/grant` with `Authorization: Token <DEEPGRAM_API_KEY>` (requires a key with **Member** role or higher) and optional `{ ttl_seconds }` (default 30s, max 3600s; valid during the WebSocket handshake).
- Browser connects directly to `wss://api.deepgram.com/v1/listen` passing the temporary JWT via `Sec-WebSocket-Protocol`: `new WebSocket(url, ['token', accessToken])`.

Keep the speech provider behind an interface. If the available credit is exhausted, the app should:
- Explain that hosted transcription is unavailable.
- Offer browser speech recognition for microphone-only use when supported.
- Offer a clearly labelled sample-transcript demo path for notes generation and sharing.

Do not silently switch modes. Always display the active mode.

### LLM

Use Gemini API with a model that is currently eligible for free-tier usage in the user's account and region. Check current rate limits, model availability, and data-use terms in the provider dashboard.

Keep the model name in an environment variable. Do not hardcode a model that may be retired or unavailable.

If the free quota is exhausted:
- Preserve the transcript.
- Show a retry/error state.
- Do not generate fake notes.
- Keep the sample-transcript demo path clearly separate from real meeting data.

### Database

Neon PostgreSQL is the preferred database for the prototype, accessed via `@neondatabase/serverless` (`neon()` tagged template literals / `sql.query()` for parameterized SQL). Avoid introducing Drizzle ORM unless a concrete requirement justifies it. Keep the schema small and store transcript segments and structured notes as JSONB for the hackathon scope.

Create the meeting row when recording starts and persist finalized transcript segments incrementally in batches to reduce data loss if the browser closes unexpectedly. A local PostgreSQL fallback may be used if remote setup blocks progress, but the deployed share-link demo requires a persistent database.

### Hosting

Vercel Hobby is a practical choice for a personal hackathon project. Check current usage limits and acceptable-use terms. Do not assume that every background task, streaming pattern, or long-running request is suitable for serverless hosting.

The browser should connect directly to the speech provider using a short-lived credential minted by a server route. Do not proxy long-lived streaming connections through a serverless function unless the deployment platform explicitly supports the required behavior.

## 3. Environment variables

Create `.env.local` for real secrets and keep it out of version control. Commit `.env.example` with placeholder values only.

```dotenv
# Speech-to-text (server only)
DEEPGRAM_API_KEY=
DEEPGRAM_TOKEN_TTL_SECONDS=60

# LLM notes generation (server only)
GEMINI_API_KEY=
GEMINI_MODEL=

# Database (server only)
DATABASE_URL=

# Public application URL (safe to expose)
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Rules:
- Only public, non-secret values may use the `NEXT_PUBLIC_` prefix.
- Never expose Deepgram, Gemini, or database credentials to client code.
- Validate required environment variables at server startup or route entry.
- Never print secrets in logs.
- Do not commit `.env.local`, `.env`, or deployment secrets.
- If a secret is accidentally committed, rotate it immediately.

## 4. Suggested dependencies

Install only what the implementation actually uses.

Likely candidates:
- `next`
- `react`
- `react-dom`
- `typescript`
- `tailwindcss`
- `zod`
- `lucide-react`
- `@google/genai` (current official Gemini SDK; do not use deprecated `@google/generative-ai`)
- `@neondatabase/serverless` (parameterized SQL; no ORM)
- shadcn/ui components as needed

Do not add a large state-management library, audio library, chart library, authentication framework, or animation package without a demonstrated requirement.

Check the current official SDK documentation before choosing SDK method names; provider SDKs change.

## 5. Audio implementation choices

- Microphone: `navigator.mediaDevices.getUserMedia`.
- Tab capture: `navigator.mediaDevices.getDisplayMedia`.
- Combined capture (**Microphone + Meeting Tab**): capture both streams and feed them into a unified `16000` Hz `AudioContext` + `AudioWorklet` outputting PCM16 (`linear16`).
- Single-source mode (**Microphone** or **Meeting Tab**): stream mono PCM16 (`encoding=linear16&sample_rate=16000&channels=1`).
- Combined mode (**Microphone + Meeting Tab**): interleave Microphone as Channel 0 and Tab Audio as Channel 1 (`encoding=linear16&sample_rate=16000&channels=2&multichannel=true`), mapping Deepgram `channel_index[0]` (`0 -> "You"`, `1 -> "Others"`).
- Tab capture must request the required audio and video capture constraints and verify that a tab audio track was actually returned; handle unused video tracks cleanly without breaking audio capture on Chrome or Edge.
- Validate actual channel mapping and speaker labels in desktop Chrome and Edge with a live test recording before marking combined capture complete.
- Stop all tracks, close `AudioContext`/`AudioWorklet` resources, and close the socket when recording ends.

## 6. Security boundaries

| Item | Where it belongs |
|---|---|
| Long-lived Deepgram API key | Server environment only |
| Short-lived speech token | Browser only after server minting |
| Gemini API key | Server environment only |
| Database URL | Server environment only |
| Transcript display state | Browser |
| Notes-generation request | Server route |
| Public share response | Server route with allowlisted fields |

The browser must never receive a long-lived provider key or database connection string.

## 7. Free-tier and demo resilience

Implement these behaviors:

1. **Provider unavailable:** show a visible error and next action.
2. **Speech quota exhausted:** offer supported microphone fallback or sample transcript.
3. **LLM quota exhausted:** retain transcript and allow retry.
4. **Database unavailable:** do not claim the meeting has been saved or shared.
5. **Network interruption:** show connection state and avoid silently discarding transcript data already received.
6. **Demo fallback:** prepare a sample transcript and a pre-generated notes URL.

Sample content must be labelled as sample content. Never mix it with a real recording or present it as live transcription.

## 8. Provider setup checklist

Before implementation:
- Create the speech provider account and verify the available trial/free credit.
- Confirm the account can create short-lived browser credentials.
- Confirm the current streaming API format and supported channel behavior.
- Create a Gemini API key and verify free-tier eligibility for the chosen model.
- Create a Neon project and database.
- Create a Vercel project and connect the GitHub repository.
- Add environment variables in local and deployment environments.
- Test each service independently before integrating the full flow.

## 9. Official documentation

Use the current official documentation as the authority for SDK syntax, limits, and terms:

- Next.js: https://nextjs.org/docs
- TypeScript: https://www.typescriptlang.org/docs/
- Tailwind CSS: https://tailwindcss.com/docs
- shadcn/ui: https://ui.shadcn.com/docs
- Deepgram: https://developers.deepgram.com/
- Google AI for Developers: https://ai.google.dev/gemini-api/docs
- Neon: https://neon.tech/docs
- Vercel: https://vercel.com/docs
- MDN MediaDevices: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices
- MDN `getDisplayMedia`: https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia
- MDN AudioWorklet: https://developer.mozilla.org/en-US/docs/Web/API/AudioWorklet

## 10. Final technology decision

Use Next.js + TypeScript + Tailwind + shadcn/ui, Deepgram streaming as the primary live transcription provider, Gemini for notes generation, Neon PostgreSQL for persistence, and Vercel Hobby for deployment.

Keep provider integrations replaceable and build the core workflow before adding optional features. Treat trial credits and free quotas as constrained resources, not as a guarantee of unlimited usage.
