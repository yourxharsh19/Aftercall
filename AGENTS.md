# AGENTS.md — Aftercall Workspace Rules

This file contains the project-wide instructions for any AI coding agent working in this repository.

## 1. Source of truth

Before making changes, read:
- `docs/PRD.md`
- `docs/DESIGN.md`
- `docs/TECH-STACK.md`

These documents define product scope, UI direction, architecture, and technology choices.

If an implementation detail is not specified, choose the simplest reliable solution that fits the existing architecture. Do not silently expand product scope. If documents conflict, stop and explain the conflict rather than guessing.

## 2. Project priorities

Follow this order when making trade-offs:

1. Stability and a working end-to-end flow.
2. Clean, accessible, professional UI.
3. Free-tier and low-cost services.
4. Maintainable, understandable code.
5. Optional features.

The project is for a hackathon. Do not build a large SaaS platform.

## 3. Scope discipline

- Work only on the milestone or task explicitly requested.
- Do not implement stretch goals before all P0 requirements are working.
- Do not add authentication, billing, teams, analytics dashboards, audio storage, or integrations unless explicitly requested.
- Do not refactor unrelated code.
- Do not replace working code merely to use a preferred library or pattern.
- Ask before making a major architecture or provider change.
- Keep dependencies minimal.

## 4. UI/UX rules

Use the Meetily online recorder as a design reference for simplicity and workflow:
https://meetily.ai/online-meeting-recorder

Do not copy its source code, branding, logo, or proprietary assets.

Aftercall UI must:
- Use a clean, light, neutral visual system.
- Have consistent typography, spacing, borders, and iconography.
- Keep recording controls prominent and obvious.
- Prioritize transcript and notes content over decorative cards.
- Show loading, permission, recording, connection, success, and error states.
- Use restrained animation and respect reduced-motion preferences.
- Be responsive, with desktop Chrome and Edge as the primary recording targets.
- Avoid excessive gradients, glow effects, oversized cards, and unnecessary decoration.
- Never render an element that looks functional unless it performs its stated action.
- Never show fake metrics, fake recordings, or fabricated successful states.

## 5. Technical rules

- Use the agreed Next.js App Router, TypeScript strict mode, and Tailwind stack.
- Keep browser-only APIs inside client components/hooks.
- Keep secrets, database access, and provider SDK calls on the server.
- Never expose API keys, database URLs, or long-lived credentials to the browser.
- Only use `NEXT_PUBLIC_` for values safe to expose publicly.
- Validate API inputs and external/model responses at runtime.
- Use safe, parameterized database access.
- Keep speech and LLM providers behind small replaceable modules where useful.
- Handle asynchronous operations, cancellation, and cleanup explicitly.
- Clean up microphone/tab tracks, AudioContext/AudioWorklet resources, and WebSockets.
- Avoid `any`; if unavoidable, explain why and keep its scope narrow.
- Do not suppress TypeScript or lint errors without explaining the reason.
- Do not log secrets, raw audio, or unnecessary personal meeting content.
- Do not store raw audio unless explicitly approved.

## 6. Recording and transcription correctness

- Never start recording without an explicit user action.
- Explain microphone and tab-audio permissions before requesting them.
- For tab capture, tell the user to enable the browser's tab-audio sharing option.
- Verify that the selected tab actually provides an audio track.
- Do not claim tab audio is being captured if no audio track exists.
- Distinguish interim and final transcript events to avoid duplicate text.
- Preserve timestamps supplied or derived from the recording clock.
- Label separate microphone/tab channels as source labels (for example, “You” and “Others”), not verified identities.
- Do not claim multi-speaker diarization unless it is implemented and tested.
- Browser Speech Recognition is a fallback only where supported. Do not describe it as guaranteed offline or on-device.
- Clearly show which transcription provider/mode is active.
- Stop all media tracks and close audio resources on stop, error, and component teardown.

## 7. AI-generated notes

- Use the schema defined in `docs/PRD.md` and `docs/DESIGN.md`.
- Request structured output and validate it before saving or rendering.
- The model must not invent meeting facts, decisions, owners, or due dates.
- Use `null` or an explicit unspecified state when the transcript does not support a value.
- Preserve the transcript if notes generation fails.
- Show a retry path rather than fabricating notes.
- Never present sample transcript output as real meeting content.

## 8. Privacy and security

- Show a participant-consent reminder before recording.
- Explain that audio is sent to the configured speech provider.
- Explain that anyone with a share URL can view the shared notes.
- Use cryptographically secure, unguessable share slugs.
- Public endpoints must return only fields intended for public access.
- Do not expose internal IDs or stack traces unnecessarily.
- Keep `.env.local` and all secret-bearing environment files out of Git.
- Maintain `.env.example` with placeholder values only.
- If a secret is exposed or committed, report it and recommend rotation; do not repeat the secret.

## 9. Free-tier rules

- Prefer the free-tier options documented in `docs/TECH-STACK.md`.
- Verify current quotas and terms before relying on them.
- Treat trial credits as temporary, not as a permanent free tier.
- Do not introduce paid services or paid dependencies without explicit approval.
- Do not claim a provider is free or unlimited unless current official terms support that statement.
- Provide graceful quota/error states and a clearly labelled sample-data fallback.
- Do not silently switch providers or modes.

## 10. Required workflow for every task

1. Read the relevant documentation and inspect the smallest relevant part of the codebase.
2. State the task's scope and intended files briefly.
3. Implement only the requested milestone.
4. Run relevant checks: typecheck, lint, build, and/or focused tests where available.
5. Test the actual browser flow for UI/audio work when possible.
6. Fix regressions caused by the change.
7. Report:
   - What changed.
   - Files created or modified.
   - Commands/checks run and their actual results.
   - Manual browser steps still required.
   - Known limitations or unfinished work.

Never claim a test passed unless it was actually run and passed. If a check could not be run, say so.

## 11. Milestone discipline

Use this order unless the user explicitly changes it:

1. Project scaffold, environment validation, and static UI foundation.
2. Microphone recording and live transcription.
3. Shared-tab audio capture.
4. Notes generation with structured output.
5. Database persistence and read-only share links.
6. Fallback paths, reliability hardening, and final UI polish.

Do not begin the next milestone while the current milestone has a blocking defect. If time is short, report the trade-off and preserve the end-to-end core path.

## 12. Communication style

- Explain technical decisions in plain language.
- Be direct and practical; avoid hype.
- Do not overwhelm the user with unrelated audits.
- Give exact commands and file paths when asking the user to perform steps.
- After implementation, explain how the user can verify the behavior.
- If the user asks for code, provide working code consistent with the existing project.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
