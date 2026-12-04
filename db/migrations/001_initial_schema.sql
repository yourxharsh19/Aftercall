CREATE TABLE IF NOT EXISTS meetings (
  id UUID PRIMARY KEY,
  title TEXT,
  source_type TEXT NOT NULL
    CHECK (source_type IN ('microphone', 'tab', 'microphone_and_tab', 'sample')),
  status TEXT NOT NULL DEFAULT 'recording'
    CHECK (status IN ('recording', 'finalizing', 'completed', 'notes_pending')),
  duration_seconds INTEGER
    CHECK (duration_seconds IS NULL OR duration_seconds >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  notes JSONB,
  share_slug TEXT UNIQUE,
  share_revoked_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS meetings_created_at_idx
  ON meetings (created_at DESC);

CREATE TABLE IF NOT EXISTS transcript_segments (
  meeting_id UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  segment_id TEXT NOT NULL,
  start_ms BIGINT NOT NULL CHECK (start_ms >= 0),
  end_ms BIGINT CHECK (end_ms IS NULL OR end_ms >= start_ms),
  speaker TEXT NOT NULL CHECK (speaker IN ('You', 'Others', 'Unknown')),
  text TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (meeting_id, segment_id)
);

CREATE INDEX IF NOT EXISTS transcript_segments_meeting_order_idx
  ON transcript_segments (meeting_id, start_ms, segment_id);
