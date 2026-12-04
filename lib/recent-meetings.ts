const RECENT_MEETINGS_KEY = "aftercall.recent-meeting-ids.v1";
export const RECENT_MEETINGS_CHANGED_EVENT = "aftercall:recent-meetings-changed";
export const MAX_RECENT_MEETINGS = 12;

const meetingIdPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isMeetingId(value: unknown): value is string {
  return typeof value === "string" && meetingIdPattern.test(value);
}

export function getRecentMeetingIds(): string[] {
  if (typeof window === "undefined") return [];

  try {
    const stored = window.localStorage.getItem(RECENT_MEETINGS_KEY);
    if (!stored) return [];

    const parsed: unknown = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];

    return [...new Set(parsed.filter(isMeetingId))].slice(
      0,
      MAX_RECENT_MEETINGS,
    );
  } catch {
    return [];
  }
}

export function rememberMeeting(id: string): void {
  if (!isMeetingId(id) || typeof window === "undefined") return;

  const ids = [id, ...getRecentMeetingIds().filter((knownId) => knownId !== id)]
    .slice(0, MAX_RECENT_MEETINGS);

  try {
    window.localStorage.setItem(RECENT_MEETINGS_KEY, JSON.stringify(ids));
    window.dispatchEvent(new Event(RECENT_MEETINGS_CHANGED_EVENT));
  } catch {
    // Local history is optional; the saved meeting remains available by URL.
  }
}

export function forgetMeetings(idsToForget: string[]): void {
  if (typeof window === "undefined" || idsToForget.length === 0) return;

  const removed = new Set(idsToForget);
  const ids = getRecentMeetingIds().filter((id) => !removed.has(id));
  try {
    window.localStorage.setItem(RECENT_MEETINGS_KEY, JSON.stringify(ids));
  } catch {
    // Keep displaying available entries for this session if storage is blocked.
  }
}
