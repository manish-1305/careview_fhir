import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Activity } from "lucide-react";
import { AboutButton } from "@/components/about-dialog";
import { AUTHOR, REPO_URL } from "@/lib/site";
import { Providers } from "@/components/providers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "CareView · Patients",
  description: "Pre-visit patient review for family doctors: what needs attention and what changed since the last check-up, read live from a FHIR R4 server.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Providers>
          <header className="sticky top-0 z-20 border-b border-border bg-surface/90 backdrop-blur">
            <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
              <Link href="/" className="flex items-center gap-2 rounded-md font-semibold tracking-tight">
                <span className="grid size-8 place-items-center rounded-lg bg-accent text-on-accent">
                  <Activity className="size-4" aria-hidden />
                </span>
                CareView
              </Link>
              <span className="hidden text-sm text-subtle sm:inline">Pre-visit patient review</span>
              <AboutButton />
            </div>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
          <footer className="border-t border-border">
            <div className="mx-auto flex max-w-6xl flex-col gap-1.5 px-4 py-5 text-xs text-subtle sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p>
                Built by <span className="font-medium text-muted">{AUTHOR}</span> for the Medblocks FHIR App
                Challenge
              </p>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span>Live data from a FHIR R4 server · synthetic patients</span>
                <a href={REPO_URL} target="_blank" rel="noreferrer" className="text-muted underline-offset-2 hover:text-text hover:underline">
                  Source on GitHub
                </a>
              </p>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
