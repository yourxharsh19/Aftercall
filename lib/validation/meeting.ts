import { z } from "zod";

export const sourceTypeSchema = z.enum([
  "microphone",
  "tab",
  "microphone_and_tab",
  "sample",
]);

export const recordingSourceTypeSchema = z.enum([
  "microphone",
  "tab",
  "microphone_and_tab",
]);

export const meetingStatusSchema = z.enum([
  "recording",
  "finalizing",
  "completed",
  "notes_pending",
]);

export const speakerLabelSchema = z.enum(["You", "Others", "Unknown"]);

export const transcriptSegmentSchema = z.object({
  id: z.string().min(1),
  startMs: z.number().int().nonnegative(),
  endMs: z.number().int().nonnegative().optional(),
  speaker: speakerLabelSchema,
  text: z.string(),
  isFinal: z.boolean(),
});

export const actionItemSchema = z.object({
  task: z.string().min(1),
  owner: z.string().min(1).nullable(),
  dueDate: z.string().min(1).nullable(),
  sourceTimestamp: z.number().int().nonnegative().nullable(),
});

export const keyMomentSchema = z.object({
  label: z.string().min(1),
  timestamp: z.number().int().nonnegative().nullable(),
  speaker: speakerLabelSchema.nullable(),
});

export const meetingNotesSchema = z.object({
  summary: z.string().min(1),
  keyPoints: z.array(z.string().min(1)),
  decisions: z.array(z.string().min(1)),
  actionItems: z.array(actionItemSchema),
  keyMoments: z.array(keyMomentSchema),
  openQuestions: z.array(z.string().min(1)),
});

export const generateNotesRequestSchema = z.object({
  sourceType: sourceTypeSchema,
  durationSeconds: z.number().int().nonnegative().nullable().optional().default(null),
  transcript: z.array(transcriptSegmentSchema).min(1),
});

export const createMeetingSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  sourceType: recordingSourceTypeSchema,
});

export const patchMeetingSchema = z.object({
  segments: z
    .array(transcriptSegmentSchema)
    .min(1)
    .max(100)
    .refine((segments) => segments.every((segment) => segment.isFinal), {
      message: "Only finalized transcript segments can be persisted.",
    }),
}).or(
  z.object({
    status: z.literal("finalizing"),
    durationSeconds: z.number().int().nonnegative(),
  }),
);

export type SourceType = z.infer<typeof sourceTypeSchema>;
export type RecordingSourceType = z.infer<typeof recordingSourceTypeSchema>;
export type MeetingStatus = z.infer<typeof meetingStatusSchema>;
export type SpeakerLabel = z.infer<typeof speakerLabelSchema>;
export type TranscriptSegment = z.infer<typeof transcriptSegmentSchema>;
export type ActionItem = z.infer<typeof actionItemSchema>;
export type KeyMoment = z.infer<typeof keyMomentSchema>;
export type MeetingNotes = z.infer<typeof meetingNotesSchema>;
export type GenerateNotesRequest = z.infer<typeof generateNotesRequestSchema>;

export type MeetingRecord = {
  id: string;
  title: string | null;
  createdAt: string;
  durationSeconds: number | null;
  sourceType: SourceType;
  status: MeetingStatus;
  transcript: TranscriptSegment[];
  notes: MeetingNotes | null;
  shareSlug: string | null;
};

export type PublicSharedNotes = {
  slug: string;
  title: string | null;
  createdAt: string;
  durationSeconds: number | null;
  notes: MeetingNotes;
  transcript: TranscriptSegment[];
};
