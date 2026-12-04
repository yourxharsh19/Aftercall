# Aftercall — UI/UX and System Design

**Companion documents:** `PRD.md`, `TECH-STACK.md`  
**Design direction:** Meetily-inspired simplicity; original Aftercall branding and implementation.

---

## 1. Design principles

1. **One obvious next action:** users should know how to start, stop, and find their notes.
2. **Quiet interface:** neutral surfaces, restrained accent color, readable typography, and limited decoration.
3. **Status is visible:** permission, connection, recording, transcription, saving, and error states must be explicit.
4. **Content first:** transcript and notes deserve more visual space than decorative cards.
5. **Honest feedback:** never show a successful recording, save, or share state before the operation succeeds.
6. **Desktop-first:** optimize the recording experience for Chrome and Edge on desktop; make notes pages responsive.

## 2. Visual direction

Use Meetily's online recorder as a reference for the simplicity of its workflow, not as a source of copied assets or branding.

### Visual language

- Background: warm white or very light neutral.
- Main surfaces: white with subtle neutral borders.
- Text: high-contrast charcoal for primary content; muted gray for supporting labels.
- Accent: one restrained brand color for primary actions and active states.
- Destructive action: red, reserved for stop/end actions where appropriate.
- Corners: consistent, modest rounding; avoid excessive pill-shaped containers.
- Shadows: minimal and used only to establish hierarchy.
- Typography: modern sans-serif with clear heading/body hierarchy.
- Icons: consistent outline icon set, preferably Lucide.
- Motion: short, subtle transitions only; respect reduced-motion preferences.

Avoid:
- Excessive gradients and neon/glow effects.
- A wall of dashboard cards.
- Large decorative illustrations on the recorder screen.
- Too many accent colors.
- Fake analytics or placeholder metrics.
- UI elements that look interactive but do nothing.

## 3. Information architecture

Primary routes:

| Route | Purpose |
|---|---|
| `/` | New recording / recorder experience |
| `/meeting/[id]` | Saved meeting details, transcript, and generated notes (loaded via server-side DB query) |
| `/n/[slug]` | Public read-only share page (loaded via server-side allowlisted DB query) |
| `/api/token` | Server endpoint to create a short-lived speech-provider token |
| `/api/notes/generate` | Stateless server-side Gemini notes generation (Milestone 4; reused by `/finalize` in Milestone 5) |
| `/api/meetings` | Create meeting record on recording start |
| `/api/meetings/[id]` | Retrieve meeting details (`GET`) and persist batched transcript/status updates (`PATCH`) |
| `/api/meetings/[id]/finalize` | Generate and save final notes |
| `/api/meetings/[id]/share` | Create or retrieve a share slug |
| `/api/notes/[slug]` | Public read-only notes data |

Routes may be adjusted to fit the selected framework conventions, but preserve the separation between public share data and private server operations.

## 4. Screen 1 — Recorder

### Header

- Aftercall wordmark on the left.
- Small product descriptor such as “Meeting recorder”.
- Do not include a recent-sessions dashboard or local-history view in P0.

### Source selection

Three clear source options:

**Microphone**
- Icon: microphone.
- Supporting text: “Record your voice”.
- Explain that microphone permission is required.

**Meeting Tab**
- Icon: browser/window.
- Supporting text: “Capture audio from a browser tab”.
- Before the browser picker opens, show a short instruction: select the meeting tab and enable the browser's tab-audio sharing checkbox.
- Do not imply that tab audio will be available if the browser returns no audio track.

**Microphone + Meeting Tab**
- Icon: combined microphone and browser/window indicator.
- Supporting text: “Record your voice and a browser tab together”.
- Explain that both microphone permission and tab-audio sharing are required, and recommend headphones to avoid echo.
- Preserve microphone and tab audio as separate channels (`"You"` and `"Others"`).

### Recording panel

Before recording:
- Selected source.
- Permission/connection status.
- Short consent reminder.
- Headphones tip, especially for tab capture.
- One prominent Start recording button.

During recording:
- Visible recording indicator.
- Elapsed timer.
- Stop recording button.
- Connection/transcription status.
- Live transcript area.
- Source/speaker labels and timestamps.

After stopping:
- Show “Finishing transcript” / “Generating notes” states as applicable.
- Preserve the transcript on screen while finalization runs.
- Provide a retry action if note generation fails.
- Do not clear the transcript on a transient failure.

### Recorder states

| State | UI treatment |
|---|---|
| Idle | Source selector and Start button |
| Requesting permission | Explain what permission is being requested |
| Connecting | Spinner/status text; prevent duplicate starts |
| Recording | Red recording indicator, timer, Stop button |
| Transcribing | Live transcript and connection status |
| Finalizing | Progress message; preserve transcript |
| Completed | Link to meeting notes |
| Permission denied | Explain how to grant permission and retry |
| Missing tab audio | Explain the browser tab-audio checkbox and retry |
| Provider unavailable | Offer supported safe mode or sample transcript |
| Save failed | Keep content in memory and offer retry; do not claim saved |

