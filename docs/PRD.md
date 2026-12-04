# Aftercall — Product Requirements Document (PRD)

**Project type:** Hackathon web application  
**Product:** Aftercall  
**Tagline:** Hit record. Get notes before your next call.  
**Primary platform:** Desktop web (Chrome and Edge)  
**Document status:** Implementation baseline  
**Source of truth:** This PRD, together with `DESIGN.md` and `TECH-STACK.md`

---

## 1. Product overview

Aftercall is a browser-based meeting recorder that captures microphone audio or audio from a shared browser tab, displays a live transcript, and generates useful meeting notes when recording stops.

The user should be able to start a recording quickly, follow the transcript as the conversation happens, stop the recording, and share a read-only notes page without installing desktop software.

The product is being built for a hackathon. The goal is a reliable end-to-end demonstration, not a large commercial SaaS platform.

## 2. Problem

People in back-to-back meetings often do not have enough time to write notes, identify decisions, and distribute action items. Existing recording workflows can require installation, manual transcription, or too much setup.

Aftercall aims to shorten the path from conversation to shareable notes.

## 3. Target user and primary user story

**Target user:** A team lead, student, or project teammate who attends online meetings and needs concise notes immediately afterwards.

**Primary user story:**

> As a team lead on back-to-back calls, I want to open a link, start recording, and receive clean notes that I can share before my next meeting starts.

## 4. Product goals

1. Capture microphone audio reliably.
2. Capture shared browser-tab audio on supported desktop browsers, both standalone and combined with microphone audio.
3. Show a live transcript with timestamps and speaker/channel labels.
4. Keep the recording experience simple and understandable.
5. Generate a summary, key points, decisions, action items, key moments, and open questions after recording stops.
6. Provide a read-only share link for generated notes.
7. Remain usable when a third-party API, permission, or network request fails.
8. Use free tiers, trial credits, and browser-native capabilities wherever practical.

## 5. Non-goals for the hackathon

- User accounts, sign-in, teams, roles, or billing.
- Recent-sessions dashboards or cross-session local history views (skipped for P0).
- A mobile recording experience.
- Guaranteed support for every browser.
- Audio-file hosting or long-term audio retention.
- Offline speech recognition.
- Enterprise-grade compliance or security certifications.
- Full meeting-calendar integration.
- Jira/Azure DevOps integrations unless all must-ship work is complete.
- Production-scale multi-tenant infrastructure.

## 6. Scope and priorities

### P0 — Must ship

| ID | Requirement | Acceptance criteria |
|---|---|---|
| FR-01 | Microphone recording | User can grant microphone permission, start, see recording state and elapsed time, and stop cleanly. |
| FR-02 | Shared-tab and combined capture | User can choose **Microphone**, **Meeting Tab**, or **Microphone + Meeting Tab**, is clearly instructed to enable the browser's tab-audio sharing option when tab capture is used, and receives verified audio tracks before recording starts. |
| FR-03 | Live transcription | Recognized words appear progressively during a recording when the selected speech provider is available. |
| FR-04 | Timestamps | Transcript segments display elapsed meeting time. |
| FR-05 | Speaker labels | Transcript distinguishes the local microphone channel (`"You"`) from the remote/tab channel (`"Others"`) when capturing combined **Microphone + Meeting Tab** audio (and labels single-source mic as `"You"` and tab-only as `"Others"`). Labels are source/channel labels and must not imply more certainty than the source supports. |
| FR-06 | Final notes | Stopping a recording triggers AI generation of summary, key points, decisions, action items, AI-extracted key moments (with timestamps and speaker labels), and open questions from the transcript. |
| FR-07 | Shareable notes | Each saved meeting has an unguessable, read-only share URL that works in a separate browser session. |
| FR-08 | Error and loading states | Permission denial, missing tab audio, network errors, API quota errors, and note-generation errors are communicated clearly. |
| FR-09 | Privacy notice | The recording screen explains that audio is processed by the configured speech provider and reminds the user to obtain participant consent. |
| FR-10 | Desktop browser support | The primary flow is tested on current desktop Chrome and Edge. |

### P1 — Important if time allows

- Copy notes as Markdown.
- Copy share link with clear success feedback.
- Show transcript and generated notes on the same meeting detail page.
- Manual switch to browser speech recognition for microphone-only fallback, when supported.
- Load a clearly labelled sample transcript so the notes flow can be demonstrated if live transcription is unavailable.
- Manual live highlight button during a recording to pin user-marked moments (note: AI-extracted `keyMoments` from the transcript are part of P0 notes output).

### P2 — Stretch goals only

- Ask questions about a past meeting.
- Multi-language transcription controls.
- Speaker diarization for multiple remote participants.
- Jira or Azure DevOps webhook.
- Audio playback or downloadable audio.
- User accounts and meeting history across devices.

Do not begin P2 work until all P0 requirements have been tested end to end.

## 7. Core user journeys

### Journey A — Microphone-only meeting

1. User opens Aftercall.
2. User selects **Microphone**.
3. User sees a short consent/privacy reminder.
4. User grants microphone permission.
5. User starts recording.
6. Live transcript appears with timestamps and the local speaker label.
7. User stops recording.
8. Aftercall generates and displays notes.
9. User copies or opens the read-only share link.

### Journey B — Shared browser-tab or combined meeting

