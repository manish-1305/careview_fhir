"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ToastProvider } from "@/components/ui/toast";
import { UnitsProvider } from "@/components/patient-details/units-context";

export function Providers({ children }: { children: ReactNode }) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // Searches take 15-60 s on this server: never retry or refetch behind the user's back.
            retry: false,
            refetchOnWindowFocus: false,
          },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <UnitsProvider>
        <ToastProvider>{children}</ToastProvider>
      </UnitsProvider>
    </QueryClientProvider>
  );
}