## 5. Screen 2 — Meeting details

Use a readable, content-led layout.

Suggested hierarchy:

1. Meeting title and date/time.
2. Summary section.
3. Key points section.
4. Decisions section.
5. Action items section.
6. Key moments section (AI-generated with grounded timestamps and speaker labels in P0; manual live highlight button remains P1).
7. Open questions section.
8. Transcript with timestamps and speaker labels.
9. Copy Markdown and Share notes actions.

Action items should be scannable. Display owner and due date only when supplied by the transcript/model output; otherwise show “Unassigned” / “No due date specified”.

A timestamp link should jump to the matching transcript segment when that segment exists.

## 6. Screen 3 — Public read-only notes

- Clearly label the page as shared notes.
- Show meeting title/date if available.
- Show summary, decisions, action items, and transcript.
- Provide Copy as Markdown.
- Do not expose edit controls, private identifiers, provider details, or internal database errors.
- Include a short notice: “Anyone with this link can view these notes.”
- Ensure the page works without a logged-in account.

## 7. Responsive behavior

- Recorder: desktop-first, with a centered content column and a comfortable transcript area.
- Meeting details: single column on narrow screens; optional two-column notes/transcript layout on wide screens.
- Share page: readable single-column layout at all widths.
- On narrow screens, do not allow controls to overlap or become inaccessible. Recording may be marked as best supported on desktop Chrome/Edge.

## 8. Audio and transcription architecture

### Microphone capture

1. User selects Microphone.
2. Browser requests microphone access using `getUserMedia`.
3. Audio is processed using the chosen streaming-compatible pipeline.
4. Audio chunks are sent to the configured speech provider.
5. Provider transcript events are normalized into application transcript segments.
6. UI renders interim and final text.

### Shared-tab and combined capture

1. User selects **Meeting Tab** or **Microphone + Meeting Tab**.
2. Explain that browser tab audio must be selected in the browser share dialog (and request microphone access via `getUserMedia` as well when combined mode is selected).
3. Call `getDisplayMedia` with the required video and audio constraints.
4. Handle unused video tracks cleanly without terminating the audio stream (test track stopping/disabling behavior on Chrome and Edge).
5. Verify that a tab audio track exists before claiming tab capture is active.
6. Process and stream audio via `AudioWorklet` as 16kHz PCM16 (`linear16`).
7. Stop all tracks and close `AudioContext`/`AudioWorklet` resources when recording ends.

Browser support and exact permission behavior vary. Handle cancellation and missing audio tracks explicitly.

### Speaker/channel labels

- **Microphone:** single-channel PCM16 (`channels=1`), labeled `"You"`.
- **Meeting Tab:** single-channel PCM16 (`channels=1`), labeled `"Others"`.
- **Microphone + Meeting Tab:** dual-channel interleaved PCM16 (`channels=2&multichannel=true`) inside a unified 16kHz `AudioContext`, with Channel 0 = Microphone (`"You"`) and Channel 1 = Meeting Tab (`"Others"`). Deepgram's `channel_index` maps `0 -> "You"` and `1 -> "Others"`. These are source/channel labels, not guaranteed identity recognition.

Do not claim accurate diarization of multiple remote speakers unless a diarization feature is implemented and tested.

### Streaming implementation note

Use an `AudioWorklet` PCM16 (`linear16`, 16kHz) pipeline behind the speech-provider adapter so it can be replaced without rewriting the UI. Validate the actual multichannel interleaving, sample-rate conversion, and `channel_index` -> speaker label mapping in both desktop Chrome and Edge with a live test recording before considering Milestone 3 complete.

## 9. Provider abstraction

Define a common speech-provider interface for:

- Requesting/obtaining a short-lived session credential.
- Connecting to the provider.
- Sending audio frames.
- Receiving interim and final transcript events.
- Handling provider errors and close events.
- Graceful stop and cleanup.

The initial hosted provider may be Deepgram. Browser Speech Recognition can be offered as a microphone-only fallback where supported. It is not guaranteed to be offline, private/on-device, or available in every browser.

The UI must show which transcription mode is active.

## 10. Notes-generation flow

1. Stop recording and finalize any pending transcript segments.
2. Normalize transcript segments into a compact, timestamped text representation.
3. Send the transcript to the server-side notes-generation route.
4. Server calls the configured LLM provider.
5. Request structured JSON matching the notes schema in the PRD.
6. Validate and sanitize the returned object.
7. Save the transcript and notes.
8. Return the saved meeting and share URL only after persistence succeeds.
9. Render the completed notes page.

If LLM generation fails:
- Preserve the transcript.
- Show a clear error.
- Offer Retry.
- Do not fabricate a summary or action items.

## 11. Suggested data model

A minimal relational model is sufficient.

### `meetings`

