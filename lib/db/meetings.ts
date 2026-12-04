import "server-only";

import { randomBytes, randomUUID } from "node:crypto";
import {
  meetingNotesSchema,
  meetingStatusSchema,
  sourceTypeSchema,
  transcriptSegmentSchema,
  type MeetingNotes,
  type MeetingStatus,
  type SourceType,
  type TranscriptSegment,
} from "@/lib/validation/meeting";
import { getDatabaseClient } from "@/lib/db/client";

export const MAX_TRANSCRIPT_BATCH_SIZE = 100;

export type MeetingRow = {
  id: string;
  title: string | null;
  source_type: SourceType;
  status: MeetingStatus;
  duration_seconds: number | null;
  created_at: Date | string;
  updated_at: Date | string;
  ended_at: Date | string | null;
  notes: unknown;
  share_slug: string | null;
  share_revoked_at: Date | string | null;
};

export type TranscriptSegmentRow = {
  meeting_id: string;
  segment_id: string;
  start_ms: string | number;
  end_ms: string | number | null;
  speaker: TranscriptSegment["speaker"];
  text: string;
};

export type FinalizationMeeting = Pick<
  MeetingRow,
  "id" | "source_type" | "status" | "duration_seconds" | "notes" | "share_slug"
>;

export type MeetingDetails = {
  id: string;
  title: string | null;
  sourceType: SourceType;
  status: MeetingStatus;
  durationSeconds: number | null;
  createdAt: string;
  endedAt: string | null;
  notes: MeetingNotes | null;
  shareSlug: string | null;
  transcript: TranscriptSegment[];
};

export type PublicMeetingShare = {
  title: string | null;
  createdAt: string;
  durationSeconds: number | null;
  notes: MeetingNotes;
};

export async function createMeetingRecord(input: {
  sourceType: SourceType;
  title?: string | null;
}): Promise<{ id: string; status: "recording" }> {
  const id = randomUUID();
  const sql = getDatabaseClient();
  await sql`
    INSERT INTO meetings (id, title, source_type, status)
    VALUES (${id}::uuid, ${input.title ?? null}, ${input.sourceType}, 'recording')
  `;
  return { id, status: "recording" };
}

/** Upserts a bounded batch so retrying the same segment IDs is idempotent. */
export async function upsertTranscriptBatch(
  meetingId: string,
  segments: readonly TranscriptSegment[],
): Promise<number> {
  const finalized = segments.filter(
    (segment) => segment.isFinal && segment.text.trim().length > 0,
  );
  if (finalized.length === 0) return 0;
  if (finalized.length > MAX_TRANSCRIPT_BATCH_SIZE) {
    throw new RangeError(
      `Transcript batch exceeds the ${MAX_TRANSCRIPT_BATCH_SIZE} segment limit.`,
    );
  }

  const parameters: (string | number | null)[] = [];
  const valueClauses = finalized.map((segment) => {
    const first = parameters.length + 1;
    parameters.push(
      meetingId,
      segment.id,
      segment.startMs,
      segment.endMs ?? null,
      segment.speaker,
      segment.text.trim(),
    );
    return `($${first}::uuid, $${first + 1}, $${first + 2}, $${first + 3}, $${first + 4}, $${first + 5})`;
  });

  const sql = getDatabaseClient();
  await sql.query(
    `INSERT INTO transcript_segments
      (meeting_id, segment_id, start_ms, end_ms, speaker, text)
     VALUES ${valueClauses.join(", ")}
     ON CONFLICT (meeting_id, segment_id) DO UPDATE SET
       start_ms = EXCLUDED.start_ms,
       end_ms = EXCLUDED.end_ms,
       speaker = EXCLUDED.speaker,
       text = EXCLUDED.text`,
    parameters,
  );
  return finalized.length;
}

export async function meetingExists(meetingId: string): Promise<boolean> {
  const sql = getDatabaseClient();
  const rows = await sql`
    SELECT 1 AS present FROM meetings WHERE id = ${meetingId}::uuid LIMIT 1
  `;
  return rows.length > 0;
}

export async function markMeetingFinalizing(
  meetingId: string,
  durationSeconds: number,
): Promise<boolean> {
  const sql = getDatabaseClient();
  const rows = await sql`
    UPDATE meetings
    SET status = 'finalizing', duration_seconds = ${durationSeconds},
        ended_at = COALESCE(ended_at, now()), updated_at = now()
    WHERE id = ${meetingId}::uuid AND status IN ('recording', 'finalizing')
    RETURNING id
  `;
  return rows.length > 0;
}

