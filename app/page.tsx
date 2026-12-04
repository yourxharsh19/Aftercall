import { HomeWorkspace } from "@/components/home/HomeWorkspace";
import { PrivateAppHeader } from "@/components/layout/PrivateAppHeader";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[#f6f7f9] text-slate-900">
      <PrivateAppHeader active="home" />
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8 sm:px-6 sm:pt-10 lg:px-8">
        <HomeWorkspace />
      </main>
    </div>
  );
}
