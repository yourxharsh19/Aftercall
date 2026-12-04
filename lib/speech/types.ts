import type { SpeakerLabel } from "@/lib/validation/meeting";

export type SpeechErrorCode =
  | "permission_denied"
  | "tab_selection_cancelled"
  | "missing_tab_audio"
  | "device_not_found"
  | "device_in_use"
  | "browser_unsupported"
  | "token_failed"
  | "auth_failed"
  | "quota_exhausted"
  | "rate_limited"
  | "socket_error"
  | "network_disconnected"
  | "audio_pipeline_error";

export class SpeechProviderError extends Error {
  readonly code: SpeechErrorCode;

  constructor(code: SpeechErrorCode, message: string) {
    super(message);
    this.name = "SpeechProviderError";
    this.code = code;
  }
}

export type SpeechTranscriptEvent = {
  text: string;
  startMs: number;
  endMs?: number;
  speaker: SpeakerLabel;
  isFinal: boolean;
  speechFinal: boolean;
};

export type SpeechSessionCallbacks = {
  onTranscript: (event: SpeechTranscriptEvent) => void;
  onError: (error: SpeechProviderError) => void;
  onClose?: (info: { unexpected: boolean; code: number }) => void;
};

export interface SpeechSession {
  sendAudio: (pcm16Buffer: ArrayBuffer) => void;
  stop: () => Promise<void>;
  abort: () => void;
}
