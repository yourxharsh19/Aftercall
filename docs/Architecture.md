# Aftercall — System Architecture

This diagram reflects the repository's current implementation. Solid paths are implemented; the dashed persistence and sharing path is the planned Milestone 5 architecture and is not wired yet.

![Aftercall system architecture](Architecture.svg)

```mermaid
flowchart LR
  subgraph Browser[User's desktop browser — Next.js client]
    UI[RecorderWorkspace\nSource selection · transcript · notes]
    CAP[Microphone capture\ngetUserMedia]
    TAB[Meeting tab capture\ngetDisplayMedia · verify audio track]
    PIPE[Audio pipeline\nAudioWorklet · 16 kHz PCM16\nmono or mic/tab channels]
    SPEECH[Deepgram adapter\nWebSocket · interim/final events]
    STATE[Recorder session state\nlabels · timestamps · cleanup]
    NOTESUI[Notes generator hook\nretry · cancellation · validate response]
    UI --> CAP
    UI --> TAB
    CAP --> PIPE
    TAB --> PIPE
    PIPE --> SPEECH
    SPEECH --> STATE
    STATE --> UI
    UI --> NOTESUI
  end

  subgraph App[Next.js App Router — server]
    TOKEN[POST /api/token\norigin + rate limit checks\nvalidate Deepgram grant]
    GEN[POST /api/notes/generate\norigin + rate limit checks\nZod request validation]
    LLM[Notes generator\nstructured Gemini output\nvalidate and sanitize]
    ENV[Server environment\nDeepgram + Gemini secrets]
    TOKEN --> ENV
    GEN --> LLM
    LLM --> ENV
  end

  DG[Deepgram streaming API]
  GEM[Google Gemini API]
  DB[(Neon PostgreSQL\nplanned: meetings, transcript, notes, share slug)]
  MEETING[ /meeting/[id] route shell\nplanned: load persisted meeting]
  SHARE[ /n/[slug] route shell\nplanned: allowlisted read-only notes]

  UI -->|POST token request| TOKEN
  TOKEN -->|temporary session token| UI
  SPEECH <-->|audio frames + transcript events| DG
  NOTESUI -->|timestamped final transcript| GEN
  LLM <-->|structured generation request| GEM
  GEN -->|validated notes JSON| NOTESUI

  STATE -.->|planned: create meeting + batch-save final segments| DB
  GEN -.->|planned: finalize and persist notes| DB
  DB -.-> MEETING
  DB -.-> SHARE

  classDef live fill:#eef4ff,stroke:#5681c5,color:#172b4d;
  classDef planned fill:#f5f5f4,stroke:#a8a29e,color:#57534e,stroke-dasharray:5 5;
  class UI,CAP,TAB,PIPE,SPEECH,STATE,NOTESUI,TOKEN,GEN,LLM live;
  class DB,MEETING,SHARE planned;
```

## Runtime flow

1. The user explicitly starts a microphone, tab, or combined recording in the browser. Browser capture permissions are requested and tab audio is verified.
2. The AudioWorklet pipeline sends 16 kHz PCM16 audio directly from the browser to Deepgram. Combined capture keeps microphone and tab audio on separate channels.
3. `POST /api/token` uses the server-only Deepgram key to mint a short-lived credential. The long-lived key never goes to the browser.
4. The Deepgram adapter normalizes interim and final transcript events. The recorder session keeps final segments with timestamps and source labels, and closes tracks, audio resources, and the socket on stop/error.
5. After recording, the browser sends finalized transcript segments to `POST /api/notes/generate`. The server validates the request, calls Gemini with a structured notes schema, validates the result, and returns notes to the client. Transcript and notes currently remain in client state; this endpoint is stateless.

## Current implementation boundary

- Implemented: recorder UI, microphone/tab capture, PCM16 audio pipeline, Deepgram streaming, short-lived token route, and stateless Gemini notes generation.
- Present as route shells only: `/meeting/[id]` and `/n/[slug]`.
- Planned: Neon persistence, incremental transcript batches, meeting finalization storage, secure share slug creation, and public allowlisted notes lookup. No meeting CRUD/share API or database access module currently exists.
- No raw audio is persisted by this architecture.

## Main code locations

- Recorder UI and orchestration: `components/recorder/RecorderWorkspace.tsx`, `hooks/useRecorderSession.ts`
- Audio capture and processing: `lib/audio/microphone-capture.ts`, `lib/audio/tab-capture.ts`, `lib/audio/audio-pipeline.ts`
- Speech integration: `lib/speech/deepgram-adapter.ts`, `app/api/token/route.ts`
- Notes flow: `hooks/useNotesGenerator.ts`, `app/api/notes/generate/route.ts`, `lib/llm/notes-generator.ts`
- Route shells: `app/meeting/[id]/page.tsx`, `app/n/[slug]/page.tsx`
