# Aftercall

Aftercall is a browser-based meeting recorder that captures microphone audio, browser-tab audio, or both. It creates a live transcript and turns the finalized transcript into structured meeting notes you can share with a read-only link.

## Features

- Record from a microphone, a shared browser tab, or both.
- View a live transcript with elapsed timestamps and source labels.
- Save finalized transcript segments and meeting notes in Neon PostgreSQL.
- Retry notes generation without losing the saved transcript.
- Share notes through a public, read-only link. Public pages contain meeting metadata and notes, not the transcript.
- Find meetings recently created or opened in this browser. This list stores meeting IDs in `localStorage`; it does not sync across browsers or devices.
- Switch between light and dark themes, with the preference saved in this browser.

## Routes

| Route | Description |
| --- | --- |
| `/` | Home and browser-local recent meetings |
| `/record` | Microphone, tab, or combined recording workspace |
| `/meeting/[id]` | Saved meeting notes and transcript |
| `/n/[slug]` | Public, read-only meeting notes |

There is no authentication. Anyone with a saved meeting URL can view its details and transcript. Anyone with a public notes link can view the meeting metadata and generated notes.

## Requirements

- Node.js and npm
- A Neon PostgreSQL database
- Deepgram API credentials for live transcription
- Gemini API credentials for notes generation
- A supported desktop browser for recording; Chrome and Edge are the primary targets

## Setup

1. Install dependencies:

   ```bash
   npm install
   ```

2. Copy `.env.example` to `.env.local` and fill in the server credentials and model name:

   ```dotenv
   DEEPGRAM_API_KEY=your-deepgram-api-key
   DEEPGRAM_TOKEN_TTL_SECONDS=60
   GEMINI_API_KEY=your-gemini-api-key
   GEMINI_MODEL=your-available-gemini-model
   DATABASE_URL=your-neon-connection-string
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   ```

   Keep `.env.local` private and out of Git. Only `NEXT_PUBLIC_APP_URL` is intended for browser exposure.

3. Apply [`db/migrations/001_initial_schema.sql`](db/migrations/001_initial_schema.sql) to the intended Neon database if it has not already been applied. Do not rerun it against a database where the M5 tables already exist.

4. Start the development server:

   ```bash
   npm run dev
   ```

   Open `http://localhost:3000`.

## Recording notes

- Start recording only after explaining the capture to participants and obtaining their consent.
- Audio is streamed to Deepgram for transcription. Raw audio is not stored by Aftercall.
- For tab capture, choose the meeting tab and enable the browser’s tab-audio sharing option.
- Combined capture keeps microphone and tab sources separate and labels them “You” and “Others”; these labels are source labels, not verified identities.
- Finalized transcript text and generated notes are stored in Neon.
- The `/meeting/[id]` URL is unguessable but not authenticated. Treat it as access to the full transcript.
- The public `/n/[slug]` page is read-only and exposes the approved meeting metadata and notes only.

## Local recent meetings and theme

Recent meetings are stored as a bounded list of meeting IDs in the current browser’s `localStorage`. Meeting metadata is fetched from the existing private meeting-detail endpoint when the home page opens. Notes, transcript text, credentials, and API keys are not stored in `localStorage`. The list does not sync between browsers or devices.

The light/dark preference is stored in this browser. When no preference is set, Aftercall follows the operating system theme.

## Checks

```bash
npm run typecheck
npm run lint
npm run build
```

The existing read-only M5 acceptance test can be run with:

```bash
npm run test:m5:readonly
```

It requires a configured `DATABASE_URL` and a running app at `http://localhost:3000` (or `AFTERCALL_TEST_BASE_URL`). The test does not create or modify database records.
