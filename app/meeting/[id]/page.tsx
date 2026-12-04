import { SavedMeetingView } from "@/components/meeting/SavedMeetingView";
import { PrivateAppHeader } from "@/components/layout/PrivateAppHeader";
import { Alert } from "@/components/ui/alert";
import { getMeetingDetails } from "@/lib/db/meetings";
import { getPublicAppUrl } from "@/lib/env";
import { notFound } from "next/navigation";

interface MeetingPageProps {
  params: Promise<{ id: string }>;
}

export default async function MeetingDetailPage({ params }: MeetingPageProps) {
  const { id } = await params;
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      id,
    )
  ) {
    notFound();
  }

  let meeting;
  try {
    meeting = await getMeetingDetails(id);
  } catch {
    return (
      <div className="min-h-screen bg-[#f6f7f9] text-slate-900">
        <PrivateAppHeader active="meeting" />
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
          <Alert variant="warning">
            Meeting data is temporarily unavailable. Try reloading this page in
            a moment.
          </Alert>
        </main>
      </div>
    );
  }

  if (!meeting) notFound();

  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900">
      <PrivateAppHeader active="meeting" />
      <SavedMeetingView meeting={meeting} publicAppUrl={getPublicAppUrl()} />
    </div>
  );
}
