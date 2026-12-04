import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import test from "node:test";
import nextEnv from "@next/env";
import { neon } from "@neondatabase/serverless";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const databaseUrl = process.env.DATABASE_URL;
const baseUrl = (
  process.env.AFTERCALL_TEST_BASE_URL ?? "http://localhost:3000"
).replace(/\/$/, "");
const publicAppUrl = (
  process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"
).replace(/\/$/, "");

test("read-only M5 meeting and public share acceptance", async (context) => {
  if (!databaseUrl) {
    context.skip("DATABASE_URL is not configured; no database calls were made.");
    return;
  }

  try {
    await fetch(`${baseUrl}/api/notes/invalid`, {
      cache: "no-store",
      signal: AbortSignal.timeout(2_500),
    });
  } catch {
    context.skip(
      "The app test URL is unreachable from this process; start the app or set AFTERCALL_TEST_BASE_URL.",
    );
    return;
  }

  const sql = neon(databaseUrl);
  const rows = await sql`
    SELECT m.id, m.share_slug,
           (SELECT count(*)::int FROM transcript_segments t WHERE t.meeting_id = m.id) AS segment_count
    FROM meetings m
    WHERE m.status = 'completed'
      AND m.share_slug IS NOT NULL
      AND EXISTS (SELECT 1 FROM transcript_segments t WHERE t.meeting_id = m.id)
    ORDER BY m.created_at DESC
    LIMIT 1
  `;

  if (rows.length === 0) {
    context.skip("No completed meeting with a saved share slug and transcript exists.");
    return;
  }

  const meeting = rows[0];
  const detailUrl = `${baseUrl}/api/meetings/${meeting.id}`;
  const detailPageUrl = `${baseUrl}/meeting/${meeting.id}`;
  const shareApiUrl = `${baseUrl}/api/notes/${meeting.share_slug}`;
  const publicPageUrl = `${baseUrl}/n/${meeting.share_slug}`;
  const expectedPublicUrl = `${publicAppUrl}/n/${meeting.share_slug}`;

  await context.test("private meeting API restores ordered persisted transcript", async () => {
    const response = await fetch(detailUrl, { cache: "no-store" });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal("id" in body, false);
    assert.equal(body.transcript.length, meeting.segment_count);
    assert.ok(
      body.transcript.every(
        (segment, index, segments) =>
          index === 0 || segments[index - 1].startMs <= segment.startMs,
      ),
    );
    assert.ok(
      body.transcript.every(
        (segment) =>
          Number.isInteger(segment.startMs) &&
          typeof segment.speaker === "string" &&
          typeof segment.text === "string" &&
          segment.isFinal === true,
      ),
    );
  });

  await context.test("saved meeting page restores transcript and share URL", async () => {
    const response = await fetch(detailPageUrl, { cache: "no-store" });
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /Finalized transcript/);
    assert.match(html, /Public notes URL/);
    assert.ok(html.includes(expectedPublicUrl));
  });

  await context.test("public API returns only approved metadata and notes", async () => {
    const response = await fetch(shareApiUrl, { cache: "no-store" });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(Object.keys(body).sort(), [
      "createdAt",
      "durationSeconds",
      "notes",
      "title",
    ]);
    assert.equal("id" in body, false);
    assert.equal("transcript" in body, false);
    assert.deepEqual(Object.keys(body.notes).sort(), [
      "actionItems",
      "decisions",
      "keyMoments",
      "keyPoints",
      "openQuestions",
      "summary",
    ]);
  });

  await context.test("public notes page has all notes sections and no private transcript or ID", async () => {
    const [shareResponse, detailResponse, pageResponse] = await Promise.all([
      fetch(shareApiUrl, { cache: "no-store" }),
      fetch(detailUrl, { cache: "no-store" }),
      fetch(publicPageUrl, { cache: "no-store" }),
    ]);
    assert.equal(shareResponse.status, 200);
    assert.equal(detailResponse.status, 200);
    assert.equal(pageResponse.status, 200);

    const [share, detail, html] = await Promise.all([
      shareResponse.json(),
      detailResponse.json(),
      pageResponse.text(),
    ]);
    for (const heading of [
      "Summary",
      "Key points",
      "Decisions",
      "Action items",
      "Open questions",
      "Key moments",
    ]) {
      assert.ok(html.includes(heading), `Missing public notes section: ${heading}`);
    }
    assert.ok(html.includes(share.title || "Shared meeting notes"));
    assert.equal(html.includes(meeting.id), false);
    const transcriptText = detail.transcript.find((segment) => segment.text)?.text;
    if (transcriptText) assert.equal(html.includes(transcriptText), false);
  });

  await context.test("invalid and missing slugs return not found", async () => {
    const invalid = await fetch(`${baseUrl}/api/notes/invalid`, {
      cache: "no-store",
    });
    assert.equal(invalid.status, 404);

    let missingSlug = "";
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = randomBytes(24).toString("base64url");
      const existing = await sql`
        SELECT 1 FROM meetings WHERE share_slug = ${candidate} LIMIT 1
      `;
      if (existing.length === 0) {
        missingSlug = candidate;
        break;
      }
    }
    assert.ok(missingSlug, "Could not select an unused random slug candidate.");

    const missing = await fetch(`${baseUrl}/api/notes/${missingSlug}`, {
      cache: "no-store",
    });
    assert.equal(missing.status, 404);
  });

  await context.test("share slugs remain unique and existing slug stays unchanged", async () => {
    const [duplicates, currentSlug] = await Promise.all([
      sql`
        SELECT count(*)::int AS duplicate_groups
        FROM (
          SELECT share_slug FROM meetings
          WHERE share_slug IS NOT NULL
          GROUP BY share_slug HAVING count(*) > 1
        ) duplicates
      `,
      sql`SELECT share_slug FROM meetings WHERE id = ${meeting.id}::uuid LIMIT 1`,
    ]);
    assert.equal(duplicates[0]?.duplicate_groups, 0);
    assert.equal(currentSlug[0]?.share_slug, meeting.share_slug);
  });
});
