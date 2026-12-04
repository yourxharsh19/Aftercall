import Link from "next/link";
import { ArrowRight, AudioLines, FileText, ShieldCheck } from "lucide-react";
import { RecentMeetings } from "@/components/home/RecentMeetings";

export function HomeWorkspace() {
  return (
    <div className="space-y-10">
      <section className="grid gap-8 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm shadow-slate-900/[0.03] sm:p-9 lg:grid-cols-[1.2fr_0.8fr] lg:items-center lg:p-11">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
            Your meeting workspace
          </p>
          <h1 className="mt-3 max-w-2xl text-3xl font-semibold tracking-[-0.04em] text-slate-950 sm:text-4xl lg:text-[2.75rem] lg:leading-[1.1]">
            Be present in the meeting. Keep the notes after.
          </h1>
          <p className="mt-4 max-w-xl text-sm leading-6 text-slate-600 sm:text-base">
            Record your microphone, a browser tab, or both. Aftercall turns the
            conversation into a transcript and structured notes you can share.
          </p>
          <Link href="/record" className="mt-6 inline-flex h-11 items-center gap-2 rounded-lg bg-slate-900 px-5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2">
            New recording <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <p className="mt-3 text-xs text-slate-500">
            Best supported on desktop Chrome and Edge.
          </p>
        </div>

        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-blue-700 ring-1 ring-slate-200"><AudioLines className="h-4 w-4" aria-hidden="true" /></span>
            <div><p className="text-sm font-semibold text-slate-900">Capture</p><p className="text-xs text-slate-500">Mic, tab or both</p></div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-blue-700 ring-1 ring-slate-200"><FileText className="h-4 w-4" aria-hidden="true" /></span>
            <div><p className="text-sm font-semibold text-slate-900">Review</p><p className="text-xs text-slate-500">Transcript and notes</p></div>
          </div>
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-blue-700 ring-1 ring-slate-200"><ShieldCheck className="h-4 w-4" aria-hidden="true" /></span>
            <div><p className="text-sm font-semibold text-slate-900">Share safely</p><p className="text-xs text-slate-500">Read-only notes link</p></div>
          </div>
        </div>
      </section>

      <RecentMeetings />
    </div>
  );
}
