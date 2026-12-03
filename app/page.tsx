import Link from "next/link";
import { RecorderWorkspace } from "@/components/recorder/RecorderWorkspace";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#faf9f7] text-neutral-900">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <Link
            href="/"
            className="flex items-baseline gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <span className="text-base font-semibold tracking-tight text-neutral-950">
              Aftercall
            </span>
            <span className="text-xs font-medium text-neutral-500">
              Meeting recorder
            </span>
          </Link>
          <span className="hidden text-xs text-neutral-500 sm:inline">
            Best supported on desktop Chrome and Edge
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <RecorderWorkspace />
      </main>
    </div>
  );
}