| Field | Type | Notes |
|---|---|---|
| `id` | UUID | Primary key |
| `title` | text | Optional; can be generated from date or entered |
| `created_at` | timestamp | Server-generated |
| `duration_seconds` | integer | Nullable until finalized |
| `source_type` | text | `microphone`, `tab`, `microphone_and_tab`, or `sample` |
| `status` | text | `recording`, `finalizing`, `completed`, `failed` |
| `transcript` | JSONB | Normalized transcript segments (created on start, updated incrementally in batches) |
| `notes` | JSONB | Validated notes object |
| `share_slug` | text | Unique, random, nullable until share is created |

### Transcript segment

```ts
type TranscriptSegment = {
  id: string;
  startMs: number;
  endMs?: number;
  speaker: "You" | "Others" | "Unknown";
  text: string;
  isFinal: boolean;
};
```

### Notes object

```ts
type MeetingNotes = {
  summary: string;
  keyPoints: string[];
  decisions: string[];
  actionItems: Array<{
    task: string;
    owner: string | null;
    dueDate: string | null;
    sourceTimestamp: number | null;
  }>;
  keyMoments: Array<{
    label: string;
    timestamp: number | null;
    speaker: "You" | "Others" | "Unknown" | null;
  }>;
  openQuestions: string[];
};
```

Validate all values before writing them to the database. Avoid storing raw audio in the hackathon version.

## 12. API boundaries

| Endpoint | Responsibility |
|---|---|
| `POST /api/token` | Create short-lived speech-provider credential using server secret |
| `POST /api/notes/generate` | Generate and validate structured meeting notes from a transcript without persistence |
| `POST /api/meetings` | Create meeting record when recording starts |
| `GET /api/meetings/[id]` | Retrieve saved meeting record (page also queries DB server-side) |
| `PATCH /api/meetings/[id]` | Persist batched finalized transcript segments, duration, and status |
| `POST /api/meetings/[id]/finalize` | Generate notes and mark meeting complete |
| `POST /api/meetings/[id]/share` | Create/retrieve unguessable share slug |
| `GET /api/notes/[slug]` | Return only public read-only notes |

Server-only secrets must never be returned to the browser. Validate request bodies and return safe error messages.

## 13. Security and privacy controls

- Keep provider and LLM keys in server environment variables.
- Never prefix secrets with `NEXT_PUBLIC_`.
- Use parameterized database queries or a safe ORM/query builder.
- Validate IDs, slugs, and request payloads.
- Use cryptographically secure random share slugs.
- Public share endpoint returns only fields intended for public viewing.
- Do not expose stack traces or provider credentials.
- Do not store audio by default.
- Explain that anyone with the share URL can view the notes.
- Display participant consent guidance before recording.

## 14. Error handling checklist

- Microphone permission denied.
- User cancels tab selection.
- Tab audio checkbox not selected.
- Selected tab has no audio track.
- Tab/window closes during recording.
- Speech token endpoint unavailable.
- Provider socket fails to connect.
- Provider quota exhausted.
- Network disconnects during recording.
- Browser speech recognition unavailable.
- LLM quota or generation failure.
- Database save failure.
- Share slug collision.
- Public share URL not found.

Every failure should have a human-readable message and a next action where possible.

## 15. Suggested project structure

```text
aftercall/
├── app/
│   ├── api/
│   │   ├── token/route.ts
│   │   ├── meetings/route.ts
│   │   ├── meetings/[id]/route.ts
│   │   ├── meetings/[id]/finalize/route.ts
│   │   ├── meetings/[id]/share/route.ts
│   │   └── notes/[slug]/route.ts
│   ├── meeting/[id]/page.tsx
│   ├── n/[slug]/page.tsx
│   ├── layout.tsx
│   └── page.tsx
├── components/
│   ├── recorder/
│   ├── transcript/
│   ├── notes/
│   └── ui/
├── hooks/
├── lib/
│   ├── audio/
│   ├── speech/
│   ├── llm/
│   ├── db/
│   ├── validation/
│   └── utils/
├── public/
├── docs/
│   ├── PRD.md
│   ├── DESIGN.md
│   └── TECH-STACK.md
├── AGENTS.md
├── .env.example
└── package.json
```

The agent may adapt the structure where Next.js conventions or a chosen library require it. Keep responsibilities separated; do not create empty abstractions without a real use.

## 16. Build sequence

Align build order with `AGENTS.md` §11:

1. Scaffold project, `.gitignore`, dependencies, environment validation, and static UI foundation.
2. Implement microphone recording (`AudioWorklet` PCM16), `POST /api/token`, and live transcript.
3. Implement shared-tab and combined `Microphone + Meeting Tab` dual-channel capture and validate channel mapping in Chrome & Edge.
4. Implement stop/finalize and structured AI notes generation (`@google/genai` + Zod).
5. Implement Neon Postgres persistence (create on start, incremental transcript batching, `/meeting/[id]`) and read-only share links (`/n/[slug]`).
6. Implement fallback paths (Web Speech API mic fallback, labelled sample transcript), reliability hardening, E2E browser testing, and final UI polish.

At the end of each milestone, run the app and test the actual browser flow. Do not proceed with a broken core path.
