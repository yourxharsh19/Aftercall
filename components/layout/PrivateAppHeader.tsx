import Link from "next/link";
import { AudioLines, History } from "lucide-react";
import { ThemeToggle } from "@/components/layout/ThemeToggle";

export function PrivateAppHeader({
  active,
}: {
  active: "home" | "record" | "meeting";
}) {
  return (
    <header className="border-b border-slate-200/80 bg-white/95">
      <div className="mx-auto flex min-h-[68px] max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white shadow-sm">
            <AudioLines className="h-[18px] w-[18px]" aria-hidden="true" />
          </span>
          <span className="hidden flex-col min-[380px]:flex">
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-slate-950">
              Aftercall
            </span>
            <span className="text-[11px] font-medium tracking-wide text-slate-500">
              MEETING NOTES
            </span>
          </span>
        </Link>

        <nav aria-label="Main navigation" className="flex items-center gap-1 sm:gap-2">
          <Link
            href="/"
            aria-current={active === "home" ? "page" : undefined}
            className={`rounded-lg px-2.5 py-2 text-xs font-semibold transition-colors sm:px-3 sm:text-sm ${active === "home" ? "bg-slate-100 text-slate-950" : "text-slate-600 hover:bg-slate-50 hover:text-slate-950"}`}
          >
            Home
          </Link>
          <Link
            href="/record"
            aria-current={active === "record" ? "page" : undefined}
            className="inline-flex h-9 items-center rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 sm:h-10 sm:px-4 sm:text-sm"
          >
            New recording
          </Link>
          <Link
            href="/#recent-meetings"
            aria-label="Recent meetings"
            title="Recent meetings"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 sm:h-10 sm:px-3 sm:text-sm"
          >
            <History className="h-4 w-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">Recent</span>
          </Link>
        </nav>

        <ThemeToggle />
      </div>
    </header>
  );
}
