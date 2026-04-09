"use client";

import { RequireAuth } from "@/lib/require-auth";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <RequireAuth>{children}</RequireAuth>;
}

