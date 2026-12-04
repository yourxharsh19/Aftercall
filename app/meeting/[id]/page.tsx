import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { SavedMeetingView } from "@/components/meeting/SavedMeetingView";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
        <MeetingHeader />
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
    <div className="min-h-screen bg-[#faf9f7] text-neutral-900">
      <MeetingHeader />
      <SavedMeetingView meeting={meeting} publicAppUrl={getPublicAppUrl()} />
    </div>
  );
}

function MeetingHeader() {
  return (
    <header className="border-b border-slate-200/80 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-md text-sm font-semibold text-slate-700 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Recorder
        </Link>
        <Badge variant="neutral">Meeting details</Badge>
      </div>
    </header>
  );
}
