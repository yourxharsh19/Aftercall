import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface MeetingPageProps {
  params: Promise<{ id: string }>;
}

export default async function MeetingDetailPage({ params }: MeetingPageProps) {
  const { id } = await params;

  return (
    <div className="min-h-screen bg-[#faf9f7] text-neutral-900">
      <header className="border-b border-neutral-200 bg-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-neutral-700 hover:text-neutral-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Recorder
            </Link>
            <span className="text-neutral-300" aria-hidden="true">
              /
            </span>
            <span className="text-sm font-semibold text-neutral-950">
              Meeting details
            </span>
          </div>
          <Badge variant="neutral">Milestone 5 route shell</Badge>
        </div>
      </header>

      <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold tracking-tight text-neutral-950">
            Meeting notes &amp; transcript
          </h1>
          <p className="text-xs font-mono text-neutral-500">Meeting ID: {id}</p>
        </div>

        <Alert variant="neutral">
          Database persistence and AI-generated notes loading for{" "}
          <span className="font-mono text-xs">/meeting/[id]</span> will be wired
          in Milestones 4 and 5.
        </Alert>

        <div className="grid gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Summary, Decisions &amp; Action Items</CardTitle>
              <CardDescription>
                Structured meeting notes generated from the finalized transcript.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-neutral-500">
              No meeting record loaded yet.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Key Moments &amp; Transcript</CardTitle>
              <CardDescription>
                Timestamped transcript segments and AI-extracted key moments.
              </CardDescription>
            </CardHeader>
            <CardContent className="text-sm text-neutral-500">
              No transcript segments loaded yet.
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
