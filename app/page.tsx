import Link from "next/link";
import { AudioLines, ArrowDownRight } from "lucide-react";
import { RecorderWorkspace } from "@/components/recorder/RecorderWorkspace";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900">
      <header className="border-b border-slate-200/80 bg-white/90">
        <div className="mx-auto flex h-[68px] max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            className="flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
              <AudioLines className="h-[18px] w-[18px]" aria-hidden="true" />
            </span>
            <span className="flex flex-col">
              <span className="text-[15px] font-semibold tracking-[-0.02em] text-slate-950">
                Aftercall
              </span>
              <span className="text-[11px] font-medium tracking-wide text-slate-500">
                MEETING NOTES
              </span>
            </span>
          </Link>
          <a href="#recording-controls" className="inline-flex h-10 items-center gap-2 rounded-lg bg-slate-900 px-4 text-sm font-medium text-white shadow-sm transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2">
            New recording <ArrowDownRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <RecorderWorkspace />
      </main>
    </div>
  );
}