1. User selects **Meeting Tab** (tab audio only) or **Microphone + Meeting Tab** (recommended for live two-person calls).
2. Before opening the browser picker, Aftercall explains microphone permission (if combined) and reminds the user to enable **Share tab audio** / **Also share tab audio** in the browser dialog, plus recommends headphones to prevent echo.
3. User grants permissions, selects a tab, and enables audio sharing.
4. Aftercall validates that the required audio tracks exist and maps microphone and tab audio to separate channels (`"You"` and `"Others"`).
5. Recording and live transcription begin; finalized transcript segments are saved incrementally in batches after the meeting record is created on start.
6. User stops recording.
7. Aftercall generates structured notes and creates a shareable page.

### Journey C — Provider failure

1. Speech provider token creation or connection fails, or the provider becomes unavailable.
2. Aftercall displays a clear error and offers a supported fallback.
3. If browser speech recognition is available, user may switch to microphone-only safe mode.
4. Otherwise, user may load a labelled sample transcript to demonstrate the notes-generation and sharing flow.
5. The interface must never present sample or fallback text as a real transcript.

## 8. Functional requirements

### Recording

- Provide explicit source selection before recording (**Microphone**, **Meeting Tab**, or **Microphone + Meeting Tab**).
- Show permission and connection states.
- Prevent duplicate recording sessions.
- Create the meeting record when recording starts and persist finalized transcript segments incrementally in sensible batches to reduce data loss if the browser closes unexpectedly.
- Stop all media tracks and close audio-processing resources on stop, navigation, and errors.
- Do not silently start recording.
- Show a visible recording indicator and elapsed time.
- Provide a clear stop control.
- Detect when the selected tab or its audio track ends.

### Live transcript

- Display partial/final transcript updates as supplied by the provider.
- Store segment start time, speaker/channel label, text, and final/interim status where available.
- Avoid duplicating interim text when final results arrive.
- Keep the transcript scroll behavior predictable; do not forcibly scroll the user away from text they are inspecting.
- Display a clear empty, connecting, listening, and error state.

### Notes generation

Generate structured data with these fields:

- `summary`: concise meeting summary.
- `keyPoints`: array of important topics and points discussed.
- `decisions`: array of decisions.
- `actionItems`: array of objects containing `task`, `owner` (nullable), `dueDate` (nullable), and `sourceTimestamp` (nullable).
- `keyMoments`: array of AI-extracted objects containing `label`, `timestamp` (nullable), and `speaker` (nullable: `"You"`, `"Others"`, `"Unknown"`, or `null`).
- `openQuestions`: array of unresolved questions or topics requiring follow-up.

The model must not invent owners, dates, decisions, questions, speakers, or timestamps. Use `null` or an explicit “Not specified” state when the transcript does not provide the information, and ground timestamps strictly to actual transcript segment timestamps. Validate the model response before saving or rendering it.

### Sharing

- Generate a cryptographically random, unguessable slug.
- Share page is read-only and does not require an account for the hackathon.
- Do not expose database IDs, provider keys, or internal errors in the URL or page.
- Share page must clearly identify that anyone with the link can view the notes.
- Do not store raw audio unless a later approved requirement explicitly adds it.

## 9. Reliability and performance targets

These are project targets, not guarantees from third-party providers.

- Recording controls should respond immediately to user input.
- Show connection progress rather than leaving the user with a blank screen.
- Aim for live transcript updates within approximately two seconds under a stable network and provider conditions.
- Notes generation should show progress and recover from a failed request without losing the transcript already captured in application state.
- A failed save must not silently claim that a share link has been created.
- The app must clean up microphone/tab tracks and sockets after stopping.
- Test a complete meeting flow at least twice before the demo.

## 10. Privacy and consent

- Display a reminder to inform meeting participants and obtain their consent before recording.
- Explain that audio is sent to the configured speech-to-text provider for transcription.
- Do not store raw audio by default.
- Keep API secrets on the server.
- Do not log API keys, access tokens, raw audio, or full transcripts unnecessarily.
- Shared notes are accessible to anyone who possesses the unguessable URL; communicate this clearly.
- Use synthetic/sample meeting content for public demonstrations unless participants have consented.

## 11. Success criteria for the hackathon

The project is demo-ready when a judge can observe this complete sequence:

1. Open the deployed application in desktop Chrome or Edge.
2. Select **Microphone**, **Meeting Tab**, or **Microphone + Meeting Tab**.
3. Start recording and see live transcript text.
4. See timestamps and speaker/channel labels.
5. Stop recording.
6. See a generated summary, decisions, and action items.
7. Open the share link in an incognito/private window and view the read-only notes.

If live speech recognition fails, a clearly labelled sample-transcript path should still demonstrate the notes and sharing workflow. It must not be represented as a live recording.

## 12. Demo plan

**Recommended demo:** A short two-person conversation using **Microphone + Meeting Tab** with headphones. One person speaks into the local microphone (`"You"`); the other voice plays through a shared browser tab (`"Others"`).

**Fallback:** Keep a prepared sample transcript and a previously generated notes link. Explain that this is the fallback path rather than claiming it is a live transcription.

## 13. Scope control

When time is limited, prioritize in this order:

1. Microphone recording and live transcript.
2. Stop/finalize and notes generation.
3. Save and share notes.
4. Shared-tab audio.
5. UI polish and reliability testing.
6. Optional highlights.
7. Optional Q&A and integrations.

Do not sacrifice the end-to-end flow to add stretch features.
