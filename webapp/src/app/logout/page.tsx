"use client";

import { useEffect, useMemo } from "react";
import { useRouter } from "next/navigation";
import { getSupabaseBrowserClient } from "@/lib/supabase";

export default function LogoutPage() {
  const supabase = useMemo(() => getSupabaseBrowserClient(), []);
  const router = useRouter();

  useEffect(() => {
    supabase.auth.signOut().finally(() => {
      router.replace("/login");
    });
  }, [supabase, router]);

  return (
    <div className="min-h-screen bg-[#0A0A0B] text-white flex items-center justify-center px-6">
      <div className="text-sm text-gray-400">Signing you out…</div>
    </div>
  );
}

