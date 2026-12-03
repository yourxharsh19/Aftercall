import Link from "next/link";
import { LockOpen } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface SharedNotesPageProps {
  params: Promise<{ slug: string }>;
}

export default async function SharedNotesPage({
  params,
}: SharedNotesPageProps) {
  const { slug } = await params;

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
          <Badge variant="neutral">Read-only</Badge>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex items-start gap-2.5 rounded-lg border border-neutral-200 bg-white px-4 py-3 text-xs text-neutral-600">
          <LockOpen
            className="mt-0.5 h-4 w-4 shrink-0 text-neutral-500"
            aria-hidden="true"
          />
          <p>Anyone with this link can view these notes.</p>
        </div>

        <Alert variant="neutral">
          Read-only share data lookup for slug{" "}
          <span className="font-mono text-xs">{slug}</span> will be connected to
          Neon PostgreSQL in Milestone 5.
        </Alert>

        <Card>
          <CardHeader>
            <CardTitle>Shared Meeting Notes</CardTitle>
            <CardDescription>
              Summary, decisions, action items, and transcript.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm text-neutral-500">
            No shared notes loaded yet.
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
