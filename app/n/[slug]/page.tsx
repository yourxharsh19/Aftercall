import Link from "next/link";
import { AudioLines, LockOpen } from "lucide-react";
import { MeetingNotesView } from "@/components/notes/MeetingNotesView";
import { ThemeToggle } from "@/components/layout/ThemeToggle";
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
      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-4 py-3.5 text-sm text-slate-600">
        <LockOpen
          className="mt-0.5 h-4 w-4 shrink-0 text-blue-700"
          aria-hidden="true"
        />
        <p>Anyone with this link can view these notes.</p>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-sm shadow-slate-900/[0.03] sm:px-7">
        <p className="text-xs font-semibold uppercase tracking-[0.15em] text-blue-700">Meeting summary</p>
        <div className="mt-2 flex flex-wrap items-center gap-2.5">
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-3xl">
            {shared.title || "Shared meeting notes"}
          </h1>
          <Badge variant="neutral">Read-only</Badge>
        </div>
        <p className="mt-2 text-sm text-slate-600">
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
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <AudioLines className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <span className="hidden flex-col min-[380px]:flex">
              <span className="text-[15px] font-semibold tracking-[-0.02em] text-slate-950">Aftercall</span>
              <span className="text-[11px] font-medium tracking-wide text-slate-500">SHARED NOTES</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <Badge variant="neutral"><LockOpen className="h-3.5 w-3.5" aria-hidden="true" /> Public link</Badge>
            <ThemeToggle />
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6 sm:py-10">
        {children}
      </main>
    </div>
  );
}
