import Link from "next/link";
import { LockOpen } from "lucide-react";
import { MeetingNotesView } from "@/components/notes/MeetingNotesView";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { getPublicSharedNotes } from "@/lib/db/meetings";
import { notFound } from "next/navigation";

interface SharedNotesPageProps {
  params: Promise<{ slug: string }>;
}

export default async function SharedNotesPage({ params }: SharedNotesPageProps) {
  const { slug } = await params;
  if (!/^[A-Za-z0-9_-]{32}$/.test(slug)) notFound();

  let shared;
  try {
    shared = await getPublicSharedNotes(slug);
  } catch {
    return (
      <SharedNotesShell>
        <Alert variant="warning">
          Shared notes are temporarily unavailable. Try again shortly.
        </Alert>
      </SharedNotesShell>
    );
  }
  if (!shared) notFound();

  return (
    <SharedNotesShell>
      <div className="flex items-start gap-2.5 rounded-lg border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-600">
        <LockOpen
          className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500"
          aria-hidden="true"
        />
        <p>Anyone with this link can view these notes.</p>
      </div>

      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-xl font-semibold tracking-tight text-neutral-950">
            {shared.title || "Shared meeting notes"}
          </h1>
          <Badge variant="neutral">Read-only</Badge>
        </div>
        <p className="text-sm text-neutral-600">
          {new Intl.DateTimeFormat(undefined, {
            dateStyle: "medium",
            timeStyle: "short",
          }).format(new Date(shared.createdAt))}
          {shared.durationSeconds !== null
            ? ` · ${Math.floor(shared.durationSeconds / 60)}:${String(shared.durationSeconds % 60).padStart(2, "0")}`
            : ""}
        </p>
      </section>
      <MeetingNotesView
        status="success"
        notes={shared.notes}
        meta={null}
        error={null}
      />
    </SharedNotesShell>
  );
}

function SharedNotesShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#faf9f7] text-neutral-900">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-baseline gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <span className="text-base font-semibold tracking-tight text-neutral-950">
              Aftercall
            </span>
            <span className="text-xs font-medium text-neutral-500">
              Shared notes
            </span>
          </Link>
          <Badge variant="neutral">Public link</Badge>
        </div>
      </header>
      <main className="mx-auto max-w-3xl space-y-5 px-4 py-8 sm:px-6">
        {children}
      </main>
    </div>
  );
}
