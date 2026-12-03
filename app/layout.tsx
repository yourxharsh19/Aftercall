import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Aftercall — Meeting Recorder",
  description:
    "Hit record. Capture live transcripts and get structured notes before your next call.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
