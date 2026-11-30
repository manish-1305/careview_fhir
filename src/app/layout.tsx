import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Activity, Users } from "lucide-react";
import { AboutButton } from "@/components/about-dialog";
import { AUTHOR } from "@/lib/site";
import { Providers } from "@/components/providers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "CareView · Pre-visit patient review",
  description: "Pre-visit patient review for family doctors: what needs attention and what changed since the last check-up, read live from a FHIR R4 server.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <Providers>
          <header className="sticky top-0 z-20 border-b border-border bg-surface/90 backdrop-blur">
            <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4 sm:px-6">
              <Link href="/" className="flex items-center gap-2.5 rounded-md">
                <span className="grid size-8 place-items-center rounded-[9px] bg-linear-to-br from-accent to-accent-hover text-on-accent shadow-card ring-1 ring-white/15 ring-inset">
                  <Activity className="size-[18px]" strokeWidth={2.25} aria-hidden />
                </span>
                <span className="text-[15px] font-semibold tracking-tight">CareView</span>
              </Link>
              <span aria-hidden className="hidden h-5 w-px bg-border-strong sm:block" />
              <span className="hidden text-sm text-muted sm:inline">Pre-visit patient review</span>
              <nav aria-label="Main" className="ml-auto flex items-center gap-1">
                <Link
                  href="/patients"
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text"
                >
                  <Users className="size-4" aria-hidden />
                  Patients
                </Link>
                <AboutButton />
              </nav>
            </div>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
          <footer className="border-t border-border">
            <div className="mx-auto flex max-w-6xl flex-col gap-1.5 px-4 py-5 text-xs text-subtle sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <p>
                Built by <span className="font-medium text-muted">{AUTHOR}</span> for the Medblocks FHIR App
                Challenge
              </p>
              <p>Live data from a FHIR R4 server · synthetic patients</p>
            </div>
          </footer>
        </Providers>
      </body>
    </html>
  );
}
