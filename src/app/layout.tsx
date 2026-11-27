import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import { Activity } from "lucide-react";
import { Providers } from "@/components/providers";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "CareView · Patients",
  description: "Practitioner workspace for patient records on a FHIR R4 server.",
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
              <span className="hidden text-sm text-subtle sm:inline">Practitioner workspace</span>
            </div>
          </header>
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">{children}</main>
          <footer className="border-t border-border py-4 text-center text-xs text-subtle">
            Live data from a FHIR R4 server via the app&apos;s backend proxy.
          </footer>
        </Providers>
      </body>
    </html>
  );
}