export async function getMeetingForFinalization(
  meetingId: string,
): Promise<{ meeting: FinalizationMeeting; segments: TranscriptSegmentRow[] } | null> {
  const sql = getDatabaseClient();
  const meetingRows = await sql`
    SELECT id, source_type, status, duration_seconds, notes, share_slug
    FROM meetings WHERE id = ${meetingId}::uuid LIMIT 1
  `;
  const meeting = meetingRows[0] as FinalizationMeeting | undefined;
  if (!meeting) return null;

  const segmentRows = await sql`
    SELECT meeting_id, segment_id, start_ms, end_ms, speaker, text
    FROM transcript_segments
    WHERE meeting_id = ${meetingId}::uuid
    ORDER BY start_ms ASC, segment_id ASC
  `;
  return { meeting, segments: segmentRows as TranscriptSegmentRow[] };
}

export async function getMeetingDetails(
  meetingId: string,
): Promise<MeetingDetails | null> {
  const sql = getDatabaseClient();
  const meetingRows = await sql`
    SELECT id, title, source_type, status, duration_seconds, created_at,
           ended_at, notes, share_slug
    FROM meetings WHERE id = ${meetingId}::uuid LIMIT 1
  `;
  const row = meetingRows[0] as
    | (MeetingRow & { created_at: Date | string })
    | undefined;
  if (!row) return null;

  const sourceType = sourceTypeSchema.parse(row.source_type);
  const status = meetingStatusSchema.parse(row.status);
  const notes =
    row.notes === null ? null : meetingNotesSchema.parse(row.notes);
  const segmentRows = await sql`
    SELECT meeting_id, segment_id, start_ms, end_ms, speaker, text
    FROM transcript_segments
    WHERE meeting_id = ${meetingId}::uuid
    ORDER BY start_ms ASC, segment_id ASC
  `;
  const transcript = segmentRows.map((segment) =>
    transcriptSegmentSchema.parse({
      id: segment.segment_id,
      startMs: Number(segment.start_ms),
      endMs: segment.end_ms === null ? undefined : Number(segment.end_ms),
      speaker: segment.speaker,
      text: segment.text,
      isFinal: true,
    }),
  );

  return {
    id: row.id,
    title: row.title,
    sourceType,
    status,
    durationSeconds: row.duration_seconds,
    createdAt: new Date(row.created_at).toISOString(),
    endedAt: row.ended_at ? new Date(row.ended_at).toISOString() : null,
    notes,
    shareSlug: row.share_slug,
    transcript,
  };
}

/** Returns only the fields approved for public share access. */
export async function getPublicSharedNotes(
  slug: string,
): Promise<PublicMeetingShare | null> {
  const sql = getDatabaseClient();
  const rows = await sql`
    SELECT title, created_at, duration_seconds, notes
    FROM meetings
    WHERE share_slug = ${slug}
      AND share_revoked_at IS NULL
      AND status = 'completed'
    LIMIT 1
  `;
  const row = rows[0] as
    | {
        title: string | null;
        created_at: Date | string;
        duration_seconds: number | null;
        notes: unknown;
      }
    | undefined;
  if (!row) return null;

  return {
    title: row.title,
    createdAt: new Date(row.created_at).toISOString(),
    durationSeconds: row.duration_seconds,
    notes: meetingNotesSchema.parse(row.notes),
  };
}

export async function markMeetingNotesPending(meetingId: string): Promise<void> {
  const sql = getDatabaseClient();
  await sql`
    UPDATE meetings SET status = 'notes_pending', updated_at = now()
    WHERE id = ${meetingId}::uuid AND status IN ('finalizing', 'notes_pending')
  `;
}

function createShareSlug(): string {
  return randomBytes(24).toString("base64url");
}

function isUniqueViolation(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("code" in error)) {
    return false;
  }
  return error.code === "23505";
}

export async function saveMeetingNotesAndComplete(
  meetingId: string,
  notes: unknown,
): Promise<string> {
  const sql = getDatabaseClient();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const candidateSlug = createShareSlug();
    try {
      const rows = await sql`
        UPDATE meetings
        SET notes = ${JSON.stringify(notes)}::jsonb,
            status = 'completed',
            share_slug = COALESCE(share_slug, ${candidateSlug}),
            updated_at = now()
        WHERE id = ${meetingId}::uuid
          AND status IN ('finalizing', 'notes_pending', 'completed')
        RETURNING share_slug
      `;
      const saved = rows[0] as { share_slug: string | null } | undefined;
      if (saved?.share_slug) return saved.share_slug;
      throw new Error("Meeting is not ready for notes finalization.");
    } catch (error) {
      if (isUniqueViolation(error) && attempt < 2) continue;
      throw error;
    }
  }

  throw new Error("Could not allocate a unique share slug.");
}
