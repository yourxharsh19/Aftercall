import { RecorderWorkspace } from "@/components/recorder/RecorderWorkspace";
import { PrivateAppHeader } from "@/components/layout/PrivateAppHeader";

export default function RecordingPage() {
  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900">
      <PrivateAppHeader active="record" />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <RecorderWorkspace />
      </main>
    </div>
  );
}
